import { readFileSync } from 'node:fs'
import { test, expect } from './fixtures.js'
import { COPY_LABEL, DOWNLOAD_LABEL } from '../src/flow/diagnostics/copyDiagnostics.js'
import { MAX_RECORDS_PER_WINDOW, RATE_WINDOW_MS } from '../src/flow/diagnostics/rateLimit.js'
import { parseRecord } from '../src/flow/diagnostics/record.js'
import { HELP_SLUG } from '../src/shell/help/pages.js'
import { scan } from './axe.js'
import { flushConsole, recordsIn, waitForRecords } from './console.js'
import { openHelp } from './help.js'
import {
  expectEveryLinkAndButtonInPageOrder,
  expectNoHorizontalScroll,
  recordOutsideRequests,
} from './shellChecks.js'
import {
  asUpload,
  chooseFile,
  expectHash,
  importStatus,
  openStarterProject,
  readFixture,
} from './views.js'

const REPORT_SLUG = HELP_SLUG.REPORT_A_PROBLEM
const REPORT_TITLE = 'Report a problem'
const EMPTY_TEXT =
  'No problems recorded since this page loaded. Reproduce the problem, then come back here.'
const REFUSED_TEXT = 'Copy did not work. Use "Download diagnostics" instead.'
const NOT_JSON_TEXT = 'This file is not valid JSON.'
const NEW_ISSUE_URL = 'https://github.com/bailejl/ai-enabler/issues/new'
const MARKER = 'ZZMARKERZZ'
const BLOCKED_CODE = 'APP_CLIPBOARD_BLOCKED'
const KEPT_RECORD_COUNT = 200
const NARROW_VIEWPORT = { width: 320, height: 640 }

// The sink writes at most MAX_RECORDS_PER_WINDOW records of a code per window, so the 201-problem
// test imports files that write that many records of each of three codes, with the clock a window
// and a second on between imports. Its first record is a different code, so the record that must
// drop is unlike every other.
const CLOCK_STEP_MS = RATE_WINDOW_MS + 1_000
const BULK_CODES = ['STEP_POSITION_MISSING', 'STEP_COUNT_INVALID', 'STEP_ID_MISSING']
const FULL_BULK = {
  noPosition: MAX_RECORDS_PER_WINDOW,
  badTime: MAX_RECORDS_PER_WINDOW,
  noId: MAX_RECORDS_PER_WINDOW,
}
const LAST_BULK = { noPosition: MAX_RECORDS_PER_WINDOW, badTime: 0, noId: 0 }
const RECORDS_PER_FULL_IMPORT = Object.values(FULL_BULK).reduce((sum, count) => sum + count, 0)
// One more than the sink keeps, so the first record drops: the one rejected import, the full
// imports, then the last import.
const PROBLEM_COUNT = KEPT_RECORD_COUNT + 1
const FULL_IMPORTS = (PROBLEM_COUNT - 1 - LAST_BULK.noPosition) / RECORDS_PER_FULL_IMPORT

const copyButton = (page) => page.getByRole('button', { name: COPY_LABEL, exact: true })
const downloadButton = (page) => page.getByRole('button', { name: DOWNLOAD_LABEL, exact: true })
const statusText = (page) => page.locator('.report__status')
const countLine = (page) => page.locator('.report__count')
// The view's one live region, found by the text it holds.
const announced = (page, text) => page.getByRole('status').filter({ hasText: text })

// The console text of the `aie` records, in arrival order: what the app wrote, byte for byte.
const aieLines = async (page, messages) => {
  await flushConsole(page)
  return messages.map(({ text }) => text).filter((text) => parseRecord(text) !== null)
}
const toJsonl = (lines) => lines.map((line) => `${line}\n`).join('')
const readClipboard = (page) => page.evaluate(() => navigator.clipboard.readText())
const clipboardLines = async (page) => (await readClipboard(page)).split('\n').slice(0, -1)
const blockedRecords = (messages) =>
  recordsIn(messages).filter(({ record }) => record.code === BLOCKED_CODE)

// A file with `noPosition` steps with no position, `badTime` with a bad process time and `noId`
// with no id. Each problem is one record, up to the rate limit.
const bulkFile = ({ noPosition, badTime, noId }) => {
  const steps = (kind, count, make) =>
    Array.from({ length: count }, (_, at) => make(`${kind}${at}`))
  return {
    ...readFixture('same-name.json'),
    nodes: [
      ...steps('np', noPosition, (id) => ({ id, type: 'step', data: { label: id } })),
      ...steps('pt', badTime, (id) => ({
        id,
        type: 'step',
        position: { x: 1, y: 1 },
        data: { label: id, pt: 'bad' },
      })),
      ...steps('ni', noId, (id) => ({
        type: 'step',
        position: { x: 1, y: 1 },
        data: { label: id },
      })),
    ],
    edges: [],
  }
}

const openReportPage = async (page) => {
  await openHelp(page, REPORT_SLUG)
  await expect(page.getByRole('heading', { level: 1, name: REPORT_TITLE })).toBeVisible()
}
// One rejected import (FILE_NOT_JSON), then the page, within the same page load.
const openReportAfterRejectedImport = async (page) => {
  await openStarterProject(page)
  await chooseFile(page, asUpload('this is not json'))
  await expect(importStatus(page)).toContainText(NOT_JSON_TEXT)
  await openReportPage(page)
  await expect(countLine(page)).toHaveText('1 diagnostic ready')
}

// Starts counting the times the live region goes from some other text to `text`, and returns a
// function that reads the count.
const watchAnnouncements = async (page, text) => {
  await page.evaluate((announcement) => {
    window.announcementCount = 0
    let previous = ''
    new MutationObserver(() => {
      const current = [...document.querySelectorAll('[role="status"]')]
        .map((region) => region.textContent)
        .join('')
      if (current === announcement && previous !== announcement) window.announcementCount += 1
      previous = current
    }).observe(document.body, { subtree: true, childList: true, characterData: true })
  }, text)
  return () => page.evaluate(() => window.announcementCount)
}

const refuseWrites = () => {
  navigator.clipboard.writeText = () => Promise.reject(new Error('denied'))
}
const removeClipboard = () => {
  Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
}

test.describe('Copy diagnostics', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

  test('copies, in order, what the console received, and says so', async ({
    page,
    capture,
    diagnostics,
  }) => {
    diagnostics.expect(['FILE_NOT_JSON'])
    await openReportAfterRejectedImport(page)

    await copyButton(page).click()

    await expect(statusText(page)).toHaveText('Copied 1 diagnostic')
    await expect(announced(page, 'Copied 1 diagnostic')).toHaveCount(1)
    await expect(copyButton(page)).toBeFocused()
    const lines = await aieLines(page, capture.messages)
    expect(lines).toHaveLength(1)
    expect(await clipboardLines(page)).toEqual(lines)
    expect(await readClipboard(page)).toBe(toJsonl(lines))
  })

  test('a step name from the file never reaches the clipboard', async ({ page, diagnostics }) => {
    diagnostics.expect(['CONN_SELF'])
    await openStarterProject(page)
    await chooseFile(
      page,
      asUpload({
        ...readFixture('same-name.json'),
        nodes: [{ id: 'a', type: 'step', position: { x: 1, y: 1 }, data: { label: MARKER } }],
        edges: [{ id: 'a->a', source: 'a', target: 'a' }],
      }),
    )
    // The marker is in what the person sees, so its absence below is not vacuous.
    await expect(importStatus(page)).toContainText(MARKER)
    await openReportPage(page)

    await copyButton(page).click()

    await expect(statusText(page)).toHaveText('Copied 1 diagnostic')
    const copied = await clipboardLines(page)
    expect(copied.map((line) => parseRecord(line).code)).toEqual(['CONN_SELF'])
    expect(await readClipboard(page)).not.toContain(MARKER)
  })

  test('the clipboard holds the last 200 of 201 problems', async ({
    page,
    capture,
    diagnostics,
  }) => {
    diagnostics.expect(['FILE_NOT_JSON', ...BULK_CODES])
    await page.clock.install()
    await openStarterProject(page)
    const importFile = async (file) => {
      await page.clock.fastForward(CLOCK_STEP_MS)
      await chooseFile(page, asUpload(file))
      await importStatus(page).getByRole('button', { name: 'Dismiss' }).click()
    }
    await importFile('this is not json')
    for (let at = 0; at < FULL_IMPORTS; at += 1) await importFile(bulkFile(FULL_BULK))
    await importFile(bulkFile(LAST_BULK))
    expect(await waitForRecords(page, capture.messages, PROBLEM_COUNT)).toHaveLength(PROBLEM_COUNT)
    await openReportPage(page)
    await expect(countLine(page)).toHaveText('200 diagnostics ready')

    await copyButton(page).click()

    await expect(statusText(page)).toHaveText('Copied 200 diagnostics')
    await expect(announced(page, 'Copied 200 diagnostics')).toHaveCount(1)
    const lines = await aieLines(page, capture.messages)
    const copied = await clipboardLines(page)
    expect(copied).toHaveLength(KEPT_RECORD_COUNT)
    expect(copied).toEqual(lines.slice(-KEPT_RECORD_COUNT))
    expect(copied).not.toContain(lines[0])
  })
})

test('with no records the page says so, before two disabled buttons', async ({ page }) => {
  await openReportPage(page)

  await expect(countLine(page)).toHaveText(EMPTY_TEXT)
  await expect(copyButton(page)).toBeDisabled()
  await expect(downloadButton(page)).toBeDisabled()
  const count = await countLine(page).boundingBox()
  const buttons = await copyButton(page).boundingBox()
  expect(count.y + count.height).toBeLessThanOrEqual(buttons.y)
})

test('the page says what the records hold, the three steps and the new-issue link', async ({
  page,
}) => {
  await openReportPage(page)

  const body = page.getByRole('main')
  await expect(body).toContainText(
    'codes, severities, app version, a session id and times; never map content, names or file text',
  )
  await expect(body).toContainText('A development build also adds the error message and stack.')
  await expect(body).toContainText('Records are kept only until you reload or close this tab.')
  await expect(body.getByRole('listitem')).toHaveText([
    'Copy or download the diagnostics below.',
    'Open a new issue on GitHub.',
    'Paste the text into the issue, or attach the downloaded file.',
  ])
  const issue = body.getByRole('link', { name: /opens GitHub in a new tab/ })
  await expect(issue).toHaveAttribute('href', NEW_ISSUE_URL)
  await expect(issue).toHaveAttribute('target', '_blank')
  await expect(issue).toHaveAttribute('rel', 'noopener noreferrer')
})

const CLIPBOARD_FAILURES = [
  ['the clipboard write is refused', refuseWrites],
  ['the browser has no clipboard API', removeClipboard],
]

test.describe('the clipboard is not available', () => {
  for (const [situation, breakClipboard] of CLIPBOARD_FAILURES) {
    test(`says so and records one warning when ${situation}`, async ({
      page,
      capture,
      diagnostics,
    }) => {
      diagnostics.expect(['FILE_NOT_JSON', BLOCKED_CODE])
      await page.addInitScript(breakClipboard)
      await openReportAfterRejectedImport(page)

      await copyButton(page).click()

      await expect(statusText(page)).toHaveText(REFUSED_TEXT)
      await expect(announced(page, REFUSED_TEXT)).toHaveCount(1)
      await expect(countLine(page)).toHaveText('2 diagnostics ready')
      await expect(copyButton(page)).toBeFocused()
      const blocked = blockedRecords(capture.messages)
      expect(blocked).toHaveLength(1)
      expect(blocked[0].type).toBe('warning')
      expect(blocked[0].record.severity).toBe('warning')
    })
  }

  test('two refused presses write two records and announce the failure each time', async ({
    page,
    capture,
    diagnostics,
  }) => {
    diagnostics.expect(['FILE_NOT_JSON', BLOCKED_CODE])
    await page.addInitScript(refuseWrites)
    await openReportAfterRejectedImport(page)
    const readFailureAnnouncementCount = await watchAnnouncements(page, REFUSED_TEXT)

    await copyButton(page).click()
    await expect(countLine(page)).toHaveText('2 diagnostics ready')
    await copyButton(page).click()

    await expect(countLine(page)).toHaveText('3 diagnostics ready')
    await expect(statusText(page)).toHaveText(REFUSED_TEXT)
    await expect.poll(() => blockedRecords(capture.messages).length).toBe(2)
    await expect.poll(readFailureAnnouncementCount).toBe(2)
  })

  test('Download saves the console records, the refused copy last', async ({
    page,
    capture,
    diagnostics,
  }) => {
    diagnostics.expect(['FILE_NOT_JSON', BLOCKED_CODE])
    await page.addInitScript(refuseWrites)
    await openReportAfterRejectedImport(page)
    await copyButton(page).click()
    await expect(countLine(page)).toHaveText('2 diagnostics ready')

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      downloadButton(page).click(),
    ])

    const lines = await aieLines(page, capture.messages)
    const { session } = parseRecord(lines[0])
    expect(download.suggestedFilename()).toBe(`aie-diagnostics-${session}.jsonl`)
    expect(readFileSync(await download.path(), 'utf8')).toBe(toJsonl(lines))
    expect(parseRecord(lines.at(-1)).code).toBe(BLOCKED_CODE)
    await expect(statusText(page)).toHaveText('Download started: 2 diagnostics')
    await expect(announced(page, 'Download started: 2 diagnostics')).toHaveCount(1)
    await expect(downloadButton(page)).toBeFocused()
  })
})

test('a reload starts with no records', async ({ page, diagnostics }) => {
  diagnostics.expect(['FILE_NOT_JSON'])
  await openReportAfterRejectedImport(page)

  await page.reload()

  await expect(countLine(page)).toHaveText(EMPTY_TEXT)
  await expect(copyButton(page)).toBeDisabled()
})

const expectShellChecks = async (page, outsideRequests) => {
  expect(await scan(page)).toEqual([])
  await expectEveryLinkAndButtonInPageOrder(page)
  await expectNoHorizontalScroll(page)
  expect(outsideRequests).toEqual([])
}

test.describe('the page meets the shell checks at 320 px', () => {
  test.use({ viewport: NARROW_VIEWPORT })

  const STATES = [
    ['with no records', openReportPage, []],
    ['after a rejected import', openReportAfterRejectedImport, ['FILE_NOT_JSON']],
  ]

  for (const [state, openState, codes] of STATES) {
    test(state, async ({ page, baseURL, diagnostics }) => {
      diagnostics.expect(codes)
      const outsideRequests = await recordOutsideRequests(page, baseURL)
      await openState(page)
      await expectShellChecks(page, outsideRequests)
    })
  }
})

test.describe('the page is reachable', () => {
  const REPORT_HASH = `#/help/${REPORT_SLUG}`
  const TROUBLESHOOTING_TITLE = 'When something goes wrong'

  test('from the Help menu on a project page', async ({ page }) => {
    await openStarterProject(page)

    await page
      .getByRole('navigation', { name: 'Help' })
      .getByRole('link', { name: REPORT_TITLE, exact: true })
      .click()

    await expectHash(page, REPORT_HASH)
    await expect(page.getByRole('heading', { level: 1, name: REPORT_TITLE })).toBeFocused()
  })

  test('from "When something goes wrong"', async ({ page }) => {
    await openHelp(page, HELP_SLUG.TROUBLESHOOTING)
    await expect(page.getByRole('heading', { level: 1, name: TROUBLESHOOTING_TITLE })).toBeVisible()

    await page.getByRole('main').getByRole('link', { name: REPORT_TITLE, exact: true }).click()

    await expectHash(page, REPORT_HASH)
    await expect(page.getByRole('heading', { level: 1, name: REPORT_TITLE })).toBeFocused()
  })
})
