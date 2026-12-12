// Sends usage counts to GoatCounter. Fire and forget: a count never blocks, throws or shows
// anything. A send that fails or never answers leaves one `USAGE_SEND_FAILED` hint record.
// Whether counting is on is read on every call, so an opt-out stops the next count at once.

import defaultCatalog from '../flow/diagnostics/catalog.json' with { type: 'json' }
import { report } from './diagnostics.js'
import {
  COUNTING_STATE,
  USAGE_SEND_FAILED,
  buildCount,
  countUrl,
  createProblemTracker,
  problemEvent,
  toCountPath,
} from './usage.js'
import { readCountingPreference } from './usagePreference.js'

/** How long a send may go unanswered before it counts as failed. */
export const SEND_TIMEOUT_MS = 10_000

/**
 * The default transport: a GET with no cookies, no referrer and no cache, aborted after
 * `SEND_TIMEOUT_MS`. `no-cors` keeps the browser from failing on CORS, but the response is opaque,
 * so only a rejection (blocked, offline, timed out) is seen; an HTTP error status is not.
 * `fetch` and `timeoutSignal` are injectable for tests.
 */
export const createFetchSend =
  ({
    fetch: fetchFn = (...args) => globalThis.fetch(...args),
    timeoutSignal = () => AbortSignal.timeout(SEND_TIMEOUT_MS),
  } = {}) =>
  (url) =>
    fetchFn(url, {
      mode: 'no-cors',
      credentials: 'omit',
      keepalive: true,
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: timeoutSignal(),
    })

/**
 * Creates a sender. `send(url)` starts the request and answers a promise; `report(problem)` is the
 * diagnostics sink; `readPreference()` answers `{ state }` for the browser right now. `countPage`,
 * `countEvent` and `countProblem` answer nothing and never throw. `countProblem(code)` counts a
 * catalog code once per sender (one page load). An attempted send spends the code, even one that
 * throws or fails; a problem recorded while counting is off is not queued.
 */
export const createUsageSender = ({
  send,
  report: record,
  readPreference,
  catalog = defaultCatalog,
}) => {
  const tracker = createProblemTracker()
  // Records the failed send. A sink that throws is swallowed here, so a count still never throws
  // and a rejected send never becomes an unhandled rejection.
  const recordSendFailure = () => {
    try {
      record({ code: USAGE_SEND_FAILED })
    } catch {
      // Nothing more can be reported.
    }
  }

  // The URL to send, or null when nothing is sent: counting is off, the count is not allowed, or
  // building it or reading the preference throws. None of these is a failed send, so none records
  // anything; a `count*` function still never throws.
  const urlToSend = (makeCount) => {
    try {
      const count = makeCount()
      if (count === null || readPreference().state !== COUNTING_STATE.ON) return null
      return countUrl(count)
    } catch {
      return null
    }
  }

  // The one path every count takes. Answers whether a request was attempted: a send that throws
  // or later rejects was still attempted, and records `USAGE_SEND_FAILED`.
  const attemptCount = (makeCount) => {
    const url = urlToSend(makeCount)
    if (url === null) return false
    try {
      Promise.resolve(send(url)).catch(recordSendFailure)
    } catch {
      recordSendFailure()
    }
    return true
  }

  const countPage = (route) => {
    attemptCount(() => buildCount({ path: toCountPath(route, catalog) }))
  }

  const countEvent = (name) => {
    attemptCount(() => buildCount({ event: name }))
  }

  const countProblem = (code) => {
    const event = problemEvent(code, catalog)
    if (event === null || !tracker.shouldSend(code)) return
    if (attemptCount(() => buildCount({ event }, catalog))) tracker.markSent(code)
  }

  return { countPage, countEvent, countProblem }
}

const sender = createUsageSender({
  send: createFetchSend(),
  report,
  readPreference: () => readCountingPreference(),
})

export const countPage = sender.countPage
export const countEvent = sender.countEvent
export const countProblem = sender.countProblem
