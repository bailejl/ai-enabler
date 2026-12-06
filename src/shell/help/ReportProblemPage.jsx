import { useEffect } from 'react'
import { COPY_LABEL, DOWNLOAD_LABEL, EMPTY_HINT } from '../../flow/diagnostics/copyDiagnostics.js'
import { diagnosticRecords, diagnosticSession, report } from '../diagnostics.js'
import { downloadTextFile } from '../download.js'
import { copyToClipboard } from './copyOutcome.js'
import { useReportProblem } from './useReportProblem.js'

export const NEW_ISSUE_URL = 'https://github.com/bailejl/ai-enabler/issues/new'

// The hook reads its deps once, so they are module constants. The clipboard is read at press time.
const REPORT_DEPS = Object.freeze({
  records: diagnosticRecords,
  session: diagnosticSession,
  writeText: (text) => copyToClipboard(navigator.clipboard, text),
  download: downloadTextFile,
  report,
})

/**
 * The Report a problem help page: what the records hold, the steps, and the Copy and Download
 * buttons. A press's outcome shows as text beside the buttons and goes to the view's announcer.
 * @param {{ announce: (text: string) => void }} props
 */
export default function ReportProblemPage({ announce }) {
  const { ready, isEmpty, copy, download, status } = useReportProblem(REPORT_DEPS)
  // `status` is a new object for each press, so a repeated outcome is announced again. `announce`
  // flushes a state update synchronously, which React forbids inside an effect: a microtask runs it
  // once the effect has returned.
  useEffect(() => {
    if (status) queueMicrotask(() => announce(status.text))
  }, [status, announce])
  return (
    <>
      <section>
        <h2>What is in the records</h2>
        <p>
          Records hold codes, severities, app version, a session id and times; never map content,
          names or file text.
        </p>
        <p>Records are kept only until you reload or close this tab.</p>
      </section>
      <section>
        <h2>How to report a problem</h2>
        <ol>
          <li>Copy or download the diagnostics below.</li>
          <li>Open a new issue on GitHub.</li>
          <li>Paste the text into the issue, or attach the downloaded file.</li>
        </ol>
      </section>
      <section>
        <h2>Your diagnostics</h2>
        <p className="report__count">{isEmpty ? `${ready} ${EMPTY_HINT}` : ready}</p>
        <div className="report__actions">
          <button type="button" className="button" disabled={isEmpty} onClick={copy}>
            {COPY_LABEL}
          </button>
          <button type="button" className="button" disabled={isEmpty} onClick={download}>
            {DOWNLOAD_LABEL}
          </button>
        </div>
        <p className="report__status">{status?.text}</p>
        <p>
          <a href={NEW_ISSUE_URL} target="_blank" rel="noopener">
            Open a new issue on GitHub (opens GitHub in a new tab)
          </a>
        </p>
      </section>
    </>
  )
}
