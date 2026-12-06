import { useState } from 'react'
import { COPIED } from '../../flow/copyOutcome.js'
import { describeCopy, describeReady } from '../../flow/diagnostics/copyDiagnostics.js'
import { toJsonl } from '../../flow/diagnostics/jsonl.js'

const NDJSON_MIME_TYPE = 'application/x-ndjson'
const CLIPBOARD_BLOCKED_CODE = 'APP_CLIPBOARD_BLOCKED'

/**
 * The press handlers behind the Report a problem page, apart from React so they run without a
 * renderer. `copy()` answers with a new `{ text }` status for the latest press's outcome, and
 * `undefined` for a press that a later press overtook.
 * @param {{
 *   records: () => string[], session: string,
 *   writeText: (text: string) => Promise<'copied' | 'failed'>,
 *   download: (fileName: string, text: string, mimeType: string) => void,
 *   report: (problem: { code: string }) => void,
 * }} deps
 */
export const createReportActions = ({ records, session, writeText, download, report }) => {
  // Counts presses, so a slow answer to an earlier press never replaces a later press's outcome.
  let latestPress = 0

  const copy = async () => {
    latestPress += 1
    const press = latestPress
    const lines = records()
    const outcome = await writeText(toJsonl(lines))
    // The block is a fact about this press even when a later press has taken over the status.
    if (outcome !== COPIED) report({ code: CLIPBOARD_BLOCKED_CODE })
    return press === latestPress ? { text: describeCopy(outcome, lines.length) } : undefined
  }

  const save = () => {
    download(`aie-diagnostics-${session}.jsonl`, toJsonl(records()), NDJSON_MIME_TYPE)
  }

  return { copy, download: save }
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
 * The deps are read once, on the first render: pass stable functions.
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
