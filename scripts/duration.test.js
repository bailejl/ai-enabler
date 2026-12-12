import { describe, expect, test } from 'vitest'
import { MS_PER_MINUTE, describeDuration } from './duration.js'

describe('describeDuration', () => {
  test.each([
    [999, '999 ms'],
    [MS_PER_MINUTE - 1, '59999 ms'],
    [MS_PER_MINUTE, '1 min'],
    [90_000, '2 min'],
    [35 * MS_PER_MINUTE, '35 min'],
  ])('%i ms reads as %j', (ms, text) => {
    expect(describeDuration(ms)).toBe(text)
  })
})
