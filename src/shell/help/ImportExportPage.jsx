import { AI_NOTICE, EDITED_NOTICE, IMPORT_CANCELLED } from '../../flow/importFlow.js'
import { MAX_LISTED_PROBLEMS } from '../../flow/problemsView.js'

const EXAMPLE_TOOL = 'aie-guide'
const EXAMPLE_DATE = '2026-01-31'

/** The Import and export help page: the file, the question before a replace, and the notices. */
export default function ImportExportPage() {
  return (
    <>
      <section>
        <h2>Export a project</h2>
        <p>
          Select Export in the header, or Export in a project card's More actions menu, to download
          the project as a file. The file is named after the project and ends in{' '}
          <code>.ai-enabler.json</code>. Keep it as a backup, share it, or give it to an AI tool.
        </p>
      </section>
      <section>
        <h2>The file in brief</h2>
        <p>The file is JSON text. It holds:</p>
        <ul>
          <li>
            <code>schemaVersion</code> and <code>exportedAt</code>: the file format version and when
            the file was exported.
          </li>
          <li>
            <code>project</code>: the project's id and name.
          </li>
          <li>
            <code>nodes</code>: the steps. Each has an id, a position on the map, and its data: a
            label, PT, LT, %C&amp;A, queue and batch size.
          </li>
          <li>
            <code>edges</code>: the connections. Each has an id, a source step and a target step.
          </li>
          <li>
            <code>contentHash</code>: a fingerprint of everything else in the file. The app uses it
            to tell whether the file was changed after it was exported.
          </li>
        </ul>
      </section>
      <section>
        <h2>Import into the open project</h2>
        <p>
          Select Import in the header and choose a file. The app asks before replacing a map, so
          choosing a file never changes the project by itself.
        </p>
        <ul>
          <li>
            The question reads "Replace &lt;current project&gt; with &lt;file's project&gt;?" and
            names both projects. When both have the same name, it reads "Replace &lt;name&gt; with
            the imported version of &lt;name&gt;?".
          </li>
          <li>Select Replace map to replace the open project's steps and connections.</li>
          <li>
            Select Cancel, press <kbd>Esc</kbd> or click outside the question to change nothing. The
            app says "{IMPORT_CANCELLED}".
          </li>
        </ul>
        <p>
          After a replace, the project keeps its id and takes the file's name. The page then shows
          "Imported &lt;name&gt;, &lt;n&gt; steps" until your next import.
        </p>
        <p>
          On the homepage, Import project saves a file as a new project without a question, and
          Replace from file on a card asks the same question about that card's project.
        </p>
      </section>
      <section>
        <h2>Notices about a file</h2>
        <p>
          The question and the outcome line carry a notice when the file's history is unclear. A
          notice doesn't stop the import; it asks you to look at the file first.
        </p>
        <dl>
          <dt>{EDITED_NOTICE}</dt>
          <dd>
            The file has no contentHash, or its contentHash no longer matches its contents. Someone
            or something edited it after export, by hand or with another program.
          </dd>
          <dt>{AI_NOTICE(EXAMPLE_TOOL, EXAMPLE_DATE)}</dt>
          <dd>
            The notice above is an example. An AI tool marked the file as its change, and nothing
            has changed it since. The notice names the tool and the date (UTC). If a file is both
            marked and edited, only the first notice shows.
          </dd>
        </dl>
      </section>
      <section>
        <h2>A file the app rejects</h2>
        <p>
          If the file can't be read, isn't valid JSON, or doesn't describe a project, nothing
          changes. The app lists the problems under "Import rejected", each with a Fix line. It
          lists up to {MAX_LISTED_PROBLEMS} and counts the rest as "and &lt;n&gt; more". Fix the
          file, then import it again. Select Dismiss to close the list.
        </p>
      </section>
    </>
  )
}
