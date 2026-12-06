import { describe, expect, it } from 'vitest'
import { toJsonl } from './jsonl.js'

const LINE_ONE = '{"source":"aie","code":"ONE"}'
const LINE_TWO = '{"source":"aie","code":"TWO"}'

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
})
