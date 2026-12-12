import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, describe, expect, test, vi } from 'vitest'
import {
  DEFAULT_LOCK_TIMEOUT_MS,
  GUARD_STALE_MS,
  HOLDER,
  LOCK_FAILURE,
  PID_WRITE_GRACE_MS,
  abortableSleep,
  acquireLock,
  holderState,
  isPidAlive,
  lockAge,
  lockDir,
  lockTimeout,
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

describe('lockDir', () => {
  test('names the lock after its kind and user under the temp dir', () => {
    expect(lockDir({ env: {}, tmpdir: '/tmp', name: 'unit', uid: 501 })).toBe(
      '/tmp/aie-unit-501.lock',
    )
    expect(lockDir({ env: {}, tmpdir: '/tmp', name: 'e2e', uid: 501 })).toBe(
      '/tmp/aie-e2e-501.lock',
    )
  })

  test('omits the user where the platform has no uid', () => {
    expect(lockDir({ env: {}, tmpdir: '/tmp', name: 'e2e' })).toBe('/tmp/aie-e2e.lock')
  })

  test('AIE_LOCK_DIR overrides the parent dir', () => {
    expect(lockDir({ env: { AIE_LOCK_DIR: '/locks' }, tmpdir: '/tmp', name: 'e2e', uid: 0 })).toBe(
      '/locks/aie-e2e-0.lock',
    )
  })
})

describe('lockTimeout', () => {
  test('defaults to 35 minutes', () => {
    expect(lockTimeout({})).toBe(2_100_000)
    expect(DEFAULT_LOCK_TIMEOUT_MS).toBe(2_100_000)
  })

  test('reads AIE_LOCK_TIMEOUT_MS', () => {
    expect(lockTimeout({ AIE_LOCK_TIMEOUT_MS: '500' })).toBe(500)
  })

  test.each([['0'], ['-5'], ['abc'], [''], ['1e3'], [' 5 ']])(
    'uses the default for %j',
    (value) => {
      expect(lockTimeout({ AIE_LOCK_TIMEOUT_MS: value })).toBe(DEFAULT_LOCK_TIMEOUT_MS)
    },
  )
})

describe('isPidAlive', () => {
  test('is true for this process', () => {
    expect(isPidAlive(process.pid)).toBe(true)
  })

  test('counts EPERM as alive and ESRCH as dead', () => {
    const throwing = (code) => () => {
      throw Object.assign(new Error(code), { code })
    }
    expect(isPidAlive(1, throwing('EPERM'))).toBe(true)
    expect(isPidAlive(1, throwing('ESRCH'))).toBe(false)
  })
})

describe('abortableSleep', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  test('resolves after the delay and leaves no listener behind', async () => {
    vi.useFakeTimers()
    const controller = new AbortController()
    const removed = vi.spyOn(controller.signal, 'removeEventListener')
    const pending = abortableSleep(1000, controller.signal)
    await vi.advanceTimersByTimeAsync(1000)
    await pending
    expect(removed).toHaveBeenCalledWith('abort', expect.any(Function))
    expect(vi.getTimerCount()).toBe(0)
  })

  test('resolves at once and clears its timer when aborted', async () => {
    vi.useFakeTimers()
    const controller = new AbortController()
    const pending = abortableSleep(60_000, controller.signal)
    controller.abort()
    await pending
    expect(vi.getTimerCount()).toBe(0)
  })

  test('resolves at once for an already aborted signal', async () => {
    vi.useFakeTimers()
    const controller = new AbortController()
    controller.abort()
    await abortableSleep(60_000, controller.signal)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('with a lock directory', () => {
  // One temp dir for the block, emptied after each test.
  const baseRoot = mkdtempSync(join(tmpdir(), 'aie-lock-test-'))
  afterEach(() => {
    readdirSync(baseRoot).forEach((name) =>
      rmSync(join(baseRoot, name), { recursive: true, force: true }),
    )
  })
  afterAll(() => {
    rmSync(baseRoot, { recursive: true, force: true })
  })
  const dirFor = () => join(baseRoot, 'aie-e2e.lock')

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

  describe('lockAge', () => {
    test('measures from the directory mtime', () => {
      mkdirSync(dirFor())
      utimesSync(dirFor(), 1000, 1000)
      expect(lockAge(dirFor(), () => 11_000_000)).toBe(10_000_000)
    })
  })

  describe('holderState', () => {
    const state = (ageOf = () => 0) =>
      holderState({ dir: dirFor(), isAlive: aliveExcept(DEAD), ageOf, graceMs: PID_WRITE_GRACE_MS })

    test('is free when the lock vanished before it could be read', () => {
      const vanished = () => {
        throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
      }
      expect(state(vanished)).toEqual({ state: HOLDER.FREE, holderPid: null })
    })

    test.each([['abc'], ['0'], ['']])('treats pid file content %j as no PID', (content) => {
      mkdirSync(dirFor())
      writeFileSync(join(dirFor(), 'pid'), content)
      expect(state()).toEqual({ state: HOLDER.HELD, holderPid: null })
      expect(state(() => PID_WRITE_GRACE_MS)).toEqual({ state: HOLDER.STALE, holderPid: null })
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
      const onWait = vi.fn()
      const polls = { count: 0 }
      const sleep = async () => {
        polls.count += 1
        if (polls.count === 3) releaseLock({ dir: dirFor(), pid: OTHER })
      }
      expect(await acquire({ sleep, onWait })).toEqual({ acquired: true })
      expect(polls.count).toBe(3)
      expect(onWait.mock.calls).toEqual([[OTHER]])
      expect(pidIn(dirFor())).toBe(`${ME}\n`)
    })

    test('takes over a lock whose holder is dead, without waiting', async () => {
      writeLock(dirFor(), DEAD)
      const onWait = vi.fn()
      expect(await acquire({ onWait })).toEqual({ acquired: true })
      expect(onWait).not.toHaveBeenCalled()
      expect(pidIn(dirFor())).toBe(`${ME}\n`)
    })

    test('does not steal a fresh lock that has no PID yet', async () => {
      mkdirSync(dirFor())
      const onWait = vi.fn()
      const result = await acquire({ ageOf: () => PID_WRITE_GRACE_MS - 1, timeoutMs: 3000, onWait })
      expect(result).toEqual({ acquired: false, reason: LOCK_FAILURE.TIMEOUT, holderPid: null })
      expect(onWait.mock.calls).toEqual([[null]])
      expect(existsSync(dirFor())).toBe(true)
    })

    test('treats a PID-less lock as stale once it reaches the grace period', async () => {
      mkdirSync(dirFor())
      expect(await acquire({ ageOf: () => PID_WRITE_GRACE_MS })).toEqual({ acquired: true })
    })

    // A rival waiter that also finds the lock stale while this run holds the takeover guard.
    const takeOverWithRival = async () => {
      writeLock(dirFor(), DEAD)
      const rival = { result: null }
      const beforeTakeover = () => {
        rival.result = acquire({ pid: OTHER, timeoutMs: 0 })
      }
      const result = await acquire({ beforeTakeover })
      return { result, rivalResult: await rival.result }
    }

    test('the waiter holding the takeover guard ends up with the lock', async () => {
      const { result } = await takeOverWithRival()
      expect(result).toEqual({ acquired: true })
      expect(pidIn(dirFor())).toBe(`${ME}\n`)
    })

    test('a rival that finds the guard taken clears nothing and times out on the dead holder', async () => {
      const { rivalResult } = await takeOverWithRival()
      expect(rivalResult).toEqual({
        acquired: false,
        reason: LOCK_FAILURE.TIMEOUT,
        holderPid: DEAD,
      })
    })

    test('the takeover re-check spares a lock created after the stale read', async () => {
      writeLock(dirFor(), DEAD)
      const beforeTakeover = () => {
        rmSync(dirFor(), { recursive: true })
        writeLock(dirFor(), OTHER)
      }
      const result = await acquire({ beforeTakeover, timeoutMs: 0 })
      expect(result).toEqual({ acquired: false, reason: LOCK_FAILURE.TIMEOUT, holderPid: DEAD })
      expect(pidIn(dirFor())).toBe(`${OTHER}\n`)
    })

    test('clears a takeover guard left by a crashed process', async () => {
      writeLock(dirFor(), DEAD)
      writeLock(`${dirFor()}.takeover`, DEAD)
      const ageOf = (path) => (path.endsWith('.takeover') ? GUARD_STALE_MS : 0)
      expect(await acquire({ ageOf })).toEqual({ acquired: true })
      expect(existsSync(`${dirFor()}.takeover`)).toBe(false)
    })

    test('never removes a takeover guard that another run has re-taken', async () => {
      writeLock(dirFor(), DEAD)
      const beforeTakeover = () => {
        rmSync(`${dirFor()}.takeover`, { recursive: true })
        writeLock(`${dirFor()}.takeover`, OTHER)
      }
      await acquire({ beforeTakeover })
      expect(pidIn(`${dirFor()}.takeover`)).toBe(`${OTHER}\n`)
    })

    test('keeps a guard whose owner is still alive, however old', async () => {
      writeLock(dirFor(), DEAD)
      writeLock(`${dirFor()}.takeover`, OTHER)
      const ageOf = (path) => (path.endsWith('.takeover') ? GUARD_STALE_MS : 0)
      const result = await acquire({ ageOf, timeoutMs: 0 })
      expect(result).toMatchObject({ acquired: false, reason: LOCK_FAILURE.TIMEOUT })
      expect(pidIn(`${dirFor()}.takeover`)).toBe(`${OTHER}\n`)
    })

    test('a lock that always reads as free still waits and times out', async () => {
      // mkdir keeps failing with EEXIST while the lock can't be read, like a dangling symlink.
      mkdirSync(dirFor())
      const vanishing = () => {
        throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
      }
      const { now, sleep, clock } = fakeClock()
      const result = await acquire({ ageOf: vanishing, now, sleep, timeoutMs: 3000, pollMs: 1000 })
      expect(result).toEqual({ acquired: false, reason: LOCK_FAILURE.TIMEOUT, holderPid: null })
      expect(clock.time).toBe(3000)
    })

    test('never removes files through a lock path that is a symlink', async () => {
      const target = join(baseRoot, 'elsewhere')
      writeLock(target, DEAD)
      symlinkSync(target, dirFor())
      const result = await acquire({ timeoutMs: 0 })
      expect(result).toMatchObject({ acquired: false, reason: LOCK_FAILURE.TIMEOUT })
      expect(pidIn(target)).toBe(`${DEAD}\n`)
    })

    test('leaves a stale lock it cannot empty and times out instead of throwing', async () => {
      // A lock dir only ever holds the pid file; anything else means it isn't ours to walk.
      writeLock(dirFor(), DEAD)
      writeFileSync(join(dirFor(), 'planted'), '')
      const result = await acquire({ timeoutMs: 0 })
      expect(result).toMatchObject({ acquired: false, reason: LOCK_FAILURE.TIMEOUT })
      expect(existsSync(join(dirFor(), 'planted'))).toBe(true)
    })

    test('rethrows errors other than an existing lock', async () => {
      const missingParent = join(baseRoot, 'missing', 'x.lock')
      await expect(acquire({ dir: missingParent })).rejects.toMatchObject({ code: 'ENOENT' })
    })

    test('times out once elapsed time reaches the timeout, measured from the start', async () => {
      writeLock(dirFor(), OTHER)
      const { now, sleep, clock } = fakeClock()
      clock.time = 500
      const result = await acquire({ now, sleep, timeoutMs: 3000, pollMs: 1000 })
      expect(result).toEqual({ acquired: false, reason: LOCK_FAILURE.TIMEOUT, holderPid: OTHER })
      expect(clock.time).toBe(3500)
    })

    test('stops waiting when aborted', async () => {
      writeLock(dirFor(), OTHER)
      const controller = new AbortController()
      const sleep = async () => controller.abort()
      const result = await acquire({ sleep, abortSignal: controller.signal })
      expect(result).toEqual({ acquired: false, reason: LOCK_FAILURE.ABORTED, holderPid: OTHER })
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
})
