import { describe, expect, test, vi } from 'vitest'
import { capturedConsoleCalls, expectDiagnostics } from '../testHelpers.js'
import { report } from './diagnostics.js'
import { COUNTING_STATE, COUNT_ENDPOINT, EVENTS, USAGE_SEND_FAILED } from './usage.js'
import { createUsagePreference } from './usagePreference.js'
import { SEND_TIMEOUT_MS, createFetchSend, createUsageSender } from './usageSender.js'
import { ROUTE } from './routes.js'

const PRODUCTION = { origin: 'https://bailejl.github.io', pathname: '/ai-enabler/' }

// A fake storage; only the opt-out is ever read or written.
const memoryStorage = () => {
  const values = new Map()
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  }
}

// The real preference module over fake browser state, so the preference is read the way the app reads it.
const browser = ({ location = PRODUCTION, navigator = {} } = {}) => {
  const storage = memoryStorage()
  const preference = createUsagePreference({ isDev: false })
  return {
    setOptOut: (optedOut) => preference.writeOptOut(storage, optedOut),
    readPreference: () => preference.readCountingPreference({ location, navigator, storage }),
  }
}

// Each reason counting is off: the browser it needs, then a step that runs before counting.
const OFF_REASONS = [
  ['the site is not production', { location: { origin: 'http://localhost:3000', pathname: '/' } }],
  ['Global Privacy Control is on', { navigator: { globalPrivacyControl: true } }],
  ['Do Not Track is on', { navigator: { doNotTrack: '1' } }],
  ['the person opted out', {}, ({ setOptOut }) => setOptOut(true)],
].map(([reason, options, prepare = () => {}]) => [reason, options, prepare])

const senderWith = ({
  send = vi.fn(() => Promise.resolve()),
  readPreference,
  record = vi.fn(),
}) => ({
  ...createUsageSender({ send, report: record, readPreference }),
  send,
  record,
})

const alwaysOn = () => ({ state: COUNTING_STATE.ON, saved: true })

const helpGlossary = { name: ROUTE.HELP, slug: 'glossary' }

// Lets rejected promises run their handlers.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('counting a page', () => {
  test('sends one request with only the path and title when counting is on', () => {
    const { countPage, send } = senderWith({ readPreference: alwaysOn })
    countPage(helpGlossary)
    expect(send).toHaveBeenCalledTimes(1)
    const url = new URL(send.mock.calls[0][0])
    expect(`${url.origin}${url.pathname}`).toBe(COUNT_ENDPOINT)
    expect([...url.searchParams]).toEqual([
      ['p', '/help/glossary'],
      ['t', '/help/glossary'],
    ])
  })

  test('a problem page sends its catalog code as the path', () => {
    const { countPage, send } = senderWith({ readPreference: alwaysOn })
    countPage({ name: ROUTE.HELP, slug: 'problems', code: 'CONN_LOOP' })
    expect(new URL(send.mock.calls[0][0]).searchParams.get('p')).toBe('/help/problems/CONN_LOOP')
  })

  test("a problem page's code is checked against the sender's own catalog", () => {
    const send = vi.fn(() => Promise.resolve())
    const catalog = { ACME_ONLY: { code: 'ACME_ONLY' } }
    const { countPage } = createUsageSender({
      send,
      report: vi.fn(),
      readPreference: alwaysOn,
      catalog,
    })
    countPage({ name: ROUTE.HELP, slug: 'problems', code: 'ACME_ONLY' })
    countPage({ name: ROUTE.HELP, slug: 'problems', code: 'CONN_LOOP' })
    expect(send.mock.calls.map(([url]) => new URL(url).searchParams.get('p'))).toEqual([
      '/help/problems/ACME_ONLY',
      '/help/problems',
    ])
  })

  test('answers nothing', () => {
    const { countPage } = senderWith({ readPreference: alwaysOn })
    expect(countPage(helpGlossary)).toBeUndefined()
  })

  test.each([[undefined], [null]])(
    'a missing route sends nothing and records nothing: %s',
    (route) => {
      const { countPage, send, record } = senderWith({ readPreference: alwaysOn })
      expect(() => countPage(route)).not.toThrow()
      expect(send).not.toHaveBeenCalled()
      expect(record).not.toHaveBeenCalled()
    },
  )

  test('a preference read that throws sends nothing and records nothing', () => {
    const { countPage, send, record } = senderWith({
      readPreference: () => {
        throw new Error('unreadable')
      },
    })
    expect(() => countPage(helpGlossary)).not.toThrow()
    expect(send).not.toHaveBeenCalled()
    expect(record).not.toHaveBeenCalled()
  })
})

describe('counting an event', () => {
  test('sends the name, the same text as title, and the event flag', () => {
    const { countEvent, send } = senderWith({ readPreference: alwaysOn })
    countEvent(EVENTS.PROJECT_EXPORTED)
    expect(send).toHaveBeenCalledTimes(1)
    expect([...new URL(send.mock.calls[0][0]).searchParams]).toEqual([
      ['p', 'project-exported'],
      ['t', 'project-exported'],
      ['e', 'true'],
    ])
  })

  test.each([['Acme Corp map'], ['help-opened'], ['problem-CONN_LOOP'], [undefined]])(
    'an unknown name sends nothing: %s',
    (name) => {
      const { countEvent, send } = senderWith({ readPreference: alwaysOn })
      countEvent(name)
      expect(send).not.toHaveBeenCalled()
    },
  )
})

describe('when counting is off', () => {
  test.each(OFF_REASONS)('a page and an event send nothing: %s', (_reason, options, prepare) => {
    const fakeBrowser = browser(options)
    prepare(fakeBrowser)
    const { countPage, countEvent, send } = senderWith({
      readPreference: fakeBrowser.readPreference,
    })
    countPage(helpGlossary)
    countEvent(EVENTS.PROJECT_CREATED)
    expect(send).not.toHaveBeenCalled()
  })

  test('opting out stops the very next count, in this tab or another', () => {
    const { readPreference, setOptOut } = browser()
    const { countPage, countEvent, send } = senderWith({ readPreference })
    countPage(helpGlossary)
    expect(send).toHaveBeenCalledTimes(1)
    setOptOut(true)
    countPage(helpGlossary)
    countEvent(EVENTS.PROJECT_CREATED)
    expect(send).toHaveBeenCalledTimes(1)
  })

  test('an opt-out made through one preference stops a sender that reads the preference afresh', () => {
    // A reload or another tab: a new preference over the same storage holds no memory of the write.
    const storage = memoryStorage()
    createUsagePreference({ isDev: false }).writeOptOut(storage, true)
    const reloaded = createUsagePreference({ isDev: false })
    const readPreference = () =>
      reloaded.readCountingPreference({ location: PRODUCTION, navigator: {}, storage })
    const { countPage, countEvent, send } = senderWith({ readPreference })
    countPage(helpGlossary)
    countEvent(EVENTS.PROJECT_CREATED)
    expect(send).not.toHaveBeenCalled()
  })

  test('counting resumes when turned back on', () => {
    const { readPreference, setOptOut } = browser()
    const { countPage, send } = senderWith({ readPreference })
    setOptOut(true)
    countPage(helpGlossary)
    expect(send).not.toHaveBeenCalled()
    setOptOut(false)
    countPage({ name: ROUTE.HOME })
    expect(send).toHaveBeenCalledTimes(1)
    expect(new URL(send.mock.calls[0][0]).searchParams.get('p')).toBe('/')
  })

  test('a choice the browser will not save still stops counting for the page load', () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('refused', 'QuotaExceededError')
      },
      removeItem: () => {},
    }
    const preference = createUsagePreference({ isDev: false })
    const readPreference = () =>
      preference.readCountingPreference({ location: PRODUCTION, navigator: {}, storage })
    const { countPage, send } = senderWith({ readPreference })
    expect(preference.writeOptOut(storage, true)).toEqual({ saved: false })
    countPage(helpGlossary)
    expect(send).not.toHaveBeenCalled()
    expect(readPreference().saved).toBe(false)
  })
})

describe('a send that fails', () => {
  test('a blocked request writes one USAGE_SEND_FAILED record and throws nothing', async () => {
    const send = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))
    const { countPage, record } = senderWith({ send, readPreference: alwaysOn })
    expect(() => countPage(helpGlossary)).not.toThrow()
    await settle()
    expect(send).toHaveBeenCalledTimes(1)
    expect(record).toHaveBeenCalledTimes(1)
    expect(record).toHaveBeenCalledWith({ code: USAGE_SEND_FAILED })
  })

  test('a send that throws at once is recorded and does not throw', () => {
    const send = vi.fn(() => {
      throw new TypeError('no fetch')
    })
    const { countEvent, record } = senderWith({ send, readPreference: alwaysOn })
    expect(() => countEvent(EVENTS.PROJECT_CREATED)).not.toThrow()
    expect(record).toHaveBeenCalledTimes(1)
    expect(record).toHaveBeenCalledWith({ code: USAGE_SEND_FAILED })
  })

  test.each([
    [
      'at once',
      () => {
        throw new TypeError('no fetch')
      },
    ],
    ['later', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])(
    'a failed send that fails %s still throws nothing when the record sink throws',
    async (_when, send) => {
      const unhandled = vi.fn()
      process.on('unhandledRejection', unhandled)
      try {
        const record = vi.fn(() => {
          throw new Error('console unavailable')
        })
        const { countPage, countEvent, countProblem } = senderWith({
          send,
          record,
          readPreference: alwaysOn,
        })
        expect(() => countPage(helpGlossary)).not.toThrow()
        expect(() => countEvent(EVENTS.PROJECT_CREATED)).not.toThrow()
        expect(() => countProblem('CONN_LOOP')).not.toThrow()
        await settle()
        expect(record).toHaveBeenCalledTimes(3)
        expect(unhandled).not.toHaveBeenCalled()
      } finally {
        process.off('unhandledRejection', unhandled)
      }
    },
  )

  test('the record goes through the real sink as one hint line', async () => {
    expectDiagnostics([USAGE_SEND_FAILED])
    const send = () => Promise.reject(new TypeError('Failed to fetch'))
    const { countPage } = createUsageSender({ send, report, readPreference: alwaysOn })
    countPage(helpGlossary)
    await settle()
    expect(capturedConsoleCalls('info')).toHaveLength(1)
    expect(capturedConsoleCalls('info')[0]).toContain(USAGE_SEND_FAILED)
  })

  test('a send that never answers returns at once and fails once when it times out', async () => {
    vi.useFakeTimers()
    try {
      // The real transport over a fetch that stays pending until its signal aborts, and a timeout
      // signal driven by the fake clock (AbortSignal.timeout ignores fake timers).
      const hungFetch = (_url, { signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason))
        })
      const fetchFn = vi.fn(hungFetch)
      const timeoutSignal = () => {
        const controller = new AbortController()
        setTimeout(
          () => controller.abort(new DOMException('timed out', 'TimeoutError')),
          SEND_TIMEOUT_MS,
        )
        return controller.signal
      }
      const send = createFetchSend({ fetch: fetchFn, timeoutSignal })
      const { countPage, record } = senderWith({ send, readPreference: alwaysOn })
      countPage(helpGlossary)
      expect(fetchFn).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(SEND_TIMEOUT_MS - 1)
      expect(record).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      expect(record).toHaveBeenCalledTimes(1)
      expect(record).toHaveBeenCalledWith({ code: USAGE_SEND_FAILED })
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('createFetchSend', () => {
  test('sends a credential-free, referrer-free, uncached no-cors GET with a timeout signal', () => {
    const fetchFn = vi.fn(() => Promise.resolve())
    const signal = new AbortController().signal
    createFetchSend({ fetch: fetchFn, timeoutSignal: () => signal })('https://example.test/count')
    expect(fetchFn).toHaveBeenCalledWith('https://example.test/count', {
      mode: 'no-cors',
      credentials: 'omit',
      keepalive: true,
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal,
    })
  })

  test('the default signal aborts after SEND_TIMEOUT_MS', () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    try {
      const fetchFn = vi.fn(() => Promise.resolve())
      createFetchSend({ fetch: fetchFn })('https://example.test/count')
      expect(SEND_TIMEOUT_MS).toBe(10_000)
      expect(timeout).toHaveBeenCalledWith(10_000)
      expect(fetchFn.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal)
    } finally {
      timeout.mockRestore()
    }
  })

  test('the default fetch is the global one, looked up when the count is sent', async () => {
    const fetchFn = vi.fn(() => Promise.resolve())
    vi.stubGlobal('fetch', fetchFn)
    try {
      await createFetchSend()('https://example.test/count')
      expect(fetchFn).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('counting a problem', () => {
  const countedEvents = (send) => send.mock.calls.map(([url]) => new URL(url).searchParams.get('p'))

  test('sends the code as a problem event, with the event flag', () => {
    const { countProblem, send } = senderWith({ readPreference: alwaysOn })
    countProblem('CONN_LOOP')
    expect([...new URL(send.mock.calls[0][0]).searchParams]).toEqual([
      ['p', 'problem-CONN_LOOP'],
      ['t', 'problem-CONN_LOOP'],
      ['e', 'true'],
    ])
  })

  test('counts each code once per sender, and a second code still counts', () => {
    const { countProblem, send } = senderWith({ readPreference: alwaysOn })
    countProblem('CONN_LOOP')
    countProblem('CONN_LOOP')
    countProblem('FILE_NOT_JSON')
    countProblem('CONN_LOOP')
    expect(countedEvents(send)).toEqual(['problem-CONN_LOOP', 'problem-FILE_NOT_JSON'])
  })

  test('a new sender, as after a reload, counts the code again', () => {
    const first = senderWith({ readPreference: alwaysOn })
    first.countProblem('CONN_LOOP')
    const second = senderWith({ readPreference: alwaysOn })
    second.countProblem('CONN_LOOP')
    expect(first.send).toHaveBeenCalledTimes(1)
    expect(second.send).toHaveBeenCalledTimes(1)
  })

  test('a problem recorded while off is not queued, and counts when recorded again after on', () => {
    const { readPreference, setOptOut } = browser()
    const { countProblem, send } = senderWith({ readPreference })
    setOptOut(true)
    countProblem('CONN_LOOP')
    setOptOut(false)
    expect(send).not.toHaveBeenCalled()
    countProblem('CONN_LOOP')
    expect(countedEvents(send)).toEqual(['problem-CONN_LOOP'])
  })

  test('USAGE_SEND_FAILED sends nothing, so a failed send cannot trigger another', async () => {
    const send = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))
    const { countProblem, record } = senderWith({ send, readPreference: alwaysOn })
    countProblem(USAGE_SEND_FAILED)
    await settle()
    expect(send).not.toHaveBeenCalled()
    expect(record).not.toHaveBeenCalled()
  })

  test('a blocked problem count writes one record and attempts exactly one request', async () => {
    const send = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))
    const { countProblem, record } = senderWith({ send, readPreference: alwaysOn })
    expect(() => countProblem('CONN_LOOP')).not.toThrow()
    await settle()
    expect(send).toHaveBeenCalledTimes(1)
    expect(record).toHaveBeenCalledTimes(1)
  })

  test('a send that throws at once still spends the code, so it is not retried', () => {
    const send = vi.fn(() => {
      throw new TypeError('no fetch')
    })
    const { countProblem, record } = senderWith({ send, readPreference: alwaysOn })
    countProblem('CONN_LOOP')
    countProblem('CONN_LOOP')
    expect(send).toHaveBeenCalledTimes(1)
    expect(record).toHaveBeenCalledTimes(1)
  })

  test('a kill switch that is off sends nothing, even on the production site', () => {
    const preference = createUsagePreference({ isDev: false })
    const readPreference = () =>
      preference.readCountingPreference({
        location: PRODUCTION,
        navigator: {},
        storage: memoryStorage(),
        enabled: false,
      })
    const { countPage, countEvent, countProblem, send } = senderWith({ readPreference })
    countPage(helpGlossary)
    countEvent(EVENTS.PROJECT_CREATED)
    countProblem('CONN_LOOP')
    expect(send).not.toHaveBeenCalled()
  })

  test('the failed-send record, fed back as a problem, sends nothing more', async () => {
    // The sink hands every written code to countProblem (Slice 4); the loop must end there.
    const send = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))
    const sender = senderWith({
      send,
      readPreference: alwaysOn,
      record: vi.fn((problem) => sender.countProblem(problem.code)),
    })
    sender.countProblem('CONN_LOOP')
    await settle()
    expect(send).toHaveBeenCalledTimes(1)
    expect(sender.record).toHaveBeenCalledTimes(1)
  })

  test.each(OFF_REASONS)('is blocked when %s', (_reason, options, prepare) => {
    const fakeBrowser = browser(options)
    prepare(fakeBrowser)
    const { countProblem, send } = senderWith({ readPreference: fakeBrowser.readPreference })
    countProblem('CONN_LOOP')
    expect(send).not.toHaveBeenCalled()
  })

  test('a code outside the catalog sends nothing', () => {
    const { countProblem, send } = senderWith({ readPreference: alwaysOn })
    countProblem('NOT_A_CODE')
    countProblem(undefined)
    expect(send).not.toHaveBeenCalled()
  })
})
