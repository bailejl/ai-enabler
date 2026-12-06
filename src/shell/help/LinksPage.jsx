import HelpLink from './HelpLink.jsx'
import { HELP_SLUG } from './pages.js'

/** The Links help page: the address of each page, and what a link can and can't do. */
export default function LinksPage() {
  return (
    <>
      <section>
        <h2>The address of each page</h2>
        <p>Every page has its own address, after the # in the address bar:</p>
        <dl>
          <dt>
            <code>#/</code>
          </dt>
          <dd>The homepage with your list of projects.</dd>
          <dt>
            <code>#/projects/&lt;id&gt;</code>
          </dt>
          <dd>One project's map, where &lt;id&gt; is the project's id.</dd>
          <dt>
            <code>#/help/&lt;page&gt;</code>
          </dt>
          <dd>
            One help page, such as <code>#/help/links</code> for this one. <code>#/help</code> is
            the list of all help pages.
          </dd>
        </dl>
        <p>
          Copy an address from the address bar to bookmark a page or paste it into a message. Back
          and Forward move between the pages you have opened.
        </p>
      </section>
      <section>
        <h2>Links survive a refresh</h2>
        <p>
          The address holds the whole location, so links survive a refresh. Reload the page, or open
          a bookmark, and you return to the same page. A project is saved in this browser, so its
          map comes back as you left it.
        </p>
      </section>
      <section>
        <h2>A project link opens only in the browser that holds it</h2>
        <p>
          A project link carries the project's id, not its contents. It opens only in the browser
          that holds the project. In another browser, another profile or on another device, the app
          shows "Project not found" and a link to the homepage.
        </p>
        <p>
          To share a project, export it and send the file. The other person imports the file; see{' '}
          <HelpLink slug={HELP_SLUG.IMPORT_EXPORT}>Import and export</HelpLink>.
        </p>
      </section>
      <section>
        <h2>An address the app doesn't know</h2>
        <p>
          An address that matches no page opens the homepage. A help address that names no help page
          opens the list of help pages.
        </p>
      </section>
    </>
  )
}
