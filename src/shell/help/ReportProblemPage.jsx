import { COPY_LABEL, DOWNLOAD_LABEL } from '../../flow/diagnostics/copyDiagnostics.js'
import { EVENTS } from '../usage.js'
import { countEvent } from '../usageSender.js'
import { diagnosticRecords, diagnosticSession, report } from '../diagnostics.js'
import { downloadTextFile } from '../download.js'
import { copyToClipboard } from './copyOutcome.js'
import { useReportProblem } from './useReportProblem.js'

export const NEW_ISSUE_URL = 'https://github.com/bailejl/ai-enabler/issues/new'

// The hook reads its deps once, so they are module constants. The clipboard is read at press time.
const REPORT_DEPS = Object.freeze({
  records: diagnosticRecords,
  session: diagnosticSession,
  copyText: (text) => copyToClipboard(navigator.clipboard, text),
  downloadFile: downloadTextFile,
  report,
  onCopied: () => countEvent(EVENTS.DIAGNOSTICS_COPIED),
})

/**
 * The Report a problem help page: what the records hold, the steps, and the Copy and Download
 * buttons. A press's outcome shows as text beside the buttons and goes to the view's announcer.
 * @param {{ announce: (text: string) => void }} props
 */
export default function ReportProblemPage({ announce }) {
  const { readyText, isEmpty, copy, download, status } = useReportProblem(REPORT_DEPS)
  // `copy` answers with the new status, or nothing when a later press took over.
  const press = async () => {
    const latest = await copy()
    if (latest) announce(latest.text)
  }
  const save = () => announce(download().text)
  return (
    <>
      <section>
        <h2>What is in the records</h2>
        <p>
          In the published app, records hold codes, severities, app version, a session id and times;
          never map content, names or file text. A development build also adds the error message and
          stack.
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
        <p className="report__count">{readyText}</p>
        <div className="report__actions">
          <button type="button" className="button" disabled={isEmpty} onClick={press}>
            {COPY_LABEL}
          </button>
          <button type="button" className="button" disabled={isEmpty} onClick={save}>
            {DOWNLOAD_LABEL}
          </button>
        </div>
        <p className="report__status">{status?.text}</p>
        <p>
          <a href={NEW_ISSUE_URL} target="_blank" rel="noopener noreferrer">
            Open a new issue on GitHub (opens GitHub in a new tab)
          </a>
        </p>
      </section>
    </>
  )
}
