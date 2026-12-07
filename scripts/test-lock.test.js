import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import {
  DEFAULT_TIMEOUT_MS,
  GRACE_MS,
  GUARD_STALE_MS,
  abortableSleep,
  acquireLock,
  holderState,
  lockDir,
  lockTimeout,
  pidAlive,
  releaseLock,
} from './test-lock.js'

const ME = 1001
const OTHER = 2002
const DEAD = 3003

const fakeClock = () => {
  const clock = { time: 0 }
  return {
    now: () => clock.time,
    sleep: async (ms) => {
      clock.time += ms
    },
    clock,
  }
}

const aliveExcept =
  (...dead) =>
  (pid) =>
    !dead.includes(pid)

const writeLock = (dir, pid) => {
  mkdirSync(dir)
  writeFileSync(join(dir, 'pid'), `${pid}\n`)
}

const pidIn = (dir) => readFileSync(join(dir, 'pid'), 'utf8')

const baseRoot = { path: '' }
beforeEach(() => {
  baseRoot.path = mkdtempSync(join(tmpdir(), 'aie-lock-test-'))
})
afterEach(() => {
  rmSync(baseRoot.path, { recursive: true, force: true })
})
const dirFor = () => join(baseRoot.path, 'aie-e2e.lock')

const acquire = (overrides) => {
  const { now, sleep } = fakeClock()
  return acquireLock({
    dir: dirFor(),
    pid: ME,
    timeoutMs: 10_000,
    isAlive: aliveExcept(DEAD),
    ageOf: () => 0,
    now,
    sleep,
    ...overrides,
  })
}

describe('lockDir', () => {
  test('names the lock after its kind under the temp dir', () => {
    expect(lockDir({ env: {}, tmpdir: '/tmp', name: 'unit' })).toBe('/tmp/aie-unit.lock')
    expect(lockDir({ env: {}, tmpdir: '/tmp', name: 'e2e' })).toBe('/tmp/aie-e2e.lock')
  })

  test('AIE_LOCK_DIR overrides the parent dir', () => {
    expect(lockDir({ env: { AIE_LOCK_DIR: '/locks' }, tmpdir: '/tmp', name: 'e2e' })).toBe(
      '/locks/aie-e2e.lock',
    )
  })
})

describe('lockTimeout', () => {
  test('defaults to 30 minutes', () => {
    expect(lockTimeout({})).toBe(1_800_000)
    expect(DEFAULT_TIMEOUT_MS).toBe(1_800_000)
  })

  test('reads AIE_LOCK_TIMEOUT_MS', () => {
    expect(lockTimeout({ AIE_LOCK_TIMEOUT_MS: '500' })).toBe(500)
  })

  test.each([['0'], ['-5'], ['abc'], [''], ['1e3'], [' 5 ']])(
    'uses the default for %j',
    (value) => {
      expect(lockTimeout({ AIE_LOCK_TIMEOUT_MS: value })).toBe(DEFAULT_TIMEOUT_MS)
    },
  )
})

describe('pidAlive', () => {
  test('is true for this process', () => {
    expect(pidAlive(process.pid)).toBe(true)
  })

  test('counts EPERM as alive and ESRCH as dead', () => {
    const throwing = (code) => () => {
      throw Object.assign(new Error(code), { code })
    }
    expect(pidAlive(1, throwing('EPERM'))).toBe(true)
    expect(pidAlive(1, throwing('ESRCH'))).toBe(false)
  })
})

describe('acquireLock and releaseLock', () => {
  test('takes a free lock naming its PID, and release removes it', async () => {
    expect(await acquire()).toEqual({ acquired: true })
    expect(pidIn(dirFor())).toBe(`${ME}\n`)
    expect(releaseLock({ dir: dirFor(), pid: ME })).toBe(true)
    expect(existsSync(dirFor())).toBe(false)
  })

  test('waits for a live holder, reports once, and acquires after release', async () => {
    writeLock(dirFor(), OTHER)
    const waits = []
    const polls = { count: 0 }
    const sleep = async () => {
      polls.count += 1
      if (polls.count === 3) releaseLock({ dir: dirFor(), pid: OTHER })
    }
    const result = await acquire({ sleep, onWait: (pid) => waits.push(pid) })
    expect(result).toEqual({ acquired: true })
    expect(polls.count).toBe(3)
    expect(waits).toEqual([OTHER])
    expect(pidIn(dirFor())).toBe(`${ME}\n`)
  })

  test('takes over a lock whose holder is dead, without waiting', async () => {
    writeLock(dirFor(), DEAD)
    const waits = []
    expect(await acquire({ onWait: (pid) => waits.push(pid) })).toEqual({ acquired: true })
    expect(waits).toEqual([])
    expect(pidIn(dirFor())).toBe(`${ME}\n`)
  })

  test('does not steal a fresh lock that has no PID yet', async () => {
    mkdirSync(dirFor())
    const waits = []
    const result = await acquire({
      ageOf: () => GRACE_MS - 1,
      timeoutMs: 3000,
      onWait: (pid) => waits.push(pid),
    })
    expect(result).toEqual({ acquired: false, reason: 'timeout', pid: null })
    expect(waits).toEqual([null])
    expect(existsSync(dirFor())).toBe(true)
  })

  test('treats a PID-less lock as stale once it reaches the grace period', async () => {
    mkdirSync(dirFor())
    expect(await acquire({ ageOf: () => GRACE_MS })).toEqual({ acquired: true })
  })

  test('only one waiter takes over a stale lock', async () => {
    writeLock(dirFor(), DEAD)
    const dir = dirFor()
    // While waiter A holds the takeover guard, waiter B also finds the lock stale.
    const inner = { result: null }
    const beforeTakeover = () => {
      expect(
        holderState({ dir, isAlive: aliveExcept(DEAD), ageOf: () => 0, graceMs: GRACE_MS }),
      ).toEqual({ state: 'stale', pid: DEAD })
      inner.result = acquire({ pid: OTHER, timeoutMs: 0 })
    }
    expect(await acquire({ beforeTakeover })).toEqual({ acquired: true })
    // B lost the guard, so it could not clear anything, and timed out naming the dead holder.
    expect(await inner.result).toEqual({ acquired: false, reason: 'timeout', pid: DEAD })
    expect(pidIn(dir)).toBe(`${ME}\n`)
  })

  test('the takeover re-check spares a lock created after the stale read', async () => {
    writeLock(dirFor(), DEAD)
    const dir = dirFor()
    const beforeTakeover = () => {
      rmSync(dir, { recursive: true })
      writeLock(dir, OTHER)
    }
    const result = await acquire({ beforeTakeover, timeoutMs: 0 })
    expect(result).toEqual({ acquired: false, reason: 'timeout', pid: DEAD })
    expect(pidIn(dir)).toBe(`${OTHER}\n`)
  })

  test('clears a takeover guard left by a crashed process', async () => {
    writeLock(dirFor(), DEAD)
    mkdirSync(`${dirFor()}.takeover`)
    const ageOf = (path) => (path.endsWith('.takeover') ? GUARD_STALE_MS : 0)
    expect(await acquire({ ageOf })).toEqual({ acquired: true })
    expect(existsSync(`${dirFor()}.takeover`)).toBe(false)
  })

  test('times out once elapsed time reaches the timeout, measured from the start', async () => {
    writeLock(dirFor(), OTHER)
    const { now, sleep, clock } = fakeClock()
    clock.time = 500
    const result = await acquire({ now, sleep, timeoutMs: 3000, pollMs: 1000 })
    expect(result).toEqual({ acquired: false, reason: 'timeout', pid: OTHER })
    expect(clock.time).toBe(3500)
  })

  test('stops waiting when aborted', async () => {
    writeLock(dirFor(), OTHER)
    const controller = new AbortController()
    const sleep = async () => controller.abort()
    const result = await acquire({ sleep, signal: controller.signal })
    expect(result).toEqual({ acquired: false, reason: 'aborted', pid: OTHER })
    expect(pidIn(dirFor())).toBe(`${OTHER}\n`)
  })

  test('release of a missing lock is a no-op', () => {
    expect(releaseLock({ dir: dirFor(), pid: ME })).toBe(false)
    expect(existsSync(dirFor())).toBe(false)
  })

  test("release never removes another run's lock", () => {
    writeLock(dirFor(), OTHER)
    expect(releaseLock({ dir: dirFor(), pid: ME })).toBe(false)
    expect(pidIn(dirFor())).toBe(`${OTHER}\n`)
  })
})

describe('abortableSleep', () => {
  test('resolves early when aborted', async () => {
    const controller = new AbortController()
    const started = Date.now()
    const pending = abortableSleep(60_000, controller.signal)
    controller.abort()
    await pending
    expect(Date.now() - started).toBeLessThan(1000)
  })
})
