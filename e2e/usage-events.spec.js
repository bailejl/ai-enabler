import { test, expect } from './fixtures.js'
import { COPY_LABEL, DOWNLOAD_LABEL } from '../src/flow/diagnostics/copyDiagnostics.js'
import { HELP_SLUG } from '../src/shell/help/pages.js'
import { EVENTS } from '../src/shell/usage.js'
import { openHelp } from './help.js'
import { captureCounts } from './usage.js'
import { asUpload, chooseFile, importStatus, openStarterProject } from './views.js'

const FEATURE_EVENT_NAMES = new Set(Object.values(EVENTS))

// The feature events counted so far, in arrival order. Page views and `problem-` events are not
// looked at: other features count them.
const featureEvents = (counts) =>
  counts.filter(({ e, p }) => e === 'true' && FEATURE_EVENT_NAMES.has(p)).map(({ p }) => p)
const expectEvents = (counts, names) => expect.poll(() => featureEvents(counts)).toEqual(names)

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
    await expectEvents(counts, [EVENTS.SKILL_INSTALL_CLICKED])

    await openHelp(page, HELP_SLUG.REPORT_A_PROBLEM)
    await reportCopy(page).click()
    await expect(reportStatus(page)).toHaveText('Copied 1 diagnostic')
    await expectEvents(counts, [EVENTS.SKILL_INSTALL_CLICKED, EVENTS.DIAGNOSTICS_COPIED])

    const download = page.waitForEvent('download')
    await reportDownload(page).click()
    await download
    await expect(reportStatus(page)).toHaveText('Download started: 1 diagnostic')
    // A second copy after the download: a download event would sit between the two copies.
    await reportCopy(page).click()
    await expect(reportStatus(page)).toHaveText('Copied 1 diagnostic')
    await expectEvents(counts, [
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
    await expectEvents(counts, [EVENTS.DIAGNOSTICS_COPIED])
    await openHelp(page, HELP_SLUG.AI_TOOLS)
    await copyButton(page, INSTALL_BUTTON).click()
    await expect(copyBlock(page, INSTALL_BUTTON)).toContainText(COPIED_TEXT)
    await expectEvents(counts, [EVENTS.DIAGNOSTICS_COPIED, EVENTS.SKILL_INSTALL_CLICKED])
  })
})
