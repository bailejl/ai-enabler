import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { createReportActions, useReportProblem } from './useReportProblem.js'

const SESSION = 'session-1'
const LINE_A = '{"source":"aie","code":"FILE_NOT_JSON"}'
const LINE_B = '{"source":"aie","code":"CONN_SELF"}'
const BLOCKED_LINE = '{"source":"aie","code":"APP_CLIPBOARD_BLOCKED"}'
const REFUSED_TEXT = 'Copy did not work. Use "Download diagnostics" instead.'

// Fakes for the five deps. `report` appends a line to the records, as the real sink does.
// `writeResults` is what successive writes answer; the last one repeats.
const setup = ({ lines = [], writeResults = ['copied'] } = {}) => {
  const kept = [...lines]
  const written = []
  const reported = []
  const downloads = []
  const updates = []
  const results = [...writeResults]
  const deps = {
    records: () => [...kept],
    session: SESSION,
    writeText: async (text) => {
      written.push(text)
      return results.length > 1 ? results.shift() : results[0]
    },
    download: (fileName, text, mimeType) => downloads.push({ fileName, text, mimeType }),
    report: (problem) => {
      reported.push(problem)
      kept.push(BLOCKED_LINE)
    },
  }
  const actions = createReportActions({ ...deps, onUpdate: (status) => updates.push(status) })
  return { actions, written, reported, downloads, updates, deps }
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
      ready: 'No problems recorded since this page loaded.',
      status: null,
    })
  })

  test('with two records it counts them and is not empty', () => {
    const { deps } = setup({ lines: [LINE_A, LINE_B] })
    expect(renderHookState(deps)).toMatchObject({
      count: 2,
      isEmpty: false,
      ready: '2 diagnostics ready',
    })
  })
})

describe('createReportActions copy', () => {
  test('a successful copy writes the JSONL and reports "Copied 2 diagnostics"', async () => {
    const { actions, written, reported, updates } = setup({ lines: [LINE_A, LINE_B] })
    await actions.copy()
    expect(written).toEqual([`${LINE_A}\n${LINE_B}\n`])
    expect(updates).toEqual([{ text: 'Copied 2 diagnostics' }])
    expect(reported).toEqual([])
  })

  test('a refused copy reports the failure text and one APP_CLIPBOARD_BLOCKED', async () => {
    const { actions, reported, updates } = setup({ lines: [LINE_A], writeResults: ['failed'] })
    await actions.copy()
    expect(updates).toEqual([{ text: REFUSED_TEXT }])
    expect(reported).toEqual([{ code: 'APP_CLIPBOARD_BLOCKED' }])
  })

  test('two refused presses report two blocks and each gets its own status object', async () => {
    const { actions, reported, updates } = setup({ lines: [LINE_A], writeResults: ['failed'] })
    await actions.copy()
    await actions.copy()
    expect(reported).toHaveLength(2)
    expect(updates).toEqual([{ text: REFUSED_TEXT }, { text: REFUSED_TEXT }])
    expect(updates[0]).not.toBe(updates[1])
  })

  test('the block record is in the next copy, so its count and text include it', async () => {
    const { actions, written, updates, deps } = setup({
      lines: [LINE_A],
      writeResults: ['failed', 'copied'],
    })
    await actions.copy()
    await actions.copy()
    expect(deps.records()).toEqual([LINE_A, BLOCKED_LINE])
    expect(written[1]).toBe(`${LINE_A}\n${BLOCKED_LINE}\n`)
    expect(updates[1]).toEqual({ text: 'Copied 2 diagnostics' })
  })

  test('an overtaken press gives no status, and its refusal is still reported', async () => {
    const answers = []
    const { deps, reported } = setup({ lines: [LINE_A] })
    const updates = []
    const slow = createReportActions({
      ...deps,
      writeText: () => new Promise((resolve) => answers.push(resolve)),
      onUpdate: (status) => updates.push(status),
    })
    const first = slow.copy()
    const second = slow.copy()
    answers[1]('copied')
    await second
    answers[0]('failed')
    await first
    expect(updates).toEqual([{ text: 'Copied 1 diagnostic' }, undefined])
    expect(reported).toEqual([{ code: 'APP_CLIPBOARD_BLOCKED' }])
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
