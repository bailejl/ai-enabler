import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test, vi } from 'vitest'
import { createReportActions, nextView, useReportProblem } from './useReportProblem.js'

const SESSION = 'session-1'
const LINE_A = '{"source":"aie","code":"FILE_NOT_JSON"}'
const LINE_B = '{"source":"aie","code":"CONN_SELF"}'
const BLOCKED_LINE = '{"source":"aie","code":"APP_CLIPBOARD_BLOCKED"}'
const REFUSED_TEXT = 'Copy did not work. Use "Download diagnostics" instead.'
const EMPTY_TEXT =
  'No problems recorded since this page loaded. Reproduce the problem, then come back here.'

// Fakes for the five deps. `report` appends a line to the records, as the real sink does.
// `writeResults` is what successive writes answer; the last one repeats.
const setup = ({ lines = [], writeResults = ['copied'] } = {}) => {
  const kept = [...lines]
  const written = []
  const reported = []
  const downloads = []
  const results = [...writeResults]
  const deps = {
    records: () => [...kept],
    session: SESSION,
    copyText: async (text) => {
      written.push(text)
      return results.length > 1 ? results.shift() : results[0]
    },
    downloadFile: (fileName, text, mimeType) => downloads.push({ fileName, text, mimeType }),
    report: (problem) => {
      reported.push(problem)
      kept.push(BLOCKED_LINE)
    },
  }
  const actions = createReportActions(deps)
  return { actions, written, reported, downloads, deps }
}

const renderHookState = (deps) => {
  let state
  const Probe = () => {
    state = useReportProblem(deps)
    return null
  }
  renderToStaticMarkup(<Probe />)
  return state
}

describe('useReportProblem', () => {
  test('with no records it is empty and says nothing is recorded', () => {
    const { deps } = setup()
    expect(renderHookState(deps)).toMatchObject({
      count: 0,
      isEmpty: true,
      readyText: EMPTY_TEXT,
      status: null,
    })
  })

  test('with two records it counts them and is not empty', () => {
    const { deps } = setup({ lines: [LINE_A, LINE_B] })
    expect(renderHookState(deps)).toMatchObject({
      count: 2,
      isEmpty: false,
      readyText: '2 diagnostics ready',
    })
  })
})

describe('createReportActions copy', () => {
  test('a successful copy writes the JSONL and answers "Copied 2 diagnostics"', async () => {
    const { actions, written, reported } = setup({ lines: [LINE_A, LINE_B] })
    const status = await actions.copy()
    expect(written).toEqual([`${LINE_A}\n${LINE_B}\n`])
    expect(status).toEqual({ text: 'Copied 2 diagnostics' })
    expect(reported).toEqual([])
  })

  test('a refused copy answers the failure text and reports one APP_CLIPBOARD_BLOCKED', async () => {
    const { actions, reported } = setup({ lines: [LINE_A], writeResults: ['failed'] })
    expect(await actions.copy()).toEqual({ text: REFUSED_TEXT })
    expect(reported).toEqual([{ code: 'APP_CLIPBOARD_BLOCKED' }])
  })

  test('two refused presses report two blocks and each gets its own status object', async () => {
    const { actions, reported } = setup({ lines: [LINE_A], writeResults: ['failed'] })
    const first = await actions.copy()
    const second = await actions.copy()
    expect(reported).toHaveLength(2)
    expect(first).toEqual({ text: REFUSED_TEXT })
    expect(second).toEqual({ text: REFUSED_TEXT })
    expect(first).not.toBe(second)
  })

  test('the block record is in the next copy, so its count and text include it', async () => {
    const { actions, written, deps } = setup({
      lines: [LINE_A],
      writeResults: ['failed', 'copied'],
    })
    await actions.copy()
    const second = await actions.copy()
    expect(deps.records()).toEqual([LINE_A, BLOCKED_LINE])
    expect(written[1]).toBe(`${LINE_A}\n${BLOCKED_LINE}\n`)
    expect(second).toEqual({ text: 'Copied 2 diagnostics' })
  })

  // A copy whose write waits until the test answers it.
  const slowSetup = (lines) => {
    const answers = []
    const texts = []
    const { deps, reported } = setup({ lines })
    const slow = createReportActions({
      ...deps,
      copyText: (text) => {
        texts.push(text)
        return new Promise((resolve) => answers.push(resolve))
      },
    })
    return { slow, answers, texts, reported, deps }
  }

  test('an overtaken press gives no status, and its refusal is still reported', async () => {
    const { slow, answers, reported } = slowSetup([LINE_A])
    const first = slow.copy()
    const second = slow.copy()
    await vi.waitFor(() => expect(answers).toHaveLength(1))
    answers[0]('failed')
    const overtaken = await first
    await vi.waitFor(() => expect(answers).toHaveLength(2))
    answers[1]('copied')
    const latest = await second
    expect(latest).toEqual({ text: 'Copied 1 diagnostic' })
    expect(overtaken).toBeUndefined()
    expect(reported).toEqual([{ code: 'APP_CLIPBOARD_BLOCKED' }])
  })

  test('a press starts its write only after the earlier write ends, so writes land in press order', async () => {
    const { slow, answers, texts } = slowSetup([LINE_A])
    const first = slow.copy()
    const second = slow.copy()
    await vi.waitFor(() => expect(answers).toHaveLength(1))
    await Promise.resolve()
    expect(texts).toEqual([`${LINE_A}\n`])
    answers[0]('copied')
    await first
    await vi.waitFor(() => expect(answers).toHaveLength(2))
    answers[1]('copied')
    await second
    expect(texts).toEqual([`${LINE_A}\n`, `${LINE_A}\n`])
  })
})

describe('nextView', () => {
  const SHOWN = { text: 'Copied 1 diagnostic' }

  test('shows the status of the latest press', () => {
    const next = nextView({ status: SHOWN }, { text: REFUSED_TEXT })
    expect(next.status).toEqual({ text: REFUSED_TEXT })
  })

  test('keeps the previous status when the press was overtaken', () => {
    const previous = { status: SHOWN }
    expect(nextView(previous, undefined).status).toBe(SHOWN)
  })

  test('keeps no status when nothing was shown yet and the press was overtaken', () => {
    expect(nextView({ status: null }, undefined).status).toBeNull()
  })

  test('is a new object each time, so the page re-reads the records', () => {
    const previous = { status: SHOWN }
    expect(nextView(previous, undefined)).not.toBe(previous)
  })
})

describe('createReportActions download', () => {
  test('saves aie-diagnostics-<session>.jsonl with the JSONL text as application/x-ndjson', () => {
    const { actions, downloads } = setup({ lines: [LINE_A, LINE_B] })
    actions.download()
    expect(downloads).toEqual([
      {
        fileName: `aie-diagnostics-${SESSION}.jsonl`,
        text: `${LINE_A}\n${LINE_B}\n`,
        mimeType: 'application/x-ndjson',
      },
    ])
  })

  test('after a refused copy the file ends with the APP_CLIPBOARD_BLOCKED record', async () => {
    const { actions, downloads } = setup({ lines: [LINE_A], writeResults: ['failed'] })
    await actions.copy()
    actions.download()
    expect(downloads[0].text).toBe(`${LINE_A}\n${BLOCKED_LINE}\n`)
  })
})
