// Pure parser from a repair guide's text to blocks a page can render as elements. Anything that is
// not a numbered step or a backticked span stays text, so the renderer never needs HTML.
import { BACKTICKED_SPAN, NUMBERED_LINE, SECTION_HEADINGS } from './guideChecks.js'

const HEADING_PREFIX = '## '

const isHeading = (line) => /^#{1,6} /.test(line)

// A line split on backticked spans: with one capture group, odd entries are the spans' content.
const inlineParts = (line) =>
  line
    .split(BACKTICKED_SPAN)
    .map((piece, index) => (index % 2 === 1 ? { code: piece } : { text: piece }))
    .filter((part) => part.code !== undefined || part.text !== '')

// Consecutive lines of one kind (numbered step or not) become one run.
const runsOf = (lines) =>
  lines.reduce((runs, line) => {
    const isStep = NUMBERED_LINE.test(line)
    const last = runs.at(-1)
    return last?.isStep === isStep
      ? [...runs.slice(0, -1), { isStep, lines: [...last.lines, line] }]
      : [...runs, { isStep, lines: [line] }]
  }, [])

const blockOf = ({ isStep, lines }) =>
  isStep
    ? { type: 'list', items: lines.map((line) => inlineParts(line.replace(NUMBERED_LINE, ''))) }
    : { type: 'paragraph', parts: inlineParts(lines.join(' ')) }

// Lines between blank lines form a group; each group splits into runs of steps and plain lines.
const blocksOf = (lines) =>
  lines
    .reduce(
      (groups, line) =>
        line.trim() === ''
          ? [...groups, []]
          : [...groups.slice(0, -1), [...groups.at(-1), line.trim()]],
      [[]],
    )
    .filter((group) => group.length > 0)
    .flatMap((group) => runsOf(group).map(blockOf))

// The lines under a heading, up to the next heading of any level.
const bodyUnder = (lines, heading) => {
  const start = lines.indexOf(heading)
  if (start === -1) return []
  const rest = lines.slice(start + 1)
  const end = rest.findIndex(isHeading)
  return end === -1 ? rest : rest.slice(0, end)
}

/**
 * A guide's text as `[{ heading, blocks }]`, one entry per section in `SECTION_HEADINGS` order.
 * Line 1 (the title) is dropped. A block is `{ type: 'paragraph', parts }` or
 * `{ type: 'list', items: [parts] }` (the ordered list of consecutive numbered steps, numbers
 * stripped); a part is `{ text }` or `{ code }` (a backticked span).
 */
export const parseGuide = (text) => {
  const lines = text.split(/\r?\n/).slice(1)
  return SECTION_HEADINGS.map((heading) => ({
    heading: heading.slice(HEADING_PREFIX.length),
    blocks: blocksOf(bodyUnder(lines, heading)),
  }))
}
