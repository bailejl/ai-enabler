import { LOCAL_SERVER_COMMAND, MARKETPLACE_COMMAND, PLUGIN_INSTALL_COMMAND } from './commands.js'
import CopyCommand from './CopyCommand.jsx'
import HelpLink from './HelpLink.jsx'
import { SKILLS } from './skills.js'

// Step 1.1's record in plans/help-frame.md: D2 (repair guides) is merged. Set it false and the
// repair-guide line goes; e2e/help.js holds the same fact for the tests.
const HAS_REPAIR_GUIDES = true

/**
 * The AI tools and skills help page: installing the `aie` plugin, the local server, where project
 * files live, the files that brief an AI tool, and each skill's purpose and example prompt.
 * @param {{ announce: (text: string) => void }} props `announce` speaks a copy outcome.
 */
export default function AiToolsPage({ announce }) {
  return (
    <>
      <section>
        <h2>Install the aie plugin</h2>
        <p>
          The aie plugin for Claude Code gives an AI assistant an MCP server and the skills below
          for building and reviewing value stream maps. Run these two commands in Claude Code, one
          after the other:
        </p>
        <ol>
          <li>
            Add the marketplace:
            <CopyCommand
              command={MARKETPLACE_COMMAND}
              label="Copy marketplace command"
              announce={announce}
            />
          </li>
          <li>
            Install the plugin:
            <CopyCommand
              command={PLUGIN_INSTALL_COMMAND}
              label="Copy plugin install command"
              announce={announce}
            />
          </li>
        </ol>
      </section>
      <section>
        <h2>Run the server from a checkout</h2>
        <p>
          To use the MCP server without the plugin, register it from a checkout of the AI Enabler
          repository:
        </p>
        <CopyCommand
          command={LOCAL_SERVER_COMMAND}
          label="Copy local server command"
          announce={announce}
        />
      </section>
      <section>
        <h2>Where the files are</h2>
        <p>
          The server reads and writes project files in the <code>./projects/</code> folder, inside
          the folder it starts in. To see one of those files on the map, import it; see{' '}
          <HelpLink slug="import-export">Import and export</HelpLink>.
        </p>
        <dl>
          <dt>
            <code>llms.txt</code>
          </dt>
          <dd>
            A file served with the app that tells an AI tool the file format, the tools and the
            rules.
          </dd>
          <dt>
            <code>AGENTS.md</code>
          </dt>
          <dd>The entry point for AI agents working in the AI Enabler repository.</dd>
        </dl>
      </section>
      <section>
        <h2>Skills</h2>
        <p>The plugin includes these skills. Ask your assistant in plain words.</p>
        {SKILLS.map(({ name, purpose, examplePrompt }) => (
          <div key={name}>
            <h3>{name}</h3>
            <p>{purpose}</p>
            <p>
              Example prompt: <q>{examplePrompt}</q>
            </p>
          </div>
        ))}
      </section>
      {HAS_REPAIR_GUIDES && (
        <section>
          <h2>Repair guides</h2>
          <p>
            When a tool reports a problem, an AI tool can call <code>get_repair_guide</code> to look
            up the repair guide for any problem code.
          </p>
        </section>
      )}
    </>
  )
}
