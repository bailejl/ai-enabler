import { constants } from 'node:os'
import { formatCpuSummary, summarizeLoad } from './cpu-summary.js'
import { positiveIntegerOr } from './positive-integer.js'
import { MS_PER_MINUTE, describeDuration } from './duration.js'
import { LOCK_FAILURE, LOCK_TIMEOUT_ENV } from './test-lock.js'

// Runs a test command, optionally under a machine-wide lock, and prints a CPU summary at the end.
// The lifecycle lives here with injected effects; test-run-cli.js only wires in the real ones.

export const LOCK_NAMES = ['unit', 'e2e']
export const USAGE = 'usage: node scripts/test-run-cli.js [--lock unit|e2e] -- <command> [args...]'
export const GENERIC_FAILURE = 1
export const USAGE_ERROR = 2
export const COMMAND_NOT_FOUND = 127
// Same code as coreutils `timeout`, so a capped run is told apart from a failing one.
export const RUN_TIMED_OUT = 124
// After SIGTERM at the cap, the child gets this long to exit before SIGKILL.
export const KILL_GRACE_MS = 10_000
export const DEFAULT_RUN_TIMEOUTS_MS = { unit: 15 * MS_PER_MINUTE, e2e: 30 * MS_PER_MINUTE }
// setTimeout fires at once for delays above this (about 24.8 days), so longer caps are refused.
export const MAX_TIMER_MS = 2 ** 31 - 1
// A shell reports a child killed by signal N as exit 128+N.
const SIGNAL_EXIT_OFFSET = 128

// Parses `[--lock <name>] -- <command> [args...]` into { lock, command, args } or { error }.
export const parseRunArgs = (argv) => {
  const separator = argv.indexOf('--')
  if (separator === -1) return { error: 'missing "--" before the command' }
  const options = argv.slice(0, separator)
  const [command, ...args] = argv.slice(separator + 1)
  if (!command) return { error: 'missing command after "--"' }
  if (options.length === 0) return { lock: null, command, args }
  if (options.length === 2 && options[0] === '--lock' && LOCK_NAMES.includes(options[1])) {
    return { lock: options[1], command, args }
  }
  return { error: `unknown options: ${options.join(' ')}` }
}

export const exitCodeOf = ({ code, signal }, signals = constants.signals) =>
  signal ? SIGNAL_EXIT_OFFSET + (signals[signal] ?? 0) : (code ?? GENERIC_FAILURE)

// SIGTERM and SIGHUP always go to the child. A terminal Ctrl-C already reaches the child through
// the process group, so SIGINT is passed on only when it repeats, as a force-quit. A lone SIGINT
// sent to the runner alone (kill -INT) therefore leaves the child running, and the lock held until
// it ends or hits its cap: scripts send SIGTERM.
export const shouldForward = ({ signal, interrupts, hasChild }) =>
  hasChild && (signal !== 'SIGINT' || interrupts > 1)

// A locked run is capped so a hung suite can't hold the lock forever.
export const runTimeoutEnv = (name) => `AIE_${name.toUpperCase()}_RUN_TIMEOUT_MS`
export const runTimeout = (env, name) => {
  const fallback = DEFAULT_RUN_TIMEOUTS_MS[name]
  const ms = positiveIntegerOr(env[runTimeoutEnv(name)], fallback)
  return ms > MAX_TIMER_MS ? fallback : ms
}

export const runTimeoutMessage = ({ name, runTimeoutMs }) =>
  `test-run: the ${name} run passed its ${describeDuration(runTimeoutMs)} limit ` +
  `(${runTimeoutEnv(name)}); stopping it`

const holderText = (holderPid) => `PID ${holderPid ?? 'unknown'}`

export const waitMessage = ({ name, holderPid, timeoutMs, dir }) =>
  `waiting for the ${name} test lock held by ${holderText(holderPid)}, up to ${describeDuration(timeoutMs)} ` +
  `(${LOCK_TIMEOUT_ENV}); lock: ${dir}`

export const giveUpMessage = ({ name, holderPid, timeoutMs, dir }) =>
  `gave up waiting for the ${name} test lock held by ${holderText(holderPid)} after ${timeoutMs} ms; ` +
  `lock: ${dir}`

const acquireOrFailure = async (lock, onWait) => {
  try {
    return await lock.acquire(onWait)
  } catch (error) {
    return { acquired: false, error }
  }
}

// A failed release must not replace the tests' exit code; it is reported instead.
const releaseQuietly = (lock, write) => {
  try {
    lock.release()
  } catch (error) {
    write(
      `test-run: could not release the ${lock.name} test lock at ${lock.dir}: ${error.message}\n`,
    )
  }
}

const runChild = async (spawnChild, command, args) => {
  try {
    return await spawnChild(command, args)
  } catch (error) {
    return { error }
  }
}

// SIGTERM at the cap, then SIGKILL if the child outlives the grace period. cancel() clears both.
const NO_CAP = { cancel: () => {}, timedOut: () => false }
const terminate = ({ setTimer, killChild }) => {
  killChild('SIGTERM')
  return setTimer(KILL_GRACE_MS, () => killChild('SIGKILL'))
}
const startRunCap = ({ runCap, setTimer, killChild, write }) => {
  if (!runCap) return NO_CAP
  const state = { timedOut: false, cancelKill: () => {} }
  const cancelTerm = setTimer(runCap.runTimeoutMs, () => {
    state.timedOut = true
    write(`${runTimeoutMessage(runCap)}\n`)
    state.cancelKill = terminate({ setTimer, killChild })
  })
  return {
    cancel: () => {
      cancelTerm()
      state.cancelKill()
    },
    timedOut: () => state.timedOut,
  }
}

// Once the cap fires the run is a timeout, even if the child then exits 0: a suite that handles
// SIGTERM may exit 0 without finishing. A child that ends in the same instant as a 15-30 min cap
// is also reported as timed out; that window is accepted.
const capExitCode = (cap, outcome) => (cap.timedOut() ? RUN_TIMED_OUT : exitCodeOf(outcome))

const runCapped = async ({ runCap, setTimer, killChild, write, spawnChild, command, args }) => {
  const cap = startRunCap({ runCap, setTimer, killChild, write })
  try {
    return { cap, outcome: await runChild(spawnChild, command, args) }
  } finally {
    cap.cancel()
  }
}

// lock: null, or { name, dir, timeoutMs, acquire(onWait), release() }.
// runCap: null, or { name, runTimeoutMs } to stop a run that takes too long.
// startSampler() starts load sampling and returns stop(), which returns the samples.
// spawnChild(command, args) resolves { code, signal } or { error }.
// interruptedBy() names the signal received so far, or null.
// setTimer(ms, fn) returns cancel(); killChild(signal) signals the running child. Both are used
// only with a runCap.
export const runTests = async ({
  command,
  args,
  lock,
  runCap = null,
  startSampler,
  spawnChild,
  cores,
  write,
  interruptedBy,
  setTimer,
  killChild,
}) => {
  if (lock) {
    const result = await acquireOrFailure(lock, (holderPid) =>
      write(`${waitMessage({ ...lock, holderPid })}\n`),
    )
    if (result.error) {
      write(
        `test-run: could not take the ${lock.name} test lock at ${lock.dir}: ${result.error.message}\n`,
      )
      return GENERIC_FAILURE
    }
    if (!result.acquired && result.reason === LOCK_FAILURE.ABORTED) {
      return exitCodeOf({ signal: interruptedBy() ?? 'SIGINT' })
    }
    if (!result.acquired) {
      write(`${giveUpMessage({ ...lock, holderPid: result.holderPid })}\n`)
      return GENERIC_FAILURE
    }
  }
  try {
    // A signal that lands after the lock is taken but before the child starts still stops the run.
    const interrupted = interruptedBy()
    if (interrupted) return exitCodeOf({ signal: interrupted })
    const stop = startSampler()
    const { cap, outcome } = await runCapped({
      runCap,
      setTimer,
      killChild,
      write,
      spawnChild,
      command,
      args,
    })
    const samples = stop()
    if (outcome.error) {
      write(`test-run: cannot run ${command}: ${outcome.error.message}\n`)
      return COMMAND_NOT_FOUND
    }
    write(`${formatCpuSummary(summarizeLoad(samples, cores))}\n`)
    return capExitCode(cap, outcome)
  } finally {
    if (lock) releaseQuietly(lock, write)
  }
}
