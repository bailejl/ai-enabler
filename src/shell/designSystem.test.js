import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import designSystem from '../../design/tokens.json' with { type: 'json' }
import { contrastRatio } from './contrast.js'

// The design system in design/ is the source of truth for colour. These tests keep it honest:
// every theme has every colour, the pairs the components rely on stay readable, and no colour is
// hard-coded in the app outside the token module.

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

const sourceFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? sourceFiles(join(dir, entry.name))
      : SCANNED.test(entry.name) && !/\.test\.jsx?$/.test(entry.name)
        ? [join(dir, entry.name)]
        : [],
  )

const scannedSources = () =>
  sourceFiles(SRC)
    .map((file) => [relative(SRC, file), readFileSync(file, 'utf8')])
    .filter(([file]) => !ALLOWED.has(file))

describe('no hard-coded colours', () => {
  it('keeps hex colours out of src/, except the token module', () => {
    const offenders = scannedSources()
      .map(([file, text]) => [file, text.match(HEX_LITERAL)])
      .filter(([, found]) => found)
    expect(offenders).toEqual([])
  })
})

// Font family, corner radius and shadow come from the design system too, as var(--font-sans),
// var(--radius-*) and var(--shadow-*). A declaration is hard-coded when its value names a font,
// gives a radius as a length, or spells out a shadow. Percentages, 0, `none` and CSS-wide keywords
// are not design values and pass.
const CSS_DECLARATION =
  /(?<![\w-])(font-family|font|border(?:-[a-z]+)*-radius|box-shadow)\s*:\s*([^;{}]+)/g
const JS_DECLARATION =
  /(?<![\w-])(fontFamily|font|border[A-Za-z]*Radius|boxShadow)\s*:\s*('[^']*'|"[^"]*"|`[^`]*`|\d[\d.]*)/g
const KEYWORD = /^(inherit|initial|unset|revert|revert-layer)$/
const TOKEN_REFERENCE = /^var\(--[\w-]+\)$/
const FONT_NAME = /\b(sans-serif|serif|monospace|system-ui|ui-[a-z-]+|cursive|fantasy)\b|["']/
const LENGTH = /(^|[\s(,])(\d*\.)?\d+(px|rem|em)\b|^[1-9][\d.]*$/

const PROPERTY = {
  'font-family': 'font-family',
  fontFamily: 'font-family',
  font: 'font',
  'box-shadow': 'box-shadow',
  boxShadow: 'box-shadow',
}
const propertyOf = (name) => PROPERTY[name] ?? 'border-radius'

const hardCoded = {
  'font-family': (value) => !TOKEN_REFERENCE.test(value) && !KEYWORD.test(value),
  font: (value) => FONT_NAME.test(value),
  'border-radius': (value) => LENGTH.test(value),
  'box-shadow': (value) => value !== 'none' && !TOKEN_REFERENCE.test(value) && !KEYWORD.test(value),
}

const unquote = (value) =>
  value
    .trim()
    .replace(/^(['"`])(.*)\1$/, '$2')
    .trim()

/** Hard-coded font, radius and shadow declarations in one file's text, as "property: value". */
const hardCodedDeclarations = (file, text) =>
  [...text.matchAll(file.endsWith('.css') ? CSS_DECLARATION : JS_DECLARATION)]
    .map(([, name, value]) => [propertyOf(name), unquote(value)])
    .filter(([property, value]) => hardCoded[property](value))
    .map(([property, value]) => `${property}: ${value}`)

// Values with no token yet. Each is a visible change, so it waits for the row that restyles it
// (E3b, row 14: MetricTile and NodeCard). Remove an entry when its declaration goes.
const PENDING = [
  'index.css · border-radius: 0.375rem', // .metric
  'index.css · border-radius: 0.375rem', // .step-card
]

const without = (list, removals) =>
  removals.reduce((rest, item) => {
    const index = rest.indexOf(item)
    return index === -1 ? rest : [...rest.slice(0, index), ...rest.slice(index + 1)]
  }, list)

describe('hard-coded font, radius and shadow detection', () => {
  it.each([
    ['a.css', 'font-family: system-ui, sans-serif;'],
    ['a.css', "font-family: 'Inter';"],
    ['a.css', 'font: 600 1rem/1.5 serif;'],
    ['a.css', 'border-radius: 6px;'],
    ['a.css', 'border-top-left-radius: 0.5rem;'],
    ['a.css', 'border-radius: 4px 0;'],
    ['a.css', 'box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);'],
    ['a.jsx', "fontFamily: 'system-ui, sans-serif',"],
    ['a.jsx', 'borderRadius: 4,'],
    ['a.jsx', "borderRadius: '0.5rem',"],
    ['a.js', "boxShadow: '0 0 0 2px blue',"],
  ])('flags %s: %s', (file, text) => {
    expect(hardCodedDeclarations(file, text)).toHaveLength(1)
  })

  it.each([
    ['a.css', 'font-family: var(--font-sans);'],
    ['a.css', 'font-family: inherit;'],
    ['a.css', 'font: inherit;'],
    ['a.css', 'font-size: 0.75rem;'],
    ['a.css', 'font-weight: 600;'],
    ['a.css', 'border-radius: var(--radius-md);'],
    ['a.css', 'border-radius: 100%;'],
    ['a.css', 'border-radius: 0;'],
    ['a.css', 'box-shadow: none;'],
    ['a.css', 'box-shadow: var(--shadow-sm);'],
    ['a.css', '--card-radius: 4px;'],
    ['a.jsx', "font: 'inherit',"],
    ['a.jsx', "fontFamily: 'var(--font-sans)',"],
    ['a.jsx', 'borderRadius: 0,'],
    ['a.jsx', "borderRadius: 'var(--radius-sm)',"],
    ['a.jsx', 'fontSize: 12,'],
  ])('passes %s: %s', (file, text) => {
    expect(hardCodedDeclarations(file, text)).toEqual([])
  })
})

describe('no hard-coded font, radius or shadow', () => {
  const found = scannedSources().flatMap(([file, text]) =>
    hardCodedDeclarations(file, text).map((declaration) => `${file} · ${declaration}`),
  )

  it('takes font family, radius and shadow from tokens in src/, except the token module', () => {
    expect(without(found, PENDING)).toEqual([])
  })

  it('lists only pending values that are still in src/', () => {
    expect(without(PENDING, found)).toEqual([])
  })
})
