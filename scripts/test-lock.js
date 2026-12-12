import {
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { MS_PER_MINUTE } from './duration.js'
import { parsePositiveInteger, positiveIntegerOr } from './positive-integer.js'

// A machine-wide lock so only one full suite of each kind (unit, e2e) runs at a time across
// git worktrees. The lock is a directory: mkdir is atomic, so exactly one run creates it. It holds
// a `pid` file naming the holder, so a lock left by a dead process can be taken over.

// Longer than the longest default run cap plus its kill grace, so a waiter outlasts a hung holder.
export const DEFAULT_LOCK_TIMEOUT_MS = 35 * MS_PER_MINUTE
export const POLL_MS = 1000
// A fresh lock has no pid file for a moment after mkdir; it is not stale until this old.
export const PID_WRITE_GRACE_MS = 5000
// A takeover guard left by a crashed process is cleared once this old.
export const GUARD_STALE_MS = 10_000

export const HOLDER = { FREE: 'free', HELD: 'held', STALE: 'stale' }
export const LOCK_FAILURE = { TIMEOUT: 'timeout', ABORTED: 'aborted' }

const PID_FILE = 'pid'

// The user id keeps users on a shared /tmp from blocking each other; one user's worktrees share it.
export const lockDir = ({ env, tmpdir, name, uid }) =>
  join(
    env.AIE_LOCK_DIR || tmpdir,
    uid === undefined ? `aie-${name}.lock` : `aie-${name}-${uid}.lock`,
  )

export const LOCK_TIMEOUT_ENV = 'AIE_LOCK_TIMEOUT_MS'
export const lockTimeout = (env) =>
  positiveIntegerOr(env[LOCK_TIMEOUT_ENV], DEFAULT_LOCK_TIMEOUT_MS)

// Signal 0 checks for a process without touching it. EPERM means it exists but is not ours.
export const isPidAlive = (pid, kill = process.kill) => {
  try {
    kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}

export const lockAge = (dir, now = Date.now) => now() - statSync(dir).mtimeMs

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
    return parsePositiveInteger(readFileSync(join(dir, PID_FILE), 'utf8').trim())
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

// A lock dir only ever holds the pid file and its temp name. Removing those by name, then the empty
// dir, means a dir someone else filled is never walked; it just fails to remove. A symlink in the
// lock's place is refused. The check and the removal are separate calls, so a user who can swap
// the entry in between could still aim the two removals at files named pid or pid.tmp elsewhere;
// Node has no no-follow unlink, so that narrow race is accepted.
const removeDir = (dir) => {
  if (lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink()) {
    throw Object.assign(new Error(`lock path is a symlink: ${dir}`), { code: 'ELOOP' })
  }
  rmSync(join(dir, PID_FILE), { force: true })
  rmSync(join(dir, `${PID_FILE}.tmp`), { force: true })
  try {
    rmdirSync(dir)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}

// Another user's lock on a shared /tmp can't be removed; leave it and keep waiting.
const tryRemoveDir = (dir) => {
  try {
    removeDir(dir)
  } catch {
    // The next poll sees the lock still there and waits.
  }
}

// The pid file is written to a temp name and renamed, so a reader never sees a partial PID. If the
// write fails, the half-made lock is removed rather than left for others to wait out.
const writePid = (dir, pid) => {
  try {
    writeFileSync(join(dir, `${PID_FILE}.tmp`), `${pid}\n`)
    renameSync(join(dir, `${PID_FILE}.tmp`), join(dir, PID_FILE))
  } catch (error) {
    tryRemoveDir(dir)
    throw error
  }
}

const tryCreate = (dir, pid) => {
  if (!tryMkdir(dir)) return false
  writePid(dir, pid)
  return true
}

// free: no lock. held: a live holder, or a fresh lock still writing its PID. stale: safe to clear.
export const holderState = ({ dir, isAlive, ageOf, graceMs }) => {
  const holderPid = readPid(dir)
  if (holderPid !== null)
    return { state: isAlive(holderPid) ? HOLDER.HELD : HOLDER.STALE, holderPid }
  const age = safeAge(ageOf, dir)
  if (age === null) return { state: HOLDER.FREE, holderPid: null }
  return { state: age >= graceMs ? HOLDER.STALE : HOLDER.HELD, holderPid: null }
}

// Only the run holding the takeover guard may clear a stale lock, and it re-checks first, so a
// lock another waiter has just created is never removed. The guard names its owner, so a run
// whose stale guard was cleared and re-taken never removes the new owner's guard. A guard is
// cleared only when it is old and its owner is gone; the next poll then tries to take it.
// Clearing an abandoned guard is check-then-remove: if two waiters see the same crashed guard,
// one may remove a guard the other has just re-taken, and two runs can overlap once. That needs a
// crash mid-takeover plus near-simultaneous waiters; the cost is one doubled test run, so it is
// accepted rather than adding a rename protocol.
const guardIsAbandoned = ({ guard, isAlive, ageOf }) => {
  const guardAge = safeAge(ageOf, guard)
  if (guardAge === null || guardAge < GUARD_STALE_MS) return false
  const owner = readPid(guard)
  return owner === null || !isAlive(owner)
}

const takeOver = ({ dir, pid, isAlive, ageOf, graceMs, beforeTakeover }) => {
  const guard = `${dir}.takeover`
  if (!tryCreate(guard, pid)) {
    if (guardIsAbandoned({ guard, isAlive, ageOf })) tryRemoveDir(guard)
    return
  }
  try {
    beforeTakeover()
    if (holderState({ dir, isAlive, ageOf, graceMs }).state === HOLDER.STALE) tryRemoveDir(dir)
  } finally {
    if (readPid(guard) === pid) tryRemoveDir(guard)
  }
}

// Resolves after ms, or at once when abortSignal aborts. The abort listener is removed when the
// timer fires, so a long poll loop on one signal doesn't pile up listeners.
export const abortableSleep = (ms, abortSignal) =>
  new Promise((resolve) => {
    if (abortSignal?.aborted) {
      resolve()
      return
    }
    const onAbort = () => {
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(() => {
      abortSignal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    abortSignal?.addEventListener('abort', onAbort, { once: true })
  })

// pid is this run's own PID. Resolves { acquired: true }, or
// { acquired: false, reason: LOCK_FAILURE.*, holderPid }. onWait(holderPid) is called once, the
// first time the run has to wait.
export const acquireLock = async ({
  dir,
  pid,
  timeoutMs,
  isAlive = isPidAlive,
  ageOf = lockAge,
  pollMs = POLL_MS,
  graceMs = PID_WRITE_GRACE_MS,
  now = Date.now,
  sleep = abortableSleep,
  onWait = () => {},
  abortSignal,
  beforeTakeover = () => {},
}) => {
  const startedAt = now()
  let hasReportedWait = false
  for (;;) {
    if (abortSignal?.aborted) {
      return { acquired: false, reason: LOCK_FAILURE.ABORTED, holderPid: readPid(dir) }
    }
    if (tryCreate(dir, pid)) return { acquired: true }
    const holder = holderState({ dir, isAlive, ageOf, graceMs })
    if (holder.state === HOLDER.FREE) {
      // Released between the mkdir and the read: retry once now, then wait like any other poll,
      // so a path that never resolves can't spin without yielding or timing out.
      if (tryCreate(dir, pid)) return { acquired: true }
    } else if (holder.state === HOLDER.STALE) {
      takeOver({ dir, pid, isAlive, ageOf, graceMs, beforeTakeover })
      if (tryCreate(dir, pid)) return { acquired: true }
    } else if (!hasReportedWait) {
      // A lost takeover race is not reported: the next poll names the winner instead.
      onWait(holder.holderPid)
      hasReportedWait = true
    }
    if (now() - startedAt >= timeoutMs) {
      return { acquired: false, reason: LOCK_FAILURE.TIMEOUT, holderPid: holder.holderPid }
    }
    await sleep(pollMs, abortSignal)
  }
}

// Removes the lock only if it names this pid, so a run never clears another run's lock.
export const releaseLock = ({ dir, pid }) => {
  if (readPid(dir) !== pid) return false
  removeDir(dir)
  return true
}
