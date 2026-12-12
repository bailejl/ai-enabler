import { describe, expect, test } from 'vitest'
import { CATALOG_CODES, catalogEntry } from '../../flow/diagnostics/problem.js'
import { PROBLEM_GROUPS, groupProblems, problemHeading } from './problems.js'

describe('PROBLEM_GROUPS', () => {
  test('are the eight prefixes, in the fixed order, with their display names', () => {
    expect(PROBLEM_GROUPS.map(({ prefix, name }) => [prefix, name])).toEqual([
      ['FILE', 'File'],
      ['STEP', 'Step'],
      ['CONN', 'Connection'],
      ['MARK', 'AI mark'],
      ['CMD', 'Command'],
      ['GATE', 'Gate'],
      ['APP', 'App'],
      ['STORE', 'Storage'],
      ['USAGE', 'Usage'],
    ])
  })
})

describe('groupProblems', () => {
  test('puts groups in the fixed order whatever the input order', () => {
    const grouped = groupProblems(['STORE_X', 'FILE_X', 'CONN_X'])
    expect(grouped.map(({ prefix }) => prefix)).toEqual(['FILE', 'CONN', 'STORE'])
  })

  test('keeps the input (catalog) order within a group and carries the display name', () => {
    const grouped = groupProblems(['CONN_B', 'FILE_A', 'CONN_A'])
    expect(grouped).toEqual([
      { prefix: 'FILE', name: 'File', codes: ['FILE_A'] },
      { prefix: 'CONN', name: 'Connection', codes: ['CONN_B', 'CONN_A'] },
    ])
  })

  test('omits a group with no codes', () => {
    expect(groupProblems([])).toEqual([])
  })

  test('fails naming a code whose prefix is outside the groups', () => {
    expect(() => groupProblems(['FILE_A', 'ZZZ_NEW'])).toThrow(/ZZZ_NEW/)
  })

  test('does not take a prefix that merely starts like a group', () => {
    expect(() => groupProblems(['FILES_X'])).toThrow(/FILES_X/)
  })

  test('groups the real catalog without throwing and loses no code', () => {
    const grouped = groupProblems(CATALOG_CODES)
    expect(grouped.flatMap(({ codes }) => codes).toSorted()).toEqual(CATALOG_CODES.toSorted())
  })
})

describe('problemHeading', () => {
  test.each([
    ['CONN_LOOP', 'CONN_LOOP: Connections form a loop'],
    ['FILE_NOT_JSON', 'FILE_NOT_JSON: File is not JSON'],
    ['APP_CLIPBOARD_BLOCKED', 'APP_CLIPBOARD_BLOCKED: Diagnostics could not be copied'],
  ])('%s reads %j', (code, heading) => {
    expect(problemHeading(code)).toBe(heading)
  })

  test.each(CATALOG_CODES)('%s reads "<code>: <title>"', (code) => {
    expect(problemHeading(code)).toBe(`${code}: ${catalogEntry(code).title}`)
  })
})
