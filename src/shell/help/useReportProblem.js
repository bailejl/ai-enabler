import { useState } from 'react'
import { COPIED } from '../../flow/copyOutcome.js'
import { describeCopy, describeReady } from '../../flow/diagnostics/copyDiagnostics.js'
import { toJsonl } from '../../flow/diagnostics/jsonl.js'

const NDJSON_MIME_TYPE = 'application/x-ndjson'
const CLIPBOARD_BLOCKED_CODE = 'APP_CLIPBOARD_BLOCKED'
// A press waits at most this long for the earlier press's write, so a write that never settles
// (a permission prompt left open) cannot block later copies.
export const PREVIOUS_WRITE_WAIT_MS = 2_000

const atMost = (promise, ms) =>
  Promise.race([promise, new Promise((resolve) => setTimeout(resolve, ms))])
// Settles when the write does, never rejecting, so one failed write cannot stop later ones.
const settled = (promise) =>
  promise.then(
    () => undefined,
    () => undefined,
  )

/**
 * The press handlers behind the Report a problem page, apart from React so they run without a
 * renderer. `copy()` answers with a new `{ text }` status for the latest press's outcome, and
 * `undefined` for a press that a later press overtook. `records()` gives the kept records, each
 * as the line the sink wrote.
 * @param {{
 *   records: () => string[], session: string,
 *   copyText: (text: string) => Promise<'copied' | 'failed'>,
 *   downloadFile: (fileName: string, text: string, mimeType: string) => void,
 *   report: (problem: { code: string }) => void,
 * }} deps `copyText` never rejects: it answers with the copy outcome.
 */
export const createReportActions = ({ records, session, copyText, downloadFile, report }) => {
  // Counts presses, so a slow answer to an earlier press never replaces a later press's outcome.
  let latestPress = 0
  // The last clipboard write. Each press's write waits for it, up to PREVIOUS_WRITE_WAIT_MS, so
  // writes land in press order and the clipboard ends with the latest press's text.
  let lastWrite = Promise.resolve()

  const copy = async () => {
    latestPress += 1
    const press = latestPress
    const lines = records()
    const write = atMost(lastWrite, PREVIOUS_WRITE_WAIT_MS).then(() => copyText(toJsonl(lines)))
    lastWrite = settled(write)
    const outcome = await write
    // The block is a fact about this press even when a later press has taken over the status.
    if (outcome !== COPIED) report({ code: CLIPBOARD_BLOCKED_CODE })
    return press === latestPress ? { text: describeCopy(outcome, lines.length) } : undefined
  }

  const download = () => {
    downloadFile(`aie-diagnostics-${session}.jsonl`, toJsonl(records()), NDJSON_MIME_TYPE)
  }

  return { copy, download }
}

/**
 * The view after a press: the new status, or the previous one when the press was overtaken. Always
 * a new object, so the page re-reads `records()` even when the status is unchanged.
 * @param {{ status: { text: string } | null }} previous
 * @param {{ text: string } | undefined} status
 */
export const nextView = (previous, status) => ({ status: status ?? previous.status })

/**
 * State for the Report a problem page. `records()` is read on every render and after every press,
 * so the count and `isEmpty` stay current. `status` is `null` before a copy, then a new
 * `{ text }` object for each press's outcome. `copy()` answers with that status, or `undefined`
 * when a later press overtook it, so the page can announce it.
 * The deps object is captured on the first render, so pass stable functions; `records()` is then
 * called on every render.
 */
export const useReportProblem = (deps) => {
  const [view, setView] = useState({ status: null })
  const [actions] = useState(() => createReportActions(deps))
  const copy = async () => {
    const status = await actions.copy()
    setView((previous) => nextView(previous, status))
    return status
  }
  // The count refreshes on render and on each press only: a record that arrives while the page is
  // open shows after the next press or visit.
  const count = deps.records().length
  return {
    count,
    readyText: describeReady(count),
    isEmpty: count === 0,
    copy,
    download: actions.download,
    status: view.status,
  }
}
