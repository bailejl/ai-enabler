import { describe, expect, it } from 'vitest'
import { createDiagnostics } from '../../shell/diagnostics.js'
import { toJsonl } from './jsonl.js'

const LINE_ONE = '{"source":"aie","code":"ONE"}'
const LINE_TWO = '{"source":"aie","code":"TWO"}'
const TEST_CATALOG = { TEST_ERROR: { severity: 'error' }, TEST_WARNING: { severity: 'warning' } }

describe('toJsonl', () => {
  it.each([
    { name: 'no lines', lines: [], expected: '' },
    { name: 'one line', lines: [LINE_ONE], expected: `${LINE_ONE}\n` },
    { name: 'two lines', lines: [LINE_ONE, LINE_TWO], expected: `${LINE_ONE}\n${LINE_TWO}\n` },
  ])('joins $name', ({ lines, expected }) => {
    expect(toJsonl(lines)).toBe(expected)
  })

  it('keeps each line exactly as written', () => {
    const spaced = '{ "a" : 1 }'
    expect(toJsonl([spaced])).toBe(`${spaced}\n`)
  })

  it('joins lines written by the real sink into records that parse as JSON from aie', () => {
    const written = []
    const capture = (text) => written.push(text)
    const diagnostics = createDiagnostics({
      console: { error: capture, warn: capture, info: capture },
      catalog: TEST_CATALOG,
      session: 'session-1',
      version: '0.0.0',
      build: 'prod',
      now: () => 0,
    })
    diagnostics.report({ code: 'TEST_ERROR', message: 'first' })
    diagnostics.report({ code: 'TEST_WARNING', message: 'second' })

    const outputLines = toJsonl(written).split('\n')

    expect(outputLines.at(-1)).toBe('')
    const sources = outputLines.slice(0, -1).map((line) => JSON.parse(line).source)
    expect(sources).toEqual(['aie', 'aie'])
  })
})
