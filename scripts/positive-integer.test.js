import { describe, expect, test } from 'vitest'
import { parsePositiveInteger, positiveIntegerOr } from './positive-integer.js'

describe('parsePositiveInteger', () => {
  test.each([
    ['1', 1],
    ['16', 16],
    ['9007199254740991', 9007199254740991],
  ])('reads %s', (value, expected) => {
    expect(parsePositiveInteger(value)).toBe(expected)
  })

  test.each([
    ['0'],
    ['-3'],
    ['abc'],
    ['2.5'],
    [''],
    [' 2 '],
    ['0x4'],
    ['1e1'],
    ['+3'],
    ['007'],
    ['99999999999999999999'],
    [undefined],
    [4],
  ])('rejects %j', (value) => {
    expect(parsePositiveInteger(value)).toBeNull()
  })
})

describe('positiveIntegerOr', () => {
  test('uses the value when valid and the fallback otherwise', () => {
    expect(positiveIntegerOr('3', 9)).toBe(3)
    expect(positiveIntegerOr('abc', 9)).toBe(9)
  })
})
