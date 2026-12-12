import CopyCommand from './CopyCommand.jsx'
import HelpLink from './HelpLink.jsx'
import { HELP_SLUG } from './pages.js'

// Registers the Chrome DevTools MCP server with Claude Code, so an AI agent can read the console.
const DEVTOOLS_COMMAND = 'claude mcp add chrome-devtools -- npx chrome-devtools-mcp@latest'

/**
 * The DevTools access help page: how an AI agent reads the app's console records through the
 * Chrome DevTools MCP server, and the read-only `window.aie` in development builds.
 * @param {{ announce: (text: string) => void }} props `announce` speaks a copy outcome.
 */
export default function DevToolsPage({ announce }) {
  return (
    <>
      <section>
        <h2>Let an AI agent read the records</h2>
        <p>
          The app writes a record to the browser console for each problem. The Chrome DevTools MCP
          server lets an AI agent read the console of a tab you have open. Run this command in
          Claude Code:
        </p>
        <CopyCommand
          command={DEVTOOLS_COMMAND}
          label="Copy Chrome DevTools command"
          announce={announce}
        />
        <ul>
          <li>You need Chrome.</li>
          <li>The app's tab must stay open while the agent reads it.</li>
          <li>Records are cleared when the tab reloads.</li>
          <li>
            The published app writes these records too. They hold codes, severities, the app
            version, a session id and times, never map content.
          </li>
        </ul>
      </section>
      <section>
        <h2>Steps for the agent</h2>
        <ol>
          <li>Open the app in Chrome and reproduce the problem.</li>
          <li>List the console messages of the app's tab.</li>
          <li>
            Keep the messages whose text contains <code>"source":"aie"</code>. Each one is a record.
          </li>
          <li>
            Read the code in each record. To see what a code means and what to do, open{' '}
            <HelpLink slug={HELP_SLUG.PROBLEMS}>Problems</HelpLink>, or call{' '}
            <code>get_repair_guide</code> with the code.
          </li>
        </ol>
      </section>
      <section>
        <h2>Development builds</h2>
        <p>
          A development build also has <code>window.aie</code>, which an agent can read with a
          script. <code>window.aie.version</code> is the app version, and{' '}
          <code>window.aie.diagnostics()</code> returns the same text as Copy diagnostics. The
          published app has no <code>window.aie</code>.
        </p>
      </section>
      <section>
        <h2>Related</h2>
        <p>
          To install the aie plugin and its skills, see{' '}
          <HelpLink slug={HELP_SLUG.AI_TOOLS}>AI tools and skills</HelpLink>.
        </p>
      </section>
    </>
  )
}
