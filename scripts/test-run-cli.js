import { spawn } from 'node:child_process'
import { availableParallelism, loadavg, tmpdir } from 'node:os'
import { SAMPLE_INTERVAL_MS } from './cpu-summary.js'
import { acquireLock, lockDir, lockTimeout, releaseLock } from './test-lock.js'
import { USAGE, USAGE_ERROR, parseRunArgs, runTests } from './test-run.js'

const write = (text) => process.stderr.write(text)
const parsed = parseRunArgs(process.argv.slice(2))

const controller = new AbortController()
const state = { child: null, signal: null, interrupts: 0 }

// SIGTERM and SIGHUP are passed to the child. A terminal Ctrl-C already reaches the child through
// the process group, so SIGINT is passed on only when it repeats, as a force-quit.
const onSignal = (signal) => {
  state.signal = signal
  controller.abort()
  if (signal === 'SIGINT') state.interrupts += 1
  if (state.child && (signal !== 'SIGINT' || state.interrupts > 1)) state.child.kill(signal)
}
const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP']

const startSampler = () => {
  const samples = [loadavg()[0]]
  const timer = setInterval(() => samples.push(loadavg()[0]), SAMPLE_INTERVAL_MS)
  return () => {
    clearInterval(timer)
    return [...samples, loadavg()[0]]
  }
}

const spawnChild = (command, args) =>
  new Promise((resolve) => {
    const child = spawn(command, args, { stdio: 'inherit' })
    state.child = child
    child.once('error', (error) => resolve({ error }))
    child.once('exit', (code, signal) => resolve({ code, signal }))
  })

const lockFor = (name) => {
  const dir = lockDir({ env: process.env, tmpdir: tmpdir(), name })
  const timeoutMs = lockTimeout(process.env)
  return {
    name,
    dir,
    timeoutMs,
    acquire: (onWait) =>
      acquireLock({ dir, pid: process.pid, timeoutMs, onWait, signal: controller.signal }),
    release: () => releaseLock({ dir, pid: process.pid }),
  }
}

if (parsed.error) {
  write(`test-run: ${parsed.error}\n${USAGE}\n`)
  process.exitCode = USAGE_ERROR
} else {
  SIGNALS.forEach((signal) => process.on(signal, onSignal))
  process.exitCode = await runTests({
    command: parsed.command,
    args: parsed.args,
    lock: parsed.lock ? lockFor(parsed.lock) : null,
    startSampler,
    spawnChild,
    cores: availableParallelism(),
    write,
    interruptedBy: () => state.signal,
  })
  SIGNALS.forEach((signal) => process.off(signal, onSignal))
}
