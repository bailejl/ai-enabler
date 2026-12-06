import { describe, expect, test } from 'vitest'
import changelogText from '../../../CHANGELOG.md?raw'
import { parseChangelog } from './changelog.js'

const plainParts = (text) => [{ text }]
const joinParts = (parts) => parts.map(({ text, code }) => text ?? code).join('')

describe('parseChangelog', () => {
  test('reads the real CHANGELOG.md: Unreleased first, then 0.1.0 with its date and Added items', () => {
    const releases = parseChangelog(changelogText)
    expect(releases[0].version).toBe('Unreleased')
    expect(releases[0].date).toBe('')
    const released = releases.find(({ version }) => version === '0.1.0')
    expect(released.date).toBe('2026-11-22')
    expect(released.sections.map(({ heading }) => heading)).toEqual(['Added'])
    expect(released.sections[0].items.map(joinParts)).toEqual([
      'GitHub Pages deploy of the app.',
      'AI contract with the MCP server, so an AI client can read and edit a map through typed tools.',
      'Coded console diagnostics: one single-line JSON record per problem, with an error boundary and global handlers that code every crash.',
    ])
  })

  test.each([
    ['empty text', ''],
    ['text with no release heading', '# Changelog\n\nSome words.\n\n### Added\n\n- An item.\n'],
  ])('%s has no releases', (_name, text) => {
    expect(parseChangelog(text)).toEqual([])
  })

  test('an Unreleased release with no entries has no sections', () => {
    expect(parseChangelog('## [Unreleased]\n\n## [0.1.0] - 2026-11-22\n')).toEqual([
      { version: 'Unreleased', date: '', sections: [] },
      { version: '0.1.0', date: '2026-11-22', sections: [] },
    ])
  })

  test('an Unreleased release with entries lists them under its sections', () => {
    const text = '## [Unreleased]\n\n### Added\n\n- One.\n- Two.\n\n### Fixed\n\n- Three.\n'
    expect(parseChangelog(text)).toEqual([
      {
        version: 'Unreleased',
        date: '',
        sections: [
          { heading: 'Added', items: [plainParts('One.'), plainParts('Two.')] },
          { heading: 'Fixed', items: [plainParts('Three.')] },
        ],
      },
    ])
  })

  test('an empty section keeps its heading with no items', () => {
    const text = '## [Unreleased]\n\n### Added\n\n### Changed\n\n- A change.\n'
    expect(parseChangelog(text)[0].sections).toEqual([
      { heading: 'Added', items: [] },
      { heading: 'Changed', items: [plainParts('A change.')] },
    ])
  })

  test('an indented continuation line joins its item with a space', () => {
    const text = '## [0.1.0] - 2026-11-22\n\n### Added\n\n- First line\n  second line.\n- Next.\n'
    expect(parseChangelog(text)[0].sections[0].items).toEqual([
      plainParts('First line second line.'),
      plainParts('Next.'),
    ])
  })

  test('a nested bullet joins its parent item', () => {
    const text = '## [0.1.0] - 2026-11-22\n\n### Added\n\n- Parent\n  - child.\n- Next.\n'
    expect(parseChangelog(text)[0].sections[0].items).toEqual([
      plainParts('Parent child.'),
      plainParts('Next.'),
    ])
  })

  test('a link and bold text keep their words', () => {
    const text =
      '## [0.1.0]\n\n### Added\n\n- See [the guide](https://example.com/g) for **bold** news.\n'
    expect(parseChangelog(text)[0].sections[0].items).toEqual([
      plainParts('See the guide for bold news.'),
    ])
  })

  test('a link or bold text around a backtick span keeps the span as code', () => {
    const text = '## [0.1.0]\n\n### Added\n\n- See [`x`](https://example.com) and **`y`**.\n'
    expect(parseChangelog(text)[0].sections[0].items).toEqual([
      [{ text: 'See ' }, { code: 'x' }, { text: ' and ' }, { code: 'y' }, { text: '.' }],
    ])
  })

  test('link and bold marks inside a code span stay as written', () => {
    const text = '## [0.1.0]\n\n### Added\n\n- Run `see [a](b) and **c**` as is.\n'
    expect(parseChangelog(text)[0].sections[0].items).toEqual([
      [{ text: 'Run ' }, { code: 'see [a](b) and **c**' }, { text: ' as is.' }],
    ])
  })

  test('an item that starts and ends with a code span has no empty text parts', () => {
    const text = '## [0.1.0]\n\n### Added\n\n- `a` leads and ends with `b`\n'
    expect(parseChangelog(text)[0].sections[0].items).toEqual([
      [{ code: 'a' }, { text: ' leads and ends with ' }, { code: 'b' }],
    ])
  })

  test('an indented line before any item is ignored', () => {
    const text =
      '## [0.1.0]\n  after the release heading\n\n### Added\n  after the section\n- Real.\n'
    expect(parseChangelog(text)[0].sections).toEqual([
      { heading: 'Added', items: [plainParts('Real.')] },
    ])
  })

  test('a heading with no date has an empty date', () => {
    expect(parseChangelog('## [0.2.0]\n')[0]).toEqual({ version: '0.2.0', date: '', sections: [] })
  })

  test('a backtick span is a code part', () => {
    const text = '## [Unreleased]\n\n### Added\n\n- The `rename_project` command and `x`.\n'
    expect(parseChangelog(text)[0].sections[0].items).toEqual([
      [
        { text: 'The ' },
        { code: 'rename_project' },
        { text: ' command and ' },
        { code: 'x' },
        { text: '.' },
      ],
    ])
  })

  test('lines before a section, blank lines and link definitions are ignored', () => {
    const text =
      '## [Unreleased]\n\n- Orphan item.\n\nA paragraph.\n\n### Added\n\n- Kept.\n\n[Unreleased]: https://example.com\n'
    expect(parseChangelog(text)[0].sections).toEqual([
      { heading: 'Added', items: [plainParts('Kept.')] },
    ])
  })

  test('Windows line endings read the same', () => {
    const text = '## [Unreleased]\r\n\r\n### Added\r\n\r\n- One\r\n  and two.\r\n'
    expect(parseChangelog(text)[0].sections[0].items).toEqual([plainParts('One and two.')])
  })
})
