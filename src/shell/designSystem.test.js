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

describe('no hard-coded colours', () => {
  it('keeps hex colours out of src/, except the token module', () => {
    const offenders = sourceFiles(SRC)
      .map((file) => [relative(SRC, file), readFileSync(file, 'utf8').match(HEX_LITERAL)])
      .filter(([file, found]) => found && !ALLOWED.has(file))
    expect(offenders).toEqual([])
  })
})
