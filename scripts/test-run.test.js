import { spawn, spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeEach, describe, expect, onTestFinished, test } from 'vitest'
import {
  COMMAND_NOT_FOUND,
  DEFAULT_RUN_TIMEOUTS_MS,
  KILL_GRACE_MS,
  MAX_TIMER_MS,
  RUN_TIMED_OUT,
  exitCodeOf,
  giveUpMessage,
  parseRunArgs,
  runTests,
  runTimeout,
  runTimeoutMessage,
  shouldForward,
  waitMessage,
} from './test-run.js'
import { DEFAULT_LOCK_TIMEOUT_MS } from './test-lock.js'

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
    [{ code: null, signal: 'SIGUNKNOWN' }, 128],
  ])('maps %j to %i', (outcome, expected) => {
    expect(exitCodeOf(outcome)).toBe(expected)
  })
})

describe('shouldForward', () => {
  test.each([
    ['SIGTERM', 0, true, true],
    ['SIGHUP', 0, true, true],
    ['SIGINT', 1, true, false],
    ['SIGINT', 2, true, true],
    ['SIGTERM', 0, false, false],
    ['SIGINT', 2, false, false],
  ])(
    '%s after %i interrupts with child=%s forwards: %s',
    (signal, interrupts, hasChild, expected) => {
      expect(shouldForward({ signal, interrupts, hasChild })).toBe(expected)
    },
  )
})

describe('lock messages', () => {
  const lock = { name: 'e2e', holderPid: 42, timeoutMs: 1_800_000, dir: '/tmp/aie-e2e.lock' }

  test('the wait message names the holder, the timeout, the env var and the lock', () => {
    expect(waitMessage(lock)).toBe(
      'waiting for the e2e test lock held by PID 42, up to 30 min (AIE_LOCK_TIMEOUT_MS); ' +
        'lock: /tmp/aie-e2e.lock',
    )
  })

  test('short timeouts show in ms and an unknown holder says so', () => {
    expect(waitMessage({ ...lock, holderPid: null, timeoutMs: 500 })).toContain(
      'held by PID unknown, up to 500 ms',
    )
  })

  test.each([
    [59_999, '59999 ms'],
    [60_000, '1 min'],
    [90_000, '2 min'],
  ])('a %i ms timeout reads %s', (timeoutMs, text) => {
    expect(waitMessage({ ...lock, timeoutMs })).toContain(`up to ${text} `)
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
      acquire: async (onWait) => {
        record('acquire')
        onWait(7)
        return acquired
      },
      release: () => record('release'),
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
      spawnChild: async () => {
        record('spawn')
        return outcome
      },
      interruptedBy: () => null,
    }
    return { deps, events, lock }
  }

  test('acquires, then samples, runs, prints the summary, and releases last', async () => {
    const { deps, events } = setup({ outcome: { code: 3, signal: null } })
    expect(await runTests(deps)).toBe(3)
    expect(events).toEqual([
      'acquire',
      'write waiting for the e2e test lock held by PID 7, up to 1000 ms (AIE_LOCK_TIMEOUT_MS); lock: /locks/aie-e2e.lock',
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
    const { deps, events } = setup({
      acquired: { acquired: false, reason: 'timeout', holderPid: 7 },
    })
    expect(await runTests(deps)).toBe(1)
    expect(events.at(-1)).toBe(
      'write gave up waiting for the e2e test lock held by PID 7 after 1000 ms; lock: /locks/aie-e2e.lock',
    )
    expect(events).not.toContain('spawn')
    expect(events.some((event) => event.startsWith('write cpu:'))).toBe(false)
    expect(events).not.toContain('release')
  })

  test('a signal during the wait exits 128+N and runs nothing', async () => {
    const { deps, events } = setup({
      acquired: { acquired: false, reason: 'aborted', holderPid: 7 },
    })
    expect(await runTests({ ...deps, interruptedBy: () => 'SIGTERM' })).toBe(143)
    expect(events).not.toContain('spawn')
    expect(events.some((event) => event.startsWith('write cpu:'))).toBe(false)
  })

  test('a signal after the lock is taken but before the child starts runs nothing', async () => {
    const { deps, events } = setup()
    expect(await runTests({ ...deps, interruptedBy: () => 'SIGHUP' })).toBe(129)
    expect(events).not.toContain('spawn')
    expect(events.at(-1)).toBe('release')
  })

  test('a lock that cannot be taken reports why and runs nothing', async () => {
    const { deps, events } = setup()
    const acquire = async () => {
      throw new Error('EACCES: permission denied')
    }
    expect(await runTests({ ...deps, lock: { ...deps.lock, acquire } })).toBe(1)
    expect(events).toEqual([
      'write test-run: could not take the e2e test lock at /locks/aie-e2e.lock: EACCES: permission denied',
    ])
  })

  test('a failed release is reported and keeps the exit code', async () => {
    const { deps, events } = setup({ outcome: { code: 4, signal: null } })
    const release = () => {
      throw new Error('EBUSY')
    }
    expect(await runTests({ ...deps, lock: { ...deps.lock, release } })).toBe(4)
    expect(events.at(-1)).toBe(
      'write test-run: could not release the e2e test lock at /locks/aie-e2e.lock: EBUSY',
    )
  })

  test('an aborted wait with no recorded signal exits as SIGINT', async () => {
    const { deps } = setup({ acquired: { acquired: false, reason: 'aborted', holderPid: 7 } })
    expect(await runTests({ ...deps, interruptedBy: () => null })).toBe(130)
  })

  test('a spawn that throws reports the command, stops sampling, and releases the lock', async () => {
    const { deps, events } = setup()
    const spawnChild = async () => {
      throw new Error('bad argument')
    }
    expect(await runTests({ ...deps, spawnChild })).toBe(COMMAND_NOT_FOUND)
    expect(events).toContain('stop')
    expect(events).toContain('write test-run: cannot run playwright: bad argument')
    expect(events.at(-1)).toBe('release')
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

describe('runTimeout', () => {
  test.each([
    ['unit', 15 * 60_000],
    ['e2e', 30 * 60_000],
  ])('defaults the %s run cap', (name, expected) => {
    expect(runTimeout({}, name)).toBe(expected)
  })

  test('reads the per-kind env var', () => {
    expect(runTimeout({ AIE_UNIT_RUN_TIMEOUT_MS: '500' }, 'unit')).toBe(500)
    expect(runTimeout({ AIE_UNIT_RUN_TIMEOUT_MS: '500' }, 'e2e')).toBe(30 * 60_000)
  })

  test.each(['0', '-1', 'soon', ''])('ignores %j', (value) => {
    expect(runTimeout({ AIE_E2E_RUN_TIMEOUT_MS: value }, 'e2e')).toBe(30 * 60_000)
  })

  test.each(['unit', 'e2e'])(
    'a waiter on the %s lock outlasts a hung holder stopped at the default cap',
    (name) => {
      expect(DEFAULT_RUN_TIMEOUTS_MS[name] + KILL_GRACE_MS).toBeLessThan(DEFAULT_LOCK_TIMEOUT_MS)
    },
  )

  test('accepts the longest delay a timer can hold', () => {
    expect(runTimeout({ AIE_UNIT_RUN_TIMEOUT_MS: String(MAX_TIMER_MS) }, 'unit')).toBe(MAX_TIMER_MS)
  })

  test('falls back to the default for a delay a timer cannot hold', () => {
    expect(runTimeout({ AIE_UNIT_RUN_TIMEOUT_MS: String(MAX_TIMER_MS + 1) }, 'unit')).toBe(
      DEFAULT_RUN_TIMEOUTS_MS.unit,
    )
  })

  test('the message names the limit and the env var', () => {
    expect(runTimeoutMessage({ name: 'unit', runTimeoutMs: 15 * 60_000 })).toBe(
      'test-run: the unit run passed its 15 min limit (AIE_UNIT_RUN_TIMEOUT_MS); stopping it',
    )
  })
})

describe('runTests run cap', () => {
  // Lets runTests take the lock and start the child before the test drives the clock.
  const settle = () => new Promise((resolve) => setImmediate(resolve))
  // A hand-driven clock: fire(ms) runs the timer set for that delay, if it is still pending.
  const setup = ({ exitsOn = ['SIGTERM'] } = {}) => {
    const events = []
    const timers = new Map()
    const child = { exit: () => {} }
    const deps = {
      command: 'vitest',
      args: ['run'],
      lock: {
        name: 'unit',
        dir: '/locks/aie-unit.lock',
        timeoutMs: 1000,
        acquire: async () => ({ acquired: true }),
        release: () => events.push('release'),
      },
      runCap: { name: 'unit', runTimeoutMs: 500 },
      cores: 4,
      write: (text) => events.push(`write ${text.trim()}`),
      startSampler: () => () => [1],
      spawnChild: () =>
        new Promise((resolve) => {
          child.exit = resolve
        }),
      interruptedBy: () => null,
      setTimer: (ms, fn) => {
        timers.set(ms, fn)
        return () => timers.delete(ms)
      },
      killChild: (signal) => {
        events.push(`kill ${signal}`)
        if (exitsOn.includes(signal)) child.exit({ code: null, signal })
      },
    }
    const fire = (ms) => timers.get(ms)?.()
    return { deps, events, timers, child, fire }
  }

  test('stops a run that passes its cap, prints the summary, exits 124 and releases', async () => {
    const { deps, events, timers, fire } = setup()
    const run = runTests(deps)
    await settle()
    fire(500)
    expect(await run).toBe(RUN_TIMED_OUT)
    expect(events).toEqual([
      'write test-run: the unit run passed its 500 ms limit (AIE_UNIT_RUN_TIMEOUT_MS); stopping it',
      'kill SIGTERM',
      'write cpu: load peak 1.00, avg 1.00 over 1 sample, 4 cores',
      'release',
    ])
    expect(timers.size).toBe(0)
  })

  test('kills a child that ignores SIGTERM after the grace period', async () => {
    const { deps, events, timers, fire } = setup({ exitsOn: ['SIGKILL'] })
    const run = runTests(deps)
    await settle()
    fire(500)
    expect(events).not.toContain('release')
    fire(KILL_GRACE_MS)
    expect(await run).toBe(RUN_TIMED_OUT)
    expect(events.filter((event) => event.startsWith('kill'))).toEqual([
      'kill SIGTERM',
      'kill SIGKILL',
    ])
    expect(events.at(-1)).toBe('release')
    expect(timers.size).toBe(0)
  })

  test('a child that exits 0 after the cap fires still reports the timeout', async () => {
    const { deps, events, timers, child, fire } = setup({ exitsOn: [] })
    const run = runTests(deps)
    await settle()
    fire(500)
    expect(events).toContain('kill SIGTERM')
    child.exit({ code: 0, signal: null })
    expect(await run).toBe(RUN_TIMED_OUT)
    expect(timers.size).toBe(0)
    expect(events.at(-1)).toBe('release')
  })

  test('a child that exits non-zero after the cap fires reports the timeout', async () => {
    const { deps, child, fire } = setup({ exitsOn: [] })
    const run = runTests(deps)
    await settle()
    fire(500)
    child.exit({ code: 1, signal: null })
    expect(await run).toBe(RUN_TIMED_OUT)
  })

  test('a run that ends in time clears the cap and keeps its exit code', async () => {
    const { deps, events, timers, child } = setup()
    const run = runTests(deps)
    await settle()
    expect([...timers.keys()]).toEqual([500])
    child.exit({ code: 0, signal: null })
    expect(await run).toBe(0)
    expect(timers.size).toBe(0)
    expect(events.some((event) => event.startsWith('kill'))).toBe(false)
  })

  test('a run with no cap sets no timer', async () => {
    const { deps, timers, child } = setup()
    const run = runTests({ ...deps, runCap: null })
    await settle()
    expect(timers.size).toBe(0)
    child.exit({ code: 2, signal: null })
    expect(await run).toBe(2)
  })
})

const CLI_PATH = fileURLToPath(new URL('./test-run-cli.js', import.meta.url))
const CPU_LINE = /^cpu: load peak \d+\.\d\d, avg \d+\.\d\d over (\d+) samples?, \d+ cores$/m

const SPAWN_TEST_TIMEOUT_MS = 20_000
// A synchronous spawn blocks the test timeout, so it carries its own, shorter one.
const SPAWN_SYNC_TIMEOUT_MS = 15_000

describe('test-run CLI', { timeout: SPAWN_TEST_TIMEOUT_MS }, () => {
  // One temp dir for the block, emptied before each test. A test's runner is killed, and its exit
  // awaited, when the test finishes, so nothing it writes outlives the emptying.
  const root = mkdtempSync(join(tmpdir(), 'aie-run-test-'))

  const cliEnv = (extra = {}) => ({ PATH: process.env.PATH, AIE_LOCK_DIR: root, ...extra })
  const e2eLock = () => join(root, `aie-e2e-${process.getuid()}.lock`)
  const holdLock = (pid = process.pid) => {
    mkdirSync(e2eLock())
    writeFileSync(join(e2eLock(), 'pid'), `${pid}\n`)
  }
  const marker = (name) => join(root, name)
  const nodeArgs = (script) => [process.execPath, '-e', script]

  const runSync = (argv, env) =>
    spawnSync(process.execPath, [CLI_PATH, ...argv], {
      encoding: 'utf8',
      env: cliEnv(env),
      timeout: SPAWN_SYNC_TIMEOUT_MS,
      killSignal: 'SIGKILL',
    })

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
    onTestFinished(async () => {
      child.kill('SIGKILL')
      await done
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

  beforeEach(() => {
    readdirSync(root).forEach((name) => rmSync(join(root, name), { recursive: true, force: true }))
  })
  afterAll(() => {
    rmSync(root, { recursive: true, force: true })
  })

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
    const result = runSync(['--lock', 'e2e', '--', join(root, 'no-such-command')])
    expect(result.status).toBe(127)
    expect(result.stderr).toContain(`cannot run ${join(root, 'no-such-command')}`)
    expect(existsSync(e2eLock())).toBe(false)
  })

  test('stops a hung run at its cap, exits 124 and frees the lock', () => {
    const result = runSync(['--lock', 'e2e', '--', ...nodeArgs('setTimeout(() => {}, 15000)')], {
      AIE_E2E_RUN_TIMEOUT_MS: '300',
    })
    expect(result.status).toBe(124)
    expect(result.stderr).toContain('passed its 300 ms limit (AIE_E2E_RUN_TIMEOUT_MS)')
    expect(result.stderr).toMatch(CPU_LINE)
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

  test('waits once for a held lock, then runs after release and frees the lock', async () => {
    holdLock()
    const run = runAsync(['--lock', 'e2e', '--', ...nodeArgs('process.exit(0)')])
    await waitFor(() => run.output.stderr.includes('waiting for the e2e test lock'))
    rmSync(e2eLock(), { recursive: true })
    const result = await run.done
    expect(result.status).toBe(0)
    expect(result.stderr.match(/waiting for the e2e test lock/g)).toHaveLength(1)
    expect(result.stderr).toMatch(CPU_LINE)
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
    const exitNow = marker('exit-now')
    // The child exits by SIGTERM only once the test writes exit-now, and gives up after 15 s so a
    // failed run never leaves it behind.
    const script = [
      "const fs = require('fs')",
      'const deadline = Date.now() + 15000',
      `process.on('SIGTERM', () => { fs.writeFileSync(${JSON.stringify(got)}, '')`,
      '  const poll = setInterval(() => {',
      `    if (fs.existsSync(${JSON.stringify(exitNow)}) || Date.now() > deadline) {`,
      "      clearInterval(poll); process.removeAllListeners('SIGTERM'); process.kill(process.pid, 'SIGTERM')",
      '    }',
      '  }, 20) })',
      `fs.writeFileSync(${JSON.stringify(started)}, '')`,
      'setTimeout(() => process.exit(3), 15000)',
    ].join('\n')
    const run = runAsync(['--lock', 'e2e', '--', ...nodeArgs(script)])
    await waitFor(() => existsSync(started))
    run.child.kill('SIGTERM')
    await waitFor(() => existsSync(got))
    expect(existsSync(e2eLock())).toBe(true)
    writeFileSync(exitNow, '')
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
    ['test:coverage', `${RUNNER} --lock unit -- vitest run --coverage`],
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

  test('targeted unit scripts stay unlocked', () => {
    const unlocked = Object.entries(PACKAGE.scripts).filter(([name]) =>
      name.startsWith('test:gate:'),
    )
    expect(unlocked.length).toBeGreaterThan(1)
    unlocked.forEach(([name, command]) => {
      expect(command, name).toMatch(/^vitest run/)
    })
  })
})
