import { test, expect } from './fixtures.js'
import { problem } from '../src/flow/diagnostics/problem.js'
import { cardByTitle, cards } from './canvas.js'
import {
  announcer,
  cardFor,
  cardItems,
  cardLink,
  chooseAction,
  menuButton,
  storageProblems,
} from './home.js'
import {
  FILES_STORE,
  abortFileWrites,
  readIndex,
  readStored,
  seedProjects,
  untypedProjectRecord,
  waitForStored,
} from './store.js'
import {
  openStarterProject,
  starterRecordAs,
  waitForMapHeadingFocus,
  withoutHash,
} from './views.js'

const FIXED_TYPE_TEXT =
  'Fixed after creation. To switch later, duplicate the project as the other type.'
const NARROW_VIEWPORT = { width: 320, height: 640 }
const LONG_NAME_LENGTH = 200
const TYPICAL_NAME = 'Customer onboarding'
// The narrowest width where the header keeps the name on the brand's row.
const WIDE_HEADER_WIDTH = 800

const newProject = (page) => page.getByRole('button', { name: 'New project' })
const createDialog = (page) => page.getByRole('dialog', { name: 'New project' })
const nameField = (page) => createDialog(page).getByLabel('Project name')
const typeGroup = (page) => createDialog(page).getByRole('group', { name: 'Project type' })
const typeRadio = (page, label) => typeGroup(page).getByRole('radio', { name: label, exact: true })
const header = (page) => page.getByRole('banner')
const projectName = (page) => header(page).locator('.header__project')
const brandLink = (page) => header(page).getByRole('link', { name: 'AI Enabler' })
const exportButton = (page) => header(page).getByRole('button', { name: 'Export project (JSON)' })
// True when the element's text runs past its box, as with an ellipsis.
const isClipped = (locator) =>
  locator.evaluate((element) => element.scrollWidth > element.clientWidth)
const typeBadge = (page, label) => header(page).getByText(label, { exact: true })
const menuItems = (page, name) => cardFor(page, name).getByRole('listitem')
const menuItem = (page, name, label) =>
  cardFor(page, name).getByRole('button', { name: label, exact: true })

// Seeds `records` into the store and shows the homepage.
const openHomeWith = async (page, records) => {
  await page.goto('/#/')
  await seedProjects(page, records)
  await page.reload()
}

const openCreateDialog = async (page) => {
  await page.goto('/#/')
  await newProject(page).click()
  await expect(createDialog(page)).toBeVisible()
}

// Creates a project from the dialog, choosing `type` by its label unless it is left alone.
const createProject = async (page, name, type) => {
  await openCreateDialog(page)
  await nameField(page).fill(name)
  if (type) await typeRadio(page, type).check()
  await createDialog(page).getByRole('button', { name: 'Create' }).click()
  await expect(page).toHaveURL(/#\/projects\/[0-9a-f-]{36}$/)
}

const openedProjectId = (page) => decodeURIComponent(page.url().split('/projects/')[1])

test.describe('the create dialog type choice', () => {
  test('preselects Software and says the type is fixed', async ({ page }) => {
    await openCreateDialog(page)
    await expect(typeRadio(page, 'Software')).toBeChecked()
    await expect(typeRadio(page, 'Office')).not.toBeChecked()
    await expect(typeGroup(page)).toHaveAccessibleDescription(FIXED_TYPE_TEXT)
  })

  test('shows its label as visible text and as the group name', async ({ page }) => {
    await openCreateDialog(page)
    await expect(createDialog(page).getByText('Project type', { exact: true })).toBeVisible()
    await expect(typeGroup(page)).toBeVisible()
  })

  test('resets to Software every time the dialog opens', async ({ page }) => {
    await openCreateDialog(page)
    await typeRadio(page, 'Office').check()
    await createDialog(page).getByRole('button', { name: 'Cancel' }).click()
    await newProject(page).click()
    await expect(typeRadio(page, 'Software')).toBeChecked()
  })

  test('keeps the chosen type when a blank name is refused', async ({ page, diagnostics }) => {
    diagnostics.expect(['FILE_PROJECT_NAME_EMPTY'])
    await openCreateDialog(page)
    await typeRadio(page, 'Office').check()
    await nameField(page).fill('  ')
    await createDialog(page).getByRole('button', { name: 'Create' }).click()
    await expect(createDialog(page)).toContainText('The project name (project.name) is empty.')
    await expect(typeRadio(page, 'Office')).toBeChecked()
  })

  test('is not offered when renaming', async ({ page }) => {
    await openStarterProject(page)
    await page.goto('/#/')
    await page.getByRole('button', { name: /^More actions for / }).click()
    await page.getByRole('button', { name: 'Rename', exact: true }).click()
    const renameDialog = page.getByRole('dialog', { name: 'Rename project' })
    await expect(renameDialog.getByLabel('Project name')).toBeVisible()
    await expect(renameDialog.getByRole('group', { name: 'Project type' })).toHaveCount(0)
    await expect(renameDialog.getByRole('radio')).toHaveCount(0)
  })

  test('creates an office project when chosen by keyboard', async ({ page }) => {
    await openCreateDialog(page)
    await nameField(page).fill('Invoices')
    await page.keyboard.press('Tab')
    await expect(typeRadio(page, 'Software')).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(typeRadio(page, 'Office')).toBeChecked()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#\/projects\/[0-9a-f-]{36}$/)
    await waitForStored(page, openedProjectId(page), (file) => file.project.type === 'office')
  })
})

test.describe('the type badge', () => {
  test('a project created without touching the picker shows Software in the header', async ({
    page,
  }) => {
    await createProject(page, 'Checkout')
    await expect(header(page)).toContainText('Checkout')
    await expect(typeBadge(page, 'Software')).toBeVisible()
  })

  test('an office project shows Office in the header', async ({ page }) => {
    await createProject(page, 'Invoices', 'Office')
    await expect(header(page)).toContainText('Invoices')
    await expect(typeBadge(page, 'Office')).toBeVisible()
  })

  test('each card reads its name and its type', async ({ page }) => {
    await createProject(page, 'Checkout')
    await createProject(page, 'Invoices', 'Office')
    await page.goto('/#/')
    await expect(cardFor(page, 'Checkout')).toContainText('Checkout, Software')
    await expect(cardFor(page, 'Invoices')).toContainText('Invoices, Office')
  })

  test.describe('a long name on a 320-pixel screen', () => {
    const longName = 'W'.repeat(LONG_NAME_LENGTH)

    test.beforeEach(async ({ page }) => {
      await page.setViewportSize(NARROW_VIEWPORT)
      await createProject(page, longName, 'Office')
      await waitForMapHeadingFocus(page)
    })

    test('leaves the type badge and Export in view', async ({ page }) => {
      await expect(typeBadge(page, 'Office')).toBeInViewport({ ratio: 1 })
      await expect(exportButton(page)).toBeInViewport({ ratio: 1 })
    })

    test('wraps onto its own lines rather than cutting to a stub', async ({ page }) => {
      await expect(projectName(page)).toHaveText(longName)
      await expect(projectName(page)).toBeInViewport({ ratio: 1 })
      await expect.poll(() => isClipped(projectName(page))).toBe(false)
    })

    test("puts the type badge on the wrapped name's first line", async ({ page }) => {
      const [nameBox, badgeBox] = await Promise.all([
        projectName(page).boundingBox(),
        typeBadge(page, 'Office').boundingBox(),
      ])
      expect(Math.abs(badgeBox.y - nameBox.y)).toBeLessThan(badgeBox.height)
    })
  })

  // 799 is the widest screen with the narrow header.
  for (const width of [NARROW_VIEWPORT.width, WIDE_HEADER_WIDTH - 1]) {
    test(`a typical name shows in full on its own header row at ${width} pixels`, async ({
      page,
    }) => {
      await page.setViewportSize({ ...NARROW_VIEWPORT, width })
      await createProject(page, TYPICAL_NAME)
      await waitForMapHeadingFocus(page)
      await expect(projectName(page)).toHaveText(TYPICAL_NAME)
      await expect(projectName(page)).toBeInViewport({ ratio: 1 })
      await expect(typeBadge(page, 'Software')).toBeInViewport({ ratio: 1 })
      await expect.poll(() => isClipped(projectName(page))).toBe(false)
      // The name and type label share a row between the brand and the actions.
      const [brandBox, nameBox, badgeBox, exportBox] = await Promise.all([
        brandLink(page).boundingBox(),
        projectName(page).boundingBox(),
        typeBadge(page, 'Software').boundingBox(),
        exportButton(page).boundingBox(),
      ])
      expect(nameBox.y).toBeGreaterThanOrEqual(brandBox.y + brandBox.height)
      expect(Math.abs(badgeBox.y - nameBox.y)).toBeLessThan(badgeBox.height)
      expect(nameBox.y + nameBox.height).toBeLessThanOrEqual(exportBox.y)
    })
  }

  test('from 800 pixels a long name still cuts beside the brand on one row', async ({ page }) => {
    await page.setViewportSize({ ...NARROW_VIEWPORT, width: WIDE_HEADER_WIDTH })
    await createProject(page, 'W'.repeat(LONG_NAME_LENGTH))
    await waitForMapHeadingFocus(page)
    await expect(projectName(page)).toBeVisible()
    const [brandBox, nameBox] = await Promise.all([
      brandLink(page).boundingBox(),
      projectName(page).boundingBox(),
    ])
    expect(Math.abs(nameBox.y - brandBox.y)).toBeLessThan(brandBox.height)
    await expect.poll(() => isClipped(projectName(page))).toBe(true)
  })

  test.describe('a project saved before project types', () => {
    const LEGACY_ID = 'legacy'

    // Seeds the record saved before project types and shows the homepage.
    const seedLegacy = async (page) => {
      await page.goto('/#/')
      const record = await untypedProjectRecord(LEGACY_ID)
      await seedProjects(page, [record])
      await page.reload()
      return record
    }
    const openLegacy = async (page) => {
      await cardLink(page, 'Legacy').click()
      await expect(cards(page)).toHaveCount(2)
    }

    test('shows Software on its card', async ({ page }) => {
      await seedLegacy(page)
      await expect(cardFor(page, 'Legacy')).toContainText('Legacy, Software')
    })

    test('opens as Software and leaves its stored file unchanged', async ({ page }) => {
      const record = await seedLegacy(page)
      await openLegacy(page)
      await expect(typeBadge(page, 'Software')).toBeVisible()
      expect(await readStored(page, LEGACY_ID)).toBe(record.text)
    })

    test('is saved at 0.2.0 as software, file and index entry, on the next change', async ({
      page,
    }) => {
      await seedLegacy(page)
      await openLegacy(page)
      await cardByTitle(page, 'Idea').click()
      await page.keyboard.press('Backspace')
      await expect(cards(page)).toHaveCount(1)
      await waitForStored(page, LEGACY_ID, (file) => file.schemaVersion === '0.2.0')
      expect(JSON.parse(await readStored(page, LEGACY_ID)).project.type).toBe('software')
      const [entry] = await readIndex(page)
      expect(entry.type).toBe('software')
    })
  })
})

test.describe('duplicating as the other type', () => {
  const MODIFIED_AT = '2026-11-22T10:00:00.000Z'
  const typedStarter = (id, name, type) => starterRecordAs(id, { name, type })
  // Everything in a stored file that a copy keeps: the map, without the project and its dates.
  const mapOf = (file) => {
    const { nodes, edges } = withoutHash(file)
    return { nodes, edges }
  }
  const copyEntry = async (page, name) => (await readIndex(page)).find((it) => it.name === name)

  test('a software project is copied as office, with its map and focus on the copy', async ({
    page,
  }) => {
    await openHomeWith(page, [await typedStarter('p1', 'Checkout', 'software')])
    await chooseAction(page, 'Checkout', 'Duplicate as office')
    await expect(cardFor(page, 'Checkout (office copy)')).toContainText(
      'Checkout (office copy), Office',
    )
    await expect(cardLink(page, 'Checkout (office copy)')).toBeFocused()
    await expect(announcer(page)).toHaveText('Duplicated Checkout as office')
    await expect(cardFor(page, 'Checkout')).toContainText('Checkout, Software')
    const entry = await copyEntry(page, 'Checkout (office copy)')
    expect(entry.id).not.toBe('p1')
    const copy = JSON.parse(await readStored(page, entry.id))
    expect(copy.project).toEqual({ id: entry.id, name: 'Checkout (office copy)', type: 'office' })
    const source = JSON.parse(await readStored(page, 'p1'))
    expect(mapOf(copy)).toEqual(mapOf(source))
    expect(copy.edges.length).toBeGreaterThan(0)
  })

  test('an office card offers only Duplicate as software', async ({ page }) => {
    await openHomeWith(page, [await typedStarter('p1', 'Invoices', 'office')])
    await menuButton(page, 'Invoices').click()
    await expect(menuItems(page, 'Invoices')).toHaveText([
      'Rename',
      'Duplicate',
      'Duplicate as software',
      'Replace from file',
      'Export',
      'Delete',
    ])
  })

  test('an office project is copied as software', async ({ page }) => {
    await openHomeWith(page, [await typedStarter('p1', 'Invoices', 'office')])
    await chooseAction(page, 'Invoices', 'Duplicate as software')
    await expect(cardFor(page, 'Invoices (software copy)')).toContainText(
      'Invoices (software copy), Software',
    )
    await expect(announcer(page)).toHaveText('Duplicated Invoices as software')
    await expect(cardFor(page, 'Invoices')).toContainText('Invoices, Office')
    const entry = await copyEntry(page, 'Invoices (software copy)')
    const copy = JSON.parse(await readStored(page, entry.id))
    expect(copy.project.type).toBe('software')
    expect(mapOf(copy)).toEqual(mapOf(JSON.parse(await readStored(page, 'p1'))))
  })

  test('a project saved before project types is copied as office and stays Software', async ({
    page,
  }) => {
    await openHomeWith(page, [await untypedProjectRecord('legacy')])
    await menuButton(page, 'Legacy').click()
    await expect(menuItem(page, 'Legacy', 'Duplicate as office')).toBeVisible()
    await expect(menuItem(page, 'Legacy', 'Duplicate as software')).toHaveCount(0)
    await menuItem(page, 'Legacy', 'Duplicate as office').click()
    await expect(cardFor(page, 'Legacy (office copy)')).toContainText(
      'Legacy (office copy), Office',
    )
    await expect(cardFor(page, 'Legacy')).toContainText('Legacy, Software')
  })

  test('duplicating twice gives two copies with the same name and their own ids', async ({
    page,
  }) => {
    await openHomeWith(page, [await typedStarter('p1', 'Checkout', 'software')])
    await chooseAction(page, 'Checkout', 'Duplicate as office')
    await expect(cardLink(page, 'Checkout (office copy)')).toBeFocused()
    await chooseAction(page, 'Checkout', 'Duplicate as office')
    await expect(cardFor(page, 'Checkout (office copy)')).toHaveCount(2)
    await expect(cardFor(page, 'Checkout (office copy)')).toContainText([
      'Checkout (office copy), Office',
      'Checkout (office copy), Office',
    ])
    const ids = (await readIndex(page)).map(({ id }) => id)
    expect(new Set(ids).size).toBe(3)
  })

  test('a write the browser refuses leaves no copy and says so', async ({ page, diagnostics }) => {
    diagnostics.expect(['STORE_WRITE_FAILED'])
    await page.addInitScript(abortFileWrites, FILES_STORE)
    await page.goto('/#/')
    await page.evaluate(() => {
      window.allowFileWrites = true
    })
    await seedProjects(page, [await typedStarter('p1', 'Checkout', 'software')])
    await page.reload()
    await chooseAction(page, 'Checkout', 'Duplicate as office')
    await expect(storageProblems(page)).toContainText(problem('STORE_WRITE_FAILED').message)
    await expect(announcer(page)).toHaveText(`Not saved. ${problem('STORE_WRITE_FAILED').message}`)
    await expect(cardItems(page)).toHaveCount(1)
    await expect(menuButton(page, 'Checkout')).toBeFocused()
    await page.evaluate(() => {
      window.allowFileWrites = true
    })
    await page.reload()
    await expect(cardItems(page)).toHaveCount(1)
    await expect(cardFor(page, 'Checkout')).toContainText('Checkout, Software')
  })

  test('a card that cannot be opened offers it and refuses it, saving nothing', async ({
    page,
    diagnostics,
  }) => {
    diagnostics.expect(['STORE_FILE_INVALID', 'STEP_POSITION_MISSING'])
    const broken = {
      schemaVersion: '0.1.0',
      exportedAt: MODIFIED_AT,
      project: { id: 'broken', name: 'Broken' },
      nodes: [{ id: 's1', type: 'step', data: { label: 'Plan' } }],
      edges: [],
    }
    await openHomeWith(page, [
      { id: 'broken', name: 'Broken', modifiedAt: MODIFIED_AT, text: JSON.stringify(broken) },
    ])
    await chooseAction(page, 'Broken', 'Duplicate as office')
    await expect(storageProblems(page)).toContainText(problem('STORE_FILE_INVALID').message)
    await expect(cardItems(page)).toHaveCount(1)
    await page.reload()
    await expect(cardItems(page)).toHaveCount(1)
    await menuButton(page, 'Broken').click()
    await expect(menuItem(page, 'Broken', 'Duplicate as office')).toBeVisible()
  })
})

test.describe('importing and replacing across project types', () => {
  const STARTER_STEPS = 6
  const importStatus = (page) => page.getByRole('region', { name: 'Import status' })
  const confirmDialog = (page) => page.getByRole('dialog')
  const fileInput = (page) => page.locator('input[type="file"]')
  const NOUN = { software: 'a Software project', office: 'an Office project' }
  const LABEL = { software: 'Software', office: 'Office' }
  const mismatchMessage = (file, target) =>
    problem('STORE_TYPE_MISMATCH', {
      params: { fileDescription: NOUN[file], projectDescription: NOUN[target] },
    }).message

  // The text of a starter project file named `name`: of `type`, or the 0.1.0 file with none.
  const fileText = async (name, type) => (await starterRecordAs('file-id', { name, type })).text
  const asFile = (text) => ({
    name: 'chosen.json',
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  })

  // Replaces card `name` from `file`, as the card menu's "Replace from file" does.
  const replaceFromCard = async (page, name, file) => {
    const chooser = page.waitForEvent('filechooser')
    await chooseAction(page, name, 'Replace from file')
    await (await chooser).setFiles(file)
  }
  const importFromHomepage = async (page, file) => {
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Import project' }).click()
    await (await chooser).setFiles(file)
  }
  const openProject = async (page, id, name, type) => {
    await page.goto('/#/')
    await seedProjects(page, [await starterRecordAs(id, { name, type })])
    await page.goto(`/#/projects/${id}`)
    await expect(cards(page)).toHaveCount(STARTER_STEPS)
  }

  test('a homepage import keeps the file type', async ({ page }) => {
    await page.goto('/#/')
    await importFromHomepage(page, asFile(await fileText('Payroll', 'office')))
    await expect(cardFor(page, 'Payroll')).toContainText('Payroll, Office')
    await expect(confirmDialog(page)).toHaveCount(0)
  })

  for (const [target, file] of [
    ['software', 'office'],
    ['office', 'software'],
  ]) {
    test(`the card of ${NOUN[target]} refuses ${NOUN[file]} file`, async ({
      page,
      diagnostics,
    }) => {
      diagnostics.expect(['STORE_TYPE_MISMATCH'])
      await openHomeWith(page, [await starterRecordAs('p1', { name: 'Checkout', type: target })])
      const before = await readStored(page, 'p1')
      await replaceFromCard(page, 'Checkout', asFile(await fileText('Payments', file)))
      await expect(importStatus(page)).toContainText(mismatchMessage(file, target))
      await expect(confirmDialog(page)).toHaveCount(0)
      await expect(cardFor(page, 'Checkout')).toContainText(`Checkout, ${LABEL[target]}`)
      expect(await readStored(page, 'p1')).toBe(before)
    })

    test(`the project view of ${NOUN[target]} refuses ${NOUN[file]} file`, async ({
      page,
      diagnostics,
    }) => {
      diagnostics.expect(['STORE_TYPE_MISMATCH'])
      await openProject(page, 'p1', 'Checkout', target)
      const before = await readStored(page, 'p1')
      await fileInput(page).setInputFiles(asFile(await fileText('Payments', file)))
      await expect(importStatus(page)).toContainText(mismatchMessage(file, target))
      await expect(confirmDialog(page)).toHaveCount(0)
      await expect(header(page)).toContainText('Checkout')
      await expect(typeBadge(page, LABEL[target])).toBeVisible()
      await expect(cards(page)).toHaveCount(STARTER_STEPS)
      expect(await readStored(page, 'p1')).toBe(before)
    })
  }

  test('an office project refuses a file saved before project types', async ({
    page,
    diagnostics,
  }) => {
    diagnostics.expect(['STORE_TYPE_MISMATCH'])
    await openHomeWith(page, [await starterRecordAs('p1', { name: 'Invoices', type: 'office' })])
    const before = await readStored(page, 'p1')
    await replaceFromCard(page, 'Invoices', asFile(await fileText('Old')))
    await expect(importStatus(page)).toContainText(mismatchMessage('software', 'office'))
    await expect(confirmDialog(page)).toHaveCount(0)
    expect(await readStored(page, 'p1')).toBe(before)
  })

  test('a software project is replaced from a file saved before project types', async ({
    page,
  }) => {
    await openHomeWith(page, [await starterRecordAs('p1', { name: 'Checkout', type: 'software' })])
    await replaceFromCard(page, 'Checkout', asFile(await fileText('Payments')))
    await confirmDialog(page).getByRole('button', { name: 'Replace map' }).click()
    await expect(cardFor(page, 'Payments')).toContainText('Payments, Software')
    await expect(cardLink(page, 'Payments')).toHaveAttribute('href', '#/projects/p1')
  })

  test('an office project is replaced from a file of the same type', async ({ page }) => {
    await openHomeWith(page, [await starterRecordAs('p1', { name: 'Invoices', type: 'office' })])
    await replaceFromCard(page, 'Invoices', asFile(await fileText('Payroll', 'office')))
    await expect(confirmDialog(page)).toHaveAccessibleName('Replace Invoices with Payroll?')
    await confirmDialog(page).getByRole('button', { name: 'Replace map' }).click()
    await expect(cardFor(page, 'Payroll')).toContainText('Payroll, Office')
    await expect(cardLink(page, 'Payroll')).toHaveAttribute('href', '#/projects/p1')
    await waitForStored(page, 'p1', (file) => file.project.type === 'office')
  })

  test.describe('a file with an unknown type', () => {
    const unknownTypeFile = async () => {
      const file = JSON.parse(await fileText('Payments', 'office'))
      return asFile(JSON.stringify({ ...file, project: { ...file.project, type: 'hardware' } }))
    }
    const expectOnlyTypeInvalid = async (page) => {
      await expect(importStatus(page)).toContainText(problem('FILE_PROJECT_TYPE_INVALID').message)
      await expect(importStatus(page)).not.toContainText("can't replace it")
      await expect(confirmDialog(page)).toHaveCount(0)
    }

    test('is rejected on a homepage import with that one problem', async ({
      page,
      diagnostics,
    }) => {
      diagnostics.expect(['FILE_PROJECT_TYPE_INVALID'])
      await page.goto('/#/')
      await importFromHomepage(page, await unknownTypeFile())
      await expectOnlyTypeInvalid(page)
      await expect(cardItems(page)).toHaveCount(0)
      expect(await readIndex(page)).toEqual([])
    })

    test('is rejected on a card replace with that one problem', async ({ page, diagnostics }) => {
      diagnostics.expect(['FILE_PROJECT_TYPE_INVALID'])
      await openHomeWith(page, [await starterRecordAs('p1', { name: 'Checkout', type: 'office' })])
      const before = await readStored(page, 'p1')
      await replaceFromCard(page, 'Checkout', await unknownTypeFile())
      await expectOnlyTypeInvalid(page)
      expect(await readStored(page, 'p1')).toBe(before)
    })

    test('is rejected on a header replace with that one problem', async ({ page, diagnostics }) => {
      diagnostics.expect(['FILE_PROJECT_TYPE_INVALID'])
      await openProject(page, 'p1', 'Checkout', 'software')
      const before = await readStored(page, 'p1')
      await fileInput(page).setInputFiles(await unknownTypeFile())
      await expectOnlyTypeInvalid(page)
      expect(await readStored(page, 'p1')).toBe(before)
    })
  })
})
