import { constants } from 'node:os'
import { formatCpuSummary, summarizeLoad } from './cpu-summary.js'

// Runs a test command, optionally under a machine-wide lock, and prints a CPU summary at the end.
// The lifecycle lives here with injected effects; test-run-cli.js only wires in the real ones.

export const LOCK_NAMES = ['unit', 'e2e']
export const USAGE = 'usage: node scripts/test-run-cli.js [--lock unit|e2e] -- <command> [args...]'
export const COMMAND_NOT_FOUND = 127
export const USAGE_ERROR = 2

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

// A child killed by signal N exits 128+N, as a shell reports it.
export const exitCodeOf = ({ code, signal }, signals = constants.signals) =>
  signal ? 128 + (signals[signal] ?? 0) : (code ?? 1)

const describeTimeout = (ms) => (ms >= 60_000 ? `${Math.round(ms / 60_000)} min` : `${ms} ms`)

const holderText = (pid) => `PID ${pid ?? 'unknown'}`

export const waitMessage = ({ name, pid, timeoutMs, dir }) =>
  `waiting for the ${name} test lock held by ${holderText(pid)}, up to ${describeTimeout(timeoutMs)} ` +
  `(AIE_LOCK_TIMEOUT_MS); lock: ${dir}`

export const giveUpMessage = ({ name, pid, timeoutMs, dir }) =>
  `gave up waiting for the ${name} test lock held by ${holderText(pid)} after ${timeoutMs} ms; ` +
  `lock: ${dir}`

// lock: null, or { name, dir, timeoutMs, acquire(onWait), release() }.
// startSampler() starts load sampling and returns stop(), which resolves the samples.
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
    const result = await lock.acquire((pid) => write(`${waitMessage({ ...lock, pid })}\n`))
    if (!result.acquired && result.reason === 'aborted') {
      return exitCodeOf({ signal: interruptedBy() ?? 'SIGINT' })
    }
    if (!result.acquired) {
      write(`${giveUpMessage({ ...lock, pid: result.pid })}\n`)
      return 1
    }
  }
  try {
    const stop = startSampler()
    const outcome = await spawnChild(command, args)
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
