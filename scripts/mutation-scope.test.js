import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, afterEach, beforeEach, describe, expect, test } from 'vitest'
import strykerConfig from '../stryker.config.mjs'
import { mutateTargets, parseFileList, scopeFiles } from './mutation-scope.js'

describe('mutateTargets', () => {
  test('keeps files an include glob matches unless an exclude glob also matches', () => {
    const globs = ['lib/**/*.js', '!lib/**/*.test.js', 'tools/*.js']
    expect(mutateTargets(['lib/a.js', 'lib/a.test.js', 'tools/b.js', 'other/c.js'], globs)).toEqual(
      ['lib/a.js', 'tools/b.js'],
    )
  })

  test('is empty when nothing changed', () => {
    expect(mutateTargets([], ['lib/**/*.js'])).toEqual([])
  })
})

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
})

describe('scopeFiles', () => {
  test('keeps mutable changed files that still exist', () => {
    const exists = (file) => file !== 'scripts/gone.js'
    const text = 'scripts/kept.js\nscripts/kept.test.js\nscripts/gone.js\nREADME.md\n'
    expect(scopeFiles({ text, mutateGlobs: ['scripts/**/*.js', '!**/*.test.js'], exists })).toEqual(
      ['scripts/kept.js'],
    )
  })
})

describe('parseFileList', () => {
  test('reads one path per line and skips blanks', () => {
    expect(parseFileList('a.js\n\n b.js \n')).toEqual(['a.js', 'b.js'])
  })
})

const CLI_PATH = fileURLToPath(new URL('./mutation-scope-cli.js', import.meta.url))

describe('mutation-scope CLI', () => {
  // One temp dir for the block, refilled before each test and emptied after it.
  const dir = mkdtempSync(join(tmpdir(), 'aie-mutation-scope-'))
  beforeEach(() => {
    mkdirSync(join(dir, 'scripts'))
    writeFileSync(join(dir, 'scripts', 'kept.js'), '')
    writeFileSync(join(dir, 'scripts', 'other.js'), '')
  })
  afterEach(() => {
    readdirSync(dir).forEach((name) => rmSync(join(dir, name), { recursive: true, force: true }))
  })
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  const runCli = (args, input) =>
    spawnSync(process.execPath, [CLI_PATH, ...args], { encoding: 'utf8', input, cwd: dir })

  const writeReport = (content) => {
    writeFileSync(join(dir, 'mutation.json'), content)
    return 'mutation.json'
  }

  test('scope prints existing mutable files comma-separated', () => {
    const result = runCli(
      ['scope'],
      'scripts/kept.js\nscripts/kept.test.js\nscripts/gone.js\nscripts/other.js\n',
    )
    expect(result).toMatchObject({ status: 0, stdout: 'scripts/kept.js,scripts/other.js' })
  })

  test('scope prints nothing when no source files changed', () => {
    expect(runCli(['scope'], 'README.md\n')).toMatchObject({ status: 0, stdout: '' })
  })

  test('summary reports the score from the report', () => {
    const report = writeReport(
      JSON.stringify({ files: { 'scripts/kept.js': { mutants: [{ status: 'Killed' }] } } }),
    )
    const result = runCli(['summary', report], 'scripts/kept.js\n')
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('Score: **100.00%** (1 of 1 mutants detected)')
  })

  test.each([
    ['a missing report', ['summary', 'missing.json']],
    ['no report path', ['summary']],
  ])('summary says no report was produced for %s', (_label, args) => {
    const result = runCli(args, 'scripts/kept.js\n')
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('No Stryker report was produced.')
  })

  test('summary treats a malformed report as no report', () => {
    const result = runCli(['summary', writeReport('{not json')], 'scripts/kept.js\n')
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('No Stryker report was produced.')
  })

  test('rejects an unknown mode', () => {
    expect(runCli(['other'], '').status).toBe(2)
  })
})
