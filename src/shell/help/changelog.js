// Reads CHANGELOG.md (Keep a Changelog) into versions for the What's new page. Pure: the page
// passes the file's text, so this never touches the file system.

const VERSION_LINE = /^## \[([^\]]+)\](?:\s+-\s+(.*?))?\s*$/
const SECTION_LINE = /^### +(.*?)\s*$/
const ITEM_LINE = /^- +(.*?)\s*$/
const INDENTED_LINE = /^\s+(?:[-*+]\s+)?(\S.*?)\s*$/
const CODE_SPAN = /`([^`]+)`/
const LINK = /\[([^\]]*)\]\([^)]*\)/g
const BOLD = /\*\*(.+?)\*\*/g

// One line becomes one kind: a version heading, a section heading, an item's first line, an
// indented line that continues the item above it (a nested bullet included), or nothing.
const classify = (line) => {
  const version = VERSION_LINE.exec(line)
  if (version) return { kind: 'version', version: version[1], date: version[2] ?? '' }
  const section = SECTION_LINE.exec(line)
  if (section) return { kind: 'section', heading: section[1] }
  const item = ITEM_LINE.exec(line)
  if (item) return { kind: 'item', text: item[1] }
  const continuation = INDENTED_LINE.exec(line)
  if (continuation) return { kind: 'continuation', text: continuation[1] }
  return { kind: 'other' }
}

const plainText = (text) => text.replace(LINK, '$1').replace(BOLD, '$1')

// An item's text as parts: `{ text }` for plain words and `{ code }` for a backtick span. Links
// and bold keep their words and lose their marks.
const toParts = (text) =>
  text
    .split(CODE_SPAN)
    // Splitting on a capture group puts the code spans at the odd positions.
    .map((piece, at) => (at % 2 === 1 ? { code: piece } : { text: plainText(piece) }))
    .filter((part) => part.code !== undefined || part.text !== '')

/**
 * @param {string} text The changelog's text.
 * @returns {{ version: string, date: string, sections: { heading: string,
 *   items: ({ text?: string, code?: string }[])[] }[] }[]} Versions in file order; each item is
 *   a list of parts.
 */
export const parseChangelog = (text) => {
  // Items stay raw while reading, so a continuation line can join the item above it.
  const versions = []
  text.split(/\r?\n/).forEach((line) => {
    const entry = classify(line)
    const version = versions.at(-1)
    const section = version?.sections.at(-1)
    if (entry.kind === 'version') {
      versions.push({ version: entry.version, date: entry.date, sections: [] })
    } else if (entry.kind === 'section' && version) {
      version.sections.push({ heading: entry.heading, items: [] })
    } else if (entry.kind === 'item' && section) {
      section.items.push(entry.text)
    } else if (entry.kind === 'continuation' && section?.items.length > 0) {
      section.items.push(`${section.items.pop()} ${entry.text}`)
    }
  })
  return versions.map((version) => ({
    ...version,
    sections: version.sections.map((section) => ({
      heading: section.heading,
      items: section.items.map(toParts),
    })),
  }))
}
