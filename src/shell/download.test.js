import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { REVOKE_DELAY_MS, downloadTextFile } from './download.js'

const BLOB_URL = 'blob:test/1'

// A fake document whose anchor records what the download did, and URL spies that keep the blob.
const setup = ({ clickThrows = false, appendThrows = false } = {}) => {
  const events = []
  const anchor = {
    click: () => {
      events.push('click')
      if (clickThrows) throw new Error('click failed')
    },
    remove: () => events.push('remove'),
  }
  vi.stubGlobal('document', {
    createElement: () => anchor,
    body: {
      appendChild: () => {
        events.push('append')
        if (appendThrows) throw new Error('append failed')
      },
    },
  })
  const created = vi.spyOn(URL, 'createObjectURL').mockReturnValue(BLOB_URL)
  const revoked = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
  return { anchor, events, created, revoked }
}

describe('downloadTextFile', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  test('saves the text under the file name with the given MIME type', async () => {
    const { anchor, events, created } = setup()
    downloadTextFile('a.jsonl', 'line\n', 'application/x-ndjson')
    const blob = created.mock.calls[0][0]
    expect(blob.type).toBe('application/x-ndjson')
    expect(await blob.text()).toBe('line\n')
    expect(anchor.href).toBe(BLOB_URL)
    expect(anchor.download).toBe('a.jsonl')
    expect(events).toEqual(['append', 'click', 'remove'])
  })

  test('uses application/json when no MIME type is given', () => {
    const { created } = setup()
    downloadTextFile('a.json', '{}')
    expect(created.mock.calls[0][0].type).toBe('application/json')
  })

  test('revokes the blob URL only after the delay', () => {
    const { revoked } = setup()
    downloadTextFile('a.json', '{}')
    vi.advanceTimersByTime(REVOKE_DELAY_MS - 1)
    expect(revoked).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(revoked).toHaveBeenCalledWith(BLOB_URL)
  })

  test('removes the anchor and revokes the URL even when the click throws', () => {
    const { events, revoked } = setup({ clickThrows: true })
    expect(() => downloadTextFile('a.json', '{}')).toThrow('click failed')
    expect(events).toEqual(['append', 'click', 'remove'])
    vi.advanceTimersByTime(REVOKE_DELAY_MS)
    expect(revoked).toHaveBeenCalledWith(BLOB_URL)
  })

  test('removes the anchor and revokes the URL even when adding the anchor throws', () => {
    const { events, revoked } = setup({ appendThrows: true })
    expect(() => downloadTextFile('a.json', '{}')).toThrow('append failed')
    expect(events).toEqual(['append', 'remove'])
    vi.advanceTimersByTime(REVOKE_DELAY_MS)
    expect(revoked).toHaveBeenCalledWith(BLOB_URL)
  })
})
