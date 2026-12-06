import { NO_VALUE_TEXT } from '../../flow/duration.js'
import HelpLink from './HelpLink.jsx'
import { HELP_SLUG } from './pages.js'

/** The map help page: what a step card shows and how to move around the canvas. */
export default function MapPage() {
  return (
    <>
      <section>
        <h2>Steps</h2>
        <p>
          The map shows each step of your value stream as a card. A card shows the step's name and
          its PT (process time), LT (lead time) and %C&amp;A (percent complete and accurate). A
          value that isn't set shows {NO_VALUE_TEXT}. A step with items waiting shows a Q badge, and
          a step with a batch size shows a B badge.
        </p>
        <p>
          To add steps or change their numbers, import a project file that has them (see{' '}
          <HelpLink slug={HELP_SLUG.IMPORT_EXPORT}>Import and export</HelpLink>). A map with no
          steps shows a hint to import a file.
        </p>
      </section>
      <section>
        <h2>Move around the map</h2>
        <ul>
          <li>Drag a step to move it. The app saves its new position.</li>
          <li>Drag the background to pan.</li>
          <li>Scroll to zoom, or use the controls to zoom in, zoom out or fit the map in view.</li>
          <li>
            The minimap shows the whole map in miniature, with the part you are looking at marked.
          </li>
        </ul>
      </section>
      <section>
        <h2>Related pages</h2>
        <p>
          To join steps and remove them, see{' '}
          <HelpLink slug={HELP_SLUG.CONNECTIONS}>Connect and delete</HelpLink>. To read the numbers
          above the map, see <HelpLink slug={HELP_SLUG.METRICS}>Metrics</HelpLink>.
        </p>
      </section>
    </>
  )
}
