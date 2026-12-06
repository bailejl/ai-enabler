// What a homepage card shows for a saved project's index entry. The store sorts; this keeps order.
import { projectTypeLabel, typeOf } from './projectType.js'

const dateFormat = (timeZone) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone })

// A time that does not parse shows as stored, so one bad entry cannot blank the page.
const formatTime = (format, iso) => {
  const time = new Date(iso)
  return Number.isNaN(time.getTime()) ? String(iso) : format.format(time)
}

/** The link to a project's page. */
export const projectHref = (id) => `#/projects/${encodeURIComponent(id)}`

/**
 * One card item per index entry, in the given order: `{ id, name, type, typeLabel, modifiedAt,
 * modifiedText, href }`. `type` is the entry's known type and `typeLabel` its "Software" or
 * "Office" label; an entry with no known type reads as Software. `modifiedText` reads like
 * "22 Nov 2026, 10:00" in `timeZone` (the browser's by default), and `modifiedAt` is the ISO time
 * for a `<time datetime>`.
 * @param {{ id: string, name: string, modifiedAt: string, type?: string }[]} entries
 * @param {{ timeZone?: string }} [options] timeZone is injected so tests are deterministic.
 */
export const toCardItems = (entries, { timeZone } = {}) => {
  const format = dateFormat(timeZone)
  return entries.map((entry) => {
    const { id, name, modifiedAt } = entry
    const type = typeOf(entry)
    return {
      id,
      name,
      type,
      typeLabel: projectTypeLabel(type),
      modifiedAt,
      modifiedText: formatTime(format, modifiedAt),
      href: projectHref(id),
    }
  })
}
