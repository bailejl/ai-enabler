import { MAX_RECORDS_PER_WINDOW } from '../../flow/diagnostics/rateLimit.js'
import { MAX_LISTED_PROBLEMS } from '../../flow/problemsView.js'
import { APP_RENDER_FAILED } from '../crashCodes.js'
import { NOT_SAVED_NOTICE } from '../../flow/storeStatus.js'
import HelpLink from './HelpLink.jsx'
import { HELP_SLUG } from './pages.js'

/** The troubleshooting help page: the crash screen, the console records and the problems panel. */
export default function TroubleshootingPage() {
  return (
    <>
      <section>
        <h2>The app stops with an error</h2>
        <p>
          If the app fails while drawing a page, it shows a screen headed Something went wrong. The
          screen explains what happened, shows an error code (<code>{APP_RENDER_FAILED}</code>) and
          has a Reload button.
        </p>
        <ul>
          <li>Select Reload to start the app again.</li>
          <li>
            Anything the app had not saved is lost. Projects already saved in this browser are still
            in your list.
          </li>
          <li>If it keeps happening, report the error code.</li>
        </ul>
      </section>
      <section>
        <h2>Records in the browser console</h2>
        <p>
          For each problem, the app writes one line of JSON to the browser console, the place in
          your browser's developer tools where pages log messages. An AI tool or a person helping
          you can read these records.
        </p>
        <ul>
          <li>
            A record holds a code, a severity, the app version, a session id, the platform, the
            build and the time.
          </li>
          <li>
            In the published app, a record carries no map or project content: no project names, step
            names or numbers. A development build also adds the error message and stack.
          </li>
          <li>
            The app writes at most {MAX_RECORDS_PER_WINDOW} records of one code a minute. A later
            record says how many it left out.
          </li>
        </ul>
      </section>
      <section>
        <h2>The problems panel</h2>
        <p>
          When something can't be done, the app shows a panel with a heading that counts the
          problems. Problems are listed with what to do about each: every item gives the message,
          then a Fix line. The panel lists up to {MAX_LISTED_PROBLEMS} problems and counts the rest
          as "and &lt;n&gt; more".
        </p>
        <dl>
          <dt>Import rejected</dt>
          <dd>
            The file you chose can't be used, so nothing changed. See{' '}
            <HelpLink slug={HELP_SLUG.IMPORT_EXPORT}>Import and export</HelpLink>. Select Dismiss to
            close the list.
          </dd>
          <dt>Edit rejected</dt>
          <dd>The app refused a change to the map and left the map as it was. Select Dismiss.</dd>
          <dt>Not saved</dt>
          <dd>
            In an open project, the app couldn't save your last change. The panel stays until a save
            works, and the app keeps your change in memory meanwhile. Export to keep a copy. On the
            homepage, it lists the project actions that failed; the list clears after the next
            action that works, and nothing is kept in memory.
          </dd>
          <dt>Project not found, or Can't open &lt;name&gt;</dt>
          <dd>
            The link names a project this browser doesn't hold, or a saved project that can't be
            opened. The page lists the problems and links to the homepage. See{' '}
            <HelpLink slug={HELP_SLUG.LINKS}>Links</HelpLink>.
          </dd>
        </dl>
      </section>
      <section>
        <h2>Not saved in this browser</h2>
        <p>
          The app shows "{NOT_SAVED_NOTICE}" when your browser keeps no projects, or when the last
          save of the open project failed. Your work then exists only in this tab, so closing or
          reloading it asks first. Export the project to keep it.
        </p>
      </section>
      <section>
        <h2>Reporting a problem</h2>
        <p>
          To report a problem, copy or download the diagnostics from{' '}
          <HelpLink slug={HELP_SLUG.REPORT_A_PROBLEM}>Report a problem</HelpLink>.
        </p>
      </section>
    </>
  )
}
