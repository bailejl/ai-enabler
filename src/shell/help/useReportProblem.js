import { useState } from 'react'
import { describeCopy, describeReady } from '../../flow/diagnostics/copyDiagnostics.js'
import { toJsonl } from '../../flow/diagnostics/jsonl.js'

const NDJSON_MIME_TYPE = 'application/x-ndjson'
const CLIPBOARD_BLOCKED_CODE = 'APP_CLIPBOARD_BLOCKED'
const COPIED = 'copied'

/**
 * The press handlers behind the Report a problem page, apart from React so they run without a
 * renderer. `onUpdate(status)` is called when the page must re-read `records()`: `status` is a new
 * `{ text }` object for the latest press's outcome and `undefined` for a press that was overtaken.
 * @param {{
 *   records: () => string[], session: string,
 *   writeText: (text: string) => Promise<'copied' | 'failed'>,
 *   download: (fileName: string, text: string, mimeType: string) => void,
 *   report: (problem: { code: string }) => void,
 *   onUpdate: (status?: { text: string }) => void,
 * }} deps
 */
export const createReportActions = ({
  records,
  session,
  writeText,
  download,
  report,
  onUpdate,
}) => {
  // Counts presses, so a slow answer to an earlier press never replaces a later press's outcome.
  let latestPress = 0

  const copy = async () => {
    latestPress += 1
    const press = latestPress
    const lines = records()
    const outcome = await writeText(toJsonl(lines))
    // The block is a fact about this press even when a later press has taken over the status.
    if (outcome !== COPIED) report({ code: CLIPBOARD_BLOCKED_CODE })
    onUpdate(press === latestPress ? { text: describeCopy(outcome, lines.length) } : undefined)
  }

  const save = () => {
    download(`aie-diagnostics-${session}.jsonl`, toJsonl(records()), NDJSON_MIME_TYPE)
  }

  return { copy, download: save }
}

/**
 * State for the Report a problem page. `records()` is read on every render and after every press,
 * so the count and `isEmpty` stay current. `status` is `null` before a copy, then a new
 * `{ text }` object for each press's outcome, so a page can announce a repeated text again.
 * The deps are read once, on the first render: pass stable functions.
 */
export const useReportProblem = (deps) => {
  const [view, setView] = useState({ status: null })
  const [actions] = useState(() =>
    createReportActions({
      ...deps,
      // A new view object each time re-renders the page even when the status is unchanged.
      onUpdate: (status) => setView((previous) => ({ status: status ?? previous.status })),
    }),
  )
  const count = deps.records().length
  return {
    count,
    ready: describeReady(count),
    isEmpty: count === 0,
    copy: actions.copy,
    download: actions.download,
    status: view.status,
  }
}
