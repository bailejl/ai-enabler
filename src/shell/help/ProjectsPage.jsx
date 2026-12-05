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
          <li>With one project open in two tabs, the last change wins.</li>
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
          <dd>Saves a copy of the project named "&lt;name&gt; (copy)".</dd>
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
    </>
  )
}
