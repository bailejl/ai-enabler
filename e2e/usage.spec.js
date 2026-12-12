import catalog from '../src/flow/diagnostics/catalog.json' with { type: 'json' }
import { HELP_PAGES, HELP_SLUG } from '../src/shell/help/pages.js'
import {
  COUNT_ENDPOINT,
  EVENTS,
  FORCE_SITE_GLOBAL,
  OPT_OUT_KEY,
  USAGE_SEND_FAILED,
} from '../src/shell/usage.js'
import { test, expect } from './fixtures.js'
import { cards } from './canvas.js'
import { helpHeading, helpPagesNav } from './help.js'
import {
  announcer,
  cardLink,
  chooseFileFrom,
  createProject,
  importProjectButton,
  projectsRegion,
  storageProblems,
} from './home.js'
import { FILES_STORE, abortFileWrites, databaseNames, seedProjects } from './store.js'
import { captureCounts } from './usage.js'
import {
  EXPORT_BUTTON_NAME,
  asUpload,
  chooseFile,
  confirmDialog,
  importAndConfirm,
  importStatus,
  sendEdit,
  starterRecordAs,
} from './views.js'

// Runs in the "chromium" project, against the dev server, where counting is off unless the test
// forces the site check (see usage.js).

const SENTINEL_PROJECT = 'Acme Secret Plan'
const SENTINEL_STEPS = ['Zebra Intake', 'Quokka Review']
const FILE_NOT_JSON = 'FILE_NOT_JSON'
const COUNT_HOST = new URL(COUNT_ENDPOINT).host
const COUNT_PARAMS = new Set(['p', 't', 'e'])
const PRIVACY_PATH = `/help/${HELP_SLUG.PRIVACY}`
const PRIVACY_HASH = `/#/help/${HELP_SLUG.PRIVACY}`
const COUNTING_ON_TEXT = 'Counting is on in this browser.'
const COUNTING_OFF_TEXT = 'Counting is off in this browser.'

// The paths a page view may count: the home page, a project, the help index and each help page.
const COUNT_PATHS = new Set([
  '/',
  '/projects/:id',
  '/help',
  ...HELP_PAGES.map(({ slug }) => `/help/${slug}`),
])
const EVENT_NAMES = new Set(Object.values(EVENTS))
const PROBLEM_EVENTS = new Set(Object.keys(catalog).map((code) => `problem-${code}`))

// Every request the page makes to GoatCounter, as its full URL: the captured counts hold only the
// parsed parameters, and a leak could hide in any other part of the URL.
const collectCountUrls = (page) => {
  const urls = []
  page.on('request', (request) => {
    if (new URL(request.url()).host === COUNT_HOST) urls.push(request.url())
  })
  return urls
}

const pageViews = (counts) => counts.filter(({ e }) => e === undefined).map(({ p }) => p)
// Every event, feature and `problem-` alike.
const allEvents = (counts) => counts.filter(({ e }) => e === 'true').map(({ p }) => p)
const expectPageViews = (counts, paths) => expect.poll(() => pageViews(counts)).toEqual(paths)
const expectAllEvents = (counts, names) => expect.poll(() => allEvents(counts)).toEqual(names)

// The words of a name or ID that must never appear in a count URL, in any case or encoding.
const leaksIn = (url, secrets) => {
  const text = [url, decodeURIComponent(url.replaceAll('+', ' '))].join(' ').toLowerCase()
  return secrets.flatMap((secret) =>
    [secret, encodeURIComponent(secret), secret.replaceAll(' ', '+')]
      .map((form) => form.toLowerCase())
      .filter((form) => text.includes(form)),
  )
}

const privacyCheckbox = (page) =>
  page.getByRole('checkbox', { name: 'Count the pages, features and problem codes I use' })
const privacyStatus = (page) => page.locator('#privacy-status')

// One session through the app: create, add steps, export, re-import, a rejected import twice, and
// four followed navigations, one of them a rewritten hash. Returns the new project's ID.
const runSession = async (page) => {
  const id = await createProject(page, SENTINEL_PROJECT)
  await sendEdit(
    page,
    SENTINEL_STEPS.map((name) => ({ name: 'add_step', args: { name } })),
  )
  await expect(cards(page)).toHaveCount(SENTINEL_STEPS.length)

  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: EXPORT_BUTTON_NAME }).click()
  const exportedPath = await (await downloading).path()
  await importAndConfirm(
    page,
    exportedPath,
    `Replace ${SENTINEL_PROJECT} with the imported version of ${SENTINEL_PROJECT}?`,
  )
  await expect(importStatus(page)).toHaveText(`Imported ${SENTINEL_PROJECT}, 2 steps`)

  await chooseFile(page, asUpload('this is not json'))
  await expect(importStatus(page)).toContainText('This file is not valid JSON.')

  // A hash that is not a help page is rewritten to the help index in place.
  await page.goto('/#/help/not-a-page')
  await expect(page).toHaveURL(/#\/help$/)
  await page.goto('/#/')
  await chooseFileFrom(page, () => importProjectButton(page).click(), asUpload('this is not json'))
  await expect(importStatus(page)).toContainText('Import rejected')
  await page.goto(PRIVACY_HASH)
  await expect(privacyCheckbox(page)).toBeVisible()
  return id
}

// The page views `runSession` makes, in order: the load, the created project, the rewritten help
// hash, home again, and the Privacy page.
const SESSION_PAGE_VIEWS = ['/', '/projects/:id', '/help', '/', PRIVACY_PATH]
const SESSION_EVENTS = [
  EVENTS.PROJECT_CREATED,
  EVENTS.PROJECT_EXPORTED,
  EVENTS.PROJECT_IMPORTED,
  `problem-${FILE_NOT_JSON}`,
]

test('a full session sends only fixed paths and names', async ({ page, diagnostics }) => {
  diagnostics.expect([FILE_NOT_JSON])
  const counts = await captureCounts(page, { force: true })
  const urls = collectCountUrls(page)

  const id = await runSession(page)

  await expectPageViews(counts, SESSION_PAGE_VIEWS)
  // The re-import counts once, the rejected file counts once although it was chosen twice, and
  // neither the exported file nor the first import counted as an import.
  await expectAllEvents(counts, SESSION_EVENTS)
  expect(urls).toHaveLength(counts.length)

  const isAllowed = ({ p, e }) =>
    e === undefined ? COUNT_PATHS.has(p) : EVENT_NAMES.has(p) || PROBLEM_EVENTS.has(p)
  expect(counts.filter((count) => !isAllowed(count))).toEqual([])
  expect(counts.filter(({ p, t }) => t !== p)).toEqual([])
  const unknownKeys = urls.flatMap((url) =>
    [...new URL(url).searchParams.keys()].filter((key) => !COUNT_PARAMS.has(key)),
  )
  expect(unknownKeys).toEqual([])
  expect(urls.flatMap((url) => leaksIn(url, [SENTINEL_PROJECT, ...SENTINEL_STEPS, id]))).toEqual([])
})

test('the leak check finds a name in a count URL', () => {
  expect(leaksIn(`${COUNT_ENDPOINT}?p=/projects/Acme%20Secret%20Plan`, [SENTINEL_PROJECT])).toEqual(
    ['acme secret plan', 'acme%20secret%20plan'],
  )
})

test('a blocked count leaves one hint record and the app keeps working', async ({
  page,
  diagnostics,
}) => {
  diagnostics.expect([USAGE_SEND_FAILED])
  const counts = await captureCounts(page, { force: true, block: true })
  const hints = []
  page.on('console', (message) => {
    if (message.text().includes(USAGE_SEND_FAILED)) hints.push(message.text())
  })

  await createProject(page, SENTINEL_PROJECT)
  await sendEdit(page, [{ name: 'add_step', args: { name: SENTINEL_STEPS[0] } }])
  await expect(cards(page)).toHaveCount(1)
  await expectPageViews(counts, ['/', '/projects/:id'])
  await expectAllEvents(counts, [EVENTS.PROJECT_CREATED])
  // Three blocked sends, and the failure itself is never counted, so nothing retries.
  await expect.poll(() => hints.length).toBe(3)
  await page.goto(`/#/help/${HELP_SLUG.GLOSSARY}`)
  await expect(helpHeading(page, 'Glossary')).toBeVisible()
  await expect.poll(() => hints.length).toBe(4)
  expect(counts.map(({ p }) => p)).not.toContain(`problem-${USAGE_SEND_FAILED}`)
})

// Every storage key and cookie the page holds, with the IndexedDB databases the project store
// makes.
const holdings = async (page) => ({
  localStorage: await page.evaluate(() => Object.keys(localStorage).sort()),
  sessionStorage: await page.evaluate(() => Object.keys(sessionStorage).sort()),
  cookies: (await page.context().cookies()).map(({ name }) => name).sort(),
  databases: await databaseNames(page),
})

test('no cookie, and the opt-out is the only storage key counting adds', async ({
  page,
  browser,
  baseURL,
  diagnostics,
}) => {
  diagnostics.expect([FILE_NOT_JSON])
  // The control runs the same session with counting off (no force flag), in a fresh browser
  // profile, and sends nothing.
  const control = await browser.newContext({ baseURL })
  const controlPage = await control.newPage()
  const controlCounts = await captureCounts(controlPage)
  await runSession(controlPage)
  const withCountingOff = await holdings(controlPage)
  await control.close()
  expect(controlCounts).toEqual([])

  const counts = await captureCounts(page, { force: true })
  await runSession(page)
  await expectAllEvents(counts, SESSION_EVENTS)
  const withCountingOn = await holdings(page)
  expect(withCountingOn).toEqual(withCountingOff)
  expect(withCountingOn.cookies).toEqual([])

  await privacyCheckbox(page).uncheck()
  await expect(privacyStatus(page)).toHaveText(COUNTING_OFF_TEXT)
  const afterOptOut = await holdings(page)
  expect(afterOptOut).toEqual({
    ...withCountingOff,
    localStorage: [...withCountingOff.localStorage, OPT_OUT_KEY].sort(),
  })
})

test('the dev server without the force flag sends nothing', async ({ page, diagnostics }) => {
  diagnostics.expect([FILE_NOT_JSON])
  const counts = await captureCounts(page)
  const urls = collectCountUrls(page)

  await runSession(page)

  // The same page counts once the flag is on, so the silence before it was the missing flag, not
  // a route that cannot see a request. The later view is the sentinel: a count still in flight
  // from the session would arrive before it, so the exact lists prove none was sent.
  await page.evaluate((name) => {
    globalThis[name] = true
  }, FORCE_SITE_GLOBAL)
  await page.goto(`/#/help/${HELP_SLUG.GLOSSARY}`)
  await expectPageViews(counts, [`/help/${HELP_SLUG.GLOSSARY}`])
  expect(allEvents(counts)).toEqual([])
  expect(urls).toHaveLength(1)
})

// Records the text of the page's live region after every change, so a clear and a set both count.
const recordLiveRegionTexts = async (page) => {
  await announcer(page).waitFor({ state: 'attached' })
  await page.evaluate(() => {
    const region = document.querySelector('[aria-live="polite"]')
    window.liveRegionTexts = []
    new MutationObserver(() => window.liveRegionTexts.push(region.textContent)).observe(region, {
      childList: true,
      characterData: true,
      subtree: true,
    })
  })
}
const announcements = async (page) =>
  (await page.evaluate(() => window.liveRegionTexts)).filter((text) => text !== '')

test('opting out with the keyboard sends nothing more, keeps focus, and lasts', async ({
  page,
  diagnostics,
}) => {
  diagnostics.expect([FILE_NOT_JSON])
  const counts = await captureCounts(page, { force: true })
  await page.goto(PRIVACY_HASH)
  await expect(privacyCheckbox(page)).toBeChecked()
  await expect(privacyStatus(page)).toHaveText(COUNTING_ON_TEXT)
  await expectPageViews(counts, [PRIVACY_PATH])

  await recordLiveRegionTexts(page)
  await privacyCheckbox(page).focus()
  await page.keyboard.press('Space')
  await expect(privacyCheckbox(page)).not.toBeChecked()
  await expect(privacyCheckbox(page)).toBeFocused()
  await expect(privacyStatus(page)).toHaveText(COUNTING_OFF_TEXT)
  await expect(announcer(page)).toHaveText(COUNTING_OFF_TEXT)
  expect(await announcements(page)).toEqual([COUNTING_OFF_TEXT])

  // A create, a rejected import, a followed navigation and a reload while off.
  await createProject(page, SENTINEL_PROJECT)
  await chooseFile(page, asUpload('this is not json'))
  await expect(importStatus(page)).toContainText('This file is not valid JSON.')
  await page.reload()
  await expect(cards(page)).toHaveCount(0)
  await page.goto(PRIVACY_HASH)
  await expect(privacyCheckbox(page)).not.toBeChecked()
  await expect(privacyStatus(page)).toHaveText(COUNTING_OFF_TEXT)
  await page.reload()
  await expect(privacyCheckbox(page)).not.toBeChecked()
  await expect(privacyStatus(page)).toHaveText(COUNTING_OFF_TEXT)

  // Back on, a followed link counts one page view; the exact list shows nothing in between was
  // counted or queued.
  await privacyCheckbox(page).focus()
  await page.keyboard.press('Space')
  await expect(privacyStatus(page)).toHaveText(COUNTING_ON_TEXT)
  await helpPagesNav(page).getByRole('link', { name: 'Glossary' }).click()
  await expect(helpHeading(page, 'Glossary')).toBeVisible()
  await expectPageViews(counts, [PRIVACY_PATH, `/help/${HELP_SLUG.GLOSSARY}`])
  expect(allEvents(counts)).toEqual([])
})

test('a change in another tab shows on an open Privacy page', async ({
  page,
  context,
  diagnostics,
}) => {
  diagnostics.expect([])
  await captureCounts(page, { force: true })
  const other = await context.newPage()
  await captureCounts(other, { force: true })
  await page.goto(PRIVACY_HASH)
  await other.goto(PRIVACY_HASH)
  await expect(privacyCheckbox(other)).toBeChecked()
  // Marks the other tab's document, so a reload would be seen.
  await other.evaluate(() => {
    window.sameDocument = true
  })

  await privacyCheckbox(page).uncheck()
  await expect(privacyStatus(page)).toHaveText(COUNTING_OFF_TEXT)

  await expect(privacyCheckbox(other)).not.toBeChecked()
  await expect(privacyStatus(other)).toHaveText(COUNTING_OFF_TEXT)
  expect(await other.evaluate(() => window.sameDocument)).toBe(true)
})

// Refuses this page's writes of the opt-out key, and counts the `storage` events it hears. The
// app keeps nothing in sessionStorage, so every write is a localStorage write.
const refuseOptOutWrites = (key) => {
  const { setItem, removeItem } = Storage.prototype
  const refuse =
    (original) =>
    (name, ...rest) => {
      if (name === key) throw new DOMException('refused', 'QuotaExceededError')
      return original.call(localStorage, name, ...rest)
    }
  Storage.prototype.setItem = refuse(setItem)
  Storage.prototype.removeItem = refuse(removeItem)
  window.storageEvents = 0
  window.addEventListener('storage', () => {
    window.storageEvents += 1
  })
}

test('a choice another tab saves replaces an unsaved one, Privacy page closed', async ({
  page,
  context,
  diagnostics,
}) => {
  diagnostics.expect([])
  await page.addInitScript(refuseOptOutWrites, OPT_OUT_KEY)
  const counts = await captureCounts(page, { force: true })
  const other = await context.newPage()
  await captureCounts(other, { force: true })
  await page.goto(PRIVACY_HASH)
  await privacyCheckbox(page).uncheck()
  await expect(privacyStatus(page)).toContainText('resets when you reload')
  await page.goto('/#/')
  await expect(projectsRegion(page)).toBeVisible()
  await expectPageViews(counts, [PRIVACY_PATH])

  // The other tab saves an opt-out, then counting back on; the latest saved choice wins here.
  await other.goto('/#/')
  await other.evaluate((key) => {
    localStorage.setItem(key, '1')
    localStorage.removeItem(key)
  }, OPT_OUT_KEY)
  await expect.poll(() => page.evaluate(() => window.storageEvents)).toBe(2)
  await page.goto(`/#/help/${HELP_SLUG.GLOSSARY}`)
  await expectPageViews(counts, [PRIVACY_PATH, `/help/${HELP_SLUG.GLOSSARY}`])
})

test('Global Privacy Control blocks every count and disables the choice', async ({
  page,
  diagnostics,
}) => {
  diagnostics.expect([FILE_NOT_JSON])
  // The flag lets the test turn the signal off again.
  await page.addInitScript(() => {
    window.gpcOn = true
    Object.defineProperty(navigator, 'globalPrivacyControl', { get: () => window.gpcOn })
  })
  const counts = await captureCounts(page, { force: true })
  const urls = collectCountUrls(page)

  await createProject(page, SENTINEL_PROJECT)
  await chooseFile(page, asUpload('this is not json'))
  await expect(importStatus(page)).toContainText('This file is not valid JSON.')
  await page.goto(PRIVACY_HASH)
  await expect(privacyCheckbox(page)).toBeDisabled()
  await expect(privacyCheckbox(page)).not.toBeChecked()
  await expect(privacyStatus(page)).toContainText('Global Privacy Control')

  // With the signal off, the same page counts, so the silence before it was the signal. The later
  // view is the sentinel: a count still in flight would arrive before it, so the exact lists
  // prove none was sent.
  await page.evaluate(() => {
    window.gpcOn = false
  })
  await page.goto(`/#/help/${HELP_SLUG.GLOSSARY}`)
  await expectPageViews(counts, [`/help/${HELP_SLUG.GLOSSARY}`])
  expect(allEvents(counts)).toEqual([])
  expect(urls).toHaveLength(1)
})

test('a bad help hash rewritten to the help index already shown counts again', async ({ page }) => {
  const counts = await captureCounts(page, { force: true })
  await page.goto('/#/help')
  await expectPageViews(counts, ['/help'])
  await page.goto('/#/help/not-a-page')
  await expect(page).toHaveURL(/#\/help$/)
  await expectPageViews(counts, ['/help', '/help'])
})

test('problem pages count the index and the catalog code, never other text', async ({ page }) => {
  const counts = await captureCounts(page, { force: true })
  await page.goto(`/#/help/${HELP_SLUG.PROBLEMS}`)
  await expectPageViews(counts, ['/help/problems'])
  await page.goto(`/#/help/${HELP_SLUG.PROBLEMS}/CONN_LOOP`)
  await expectPageViews(counts, ['/help/problems', '/help/problems/CONN_LOOP'])
  await page.goto(`/#/help/${HELP_SLUG.PROBLEMS}/Acme%20Corp%20map`)
  await expectPageViews(counts, ['/help/problems', '/help/problems/CONN_LOOP', '/help/problems'])
})

test('a route change the leave guard holds counts nothing', async ({ page, diagnostics }) => {
  diagnostics.expect(['STORE_WRITE_FAILED'])
  await page.addInitScript(abortFileWrites, FILES_STORE)
  const counts = await captureCounts(page, { force: true })
  await page.goto('/#/')
  await page.evaluate(() => {
    window.allowFileWrites = true
  })
  await seedProjects(page, [await starterRecordAs('p1', { name: 'Checkout' })])
  await page.evaluate(() => {
    window.allowFileWrites = false
  })
  await page.reload()
  await cardLink(page, 'Checkout').click()
  await expect(cards(page)).toHaveCount(6)
  // Deleting a step with the write refused leaves a change that is not saved.
  await cards(page).first().click()
  await page.keyboard.press('Backspace')
  await expect(storageProblems(page)).toBeVisible()
  await expectPageViews(counts, ['/', '/', '/projects/:id'])

  // Back is held: the question opens and the page stays.
  await page.goBack()
  await expect(confirmDialog(page)).toHaveAccessibleName('Leave without saving?')
  await confirmDialog(page).getByRole('button', { name: 'Stay' }).click()
  await expect(confirmDialog(page)).toHaveCount(0)
  await expect(page).toHaveURL(/#\/projects\/p1$/)

  // The header's home link asks too; Leave follows the change. One more home view, and no held
  // one before it.
  await page.getByRole('banner').getByRole('link', { name: 'AI Enabler' }).click()
  await confirmDialog(page).getByRole('button', { name: 'Leave' }).click()
  await expect(projectsRegion(page)).toBeVisible()
  await expectPageViews(counts, ['/', '/', '/projects/:id', '/'])
})
