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

// A version's sections with items; a version with none says so.
function Version({ release }) {
  const sections = release.sections.filter(({ items }) => items.length > 0)
  return (
    <section className="whats-new__version">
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
 * The What's new help page: each changelog version in file order, with its sections and items.
 * @param {{ changelog: string }} props The text of CHANGELOG.md.
 */
export default function WhatsNewPage({ changelog }) {
  return parseChangelog(changelog).map((release) => (
    <Version key={release.version} release={release} />
  ))
}
