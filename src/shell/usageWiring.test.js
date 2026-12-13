import { describe, expect, test, vi } from 'vitest'
import { problem } from '../flow/diagnostics/problem.js'
import { parseRecord } from '../flow/diagnostics/record.js'
import { createDiagnostics } from './diagnostics.js'
import { COUNTING_STATE, USAGE_SEND_FAILED } from './usage.js'
import { createUsageSender } from './usageSender.js'
import { wireProblemCounts } from './usageWiring.js'

const SECRET = 'SECRET-MARKER'

// The real sink over an injected console, so what it writes is read here and not by the gate.
const realSink = () => {
  const lines = []
  const write = (text) => lines.push(text)
  const diagnostics = createDiagnostics({ console: { error: write, warn: write, info: write } })
  return { ...diagnostics, written: () => lines.map(parseRecord) }
}

// The real sink wired to the real sender, with only the transport and the status injected.
const wired = ({ send }) => {
  const sink = realSink()
  const sender = createUsageSender({
    send,
    report: sink.report,
    readPreference: () => ({ state: COUNTING_STATE.ON, saved: true }),
  })
  const unwire = wireProblemCounts({ onRecord: sink.onRecord, countProblem: sender.countProblem })
  return { ...sink, unwire }
}

// Lets rejected promises run their handlers.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('wiring problem counts', () => {
  test('a recorded problem sends one problem-<CODE> count and nothing from the problem', () => {
    const send = vi.fn(() => Promise.resolve())
    const { report } = wired({ send })

    report(problem('CONN_LOOP', { params: { connection: SECRET }, field: SECRET, stepId: SECRET }))

    expect(send).toHaveBeenCalledTimes(1)
    const url = new URL(send.mock.calls[0][0])
    expect([...url.searchParams]).toEqual([
      ['p', 'problem-CONN_LOOP'],
      ['t', 'problem-CONN_LOOP'],
      ['e', 'true'],
    ])
    expect(send.mock.calls[0][0]).not.toContain(SECRET)
  })

  test('a problem recorded with reportError counts by its code', () => {
    const send = vi.fn(() => Promise.resolve())
    const { reportError } = wired({ send })

    reportError('APP_UNCAUGHT_ERROR', new Error(SECRET))

    expect(new URL(send.mock.calls[0][0]).searchParams.get('p')).toBe('problem-APP_UNCAUGHT_ERROR')
  })

  test('a blocked send makes one request and one USAGE_SEND_FAILED record, not a loop', async () => {
    const send = vi.fn(() => Promise.reject(new TypeError('blocked')))
    const { report, written } = wired({ send })

    report(problem('CONN_LOOP'))
    await settle()
    await settle()

    expect(send).toHaveBeenCalledTimes(1)
    expect(written().map(({ code }) => code)).toEqual(['CONN_LOOP', USAGE_SEND_FAILED])
  })

  test('the returned function unwires the counts', () => {
    const send = vi.fn(() => Promise.resolve())
    const { report, unwire } = wired({ send })

    unwire()
    report(problem('CONN_LOOP'))

    expect(send).not.toHaveBeenCalled()
  })
})
