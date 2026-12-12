import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { isAgentWorktree, repowiseSkipReason } from './repowise-skip.js'

const MAIN = '/Users/dev/repos/ai-enabler'
const WORKTREE = '/Users/dev/repos/ai-enabler/.claude/worktrees/agent-1'

describe('isAgentWorktree', () => {
  test.each([[WORKTREE], [`${WORKTREE}/`], ['/x/.claude/worktrees/y/z']])('accepts %s', (root) => {
    expect(isAgentWorktree(root)).toBe(true)
  })

  test.each([
    [MAIN],
    [`${MAIN}/`],
    ['/x/claude/worktrees/y'],
    ['/x/.claude/worktrees-old/y'],
    ['/x/.Claude/worktrees/y'],
    [''],
    [undefined],
  ])('rejects %s', (root) => {
    expect(isAgentWorktree(root)).toBe(false)
  })
})

describe('repowiseSkipReason', () => {
  test('skips in an agent worktree and says why', () => {
    expect(repowiseSkipReason({ env: {}, root: WORKTREE })).toBe(
      'agent worktree; run it from the main checkout',
    )
  })

  test.each([
    ['unset', {}, null],
    ['empty', { SKIP_REPOWISE: '' }, null],
    ['"1"', { SKIP_REPOWISE: '1' }, 'SKIP_REPOWISE is set'],
    ['"0"', { SKIP_REPOWISE: '0' }, 'SKIP_REPOWISE is set'],
  ])('in the main checkout with SKIP_REPOWISE %s', (_label, env, expected) => {
    expect(repowiseSkipReason({ env, root: MAIN })).toBe(expected)
  })

  test('SKIP_REPOWISE wins over the worktree reason', () => {
    expect(repowiseSkipReason({ env: { SKIP_REPOWISE: '1' }, root: WORKTREE })).toBe(
      'SKIP_REPOWISE is set',
    )
  })
})

const CLI_PATH = fileURLToPath(new URL('./repowise-skip-cli.js', import.meta.url))
const runCli = (root) =>
  spawnSync(process.execPath, [CLI_PATH, root], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH },
  })

describe('repowise-skip CLI', () => {
  test('exits 0 with a reason on stderr in an agent worktree', () => {
    const result = runCli(WORKTREE)
    expect(result).toMatchObject({ status: 0, stdout: '' })
    expect(result.stderr).toBe(
      'pre-commit: repowise update skipped (agent worktree; run it from the main checkout)\n',
    )
  })

  test('exits 1 silently in the main checkout', () => {
    expect(runCli(MAIN)).toMatchObject({ status: 1, stdout: '', stderr: '' })
  })
})

const PRE_COMMIT_PATH = fileURLToPath(new URL('../.husky/pre-commit', import.meta.url))

describe('.husky/pre-commit', () => {
  const hook = readFileSync(PRE_COMMIT_PATH, 'utf8')
  const commands = hook
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'))

  test('asks the skip CLI with the repo root before running repowise update', () => {
    const checkIndex = commands.findIndex((line) =>
      line.startsWith('node scripts/repowise-skip-cli.js "$(git rev-parse --show-toplevel)"'),
    )
    const updateIndex = commands.findIndex((line) => line.startsWith('repowise update'))
    expect(checkIndex, 'skip check missing from .husky/pre-commit').toBeGreaterThanOrEqual(0)
    expect(updateIndex, 'repowise update missing from .husky/pre-commit').toBeGreaterThanOrEqual(0)
    expect(checkIndex).toBeLessThan(updateIndex)
  })

  test('captures the exit without aborting the hook, and skips only on exit 0', () => {
    expect(commands).toContain(
      'node scripts/repowise-skip-cli.js "$(git rev-parse --show-toplevel)" || skip_status=$?',
    )
    expect(hook).toContain('[ "$skip_status" -ne 0 ]')
  })
})
