import { describe, expect, test } from 'vitest'
import { GUIDES_FOLDER, readGuides } from '../../flow/diagnostics/readGuides.js'
import { GUIDE_TEXTS, guideText } from './guideTexts.js'

describe('GUIDE_TEXTS', () => {
  test('the browser bundle holds the guides the MCP server reads, code for code', () => {
    expect(Object.keys(GUIDE_TEXTS).toSorted()).toEqual(Object.keys(readGuides(GUIDES_FOLDER)))
  })

  test('each guide is the same text the MCP server reads', () => {
    expect(GUIDE_TEXTS).toEqual(readGuides(GUIDES_FOLDER))
  })
})

describe('guideText', () => {
  test('returns the text for a code', () => {
    expect(guideText('CONN_LOOP')).toMatch(/^# CONN_LOOP: /)
  })

  test('throws naming a code with no guide', () => {
    expect(() => guideText('NOPE')).toThrow('No repair guide for code: NOPE')
  })
})
