import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// A machine-wide lock so only one full suite of each kind (unit, e2e) runs at a time across
// git worktrees. The lock is a directory: mkdir is atomic, so exactly one run creates it. It holds
// a `pid` file naming the holder, so a lock left by a dead process can be taken over.

export const DEFAULT_TIMEOUT_MS = 30 * 60 * 1000
export const POLL_MS = 1000
// A fresh lock has no pid file for a moment after mkdir; it is not stale until this old.
export const GRACE_MS = 5000
// A takeover guard left by a crashed process is cleared once this old.
export const GUARD_STALE_MS = 10_000

const PID_FILE = 'pid'
const POSITIVE_INTEGER = /^[1-9]\d*$/

export const lockDir = ({ env, tmpdir, name }) =>
  join(env.AIE_LOCK_DIR || tmpdir, `aie-${name}.lock`)

export const lockTimeout = (env) => {
  const value = env.AIE_LOCK_TIMEOUT_MS
  return typeof value === 'string' && POSITIVE_INTEGER.test(value)
    ? Number(value)
    : DEFAULT_TIMEOUT_MS
}

// Signal 0 checks for a process without touching it. EPERM means it exists but is not ours.
export const pidAlive = (pid, kill = process.kill) => {
  try {
    kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}

export const lockAge = (dir) => Date.now() - statSync(dir).mtimeMs

const tryMkdir = (dir) => {
  try {
    mkdirSync(dir)
    return true
  } catch (error) {
    if (error.code === 'EEXIST') return false
    throw error
  }
}

const readPid = (dir) => {
  try {
    const text = readFileSync(join(dir, PID_FILE), 'utf8').trim()
    return POSITIVE_INTEGER.test(text) ? Number(text) : null
  } catch {
    return null
  }
}

const safeAge = (ageOf, dir) => {
  try {
    return ageOf(dir)
  } catch {
    return null
  }
}

const removeDir = (dir) => rmSync(dir, { recursive: true, force: true })

// The pid file is written to a temp name and renamed, so a reader never sees a partial PID.
const tryCreate = (dir, pid) => {
  if (!tryMkdir(dir)) return false
  writeFileSync(join(dir, `${PID_FILE}.tmp`), `${pid}\n`)
  renameSync(join(dir, `${PID_FILE}.tmp`), join(dir, PID_FILE))
  return true
}

// free: no lock. held: a live holder, or a fresh lock still writing its PID. stale: safe to clear.
export const holderState = ({ dir, isAlive, ageOf, graceMs }) => {
  const pid = readPid(dir)
  if (pid !== null) return { state: isAlive(pid) ? 'held' : 'stale', pid }
  const age = safeAge(ageOf, dir)
  if (age === null) return { state: 'free', pid: null }
  return { state: age >= graceMs ? 'stale' : 'held', pid: null }
}

// Only the run holding the takeover guard may clear a stale lock, and it re-checks first, so a
// lock another waiter has just created is never removed.
const takeOver = ({ dir, isAlive, ageOf, graceMs, beforeTakeover }) => {
  const guard = `${dir}.takeover`
  if (!tryMkdir(guard)) {
    const guardAge = safeAge(ageOf, guard)
    if (guardAge !== null && guardAge >= GUARD_STALE_MS) removeDir(guard)
    return
  }
  try {
    beforeTakeover()
    if (holderState({ dir, isAlive, ageOf, graceMs }).state === 'stale') removeDir(dir)
  } finally {
    removeDir(guard)
  }
}

export const abortableSleep = (ms, signal) =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        resolve()
      },
      { once: true },
    )
  })

// Resolves { acquired: true }, or { acquired: false, reason: 'timeout' | 'aborted', pid } where
// pid is the holder. onWait(pid) is called once, the first time the run has to wait.
export const acquireLock = async ({
  dir,
  pid,
  timeoutMs,
  isAlive = pidAlive,
  ageOf = lockAge,
  pollMs = POLL_MS,
  graceMs = GRACE_MS,
  now = Date.now,
  sleep = abortableSleep,
  onWait = () => {},
  signal,
  beforeTakeover = () => {},
}) => {
  const start = now()
  let waiting = false
  for (;;) {
    if (signal?.aborted) return { acquired: false, reason: 'aborted', pid: readPid(dir) }
    if (tryCreate(dir, pid)) return { acquired: true }
    const holder = holderState({ dir, isAlive, ageOf, graceMs })
    if (holder.state === 'free') continue
    if (holder.state === 'stale') {
      takeOver({ dir, isAlive, ageOf, graceMs, beforeTakeover })
      if (tryCreate(dir, pid)) return { acquired: true }
    } else if (!waiting) {
      // A lost takeover race is not reported: the next poll names the winner instead.
      onWait(holder.pid)
      waiting = true
    }
    if (now() - start >= timeoutMs) return { acquired: false, reason: 'timeout', pid: holder.pid }
    await sleep(pollMs, signal)
  }
}

// Removes the lock only if it names this pid, so a run never clears another run's lock.
export const releaseLock = ({ dir, pid }) => {
  if (readPid(dir) !== pid) return false
  removeDir(dir)
  return true
}
