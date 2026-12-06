import { describe, expect, it } from 'vitest'
import { parseGuide } from './guideBlocks.js'
import { GUIDES_FOLDER, readGuides } from './readGuides.js'

const guide = (meaning = 'Text.', repair = 'Text.', ask = 'None.') =>
  [
    '# CODE: Title',
    '',
    '## What it means',
    '',
    meaning,
    '',
    '## Repair with the tools',
    '',
    repair,
    '',
    '## Ask the user first',
    '',
    ask,
  ].join('\n')

const blocksOf = (text, section = 0) => parseGuide(text)[section].blocks

describe('parseGuide', () => {
  it('returns the three sections in order, without the title line or the ## prefix', () => {
    expect(parseGuide(guide()).map(({ heading }) => heading)).toEqual([
      'What it means',
      'Repair with the tools',
      'Ask the user first',
    ])
  })

  it('reads a paragraph as text parts', () => {
    expect(blocksOf(guide('Hello there.'))).toEqual([
      { type: 'paragraph', parts: [{ text: 'Hello there.' }] },
    ])
  })

  it('splits paragraphs at blank lines and joins the lines of one paragraph', () => {
    expect(blocksOf(guide('One\ntwo.\n\nThree.'))).toEqual([
      { type: 'paragraph', parts: [{ text: 'One two.' }] },
      { type: 'paragraph', parts: [{ text: 'Three.' }] },
    ])
  })

  it('reads consecutive numbered steps as one ordered list with the numbers stripped', () => {
    expect(blocksOf(guide('Text.', '1. First.\n2. Second.'), 1)).toEqual([
      { type: 'list', items: [[{ text: 'First.' }], [{ text: 'Second.' }]] },
    ])
  })

  it('reads a multi-digit step number as a step and strips it', () => {
    const steps = Array.from({ length: 10 }, (_, at) => `${at + 1}. Step ${at + 1}.`).join('\n')
    const [block] = blocksOf(guide('Text.', steps), 1)
    expect(block.type).toBe('list')
    expect(block.items).toHaveLength(10)
    expect(block.items[9]).toEqual([{ text: 'Step 10.' }])
  })

  it('does not turn a numbered step into a paragraph that keeps its number', () => {
    const [block] = blocksOf(guide('Text.', '1. Only step.'), 1)
    expect(block.type).toBe('list')
    expect(JSON.stringify(block)).not.toContain('1.')
  })

  it('keeps a paragraph and a list apart when no blank line separates them', () => {
    const types = blocksOf(guide('Text.', 'Do this:\n1. First.\n2. Second.'), 1).map((b) => b.type)
    expect(types).toEqual(['paragraph', 'list'])
  })

  it('reads backticked spans as code parts between text parts', () => {
    expect(blocksOf(guide('Call `open_project` with `name` now.'))).toEqual([
      {
        type: 'paragraph',
        parts: [
          { text: 'Call ' },
          { code: 'open_project' },
          { text: ' with ' },
          { code: 'name' },
          { text: ' now.' },
        ],
      },
    ])
  })

  it('reads code inside a list item', () => {
    expect(blocksOf(guide('Text.', '1. Call `get_step`.'), 1)).toEqual([
      { type: 'list', items: [[{ text: 'Call ' }, { code: 'get_step' }, { text: '.' }]] },
    ])
  })

  it('keeps an unmatched backtick as text', () => {
    expect(blocksOf(guide('A stray ` tick.'))).toEqual([
      { type: 'paragraph', parts: [{ text: 'A stray ` tick.' }] },
    ])
  })

  it('keeps HTML-looking text as a text part, verbatim', () => {
    expect(blocksOf(guide('<img src=x>'))).toEqual([
      { type: 'paragraph', parts: [{ text: '<img src=x>' }] },
    ])
  })

  it('keeps HTML-looking text inside a code span as code, verbatim', () => {
    expect(blocksOf(guide('See `<b>x</b>`.'))[0].parts[1]).toEqual({ code: '<b>x</b>' })
  })

  it('returns empty blocks for a section the text lacks', () => {
    const sections = parseGuide('# CODE: Title\n\n## What it means\n\nText.')
    expect(sections.map(({ blocks }) => blocks.length)).toEqual([1, 0, 0])
  })

  it('returns empty blocks for all three sections when the text is only the title line', () => {
    const sections = parseGuide('# CODE: Title')
    expect(sections.map(({ blocks }) => blocks)).toEqual([[], [], []])
  })

  it('reads a CRLF guide like an LF one', () => {
    const lf = guide('A.', '1. B.')
    expect(parseGuide(lf.replaceAll('\n', '\r\n'))).toEqual(parseGuide(lf))
  })
})

describe('the real guides', () => {
  const GUIDES = readGuides(GUIDES_FOLDER)

  it.each(Object.entries(GUIDES))(
    '%s parses to three sections that each have a block',
    (code, text) => {
      const sections = parseGuide(text)
      expect(sections).toHaveLength(3)
      sections.forEach(({ heading, blocks }) => {
        expect(blocks.length, `${code}: "${heading}" has no block`).toBeGreaterThan(0)
        blocks.forEach((block) => {
          const parts = block.type === 'list' ? block.items.flat() : block.parts
          expect(parts.length, `${code}: "${heading}" has an empty block`).toBeGreaterThan(0)
        })
      })
    },
  )
})
