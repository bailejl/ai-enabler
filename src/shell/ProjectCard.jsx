import { useId } from 'react'
import { otherProjectType } from '../flow/projectType.js'
import CardMenu from './CardMenu.jsx'

/** The card action that copies a project as `type`. */
export const duplicateAsLabel = (type) => `Duplicate as ${type}`

/**
 * One saved project on the homepage: its name as the link that opens it, its type as text after
 * the name (read as "<name>, <Type>", and the link's description), its modified date and its "More actions" menu. The list
 * reads only the index, so every card offers every action; one that needs a stored file that
 * cannot be opened is refused with its problems.
 * `data-focus` marks the link and the menu button so the homepage can move focus to them.
 */
export default function ProjectCard({
  item,
  onRename,
  onDuplicate,
  onDuplicateAs,
  onReplaceFromFile,
  onExport,
  onDelete,
}) {
  const { id, name } = item
  const otherType = otherProjectType(item.type)
  const typeId = useId()
  const actions = [
    { label: 'Rename', onSelect: () => onRename(id, name) },
    { label: 'Duplicate', onSelect: () => onDuplicate(id, name) },
    { label: duplicateAsLabel(otherType), onSelect: () => onDuplicateAs(id, name, otherType) },
    { label: 'Replace from file', onSelect: () => onReplaceFromFile(id, name, item.type) },
    { label: 'Export', onSelect: () => onExport(id) },
    { label: 'Delete', onSelect: () => onDelete(id, name) },
  ]
  return (
    <li className="project-card">
      <div className="project-card__title">
        <a
          className="project-card__name"
          href={item.href}
          aria-label={`Open ${name}`}
          aria-describedby={typeId}
          data-focus={`card:${id}`}
        >
          {name}
        </a>
        <span id={typeId} className="project-card__type">
          <span className="visually-hidden">, </span>
          {item.typeLabel}
        </span>
      </div>
      <span className="project-card__modified">
        Modified <time dateTime={item.modifiedAt}>{item.modifiedText}</time>
      </span>
      <CardMenu name={name} focusKey={`menu:${id}`} actions={actions} />
    </li>
  )
}
