import { test, expect } from './fixtures.js'
import { COPY_LABEL, DOWNLOAD_LABEL } from '../src/flow/diagnostics/copyDiagnostics.js'
import { HELP_SLUG } from '../src/shell/help/pages.js'
import { EVENTS } from '../src/shell/usage.js'
import { openHelp } from './help.js'
import {
  OPENED_PROJECT,
  announcer,
  cardLink,
  chooseAction,
  chooseFileFrom,
  createButton,
  createDialog,
  fillCreateDialog,
  importProjectButton,
  storageProblems,
} from './home.js'
import { FILES_STORE, abortFileWrites, seedProjects } from './store.js'
import { captureCounts } from './usage.js'
import {
  asUpload,
  chooseFile,
  confirmDialog,
  exportProjectFile,
  importAndConfirm,
  importStatus,
  openStarterProject,
  replaceQuestion,
  starterRecordAs,
} from './views.js'

const FEATURE_EVENT_NAMES = new Set(Object.values(EVENTS))

// The feature events counted so far, in arrival order. Page views and `problem-` events are not
// looked at: other features count them.
const featureEvents = (counts) =>
  counts.filter(({ e, p }) => e === 'true' && FEATURE_EVENT_NAMES.has(p)).map(({ p }) => p)
const expectFeatureEvents = (counts, names) =>
  expect.poll(() => featureEvents(counts)).toEqual(names)

const COPIED_TEXT = 'Copied'
const FAILED_TEXT = 'Copy failed. Select the command and copy it.'
const REFUSED_TEXT = 'Copy did not work. Use "Download diagnostics" instead.'

const copyButton = (page, name) => page.getByRole('button', { name, exact: true })
const copyBlock = (page, name) => page.locator('.copy').filter({ has: copyButton(page, name) })
const MARKETPLACE_BUTTON = 'Copy marketplace command'
const INSTALL_BUTTON = 'Copy plugin install command'
const LOCAL_SERVER_BUTTON = 'Copy local server command'
const reportCopy = (page) => copyButton(page, COPY_LABEL)
const reportDownload = (page) => copyButton(page, DOWNLOAD_LABEL)
const reportStatus = (page) => page.locator('.report__status')

// Records one FILE_NOT_JSON on the project page, so the Report a problem page has something to copy.
const recordOneProblem = async (page) => {
  await openStarterProject(page)
  await chooseFile(page, asUpload('this is not json'))
  await expect(importStatus(page)).toContainText('This file is not valid JSON.')
}

const refuseClipboardWrites = () => {
  navigator.clipboard.writeText = () => Promise.reject(new Error('denied'))
}
// Drops the refusing own property, so the browser's own `writeText` answers again.
const allowClipboardWrites = (page) =>
  page.evaluate(() => {
    delete navigator.clipboard.writeText
  })

test.describe('copy events', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

  test('the install command and diagnostics copies count; other copies and a download do not', async ({
    page,
    diagnostics,
  }) => {
    diagnostics.expect(['FILE_NOT_JSON'])
    const counts = await captureCounts(page, { force: true })
    await recordOneProblem(page)

    await openHelp(page, HELP_SLUG.AI_TOOLS)
    await copyButton(page, MARKETPLACE_BUTTON).click()
    await expect(copyBlock(page, MARKETPLACE_BUTTON)).toContainText(COPIED_TEXT)
    await copyButton(page, LOCAL_SERVER_BUTTON).click()
    await expect(copyBlock(page, LOCAL_SERVER_BUTTON)).toContainText(COPIED_TEXT)
    await copyButton(page, INSTALL_BUTTON).click()
    await expect(copyBlock(page, INSTALL_BUTTON)).toContainText(COPIED_TEXT)
    // The two other copies came first, so exactly one event means neither counted.
    await expectFeatureEvents(counts, [EVENTS.SKILL_INSTALL_CLICKED])

    await openHelp(page, HELP_SLUG.REPORT_A_PROBLEM)
    await reportCopy(page).click()
    await expect(reportStatus(page)).toHaveText('Copied 1 diagnostic')
    await expectFeatureEvents(counts, [EVENTS.SKILL_INSTALL_CLICKED, EVENTS.DIAGNOSTICS_COPIED])

    const download = page.waitForEvent('download')
    await reportDownload(page).click()
    await download
    await expect(reportStatus(page)).toHaveText('Download started: 1 diagnostic')
    // A second copy after the download: a download event would sit between the two copies.
    await reportCopy(page).click()
    await expect(reportStatus(page)).toHaveText('Copied 1 diagnostic')
    await expectFeatureEvents(counts, [
      EVENTS.SKILL_INSTALL_CLICKED,
      EVENTS.DIAGNOSTICS_COPIED,
      EVENTS.DIAGNOSTICS_COPIED,
    ])
  })

  test('a refused copy counts no feature event', async ({ page, diagnostics }) => {
    diagnostics.expect(['FILE_NOT_JSON', 'APP_CLIPBOARD_BLOCKED'])
    await page.addInitScript(refuseClipboardWrites)
    const counts = await captureCounts(page, { force: true })
    await recordOneProblem(page)

    await openHelp(page, HELP_SLUG.AI_TOOLS)
    await copyButton(page, INSTALL_BUTTON).click()
    await expect(copyBlock(page, INSTALL_BUTTON)).toContainText(FAILED_TEXT)

    await openHelp(page, HELP_SLUG.REPORT_A_PROBLEM)
    await reportCopy(page).click()
    await expect(reportStatus(page)).toHaveText(REFUSED_TEXT)

    // With writes allowed again, each copy counts once. Two events in this order mean neither
    // refused press counted.
    await allowClipboardWrites(page)
    await reportCopy(page).click()
    await expect(reportStatus(page)).toHaveText('Copied 2 diagnostics')
    await expectFeatureEvents(counts, [EVENTS.DIAGNOSTICS_COPIED])
    await openHelp(page, HELP_SLUG.AI_TOOLS)
    await copyButton(page, INSTALL_BUTTON).click()
    await expect(copyBlock(page, INSTALL_BUTTON)).toContainText(COPIED_TEXT)
    await expectFeatureEvents(counts, [EVENTS.DIAGNOSTICS_COPIED, EVENTS.SKILL_INSTALL_CLICKED])
  })
})

// The starter file under `id` and `name`, as a file to choose.
const starterFile = async (id, name) => asUpload((await starterRecordAs(id, { name })).text)

test('a create counts once per project type, and a refused write counts nothing', async ({
  page,
  diagnostics,
}) => {
  diagnostics.expect(['STORE_WRITE_FAILED'])
  await page.addInitScript(abortFileWrites, FILES_STORE)
  const counts = await captureCounts(page, { force: true })

  await fillCreateDialog(page, 'Checkout', 'Software')
  await createButton(page).click()
  await expect(createDialog(page)).toContainText('This change could not be saved in this browser.')

  // With writes allowed, the same dialog creates; one event means the refused create did not count.
  await page.evaluate(() => {
    window.allowFileWrites = true
  })
  await createButton(page).click()
  await expect(page).toHaveURL(OPENED_PROJECT)
  await expectFeatureEvents(counts, [EVENTS.PROJECT_CREATED])

  await fillCreateDialog(page, 'Invoices', 'Office')
  await createButton(page).click()
  await expect(page).toHaveURL(OPENED_PROJECT)
  await expectFeatureEvents(counts, [EVENTS.PROJECT_CREATED, EVENTS.PROJECT_CREATED])
})

test('imports and exports count once from each entry; a rejected or cancelled import counts none', async ({
  page,
  diagnostics,
}) => {
  diagnostics.expect(['FILE_NOT_JSON'])
  const counts = await captureCounts(page, { force: true })
  await page.goto('/#/')
  await seedProjects(page, [await starterRecordAs('p1', { name: 'Checkout' })])
  await page.reload()
  const importOnHome = (file) => chooseFileFrom(page, () => importProjectButton(page).click(), file)

  // The homepage import.
  await importOnHome(await starterFile('abc', 'Payments'))
  await expect(announcer(page)).toHaveText('Imported Payments, 6 steps')
  await expectFeatureEvents(counts, [EVENTS.PROJECT_IMPORTED])

  // A file that is not JSON is rejected; the next exact list shows it counted nothing.
  await importOnHome(asUpload('this is not json'))
  await expect(importStatus(page)).toContainText('Import rejected')

  // A card's Replace from file.
  await chooseFileFrom(
    page,
    () => chooseAction(page, 'Checkout', 'Replace from file'),
    await starterFile('file-id', 'Fulfilment'),
  )
  await expect(confirmDialog(page)).toHaveAccessibleName('Replace Checkout with Fulfilment?')
  await confirmDialog(page).getByRole('button', { name: 'Replace map' }).click()
  await expect(cardLink(page, 'Fulfilment')).toBeVisible()
  await expectFeatureEvents(counts, [EVENTS.PROJECT_IMPORTED, EVENTS.PROJECT_IMPORTED])

  // A card's Export.
  const cardDownload = page.waitForEvent('download')
  await chooseAction(page, 'Fulfilment', 'Export')
  await cardDownload
  await expectFeatureEvents(counts, [
    EVENTS.PROJECT_IMPORTED,
    EVENTS.PROJECT_IMPORTED,
    EVENTS.PROJECT_EXPORTED,
  ])

  // The open project's import: cancelled first, then confirmed.
  await cardLink(page, 'Fulfilment').click()
  await expect(page.getByRole('banner')).toContainText('Fulfilment')
  const incoming = await starterFile('file-id', 'Shipping')
  await chooseFile(page, incoming)
  await expect(confirmDialog(page)).toHaveAccessibleName(replaceQuestion('Shipping', 'Fulfilment'))
  await confirmDialog(page).getByRole('button', { name: 'Cancel' }).click()
  await expect(confirmDialog(page)).toHaveCount(0)
  await importAndConfirm(page, incoming, replaceQuestion('Shipping', 'Fulfilment'))
  await expectFeatureEvents(counts, [
    EVENTS.PROJECT_IMPORTED,
    EVENTS.PROJECT_IMPORTED,
    EVENTS.PROJECT_EXPORTED,
    EVENTS.PROJECT_IMPORTED,
  ])

  // The open project's Export.
  await exportProjectFile(page)
  await expectFeatureEvents(counts, [
    EVENTS.PROJECT_IMPORTED,
    EVENTS.PROJECT_IMPORTED,
    EVENTS.PROJECT_EXPORTED,
    EVENTS.PROJECT_IMPORTED,
    EVENTS.PROJECT_EXPORTED,
  ])
})

test('a refused card replace counts nothing; the open project import counts though its save fails', async ({
  page,
  diagnostics,
}) => {
  diagnostics.expect(['STORE_WRITE_FAILED'])
  await page.addInitScript(abortFileWrites, FILES_STORE)
  const counts = await captureCounts(page, { force: true })
  await page.goto('/#/')
  await page.evaluate(() => {
    window.allowFileWrites = true
  })
  await seedProjects(page, [await starterRecordAs('p1', { name: 'Checkout' })])
  await page.reload()

  // A card's Replace from file whose save the browser refuses keeps nothing, so counts nothing.
  await chooseFileFrom(
    page,
    () => chooseAction(page, 'Checkout', 'Replace from file'),
    await starterFile('file-id', 'Fulfilment'),
  )
  await confirmDialog(page).getByRole('button', { name: 'Replace map' }).click()
  await expect(storageProblems(page)).toBeVisible()
  await expect(cardLink(page, 'Checkout')).toBeVisible()

  // The open project takes the import into the map before it saves, so the import counts even
  // when that save is refused. One event in all means the refused card replace counted nothing.
  await cardLink(page, 'Checkout').click()
  await expect(page.getByRole('banner')).toContainText('Checkout')
  await importAndConfirm(
    page,
    await starterFile('p1', 'Shipping'),
    replaceQuestion('Shipping', 'Checkout'),
  )
  await expect(storageProblems(page)).toBeVisible()
  await expectFeatureEvents(counts, [EVENTS.PROJECT_IMPORTED])
})
