import { parseChangelog } from './changelog.js'

const NO_CHANGES = 'No changes yet.'

function Item({ parts }) {
  return (
    <li>
      {parts.map((part, at) =>
        part.code === undefined ? part.text : <code key={at}>{part.code}</code>,
      )}
    </li>
  )
}

// A release's sections with items; a release with none says so.
function Release({ release }) {
  const sections = release.sections.filter(({ items }) => items.length > 0)
  return (
    <section className="whats-new__release">
      <h2>{release.version}</h2>
      {release.date && <p className="whats-new__date">Released {release.date}</p>}
      {sections.length === 0 && <p>{NO_CHANGES}</p>}
      {sections.map((section) => (
        <section key={section.heading}>
          <h3>{section.heading}</h3>
          <ul>
            {section.items.map((parts, at) => (
              <Item key={at} parts={parts} />
            ))}
          </ul>
        </section>
      ))}
    </section>
  )
}

/**
 * The What's new help page: each changelog release in file order, with its sections and items.
 * @param {{ changelog: string }} props The text of CHANGELOG.md.
 */
export default function WhatsNewPage({ changelog }) {
  return parseChangelog(changelog).map((release) => (
    <Release key={release.version} release={release} />
  ))
}
