import { useState } from 'react'
import { COPIED, FAILED } from '../../flow/copyOutcome.js'
import {
  describeCopy,
  describeDownload,
  describeReady,
} from '../../flow/diagnostics/copyDiagnostics.js'
import { toJsonl } from '../../flow/diagnostics/jsonl.js'

const NDJSON_MIME_TYPE = 'application/x-ndjson'
const CLIPBOARD_BLOCKED_CODE = 'APP_CLIPBOARD_BLOCKED'
/**
 * The press handlers behind the Report a problem page, apart from React so they run without a
 * renderer. `copy()` answers with a new `{ text }` status for the latest press's outcome, and
 * `undefined` for a press that a later press overtook. `download()` answers with its status. `records()` gives the kept records, each
 * as the line the sink wrote.
 * @param {{
 *   records: () => string[], session: string,
 *   copyText: (text: string) => Promise<'copied' | 'failed'>,
 *   downloadFile: (fileName: string, text: string, mimeType: string) => void,
 *   report: (problem: { code: string }) => void,
 *   onCopied?: () => void,
 * }} deps `onCopied` is called once for each press whose write worked, even one a later press
 *   overtook. A refused copy and a download never call it.
 */
export const createReportActions = ({
  records,
  session,
  copyText,
  downloadFile,
  report,
  onCopied,
}) => {
  // Counts presses, so a slow answer to an earlier press never replaces a later press's outcome.
  let latestPress = 0

  const copy = async () => {
    latestPress += 1
    const press = latestPress
    const lines = records()
    // The write starts at once, inside the press: browsers that need a user gesture to write to
    // the clipboard would refuse a write deferred behind an earlier one. A rejection counts as a
    // failed copy. Accepted trade-off (user decision, 2026-12-12): two quick successful presses may
    // settle out of order, so the clipboard can hold the earlier press's shorter text while the
    // status shows the later count. Queuing or rewriting would leave the gesture, so do not add one.
    // A write that never settles holds back only its own press: browsers settle writeText by
    // resolving or rejecting, and later presses do not wait on it, so no timeout is added.
    const outcome = await copyText(toJsonl(lines)).catch(() => FAILED)
    const isCopied = outcome === COPIED
    if (isCopied) onCopied?.()
    // The block is a fact about this press even when a later press has taken over the status.
    if (!isCopied) report({ code: CLIPBOARD_BLOCKED_CODE })
    return press === latestPress ? { text: describeCopy(outcome, lines.length) } : undefined
  }

  // A download is a press too: it takes over the status from any copy still waiting.
  const download = () => {
    latestPress += 1
    const lines = records()
    downloadFile(`aie-diagnostics-${session}.jsonl`, toJsonl(lines), NDJSON_MIME_TYPE)
    return { text: describeDownload(lines.length) }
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
  const download = () => {
    const status = actions.download()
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
    download,
    status: view.status,
  }
}
