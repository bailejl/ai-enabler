import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  COMMAND_NOT_FOUND,
  exitCodeOf,
  giveUpMessage,
  parseRunArgs,
  runTests,
  waitMessage,
} from './test-run.js'

describe('parseRunArgs', () => {
  test('reads a command with no lock', () => {
    expect(parseRunArgs(['--', 'vitest', 'run', 'a.test.js'])).toEqual({
      lock: null,
      command: 'vitest',
      args: ['run', 'a.test.js'],
    })
  })

  test.each([['unit'], ['e2e']])('reads the %s lock', (name) => {
    expect(parseRunArgs(['--lock', name, '--', 'x'])).toEqual({
      lock: name,
      command: 'x',
      args: [],
    })
  })

  test.each([
    [['vitest', 'run'], 'missing "--" before the command'],
    [['--lock', 'e2e', '--'], 'missing command after "--"'],
    [['--lock', 'other', '--', 'x'], 'unknown options: --lock other'],
    [['--lock', '--', 'x'], 'unknown options: --lock'],
  ])('rejects %j', (argv, error) => {
    expect(parseRunArgs(argv)).toEqual({ error })
  })
})

describe('exitCodeOf', () => {
  test.each([
    [{ code: 0, signal: null }, 0],
    [{ code: 2, signal: null }, 2],
    [{ code: null, signal: 'SIGTERM' }, 143],
    [{ code: null, signal: 'SIGKILL' }, 137],
    [{ code: null, signal: 'SIGINT' }, 130],
    [{ code: null, signal: null }, 1],
  ])('maps %j to %i', (outcome, expected) => {
    expect(exitCodeOf(outcome)).toBe(expected)
  })
})

describe('lock messages', () => {
  const lock = { name: 'e2e', pid: 42, timeoutMs: 1_800_000, dir: '/tmp/aie-e2e.lock' }

  test('the wait message names the holder, the timeout, the env var and the lock', () => {
    expect(waitMessage(lock)).toBe(
      'waiting for the e2e test lock held by PID 42, up to 30 min (AIE_LOCK_TIMEOUT_MS); ' +
        'lock: /tmp/aie-e2e.lock',
    )
  })

  test('short timeouts show in ms and an unknown holder says so', () => {
    expect(waitMessage({ ...lock, pid: null, timeoutMs: 500 })).toContain(
      'held by PID unknown, up to 500 ms',
    )
  })

  test('the give-up message names the holder and the timeout in ms', () => {
    expect(giveUpMessage(lock)).toBe(
      'gave up waiting for the e2e test lock held by PID 42 after 1800000 ms; lock: /tmp/aie-e2e.lock',
    )
  })
})

describe('runTests', () => {
  const setup = ({ acquired = { acquired: true }, outcome = { code: 0, signal: null } } = {}) => {
    const events = []
    const record = (event) => events.push(event)
    const lock = {
      name: 'e2e',
      dir: '/locks/aie-e2e.lock',
      timeoutMs: 1000,
      acquire: vi.fn(async (onWait) => {
        record('acquire')
        onWait(7)
        return acquired
      }),
      release: vi.fn(() => record('release')),
    }
    const deps = {
      command: 'playwright',
      args: ['test'],
      lock,
      cores: 12,
      write: (text) => record(`write ${text.trim()}`),
      startSampler: () => {
        record('sample')
        return () => {
          record('stop')
          return [1, 3]
        }
      },
      spawnChild: vi.fn(async () => {
        record('spawn')
        return outcome
      }),
      interruptedBy: () => 'SIGTERM',
    }
    return { deps, events, lock }
  }

  test('acquires, then samples, runs, prints the summary, and releases last', async () => {
    const { deps, events } = setup({ outcome: { code: 3, signal: null } })
    expect(await runTests(deps)).toBe(3)
    expect(events).toEqual([
      'acquire',
      `write ${waitMessage({ name: 'e2e', pid: 7, timeoutMs: 1000, dir: '/locks/aie-e2e.lock' })}`,
      'sample',
      'spawn',
      'stop',
      'write cpu: load peak 3.00, avg 2.00 over 2 samples, 12 cores',
      'release',
    ])
  })

  test('runs without a lock', async () => {
    const { deps, events } = setup()
    expect(await runTests({ ...deps, lock: null })).toBe(0)
    expect(events[0]).toBe('sample')
    expect(events).not.toContain('release')
  })

  test('a lock timeout prints the give-up message and runs nothing', async () => {
    const { deps, events } = setup({ acquired: { acquired: false, reason: 'timeout', pid: 7 } })
    expect(await runTests(deps)).toBe(1)
    expect(events.at(-1)).toBe(
      `write ${giveUpMessage({ name: 'e2e', pid: 7, timeoutMs: 1000, dir: '/locks/aie-e2e.lock' })}`,
    )
    expect(deps.spawnChild).not.toHaveBeenCalled()
    expect(events.some((event) => event.startsWith('write cpu:'))).toBe(false)
    expect(deps.lock.release).not.toHaveBeenCalled()
  })

  test('a signal during the wait exits 128+N and runs nothing', async () => {
    const { deps, events } = setup({ acquired: { acquired: false, reason: 'aborted', pid: 7 } })
    expect(await runTests(deps)).toBe(143)
    expect(deps.spawnChild).not.toHaveBeenCalled()
    expect(events.some((event) => event.startsWith('write cpu:'))).toBe(false)
  })

  test('a child killed by a signal still gets a summary and exits 128+N', async () => {
    const { deps, events } = setup({ outcome: { code: null, signal: 'SIGTERM' } })
    expect(await runTests(deps)).toBe(143)
    expect(events.some((event) => event.startsWith('write cpu:'))).toBe(true)
    expect(events.at(-1)).toBe('release')
  })

  test('a missing command exits 127, prints no summary, and releases the lock', async () => {
    const { deps, events } = setup({ outcome: { error: new Error('spawn nope ENOENT') } })
    expect(await runTests({ ...deps, command: 'nope' })).toBe(COMMAND_NOT_FOUND)
    expect(events).toContain('write test-run: cannot run nope: spawn nope ENOENT')
    expect(events.some((event) => event.startsWith('write cpu:'))).toBe(false)
    expect(events.at(-1)).toBe('release')
  })
})

const CLI_PATH = fileURLToPath(new URL('./test-run-cli.js', import.meta.url))
const CPU_LINE = /^cpu: load peak \d+\.\d\d, avg \d+\.\d\d over (\d+) samples?, \d+ cores$/m

const root = { path: '' }
beforeEach(() => {
  root.path = mkdtempSync(join(tmpdir(), 'aie-run-test-'))
})
afterEach(() => {
  rmSync(root.path, { recursive: true, force: true })
})

const cliEnv = (extra = {}) => ({ PATH: process.env.PATH, AIE_LOCK_DIR: root.path, ...extra })
const e2eLock = () => join(root.path, 'aie-e2e.lock')
const holdLock = (pid = process.pid) => {
  mkdirSync(e2eLock())
  writeFileSync(join(e2eLock(), 'pid'), `${pid}\n`)
}
const marker = (name) => join(root.path, name)
const nodeArgs = (script) => [process.execPath, '-e', script]

const runSync = (argv, env) =>
  spawnSync(process.execPath, [CLI_PATH, ...argv], { encoding: 'utf8', env: cliEnv(env) })

const runAsync = (argv, env) => {
  const child = spawn(process.execPath, [CLI_PATH, ...argv], { env: cliEnv(env) })
  const output = { stdout: '', stderr: '' }
  child.stdout.on('data', (chunk) => {
    output.stdout += chunk
  })
  child.stderr.on('data', (chunk) => {
    output.stderr += chunk
  })
  const done = new Promise((resolve) => {
    child.once('exit', (status, signal) => resolve({ status, signal, ...output }))
  })
  return { child, output, done }
}

const waitFor = async (check, timeoutMs = 10_000) => {
  const start = Date.now()
  while (!check()) {
    if (Date.now() - start > timeoutMs) throw new Error('timed out waiting for condition')
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
}

describe('test-run CLI', () => {
  test('prints one cpu line on stderr and keeps the exit code', () => {
    const result = runSync(['--', ...nodeArgs('process.exit(2)')])
    expect(result.status).toBe(2)
    expect(result.stdout).toBe('')
    expect(result.stderr.match(new RegExp(CPU_LINE, 'gm'))).toHaveLength(1)
    expect(Number(result.stderr.match(CPU_LINE)[1])).toBeGreaterThanOrEqual(2)
  })

  test('exits 143 when the child is killed by SIGTERM', () => {
    const result = runSync(['--', ...nodeArgs("process.kill(process.pid, 'SIGTERM')")])
    expect(result.status).toBe(143)
  })

  test('prints usage and takes no lock without a command', () => {
    const result = runSync(['--lock', 'e2e', '--'])
    expect(result.status).toBe(2)
    expect(result.stderr).toContain('usage: node scripts/test-run-cli.js')
    expect(existsSync(e2eLock())).toBe(false)
  })

  test('a missing command exits 127 and releases the lock', () => {
    const result = runSync(['--lock', 'e2e', '--', join(root.path, 'no-such-command')])
    expect(result.status).toBe(127)
    expect(result.stderr).toContain(`cannot run ${join(root.path, 'no-such-command')}`)
    expect(existsSync(e2eLock())).toBe(false)
  })

  test('gives up after the lock timeout without running the command', () => {
    holdLock()
    const ran = marker('ran')
    const result = runSync(
      [
        '--lock',
        'e2e',
        '--',
        ...nodeArgs(`require('fs').writeFileSync(${JSON.stringify(ran)}, '')`),
      ],
      { AIE_LOCK_TIMEOUT_MS: '300' },
    )
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(
      `gave up waiting for the e2e test lock held by PID ${process.pid} after 300 ms`,
    )
    expect(result.stderr).not.toMatch(CPU_LINE)
    expect(existsSync(ran)).toBe(false)
  })

  test('waits once for a held lock, runs after release, and samples only the run', async () => {
    holdLock()
    const run = runAsync(['--lock', 'e2e', '--', ...nodeArgs('process.exit(0)')])
    await waitFor(() => run.output.stderr.includes('waiting for the e2e test lock'))
    await new Promise((resolve) => setTimeout(resolve, 1200))
    expect(run.output.stderr).not.toMatch(CPU_LINE)
    rmSync(e2eLock(), { recursive: true })
    const result = await run.done
    expect(result.status).toBe(0)
    expect(result.stderr.match(/waiting for the e2e test lock/g)).toHaveLength(1)
    expect(Number(result.stderr.match(CPU_LINE)[1])).toBe(2)
    expect(existsSync(e2eLock())).toBe(false)
  })

  test('a signal while waiting exits 128+N and leaves the holder lock alone', async () => {
    holdLock()
    const ran = marker('ran')
    const run = runAsync([
      '--lock',
      'e2e',
      '--',
      ...nodeArgs(`require('fs').writeFileSync(${JSON.stringify(ran)}, '')`),
    ])
    await waitFor(() => run.output.stderr.includes('waiting for the e2e test lock'))
    run.child.kill('SIGINT')
    const result = await run.done
    expect(result.status).toBe(130)
    expect(result.stderr).not.toMatch(CPU_LINE)
    expect(existsSync(ran)).toBe(false)
    expect(readFileSync(join(e2eLock(), 'pid'), 'utf8')).toBe(`${process.pid}\n`)
  })

  test('forwards SIGTERM and releases the lock only after the child exits', async () => {
    const started = marker('started')
    const got = marker('got-sigterm')
    const script = [
      "const fs = require('fs')",
      `process.on('SIGTERM', () => { fs.writeFileSync(${JSON.stringify(got)}, '');`,
      "  setTimeout(() => { process.removeAllListeners('SIGTERM'); process.kill(process.pid, 'SIGTERM') }, 400) })",
      `fs.writeFileSync(${JSON.stringify(started)}, '')`,
      'setInterval(() => {}, 1000)',
    ].join('\n')
    const run = runAsync(['--lock', 'e2e', '--', ...nodeArgs(script)])
    await waitFor(() => existsSync(started))
    run.child.kill('SIGTERM')
    await waitFor(() => existsSync(got))
    expect(existsSync(e2eLock())).toBe(true)
    const result = await run.done
    expect(result.status).toBe(143)
    expect(existsSync(e2eLock())).toBe(false)
  })
})

const PACKAGE = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const RUNNER = 'node scripts/test-run-cli.js'

describe('npm scripts', () => {
  test.each([
    ['test', `${RUNNER} --lock unit -- vitest run`],
    ['test:gate', `${RUNNER} --lock unit -- vitest run --reporter=dot`],
    ['test:e2e', `${RUNNER} --lock e2e -- playwright test`],
  ])('%s runs through the runner', (name, command) => {
    expect(PACKAGE.scripts[name]).toBe(command)
  })

  test('every e2e script takes the e2e lock', () => {
    const e2eScripts = Object.entries(PACKAGE.scripts).filter(([name]) =>
      name.startsWith('test:e2e'),
    )
    expect(e2eScripts.length).toBeGreaterThan(1)
    e2eScripts.forEach(([name, command]) => {
      expect(command, name).toMatch(/^node scripts\/test-run-cli\.js --lock e2e -- playwright test/)
    })
  })

  test('targeted unit scripts and coverage stay unlocked', () => {
    const unlocked = Object.entries(PACKAGE.scripts).filter(
      ([name]) => name.startsWith('test:gate:') || name === 'test:coverage',
    )
    expect(unlocked.length).toBeGreaterThan(1)
    unlocked.forEach(([name, command]) => {
      expect(command, name).toMatch(/^vitest run/)
    })
  })
})
