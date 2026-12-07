import { constants } from 'node:os'
import { formatCpuSummary, summarizeLoad } from './cpu-summary.js'
import { LOCK_FAILURE, MS_PER_MINUTE } from './test-lock.js'

// Runs a test command, optionally under a machine-wide lock, and prints a CPU summary at the end.
// The lifecycle lives here with injected effects; test-run-cli.js only wires in the real ones.

export const LOCK_NAMES = ['unit', 'e2e']
export const USAGE = 'usage: node scripts/test-run-cli.js [--lock unit|e2e] -- <command> [args...]'
export const GENERIC_FAILURE = 1
export const USAGE_ERROR = 2
export const COMMAND_NOT_FOUND = 127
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
// the process group, so SIGINT is passed on only when it repeats, as a force-quit.
export const shouldForward = ({ signal, interrupts, hasChild }) =>
  hasChild && (signal !== 'SIGINT' || interrupts > 1)

const describeTimeout = (ms) =>
  ms >= MS_PER_MINUTE ? `${Math.round(ms / MS_PER_MINUTE)} min` : `${ms} ms`

const holderText = (holderPid) => `PID ${holderPid ?? 'unknown'}`

export const waitMessage = ({ name, holderPid, timeoutMs, dir }) =>
  `waiting for the ${name} test lock held by ${holderText(holderPid)}, up to ${describeTimeout(timeoutMs)} ` +
  `(AIE_LOCK_TIMEOUT_MS); lock: ${dir}`

export const giveUpMessage = ({ name, holderPid, timeoutMs, dir }) =>
  `gave up waiting for the ${name} test lock held by ${holderText(holderPid)} after ${timeoutMs} ms; ` +
  `lock: ${dir}`

const runChild = async (spawnChild, command, args) => {
  try {
    return await spawnChild(command, args)
  } catch (error) {
    return { error }
  }
}

// lock: null, or { name, dir, timeoutMs, acquire(onWait), release() }.
// startSampler() starts load sampling and returns stop(), which returns the samples.
// spawnChild(command, args) resolves { code, signal } or { error }.
// interruptedBy() names the signal that stopped a lock wait.
export const runTests = async ({
  command,
  args,
  lock,
  startSampler,
  spawnChild,
  cores,
  write,
  interruptedBy,
}) => {
  if (lock) {
    const result = await lock.acquire((holderPid) =>
      write(`${waitMessage({ ...lock, holderPid })}\n`),
    )
    if (!result.acquired && result.reason === LOCK_FAILURE.ABORTED) {
      return exitCodeOf({ signal: interruptedBy() ?? 'SIGINT' })
    }
    if (!result.acquired) {
      write(`${giveUpMessage({ ...lock, holderPid: result.holderPid })}\n`)
      return GENERIC_FAILURE
    }
  }
  try {
    const stop = startSampler()
    const outcome = await runChild(spawnChild, command, args)
    const samples = stop()
    if (outcome.error) {
      write(`test-run: cannot run ${command}: ${outcome.error.message}\n`)
      return COMMAND_NOT_FOUND
    }
    write(`${formatCpuSummary(summarizeLoad(samples, cores))}\n`)
    return exitCodeOf(outcome)
  } finally {
    if (lock) lock.release()
  }
}
