import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import designSystem from '../../design/tokens.json' with { type: 'json' }
import { contrastRatio } from './contrast.js'
import { themeStyle } from './tokens.js'

// The design system in design/ is the source of truth for colour, font, radius and shadow. These
// tests keep it honest: every theme has every colour, the pairs the components rely on stay
// readable, and no colour, font family, radius or shadow is hard-coded in the app outside the token
// module, apart from the PENDING values listed below.

const THEMES = designSystem.color.themes.map(({ id }) => id)
const HEX_COLOR = /^#[0-9a-f]{6}$/i
const TEXT_MINIMUM = 4.5
const NON_TEXT_MINIMUM = 3

const colorsFor = (theme) =>
  Object.fromEntries(
    designSystem.color.tokens.map(({ name, value }) => [
      name,
      typeof value === 'string' ? value : (value[theme] ?? value[THEMES[0]]),
    ]),
  )

// Foreground, background, minimum. Text pairs need 4.5:1; borders, icons and focus rings 3:1.
const designPairs = [
  ['ink', 'surface', TEXT_MINIMUM],
  ['ink', 'surface-subtle', TEXT_MINIMUM],
  ['ink', 'surface-raised', TEXT_MINIMUM],
  ['ink-muted', 'surface', TEXT_MINIMUM],
  ['ink-muted', 'surface-subtle', TEXT_MINIMUM],
  ['ink-muted', 'surface-raised', TEXT_MINIMUM],
  ['ink-muted', 'step-automated', TEXT_MINIMUM],
  ['on-brand', 'brand', TEXT_MINIMUM],
  ['brand', 'surface', TEXT_MINIMUM],
  ['brand', 'brand-tint', TEXT_MINIMUM],
  ['ink', 'brand-tint', TEXT_MINIMUM],
  ['on-brand-deep', 'brand-deep', TEXT_MINIMUM],
  ['accent-text', 'ai-tint', TEXT_MINIMUM],
  ['accent-text', 'surface', TEXT_MINIMUM],
  ['ink', 'ai-tint', TEXT_MINIMUM],
  ['brand-deep', 'accent', TEXT_MINIMUM],
  ['danger', 'danger-tint', TEXT_MINIMUM],
  ['warning', 'warning-tint', TEXT_MINIMUM],
  ['success', 'success-tint', TEXT_MINIMUM],
  ['danger', 'surface', TEXT_MINIMUM],
  ['warning', 'surface', TEXT_MINIMUM],
  ['success', 'surface', TEXT_MINIMUM],
  ['ink', 'danger-tint', TEXT_MINIMUM],
  ['ink', 'warning-tint', TEXT_MINIMUM],
  ['ink', 'step-automated', TEXT_MINIMUM],
  ['border-strong', 'surface', NON_TEXT_MINIMUM],
  ['border-strong', 'surface-subtle', NON_TEXT_MINIMUM],
  ['accent-text', 'surface-subtle', NON_TEXT_MINIMUM],
  ['danger', 'surface-subtle', NON_TEXT_MINIMUM],
  ['warning', 'surface-subtle', NON_TEXT_MINIMUM],
  ['brand', 'surface-subtle', NON_TEXT_MINIMUM],
  ['focus', 'surface', NON_TEXT_MINIMUM],
  ['focus', 'surface-subtle', NON_TEXT_MINIMUM],
]

describe('design system colours', () => {
  it.each(THEMES)('every colour has a #rrggbb value in the %s theme', (theme) => {
    const invalid = Object.entries(colorsFor(theme)).filter(([, value]) => !HEX_COLOR.test(value))
    expect(invalid).toEqual([])
  })

  it('names every colour in the contrast table', () => {
    const names = new Set(designSystem.color.tokens.map(({ name }) => name))
    const missing = designPairs.flatMap(([a, b]) => [a, b]).filter((name) => !names.has(name))
    expect(missing).toEqual([])
  })
})

describe.each(THEMES)('design system contrast, %s', (theme) => {
  const colors = colorsFor(theme)
  it.each(designPairs)('%s on %s is at least %d:1', (foreground, background, minimum) => {
    expect(contrastRatio(colors[foreground], colors[background])).toBeGreaterThanOrEqual(minimum)
  })
})

const SRC = fileURLToPath(new URL('..', import.meta.url))
const SCANNED = /\.(css|js|jsx)$/
const ALLOWED = new Set(['shell/tokens.js'])
const HEX_LITERAL = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi

const isScanned = (name) => SCANNED.test(name) && !/\.test\.jsx?$/.test(name)

// The file-system edge. Each test calls readSources() once and passes the [file, text] pairs to
// the pure checks below, which never touch the disk themselves.
const listSourceFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? listSourceFiles(join(dir, entry.name))
      : isScanned(entry.name)
        ? [join(dir, entry.name)]
        : [],
  )

const readSources = () =>
  listSourceFiles(SRC)
    .map((file) => [relative(SRC, file), readFileSync(file, 'utf8')])
    .filter(([file]) => !ALLOWED.has(file))

describe('no hard-coded colours', () => {
  it('keeps hex colours out of src/, except the token module', () => {
    const offenders = readSources()
      .map(([file, text]) => [file, text.match(HEX_LITERAL)])
      .filter(([, found]) => found)
    expect(offenders).toEqual([])
  })
})

// Font family, corner radius and shadow come from the design system too, as var(--font-*),
// var(--radius-*) and var(--shadow-*), which themeStyle() defines. A declaration is hard-coded when
// its value names a font, gives a non-zero radius as a length, spells out a shadow, or uses a
// variable outside the design system's own; a var() with a fallback is hard-coded too, since the
// fallback is a literal. Block comments, `//` comments in JS and `!important` are ignored.
// Percentages, zero, `none` and CSS-wide keywords are not design values and pass. In JS only
// literal values are read: a value held in an identifier is not checked.
const CSS_DECLARATION =
  /(?<![\w-])(font-family|font|border(?:-[a-z]+)*-radius|box-shadow)\s*:\s*([^;{}]+)/g
const JS_DECLARATION =
  /(?<![\w-])['"]?(fontFamily|font-family|font|border[A-Za-z]*Radius|border(?:-[a-z]+)*-radius|boxShadow|box-shadow)['"]?\s*:\s*('[^']*'|"[^"]*"|`[^`]*`|\d[\d.]*)/g
const BLOCK_COMMENT = /\/\*[\s\S]*?\*\//g
const LINE_COMMENT = /(^|\s)\/\/.*$/gm
const IMPORTANT = /\s*!important$/
const CSS_WIDE_KEYWORD = /^(inherit|initial|unset|revert|revert-layer)$/
const FONT_TOKEN = /^var\(--font-[\w-]+\)$/
const SHADOW_TOKEN = /^var\(--shadow-[\w-]+\)$/
const FONT_SHORTHAND_TOKEN = /^(?:[^,]*\s)?var\(--font-[\w-]+\)$/
const NON_RADIUS_VARIABLE = /var\((?!--radius-)/
const LENGTH = /^(\d*\.?\d+)(px|rem|em|pt|pc|cm|mm|in|vw|vh|vmin|vmax|ch|ex)$/
const UNITLESS_NUMBER = /^\d*\.?\d+$/
const DESIGN_VARIABLE = /var\((--(?:font|radius|shadow)-[\w-]+)/g

const PROPERTY = {
  'font-family': 'font-family',
  fontFamily: 'font-family',
  font: 'font',
  'box-shadow': 'box-shadow',
  boxShadow: 'box-shadow',
}
const RADIUS_NAME = /^border(?:-[a-z]+)*-radius$|^border[A-Za-z]*Radius$/

const canonicalProperty = (name) => {
  if (PROPERTY[name]) return PROPERTY[name]
  if (RADIUS_NAME.test(name)) return 'border-radius'
  throw new Error(`No hard-coded check for ${name}`)
}

const hasNonZeroLength = (value) =>
  (UNITLESS_NUMBER.test(value) && Number(value) > 0) ||
  value.split(/[\s,()/]+/).some((part) => LENGTH.test(part) && Number(part.match(LENGTH)[1]) > 0)

const isHardCoded = {
  'font-family': (value) => !CSS_WIDE_KEYWORD.test(value) && !FONT_TOKEN.test(value),
  font: (value) => !CSS_WIDE_KEYWORD.test(value) && !FONT_SHORTHAND_TOKEN.test(value),
  'border-radius': (value) => hasNonZeroLength(value) || NON_RADIUS_VARIABLE.test(value),
  'box-shadow': (value) =>
    value !== 'none' && !CSS_WIDE_KEYWORD.test(value) && !SHADOW_TOKEN.test(value),
}

const cleanValue = (value) =>
  value
    .trim()
    .replace(/^(['"`])(.*)\1$/, '$2')
    .trim()
    .replace(IMPORTANT, '')

const withoutComments = (file, text) => {
  const withoutBlocks = text.replace(BLOCK_COMMENT, '')
  return file.endsWith('.css') ? withoutBlocks : withoutBlocks.replace(LINE_COMMENT, '$1')
}

/** Hard-coded font, radius and shadow declarations in one file's text, as "property: value". */
const hardCodedDeclarations = (file, text) =>
  [
    ...withoutComments(file, text).matchAll(
      file.endsWith('.css') ? CSS_DECLARATION : JS_DECLARATION,
    ),
  ]
    .map(([, name, value]) => [canonicalProperty(name), cleanValue(value)])
    .filter(([property, value]) => isHardCoded[property](value))
    .map(([property, value]) => `${property}: ${value}`)

const formatOffender = (file, declaration) => `${file} · ${declaration}`

// Values with no token yet. Each is a visible change, so it waits for the row that restyles it
// (E3b, row 14: MetricTile and NodeCard). Remove an entry when its declaration goes.
const PENDING = [
  formatOffender('index.css', 'border-radius: 0.375rem'), // .metric
  formatOffender('index.css', 'border-radius: 0.375rem'), // .step-card
]

/** Removes one occurrence of each item in `removals` from `list` (a multiset difference). */
const subtractOnce = (list, removals) =>
  removals.reduce((rest, item) => {
    const index = rest.indexOf(item)
    return index === -1 ? rest : [...rest.slice(0, index), ...rest.slice(index + 1)]
  }, list)

const hardCodedIn = (sources) =>
  sources.flatMap(([file, text]) =>
    hardCodedDeclarations(file, text).map((declaration) => formatOffender(file, declaration)),
  )

const undefinedDesignVariablesIn = (sources, defined) =>
  sources.flatMap(([file, text]) =>
    [...withoutComments(file, text).matchAll(DESIGN_VARIABLE)]
      .map(([, name]) => name)
      .filter((name) => !defined.has(name))
      .map((name) => formatOffender(file, name)),
  )

describe('hard-coded font, radius and shadow detection', () => {
  it.each([
    ['a.css', 'font-family: system-ui, sans-serif;', 'font-family: system-ui, sans-serif'],
    ['a.css', "font-family: 'Inter';", 'font-family: Inter'],
    [
      'a.css',
      'font-family: var(--font-sans, system-ui);',
      'font-family: var(--font-sans, system-ui)',
    ],
    ['a.css', 'font: 600 1rem/1.5 serif;', 'font: 600 1rem/1.5 serif'],
    ['a.css', 'font: 12px Arial;', 'font: 12px Arial'],
    ['a.css', 'font: 1rem var(--font-sans), Arial;', 'font: 1rem var(--font-sans), Arial'],
    ['a.css', 'font: 1rem Arial, var(--font-sans);', 'font: 1rem Arial, var(--font-sans)'],
    ['a.css', 'font-family: var(--my-font);', 'font-family: var(--my-font)'],
    ['a.css', 'border-radius: var(--card-radius);', 'border-radius: var(--card-radius)'],
    ['a.css', 'box-shadow: var(--card-shadow);', 'box-shadow: var(--card-shadow)'],
    ['a.css', 'border-radius: 6px;', 'border-radius: 6px'],
    ['a.css', 'border-top-left-radius: 0.5rem;', 'border-radius: 0.5rem'],
    ['a.css', 'border-radius: 4px 0;', 'border-radius: 4px 0'],
    [
      'a.css',
      'border-radius: calc(var(--radius-md) + 2px);',
      'border-radius: calc(var(--radius-md) + 2px)',
    ],
    [
      'a.css',
      'box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);',
      'box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1)',
    ],
    ['a.jsx', "fontFamily: 'system-ui, sans-serif',", 'font-family: system-ui, sans-serif'],
    ['a.jsx', 'borderRadius: 4,', 'border-radius: 4'],
    ['a.jsx', 'borderRadius: 0.5,', 'border-radius: 0.5'],
    ['a.jsx', "borderRadius: '0.5rem',", 'border-radius: 0.5rem'],
    ['a.js', "boxShadow: '0 0 0 2px blue',", 'box-shadow: 0 0 0 2px blue'],
    ['a.js', "'border-radius': '4px',", 'border-radius: 4px'],
    ['a.js', '"fontFamily": "Arial",', 'font-family: Arial'],
    ['a.js', "const url = 'https://x.test'; const s = { borderRadius: 4 }", 'border-radius: 4'],
    ['a.css', '.a { color: red } // not a CSS comment; border-radius: 4px;', 'border-radius: 4px'],
  ])('flags %s: %s', (file, text, expected) => {
    expect(hardCodedDeclarations(file, text)).toEqual([expected])
  })

  it.each([
    ['a.css', 'font-family: var(--font-sans);'],
    ['a.css', 'font-family: var(--font-sans) !important;'],
    ['a.css', 'font-family: inherit;'],
    ['a.css', 'font: inherit;'],
    ['a.css', 'font: 600 0.75rem/1 var(--font-sans);'],
    ['a.css', 'font-size: 0.75rem;'],
    ['a.css', 'font-weight: 600;'],
    ['a.css', 'border-radius: var(--radius-md);'],
    ['a.css', 'border-radius: 0 0 var(--radius-md) var(--radius-md);'],
    ['a.css', 'border-radius: 100%;'],
    ['a.css', 'border-radius: 0;'],
    ['a.css', 'border-radius: 0px;'],
    ['a.css', '/* border-radius: 4px; */'],
    ['a.css', 'box-shadow: none;'],
    ['a.css', 'box-shadow: none !important;'],
    ['a.css', 'box-shadow: var(--shadow-sm);'],
    ['a.css', '--card-radius: 4px;'],
    ['a.jsx', "font: 'inherit',"],
    ['a.jsx', "fontFamily: 'var(--font-sans)',"],
    ['a.jsx', 'borderRadius: 0,'],
    ['a.jsx', "borderRadius: 'var(--radius-sm)',"],
    ['a.jsx', 'fontSize: 12,'],
    ['a.jsx', '// was borderRadius: 4'],
    ['a.jsx', "const s = { padding: 0 } // fontFamily: 'Arial'"],
  ])('passes %s: %s', (file, text) => {
    expect(hardCodedDeclarations(file, text)).toEqual([])
  })
})

describe('undefined design variable detection', () => {
  const defined = new Set(['--radius-md', '--font-sans'])

  it.each([
    ['a.css', 'border-radius: var(--radius-xl);', ['a.css · --radius-xl']],
    ['a.jsx', "boxShadow: 'var(--shadow-huge)',", ['a.jsx · --shadow-huge']],
    ['a.css', 'border-radius: var(--radius-md);', []],
    ['a.css', 'font-family: var(--font-sans);', []],
    ['a.css', '/* var(--radius-xl) */', []],
    ['a.jsx', '// var(--radius-xl)', []],
    ['a.css', 'color: var(--ink);', []],
  ])('in %s, %s reports %j', (file, text, expected) => {
    expect(undefinedDesignVariablesIn([[file, text]], defined)).toEqual(expected)
  })
})

describe('no hard-coded font, radius or shadow', () => {
  it('takes font family, radius and shadow from tokens in src/, except the token module', () => {
    expect(subtractOnce(hardCodedIn(readSources()), PENDING)).toEqual([])
  })

  it('lists only pending values that are still in src/', () => {
    expect(subtractOnce(PENDING, hardCodedIn(readSources()))).toEqual([])
  })

  it('uses only font, radius and shadow variables that themeStyle() defines', () => {
    const defined = new Set(Object.keys(themeStyle()))
    expect(undefinedDesignVariablesIn(readSources(), defined)).toEqual([])
  })
})
