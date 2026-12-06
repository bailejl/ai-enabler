import { test, expect } from './fixtures.js'
import { scan } from './axe.js'
import { cardByTitle, cards, connect, deleteStep, dragStep, edgeBetween } from './canvas.js'
import { flushConsole, recordsIn } from './console.js'
import { problem } from '../src/flow/diagnostics/problem.js'
import { STORE_LAYOUT } from '../src/flow/storeLayout.js'
import {
  FILES_STORE,
  abortFileWrites,
  databaseNames,
  readIndex,
  readStored,
  seedProjects,
  untypedProjectRecord,
  waitForStored,
} from './store.js'
import {
  STARTER_FIXTURE,
  STARTER_ID,
  STARTER_STEP_COUNT,
  exportProjectFile,
  fixturePath,
  fixtureRecord,
  importAndConfirm,
  readDownloadedJson,
  replaceQuestion,
  starterRecordAs,
  openStarterView,
  sendEdit,
} from './views.js'

const announcer = (page) => page.locator('[aria-live="polite"]')
const storageProblems = (page) => page.getByRole('region', { name: 'Storage problems' })
const stepIds = (file) => file.nodes.map(({ id }) => id)
const hasEdge = (file, source, target) =>
  file.edges.some((edge) => edge.source === source && edge.target === target)
const positionOf = (file, id) => file.nodes.find((node) => node.id === id).position
const STARTER_PLAN_X = 200

const EDITS = [
  {
    edit: 'delete the step Idea',
    run: (page) => deleteStep(page, 'Idea'),
    isStored: (file) => !stepIds(file).includes('idea'),
    expectShown: (page) => expect(cards(page)).toHaveCount(STARTER_STEP_COUNT - 1),
  },
  {
    edit: 'connect Idea to Test',
    run: (page) => connect(page, 'Idea', 'Test'),
    isStored: (file) => hasEdge(file, 'idea', 'test'),
    expectShown: (page) => expect(edgeBetween(page, 'idea', 'test')).toHaveCount(1),
  },
  {
    edit: 'move the step Plan right',
    run: (page) => dragStep(page, 'Plan', { x: 120, y: 0 }),
    isStored: (file) => positionOf(file, 'plan').x > STARTER_PLAN_X,
    expectShown: async (page) => {
      const file = JSON.parse(await readStored(page, STARTER_ID))
      expect(positionOf(file, 'plan').x).toBeGreaterThan(STARTER_PLAN_X)
      await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT)
    },
  },
]

for (const { edit, run, isStored, expectShown } of EDITS) {
  test(`an accepted edit stays after a reload: ${edit}`, async ({ page }) => {
    await openStarterView(page)
    await run(page)
    await waitForStored(page, STARTER_ID, isStored)
    await page.reload()
    await expect(cards(page).first()).toBeVisible()
    await expectShown(page)
  })
}

test('a rejected edit writes nothing', async ({ page, diagnostics }) => {
  diagnostics.expect(['CONN_SELF'])
  await openStarterView(page)
  await deleteStep(page, 'Idea')
  await waitForStored(page, STARTER_ID, (file) => !stepIds(file).includes('idea'))
  const stored = await readStored(page, STARTER_ID)
  await sendEdit(page, [{ name: 'connect', args: { sourceId: 'plan', targetId: 'plan' } }])
  await expect(page.getByRole('region', { name: 'Edit problems' })).toBeVisible()
  expect(await readStored(page, STARTER_ID)).toBe(stored)
})

test('a failed save keeps the change and says so until a save works', async ({
  page,
  capture,
  diagnostics,
}) => {
  diagnostics.expect(['STORE_WRITE_FAILED'])
  await page.addInitScript(abortFileWrites, FILES_STORE)
  await page.goto('/#/')
  await page.evaluate(() => {
    window.allowFileWrites = true
  })
  await seedProjects(page, [fixtureRecord(STARTER_FIXTURE)])
  await page.evaluate(() => {
    window.allowFileWrites = false
  })
  await page.goto(`/#/projects/${STARTER_ID}`)
  await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT)

  await deleteStep(page, 'Idea')
  await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT - 1)
  await expect(announcer(page)).toHaveText(
    'Not saved. This change could not be saved in this browser.',
  )
  await expect(storageProblems(page)).toContainText('Not saved: 1 problem')
  await expect(storageProblems(page)).toContainText(
    'This change could not be saved in this browser.',
  )
  expect(stepIds(await exportProjectFile(page))).not.toContain('idea')
  await flushConsole(page)
  const failures = recordsIn(capture.messages).filter(
    ({ record }) => record.code === 'STORE_WRITE_FAILED',
  )
  expect(failures).toHaveLength(1)

  await page.evaluate(() => {
    window.allowFileWrites = true
  })
  await deleteStep(page, 'Plan')
  await expect(storageProblems(page)).toHaveCount(0)
  await waitForStored(page, STARTER_ID, (file) => !stepIds(file).includes('plan'))
  await page.reload()
  await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT - 2)
})

const CONTRACT_MODULE = '/src/flow/storeContract.js'
const ADAPTER_MODULE = '/src/shell/indexedDbAdapter.js'

test('the browser store meets the adapter contract and is the only database', async ({ page }) => {
  await page.goto('/#/')
  const failures = await page.evaluate(
    async ({ contractPath, adapterPath, stores }) => {
      const { runStoreContract } = await import(contractPath)
      const { createIndexedDbAdapter, openProjectsDatabase } = await import(adapterPath)
      const db = await openProjectsDatabase(indexedDB)
      // Each check gets an empty store: both object stores are cleared first, tombstones included.
      const emptyAdapter = () =>
        new Promise((resolve, reject) => {
          const transaction = db.transaction(stores, 'readwrite')
          stores.forEach((store) => transaction.objectStore(store).clear())
          transaction.oncomplete = () => resolve(createIndexedDbAdapter(db))
          transaction.onerror = () => reject(transaction.error)
        })
      try {
        return await runStoreContract(emptyAdapter)
      } finally {
        db.close()
      }
    },
    {
      contractPath: CONTRACT_MODULE,
      adapterPath: ADAPTER_MODULE,
      stores: [STORE_LAYOUT.indexStore, STORE_LAYOUT.filesStore],
    },
  )
  expect(failures).toEqual([])
  expect(await databaseNames(page)).toEqual(['ai-enabler'])
})

test('a write the browser aborts halfway stores nothing', async ({ page }) => {
  await page.addInitScript(abortFileWrites, FILES_STORE)
  await page.goto('/#/')
  const outcome = await page.evaluate(async (adapterPath) => {
    const { createIndexedDbAdapter, openProjectsDatabase } = await import(adapterPath)
    const db = await openProjectsDatabase(indexedDB)
    const adapter = createIndexedDbAdapter(db)
    try {
      await adapter.put(
        { id: 'p1', name: 'Checkout', modifiedAt: '2026-11-22T10:00:00.000Z' },
        '{}',
      )
      return 'resolved'
    } catch {
      return 'rejected'
    } finally {
      db.close()
    }
  }, ADAPTER_MODULE)
  expect(outcome).toBe('rejected')
  await page.evaluate(() => {
    window.allowFileWrites = true
  })
  expect(await readIndex(page)).toEqual([])
  expect(await readStored(page, 'p1')).toBeNull()
})

const STORE_NOTICE = 'Not saved in this browser. Export to keep your work.'
const storeNotice = (page) => page.getByText(STORE_NOTICE)

// Init scripts that leave the app no IndexedDB, each in its own way.
const REFUSED_STORAGE = [
  [
    'missing',
    () => {
      Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true })
    },
  ],
  [
    'throwing on open',
    () => {
      IDBFactory.prototype.open = () => {
        throw new Error('refused')
      }
    },
  ],
  [
    'failing to open with an error event',
    () => {
      IDBFactory.prototype.open = () => {
        const request = {}
        setTimeout(() => request.onerror?.(new Event('error')))
        return request
      }
    },
  ],
  [
    'blocked by another tab',
    () => {
      IDBFactory.prototype.open = () => {
        const request = {}
        setTimeout(() => request.onblocked?.(new Event('blocked')))
        return request
      }
    },
  ],
]
const [, refuseIndexedDb] = REFUSED_STORAGE[1]

const storeUnavailableCount = async (page, capture) => {
  await flushConsole(page)
  return recordsIn(capture.messages).filter(({ record }) => record.code === 'STORE_UNAVAILABLE')
    .length
}

test.describe('working when the browser is not saving', () => {
  for (const [state, refuse] of REFUSED_STORAGE) {
    test(`storage that is ${state} falls back to this tab, with a lasting notice`, async ({
      page,
      capture,
      diagnostics,
    }) => {
      diagnostics.expect(['STORE_UNAVAILABLE'])
      await page.addInitScript(refuse)
      await page.goto('/#/')
      await expect(storeNotice(page)).toBeVisible()
      await expect(page.getByRole('region', { name: 'Projects' })).toContainText('No projects yet')
      expect(await storeUnavailableCount(page, capture)).toBe(1)
    })
  }

  test('projects still work until the tab closes', async ({ page, diagnostics }) => {
    diagnostics.expect(['STORE_UNAVAILABLE'])
    await page.addInitScript(refuseIndexedDb)
    await page.goto('/#/')
    await page.getByRole('button', { name: 'New project' }).click()
    await page.getByRole('dialog').getByLabel('Project name').fill('Checkout')
    await page.getByRole('dialog').getByRole('button', { name: 'Create' }).click()
    await expect(page.getByRole('banner')).toContainText('Checkout')
    await expect(storeNotice(page)).toBeVisible()
    await importAndConfirm(
      page,
      fixturePath(STARTER_FIXTURE),
      replaceQuestion('Untitled Project', 'Checkout'),
    )
    await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT)
    await deleteStep(page, 'Idea')
    await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT - 1)

    await page.getByRole('banner').getByRole('link', { name: 'AI Enabler' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(storeNotice(page)).toBeVisible()
    const card = page.locator('.projects__list > li')
    await page.getByRole('button', { name: 'More actions for Untitled Project' }).click()
    await card.getByRole('button', { name: 'Rename', exact: true }).click()
    await page.getByRole('dialog').getByLabel('Project name').fill('Payments')
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
    await page.getByRole('button', { name: 'More actions for Payments' }).click()
    await card.getByRole('button', { name: 'Duplicate', exact: true }).click()
    await expect(card.getByRole('link')).toHaveText(['Payments (copy)', 'Payments'])
    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'More actions for Payments', exact: true }).click()
    await card.getByRole('button', { name: 'Export', exact: true }).click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toBe('payments.ai-enabler.json')
    const exported = await readDownloadedJson(download)
    expect(stepIds(exported)).not.toContain('idea')
    expect(exported.nodes).toHaveLength(STARTER_STEP_COUNT - 1)
  })

  test('the notice shows on the not-found page too', async ({ page, diagnostics }) => {
    diagnostics.expect(['STORE_UNAVAILABLE', 'STORE_PROJECT_NOT_FOUND'])
    await page.addInitScript(refuseIndexedDb)
    await page.goto('/#/projects/nowhere')
    await expect(page.getByRole('heading', { level: 1, name: 'Project not found' })).toBeVisible()
    await expect(storeNotice(page)).toBeVisible()
  })

  test('leaving the tab while not saved asks first', async ({ page, diagnostics }) => {
    diagnostics.expect(['STORE_UNAVAILABLE'])
    await page.addInitScript(refuseIndexedDb)
    await page.goto('/#/')
    await expect(storeNotice(page)).toBeVisible()
    // A browser asks before unload only on a page the user has interacted with.
    await page.getByRole('heading', { level: 1 }).click()
    const asked = page.waitForEvent('dialog')
    await page.close({ runBeforeUnload: true })
    const dialog = await asked
    expect(dialog.type()).toBe('beforeunload')
    await dialog.accept()
  })

  test('with storage refused, the homepage and the project view have no axe violations', async ({
    page,
    diagnostics,
  }) => {
    diagnostics.expect(['STORE_UNAVAILABLE'])
    await page.addInitScript(refuseIndexedDb)
    await page.goto('/#/')
    await expect(storeNotice(page)).toBeVisible()
    expect(await scan(page)).toEqual([])
    await page.getByRole('button', { name: 'New project' }).click()
    await page.getByRole('dialog').getByLabel('Project name').fill('Checkout')
    await page.getByRole('dialog').getByRole('button', { name: 'Create' }).click()
    await expect(page.getByRole('banner')).toContainText('Checkout')
    await expect(storeNotice(page)).toBeVisible()
    expect(await scan(page)).toEqual([])
  })
})

test.describe('leaving a project with a change that is not saved', () => {
  const leaveDialog = (page) => page.getByRole('dialog', { name: 'Leave without saving?' })
  const homeLink = (page) => page.getByRole('banner').getByRole('link', { name: 'AI Enabler' })

  // Opens the saved "Checkout" from the homepage, then deletes Idea with the write refused.
  const openWithUnsavedChange = async (page) => {
    await page.addInitScript(abortFileWrites, FILES_STORE)
    await page.goto('/#/')
    await page.evaluate(() => {
      window.allowFileWrites = true
    })
    await seedProjects(page, [await starterRecordAs('p1', { name: 'Checkout' })])
    await page.evaluate(() => {
      window.allowFileWrites = false
    })
    await page.reload()
    await page.getByRole('link', { name: 'Open Checkout' }).click()
    await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT)
    await deleteStep(page, 'Idea')
    await expect(storageProblems(page)).toBeVisible()
  }
  const expectStillOnMap = async (page) => {
    await expect(leaveDialog(page)).toHaveCount(0)
    await expect(page).toHaveURL(/#\/projects\/p1$/)
    await expect(page.getByRole('banner')).toContainText('Checkout')
    await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT - 1)
    await expect(cardByTitle(page, 'Idea')).toHaveCount(0)
  }

  test('the header home link, then Stay, keeps the map', async ({ page, diagnostics }) => {
    diagnostics.expect(['STORE_WRITE_FAILED'])
    await openWithUnsavedChange(page)
    await expect(storeNotice(page)).toBeVisible()
    await homeLink(page).click()
    await expect(leaveDialog(page)).toContainText(
      'Your last change to Checkout is not saved in this browser. Export first to keep it.',
    )
    await leaveDialog(page).getByRole('button', { name: 'Stay' }).click()
    await expectStillOnMap(page)
  })

  test('the header home link, then Leave, shows the homepage', async ({ page, diagnostics }) => {
    diagnostics.expect(['STORE_WRITE_FAILED'])
    await openWithUnsavedChange(page)
    await homeLink(page).click()
    await leaveDialog(page).getByRole('button', { name: 'Leave' }).click()
    await expect(page).toHaveURL(/#\/$/)
    await expect(page.getByRole('heading', { level: 1, name: 'AI Enabler' })).toBeFocused()
  })

  test("the browser's Back, then Stay, keeps the map", async ({ page, diagnostics }) => {
    diagnostics.expect(['STORE_WRITE_FAILED'])
    await openWithUnsavedChange(page)
    await page.goBack()
    await expect(leaveDialog(page)).toBeVisible()
    await leaveDialog(page).getByRole('button', { name: 'Stay' }).click()
    await expectStillOnMap(page)
  })

  test("the browser's Back, then Leave, shows the homepage", async ({ page, diagnostics }) => {
    diagnostics.expect(['STORE_WRITE_FAILED'])
    await openWithUnsavedChange(page)
    await page.goBack()
    await leaveDialog(page).getByRole('button', { name: 'Leave' }).click()
    await expect(page).toHaveURL(/#\/$/)
    await expect(leaveDialog(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: 'AI Enabler' })).toBeFocused()
  })

  test('after Stay, leaving again asks again', async ({ page, diagnostics }) => {
    diagnostics.expect(['STORE_WRITE_FAILED'])
    await openWithUnsavedChange(page)
    await page.goBack()
    await leaveDialog(page).getByRole('button', { name: 'Stay' }).click()
    await expectStillOnMap(page)
    await homeLink(page).click()
    await expect(leaveDialog(page)).toBeVisible()
  })

  test('a rename from the homepage that works clears the failed save', async ({
    page,
    diagnostics,
  }) => {
    diagnostics.expect(['STORE_WRITE_FAILED'])
    await openWithUnsavedChange(page)
    await homeLink(page).click()
    await leaveDialog(page).getByRole('button', { name: 'Leave' }).click()
    await page.evaluate(() => {
      window.allowFileWrites = true
    })
    await page.getByRole('button', { name: 'More actions for Checkout' }).click()
    await page.getByRole('button', { name: 'Rename', exact: true }).click()
    const renameDialog = page.getByRole('dialog', { name: 'Rename project' })
    await renameDialog.getByLabel('Project name').fill('Payments')
    await renameDialog.getByRole('button', { name: 'Save' }).click()
    await page.getByRole('link', { name: 'Open Payments' }).click()
    await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT)
    await expect(storeNotice(page)).toHaveCount(0)
    await expect(storageProblems(page)).toHaveCount(0)
    await homeLink(page).click()
    await expect(page).toHaveURL(/#\/$/)
    await expect(leaveDialog(page)).toHaveCount(0)
  })

  test('leaving a fully saved project does not ask', async ({ page }) => {
    await page.goto('/#/')
    await seedProjects(page, [await starterRecordAs('p1', { name: 'Checkout' })])
    await page.goto('/#/projects/p1')
    await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT)
    await deleteStep(page, 'Idea')
    await waitForStored(page, 'p1', (file) => !stepIds(file).includes('idea'))
    await homeLink(page).click()
    await expect(page).toHaveURL(/#\/$/)
    await expect(leaveDialog(page)).toHaveCount(0)
    await expect(storeNotice(page)).toHaveCount(0)
  })

  test('a failed save shows the lasting notice until a save works', async ({
    page,
    diagnostics,
  }) => {
    diagnostics.expect(['STORE_WRITE_FAILED'])
    await openWithUnsavedChange(page)
    await expect(storeNotice(page)).toBeVisible()
    await page.evaluate(() => {
      window.allowFileWrites = true
    })
    await deleteStep(page, 'Plan')
    await expect(storeNotice(page)).toHaveCount(0)
  })
})

// A tab opened before project types shipped holds a connection at the database version that build
// used, closing it when a newer version asks, as that build's openProjectsDatabase did.
const PRE_TYPE_DATABASE_VERSION = 1

// Runs in the page as the old build: opens the database it knew and keeps the connection open.
const openAsOldBuild = ({ database, version, indexStore, filesStore }) =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(database, version)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(indexStore, { keyPath: 'id' })
      request.result.createObjectStore(filesStore)
    }
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      window.oldBuildDb = db
      resolve(null)
    }
    request.onerror = () => reject(request.error)
  })

// Runs in the page as the old build's save: the index entry and file with no project type.
const saveAsOldBuild = ({ indexStore, filesStore }) =>
  new Promise((resolve) => {
    try {
      const transaction = window.oldBuildDb.transaction([indexStore, filesStore], 'readwrite')
      transaction.objectStore(indexStore).put({ id: 'p1', name: 'Invoices', modifiedAt: 'old' })
      transaction.objectStore(filesStore).put('{"project":{"id":"p1","name":"Invoices"}}', 'p1')
      transaction.oncomplete = () => resolve('saved')
      transaction.onerror = () => resolve('refused')
      transaction.onabort = () => resolve('refused')
    } catch {
      resolve('refused')
    }
  })

test('a tab left open from before project types cannot save over a typed project', async ({
  page,
  context,
}) => {
  const layout = {
    database: 'ai-enabler',
    version: PRE_TYPE_DATABASE_VERSION,
    indexStore: 'index',
    filesStore: FILES_STORE,
  }
  // A page on the app's origin that runs no app code stands in for the old build.
  await page.goto('/llms.txt')
  await page.evaluate(openAsOldBuild, layout)
  const newTab = await context.newPage()
  await newTab.goto('/#/')
  // The new build has opened the database once it lists at the new version.
  await expect
    .poll(() => newTab.evaluate(async () => (await indexedDB.databases())[0]?.version))
    .toBeGreaterThan(PRE_TYPE_DATABASE_VERSION)
  expect(await page.evaluate(saveAsOldBuild, layout)).toBe('refused')
})

// Runs in the page as the old build's save of one project: an index entry with no type and no
// revision, at the database version that build used; then it lets the database go.
const storeAsOldBuild = ({ layout, entry, text }) =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(layout.database, layout.version)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(layout.indexStore, { keyPath: 'id' })
      request.result.createObjectStore(layout.filesStore)
    }
    request.onsuccess = () => {
      const db = request.result
      const transaction = db.transaction([layout.indexStore, layout.filesStore], 'readwrite')
      transaction.objectStore(layout.indexStore).put(entry)
      transaction.objectStore(layout.filesStore).put(text, entry.id)
      transaction.oncomplete = () => {
        db.close()
        resolve(null)
      }
      transaction.onerror = () => reject(transaction.error)
    }
    request.onerror = () => reject(request.error)
  })

test('a project the build before project types stored opens and saves after the upgrade', async ({
  page,
}) => {
  const layout = { ...STORE_LAYOUT, version: PRE_TYPE_DATABASE_VERSION }
  const { text, ...entry } = await untypedProjectRecord('legacy')
  // A page on the app's origin that runs no app code stands in for the old build.
  await page.goto('/llms.txt')
  await page.evaluate(storeAsOldBuild, { layout, entry, text })
  await page.goto('/#/')
  await page.getByRole('link', { name: 'Legacy' }).click()
  await expect(cards(page)).toHaveCount(2)
  await deleteStep(page, 'Idea')
  // The entry stored with no revision counts as revision 0, so the first save stores revision 1.
  await expect.poll(async () => (await readIndex(page))[0]?.revision).toBe(1)
  expect((await readIndex(page)).map(({ id }) => id)).toEqual(['legacy'])
  await page.reload()
  await expect(cards(page)).toHaveCount(1)
})

// Runs in the page as a newer build: opens the database one version up, then lets it go.
const openAsNewerBuild = ({ database, version }) =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(database, version + 1)
    request.onsuccess = () => {
      request.result.close()
      resolve(null)
    }
    request.onerror = () => reject(request.error)
  })

// Runs in the page: one stored file, read at whatever version the database now has.
const readAtAnyVersion = ({ database, filesStore, id }) =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(database)
    request.onsuccess = () => {
      const db = request.result
      const read = db.transaction(filesStore).objectStore(filesStore).get(id)
      read.onsuccess = () => {
        db.close()
        resolve(read.result ?? null)
      }
      read.onerror = () => reject(read.error)
    }
    request.onerror = () => reject(request.error)
  })

test('a newer version in another tab makes this tab say it is out of date and stop saving', async ({
  page,
  diagnostics,
}) => {
  diagnostics.expect(['STORE_PROJECT_NOT_FOUND', 'STORE_TAB_OUTDATED'])
  const OUTDATED = problem('STORE_TAB_OUTDATED').message
  expect(OUTDATED).toBe('This tab is out of date. Reload the page to keep saving.')
  await page.goto('/#/projects/none')
  await seedProjects(page, [await starterRecordAs('p1', { name: 'Checkout' })])
  await page.goto('/#/projects/p1')
  await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT)
  const before = await readStored(page, 'p1')
  await page.evaluate(openAsNewerBuild, STORE_LAYOUT)
  await expect(page.getByRole('status').filter({ hasText: OUTDATED })).toBeVisible()
  await deleteStep(page, 'Idea')
  await expect(announcer(page)).toHaveText(`Not saved. ${OUTDATED}`)
  expect(await page.evaluate(readAtAnyVersion, { ...STORE_LAYOUT, id: 'p1' })).toBe(before)
})
