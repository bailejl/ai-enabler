import { checkReplaceType } from '../../flow/importFlow.js'
import { copyName } from '../../flow/projectLibrary.js'
import {
  DEFAULT_PROJECT_TYPE,
  PROJECT_TYPES,
  otherProjectType,
  projectTypeLabel,
} from '../../flow/projectType.js'
import { duplicateAsLabel } from '../ProjectCard.jsx'
import { FIXED_TYPE_TEXT } from '../ProjectNameDialog.jsx'

const OTHER_DEFAULT_TYPE = otherProjectType(DEFAULT_PROJECT_TYPE)
// Stands for the project's own name in the names Duplicate gives.
const NAME = '<name>'
// The refusal the app shows when a file of the other type is chosen for Replace from file.
const [TYPE_MISMATCH] = checkReplaceType(DEFAULT_PROJECT_TYPE, {
  project: { type: OTHER_DEFAULT_TYPE },
})

/** The Projects help page: the homepage list and what each card action does. */
export default function ProjectsPage() {
  return (
    <>
      <section>
        <h2>How projects are saved</h2>
        <p>
          Your projects are saved automatically in this browser, so there is no Save button. Three
          things follow from that:
        </p>
        <ul>
          <li>Projects save automatically in this browser after every change.</li>
          <li>
            With one project open in two tabs, a tab that falls behind asks you to reload before it
            saves again.
          </li>
          <li>Clearing this site's data deletes its projects. Export to keep a copy.</li>
        </ul>
      </section>
      <section>
        <h2>The projects list</h2>
        <p>
          The homepage lists your projects as cards. Select a project's name to open it. Each card
          shows when the project was last modified. Use Sort by to order the list by Last modified
          or by Name.
        </p>
      </section>
      <section>
        <h2>Add a project</h2>
        <ul>
          <li>Select New project, enter a name, and select Create. The new map is empty.</li>
          <li>Select Import project and choose a file. The app saves the file as a new project.</li>
        </ul>
      </section>
      <section>
        <h2>Change a project</h2>
        <p>Select More actions on a card to open its menu:</p>
        <dl>
          <dt>Rename</dt>
          <dd>Enter a new name and select Save.</dd>
          <dt>Duplicate</dt>
          <dd>Saves a copy of the project named "{copyName(NAME)}".</dd>
          <dt>Replace from file</dt>
          <dd>
            Replaces the project's map with the contents of a file. The app asks you to confirm
            first.
          </dd>
          <dt>Export</dt>
          <dd>Downloads the project as a file you can keep or share.</dd>
          <dt>Delete</dt>
          <dd>Asks you to confirm, then removes the project. You can't undo this.</dd>
        </dl>
      </section>
      <section>
        <h2>Project types</h2>
        <p>
          Every project is {PROJECT_TYPES.map(projectTypeLabel).join(' or ')}. Choose the Project
          type when you select New project: {projectTypeLabel(DEFAULT_PROJECT_TYPE)} is selected to
          start with, and {projectTypeLabel(OTHER_DEFAULT_TYPE)} is the other choice. The dialog
          says "{FIXED_TYPE_TEXT}" A project's type can't change later.
        </p>
        <p>
          Each card shows its project's type after the name, and the project header shows it beside
          the project name. Import project keeps the type the file was saved with.
        </p>
        <p>To get the other type, select More actions on a card:</p>
        <dl>
          {PROJECT_TYPES.map((type) => (
            <div key={type}>
              <dt>{duplicateAsLabel(type)}</dt>
              <dd>
                On a {projectTypeLabel(otherProjectType(type))} project's card. Saves a copy of the
                project as {projectTypeLabel(type)}, named "{copyName(NAME, type)}". The original
                doesn't change.
              </dd>
            </div>
          ))}
        </dl>
        <p>
          Replace from file refuses a file of the other type and changes nothing. The app says: "
          {TYPE_MISMATCH.message}"
        </p>
      </section>
    </>
  )
}
