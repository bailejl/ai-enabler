import { ROUTE, toHash } from '../routes.js'
import HelpLink from './HelpLink.jsx'
import { skillByName } from './skills.js'

const GROUP_LABEL = 'Works with'
const AI_TOOLS_SLUG = 'ai-tools'
const MAP_SLUG = 'map'

export const WORKS_WITH_VARIANT = Object.freeze({ SECTION: 'section', HEADER: 'header' })

// A help page's section: each skill's name and purpose, and the way to install them.
function Section({ skills }) {
  return (
    <section className="works-with" aria-labelledby="works-with-heading">
      <h2 id="works-with-heading">{GROUP_LABEL}</h2>
      <ul>
        {skills
          .map((name) => skillByName(name))
          .map(({ name, purpose }) => (
            <li key={name}>
              <strong>{name}</strong> {purpose}
            </li>
          ))}
      </ul>
      <p>
        To use {skills.length === 1 ? 'it' : 'them'}, follow the{' '}
        <HelpLink slug={AI_TOOLS_SLUG}>install steps</HelpLink>.
      </p>
    </section>
  )
}

// The project header's group: one link per skill to the map help. `onLinkClick` is the leave
// guard's `guardLink`, as for the header's other links.
function HeaderGroup({ skills, onLinkClick }) {
  const mapHash = toHash({ name: ROUTE.HELP, slug: MAP_SLUG })
  return (
    <div className="works-with works-with--header" role="group" aria-label={GROUP_LABEL}>
      <span className="works-with__label" aria-hidden="true">
        {GROUP_LABEL}
      </span>
      {skills.map((name) => (
        <a
          key={name}
          className="works-with__chip"
          href={mapHash}
          aria-label={`${GROUP_LABEL} ${name}: help`}
          onClick={onLinkClick}
        >
          {name}
        </a>
      ))}
    </div>
  )
}

/**
 * Which skills work with a feature, in one of two shapes.
 * @param {{ skills: readonly string[], variant: string, onLinkClick?: (event: Event) => void }}
 *   props `skills` are skill names from `skills.js`. The `section` variant is for a help page; the
 *   `header` variant is for the project header and takes the leave guard in `onLinkClick`.
 */
export default function WorksWith({ skills, variant, onLinkClick }) {
  return variant === WORKS_WITH_VARIANT.HEADER ? (
    <HeaderGroup skills={skills} onLinkClick={onLinkClick} />
  ) : (
    <Section skills={skills} />
  )
}
