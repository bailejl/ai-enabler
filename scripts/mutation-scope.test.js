import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import strykerConfig from '../stryker.config.mjs'
import { mutateTargets, mutationScore, mutationSummary, parseFileList } from './mutation-scope.js'

describe('mutateTargets with the Stryker config', () => {
  const targets = (files) => mutateTargets(files, strykerConfig.mutate)

  test('keeps source files the config mutates', () => {
    expect(targets(['src/flow/a.js', 'src/shell/B.jsx', 'scripts/x.js', 'mcp/store.js'])).toEqual([
      'src/flow/a.js',
      'src/shell/B.jsx',
      'scripts/x.js',
      'mcp/store.js',
    ])
  })

  test('drops tests, CLIs, excluded files and non-source files', () => {
    expect(
      targets([
        'src/flow/a.test.js',
        'scripts/x.test.js',
        'scripts/x-cli.js',
        'mcp/server.js',
        'src/main.jsx',
        'src/App.jsx',
        'README.md',
        '.github/workflows/ci.yml',
        'e2e/app.spec.js',
        'plugin/server/aie-mcp.js',
      ]),
    ).toEqual([])
  })

  test('is empty when nothing changed', () => {
    expect(targets([])).toEqual([])
  })
})

describe('parseFileList', () => {
  test('reads one path per line and skips blanks', () => {
    expect(parseFileList('a.js\n\n b.js \n')).toEqual(['a.js', 'b.js'])
  })
})

const reportOf = (statuses) => ({
  files: { 'scripts/x.js': { mutants: statuses.map((status) => ({ status })) } },
})

describe('mutationScore', () => {
  test('counts killed and timed-out mutants as detected, over all scored mutants', () => {
    const report = reportOf(['Killed', 'Killed', 'Timeout', 'Survived', 'NoCoverage', 'Ignored'])
    expect(mutationScore(report)).toEqual({ detected: 3, undetected: 2, total: 5, score: 60 })
  })

  test('has no score without scored mutants', () => {
    expect(mutationScore(reportOf(['CompileError'])).score).toBeNull()
  })
})

describe('mutationSummary', () => {
  test('says Stryker was skipped when no source files changed', () => {
    expect(mutationSummary({ files: [], report: null })).toContain(
      'No mutable source files changed; Stryker skipped.',
    )
  })

  test('reports the score and the files', () => {
    const summary = mutationSummary({
      files: ['scripts/x.js'],
      report: reportOf(['Killed', 'Survived']),
    })
    expect(summary).toContain('Score: **50.00%** (1 of 2 mutants detected)')
    expect(summary).toContain('- `scripts/x.js`')
  })

  test('says so when Stryker left no report', () => {
    expect(mutationSummary({ files: ['scripts/x.js'], report: null })).toContain(
      'No Stryker report was produced.',
    )
  })
})

const CLI_PATH = fileURLToPath(new URL('./mutation-scope-cli.js', import.meta.url))
const runCli = (args, input) =>
  spawnSync(process.execPath, [CLI_PATH, ...args], { encoding: 'utf8', input })

describe('mutation-scope CLI', () => {
  test('prints existing mutable files comma-separated', () => {
    const result = runCli(
      ['scope'],
      'scripts/cpu-summary.js\nscripts/cpu-summary.test.js\nscripts/gone.js\nREADME.md\n',
    )
    expect(result).toMatchObject({ status: 0, stdout: 'scripts/cpu-summary.js' })
  })

  test('prints nothing when no source files changed', () => {
    expect(runCli(['scope'], 'README.md\n')).toMatchObject({ status: 0, stdout: '' })
  })

  test('rejects an unknown mode', () => {
    expect(runCli(['other'], '').status).toBe(2)
  })
})
