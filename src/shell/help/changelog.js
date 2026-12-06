// Reads CHANGELOG.md (Keep a Changelog) into releases for the What's new page. Pure: the page
// passes the file's text, so this never touches the file system.

const VERSION_LINE = /^## \[([^\]]+)\](?:\s+-\s+(.*?))?\s*$/
const SECTION_LINE = /^### +(.*?)\s*$/
const ITEM_LINE = /^- +(.*?)\s*$/
const CONTINUATION_LINE = /^\s+(?:[-*+]\s+)?(\S.*?)\s*$/
const CODE_SPAN = /`([^`]+)`/
// Stands in for a code span while marks are stripped. A changelog never holds this character.
const CODE_MARK = '\u0000'
const CODE_SLOT = new RegExp(`${CODE_MARK}(\\d+)${CODE_MARK}`)
const LINK = /\[([^\]]*)\]\([^)]*\)/g
const BOLD = /\*\*(.+?)\*\*/g

// One line becomes one kind: a version heading, a section heading, an item's first line, an
// indented line that continues the item above it (a nested bullet included), or nothing.
const classify = (line) => {
  const versionMatch = VERSION_LINE.exec(line)
  if (versionMatch)
    return { kind: 'version', version: versionMatch[1], date: versionMatch[2] ?? '' }
  const sectionMatch = SECTION_LINE.exec(line)
  if (sectionMatch) return { kind: 'section', heading: sectionMatch[1] }
  const itemMatch = ITEM_LINE.exec(line)
  if (itemMatch) return { kind: 'item', text: itemMatch[1] }
  const continuationMatch = CONTINUATION_LINE.exec(line)
  if (continuationMatch) return { kind: 'continuation', text: continuationMatch[1] }
  return { kind: 'other' }
}

const stripMarks = (text) => text.replace(LINK, '$1').replace(BOLD, '$1')

// An item's text as parts: `{ text }` for plain words and `{ code }` for a backtick span. Links
// and bold keep their words and lose their marks, also around a code span. Each code span is set
// aside behind a numbered slot first, so its own text keeps any brackets or asterisks.
const toParts = (text) => {
  // Splitting on a capture group puts the code spans at the odd positions.
  const pieces = text.split(CODE_SPAN)
  const codes = pieces.filter((piece, at) => at % 2 === 1)
  const slotted = pieces
    .map((piece, at) => (at % 2 === 1 ? `${CODE_MARK}${(at - 1) / 2}${CODE_MARK}` : piece))
    .join('')
  return (
    stripMarks(slotted)
      .split(CODE_SLOT)
      // Splitting on a capture group puts the slot numbers at the odd positions.
      .map((piece, at) => (at % 2 === 1 ? { code: codes[Number(piece)] } : { text: piece }))
      .filter((part) => part.code !== undefined || part.text !== '')
  )
}

const replaceLast = (list, change) =>
  list.map((member, at) => (at === list.length - 1 ? change(member) : member))

// The sections after one more line. Items stay raw here, so a continuation can join the item above.
const addToSections = (sections, entry) => {
  if (entry.kind === 'section') return [...sections, { heading: entry.heading, items: [] }]
  if (sections.length === 0) return sections
  if (entry.kind === 'item') {
    return replaceLast(sections, (section) => ({
      ...section,
      items: [...section.items, entry.text],
    }))
  }
  if (entry.kind === 'continuation') {
    return replaceLast(sections, (section) =>
      section.items.length === 0
        ? section
        : {
            ...section,
            items: replaceLast(section.items, (item) => `${item} ${entry.text}`),
          },
    )
  }
  return sections
}

// Lines before the first release, and item lines before the first section, are dropped. A
// release's `version` is its heading's label, such as `Unreleased` or `0.1.0`.
const addLine = (releases, line) => {
  const entry = classify(line)
  if (entry.kind === 'version') {
    return [...releases, { version: entry.version, date: entry.date, sections: [] }]
  }
  if (releases.length === 0) return releases
  return replaceLast(releases, (release) => ({
    ...release,
    sections: addToSections(release.sections, entry),
  }))
}

/**
 * @param {string} text The changelog's text.
 * @returns {{ version: string, date: string, sections: { heading: string,
 *   items: ({ text?: string, code?: string }[])[] }[] }[]} Releases in file order; each item is
 *   a list of parts.
 */
export const parseChangelog = (text) =>
  text
    .split(/\r?\n/)
    .reduce(addLine, [])
    .map((release) => ({
      ...release,
      sections: release.sections.map((section) => ({
        heading: section.heading,
        items: section.items.map(toParts),
      })),
    }))
