import { describe, expect, test } from 'vitest'
import { loadReport, mutationStats, mutationSummary, parseReport } from './mutation-summary.js'

const reportOf = (statuses) => ({
  files: { 'scripts/x.js': { mutants: statuses.map((status) => ({ status })) } },
})

describe('mutationStats', () => {
  test('counts killed and timed-out mutants as detected, over all scored mutants', () => {
    const report = reportOf(['Killed', 'Killed', 'Timeout', 'Survived', 'NoCoverage', 'Ignored'])
    expect(mutationStats(report)).toEqual({ detected: 3, undetected: 2, total: 5, score: 60 })
  })

  test('adds up mutants across files', () => {
    const report = {
      files: {
        'a.js': { mutants: [{ status: 'Killed' }] },
        'b.js': { mutants: [{ status: 'Survived' }, { status: 'Killed' }] },
      },
    }
    expect(mutationStats(report)).toMatchObject({ detected: 2, total: 3 })
  })

  test.each([[{}], [{ files: { 'a.js': {} } }], [reportOf(['CompileError'])]])(
    'has no score without scored mutants: %j',
    (report) => {
      expect(mutationStats(report)).toEqual({ detected: 0, undetected: 0, total: 0, score: null })
    },
  )
})

describe('mutationSummary', () => {
  const HEADING = '## Mutation testing (changed files, report-only)'

  test('says Stryker was skipped when no source files changed', () => {
    expect(mutationSummary({ files: [], report: null })).toBe(
      `${HEADING}\n\nNo mutable source files changed; Stryker skipped.\n`,
    )
  })

  test('reports the score, rounded to two places, and the files', () => {
    const summary = mutationSummary({
      files: ['scripts/x.js'],
      report: reportOf(['Killed', 'Killed', 'Survived']),
    })
    expect(summary).toBe(
      `${HEADING}\n\nScore: **66.67%** (2 of 3 mutants detected)\n\n- \`scripts/x.js\`\n`,
    )
  })

  test('lists every changed file on its own line', () => {
    expect(mutationSummary({ files: ['a.js', 'b.js'], report: null })).toBe(
      `${HEADING}\n\n- \`a.js\`\n- \`b.js\`\n\nNo Stryker report was produced.\n`,
    )
  })

  test('shows n/a when no mutant was scored', () => {
    expect(
      mutationSummary({ files: ['scripts/x.js'], report: reportOf(['CompileError']) }),
    ).toContain('Score: **n/a (no mutants)** (0 of 0 mutants detected)')
  })

  test('says so when Stryker left no report', () => {
    expect(mutationSummary({ files: ['scripts/x.js'], report: null })).toContain(
      'No Stryker report was produced.',
    )
  })
})

describe('loadReport', () => {
  const read = () => '{"files":{}}'

  test('reads and parses a report that exists', () => {
    expect(loadReport({ path: 'r.json', exists: () => true, read })).toEqual({ files: {} })
  })

  test.each([
    ['no path', undefined, () => true],
    ['a missing file', 'r.json', () => false],
  ])('treats %s as no report', (_label, path, exists) => {
    expect(loadReport({ path, exists, read })).toBeNull()
  })

  test('treats a report it cannot read as no report', () => {
    const unreadable = () => {
      throw Object.assign(new Error('EACCES'), { code: 'EACCES' })
    }
    expect(loadReport({ path: 'r.json', exists: () => true, read: unreadable })).toBeNull()
  })
})

describe('parseReport', () => {
  test('parses JSON and returns null for anything else', () => {
    expect(parseReport('{"files":{}}')).toEqual({ files: {} })
    expect(parseReport('{not json')).toBeNull()
  })
})
