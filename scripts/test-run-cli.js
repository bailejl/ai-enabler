import { spawn } from 'node:child_process'
import { availableParallelism, loadavg, tmpdir } from 'node:os'
import { createStartSampler } from './cpu-summary.js'
import { acquireLock, lockDir, lockTimeout, releaseLock } from './test-lock.js'
import {
  USAGE,
  USAGE_ERROR,
  parseRunArgs,
  runTests,
  runTimeout,
  shouldForward,
} from './test-run.js'

const writeStderr = (text) => process.stderr.write(text)
const parsed = parseRunArgs(process.argv.slice(2))

// Signal handlers need the running child and the signal history; this is the CLI's only state.
const controller = new AbortController()
const state = { child: null, signal: null, interrupts: 0 }

const onSignal = (signal) => {
  state.signal = signal
  state.interrupts += signal === 'SIGINT' ? 1 : 0
  controller.abort()
  if (shouldForward({ signal, interrupts: state.interrupts, hasChild: state.child !== null })) {
    state.child.kill(signal)
  }
}
const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP']

const spawnChild = (command, args) =>
  new Promise((resolve) => {
    const child = spawn(command, args, { stdio: 'inherit' })
    state.child = child
    // 'error' with no pid means the spawn failed. A later 'error' (a failed kill) is not the end
    // of the child, so the run keeps waiting for 'exit'.
    child.on('error', (error) => {
      if (child.pid === undefined) resolve({ error })
      else writeStderr(`test-run: ${error.message}\n`)
    })
    child.once('exit', (code, signal) => resolve({ code, signal }))
  })

const lockFor = (name) => {
  const dir = lockDir({ env: process.env, tmpdir: tmpdir(), name, uid: process.getuid?.() })
  const timeoutMs = lockTimeout(process.env)
  return {
    name,
    dir,
    timeoutMs,
    acquire: (onWait) =>
      acquireLock({ dir, pid: process.pid, timeoutMs, onWait, abortSignal: controller.signal }),
    release: () => releaseLock({ dir, pid: process.pid }),
  }
}

if (parsed.error) {
  writeStderr(`test-run: ${parsed.error}\n${USAGE}\n`)
  process.exitCode = USAGE_ERROR
} else {
  SIGNALS.forEach((signal) => process.on(signal, onSignal))
  try {
    process.exitCode = await runTests({
      command: parsed.command,
      args: parsed.args,
      lock: parsed.lock ? lockFor(parsed.lock) : null,
      // Every locked run is capped, so a hung suite can't hold the lock forever.
      runCap: parsed.lock
        ? { name: parsed.lock, runTimeoutMs: runTimeout(process.env, parsed.lock) }
        : null,
      startSampler: createStartSampler({
        readLoad: () => loadavg()[0],
        setInterval,
        clearInterval,
      }),
      spawnChild,
      cores: availableParallelism(),
      write: writeStderr,
      interruptedBy: () => state.signal,
      setTimer: (ms, fn) => {
        const timer = setTimeout(fn, ms)
        return () => clearTimeout(timer)
      },
      killChild: (signal) => state.child?.kill(signal),
    })
  } finally {
    SIGNALS.forEach((signal) => process.off(signal, onSignal))
  }
}
