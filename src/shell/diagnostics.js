// The console sink: the one place the app writes a diagnostic record. Each record is one line of
// JSON text, sent to the console method for its severity, after a per-code rate limit.

import defaultCatalog from '../flow/diagnostics/catalog.json' with { type: 'json' }
import { admit } from '../flow/diagnostics/rateLimit.js'
import { BUILD, errorDetail, serializeRecord, toRecord } from '../flow/diagnostics/record.js'
import { APP_VERSION } from './version.js'

const PLATFORM = 'browser'
const EMPTY_LIMITER_STATE = Object.freeze({})

/** How many written lines a sink keeps; the oldest drops first. */
export const RECORD_BUFFER_SIZE = 200

const CONSOLE_METHOD_BY_SEVERITY = Object.freeze({
  error: 'error',
  warning: 'warn',
  hint: 'info',
})

const UUID_BYTE_COUNT = 16
const UUID_VERSION_BYTE = 6
const UUID_VARIANT_BYTE = 8
const LOW_NIBBLE_MASK = 0x0f
const VERSION_4_BITS = 0x40
const LOW_SIX_BITS_MASK = 0x3f
const VARIANT_10_BITS = 0x80

const toHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

// A v4 UUID from random bytes: the version nibble is 4 and the variant bits are 10.
const uuidFromRandomBytes = () => {
  const randomBytes = globalThis.crypto.getRandomValues(new Uint8Array(UUID_BYTE_COUNT))
  const bytes = randomBytes.map((byte, index) => {
    if (index === UUID_VERSION_BYTE) return (byte & LOW_NIBBLE_MASK) | VERSION_4_BITS
    if (index === UUID_VARIANT_BYTE) return (byte & LOW_SIX_BITS_MASK) | VARIANT_10_BITS
    return byte
  })
  const hex = toHex(bytes)
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-')
}

/** A random session id: `crypto.randomUUID` when the browser has it, else a v4 id built from `crypto.getRandomValues`. */
export const newSessionId = () =>
  typeof globalThis.crypto.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : uuidFromRandomBytes()

/**
 * Creates a sink. `report(problem)` and `reportError(code, error)` throw on a code that is not in
 * `catalog` and write nothing. Otherwise the record goes through the per-code rate limit and then
 * to `console.error`, `console.warn` or `console.info` by the catalog's severity. `reset()` clears
 * the rate limit. A record's `severity` is always the catalog's, never the caller's.
 * `records()` returns a new array of the last RECORD_BUFFER_SIZE lines written to the console,
 * oldest first; `reset()` does not clear them. `session` is the session id the records carry.
 * `onRecord(listener)` calls `listener(code)` with the code only, once per record written, after the
 * console write and the buffer; a rate-limited record calls nothing, and a listener that throws
 * does not stop the record or the other listeners. It returns an unsubscribe function.
 */
export const createDiagnostics = ({
  console: sink = globalThis.console,
  now = Date.now,
  build = import.meta.env.DEV ? BUILD.dev : BUILD.prod,
  session = newSessionId(),
  version = APP_VERSION,
  catalog = defaultCatalog,
} = {}) => {
  let limiterState = EMPTY_LIMITER_STATE
  let keptLines = []
  let listeners = []

  // Called after the console write, so a kept line is one that was emitted.
  const remember = (line) => {
    keptLines = [...keptLines, line].slice(-RECORD_BUFFER_SIZE)
  }

  // A listener is the caller's code, so its error never reaches the code that recorded the problem.
  const notify = (code) => {
    listeners.forEach(({ listener }) => {
      try {
        listener(code)
      } catch {
        // Nothing to do: a failing listener must not turn a written record into a throw.
      }
    })
  }

  // The limiter state is committed only after the record is built, so a build that throws does
  // not use up a slot of the code's rate limit.
  const write = (code, buildRecord) => {
    if (typeof code !== 'string' || !Object.hasOwn(catalog, code)) {
      throw new Error(`Unknown diagnostic code: ${String(code)}`)
    }
    const at = now()
    const admission = admit(limiterState, code, at)
    const record = admission.emit
      ? buildRecord(
          { version, session, platform: PLATFORM, build, time: new Date(at).toISOString() },
          admission.suppressed,
        )
      : null
    limiterState = admission.state
    if (!record) return
    const line = serializeRecord(record)
    sink[CONSOLE_METHOD_BY_SEVERITY[record.severity]](line)
    remember(line)
    notify(code)
  }

  const report = (problem) =>
    write(problem.code, (context, suppressed) =>
      toRecord({ ...problem, severity: catalog[problem.code].severity }, context, suppressed),
    )

  const reportError = (code, error) =>
    write(code, (context, suppressed) => ({
      ...toRecord({ code, severity: catalog[code].severity }, context, suppressed),
      error: errorDetail(error, context.build),
    }))

  const reset = () => {
    limiterState = EMPTY_LIMITER_STATE
  }

  const records = () => [...keptLines]

  const onRecord = (listener) => {
    const entry = { listener }
    listeners = [...listeners, entry]
    return () => {
      listeners = listeners.filter((kept) => kept !== entry)
    }
  }

  return { report, reportError, reset, records, session, onRecord }
}

const diagnostics = createDiagnostics()

export const report = diagnostics.report
export const reportError = diagnostics.reportError
export const resetDiagnostics = diagnostics.reset
export const diagnosticRecords = diagnostics.records
export const diagnosticSession = diagnostics.session
export const onRecord = diagnostics.onRecord
