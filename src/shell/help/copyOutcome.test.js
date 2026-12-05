import { describe, expect, test, vi } from 'vitest'
import { copyToClipboard } from './copyOutcome.js'

const COMMAND = '/plugin install aie@ai-enabler'

describe('copyToClipboard', () => {
  test('is copied when the clipboard accepts the text, and writes that exact text', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    await expect(copyToClipboard({ writeText }, COMMAND)).resolves.toBe('copied')
    expect(writeText).toHaveBeenCalledExactlyOnceWith(COMMAND)
  })

  test('is failed when the write is rejected', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'))
    await expect(copyToClipboard({ writeText }, COMMAND)).resolves.toBe('failed')
  })

  test('is failed when the write throws', async () => {
    const writeText = vi.fn(() => {
      throw new Error('blocked')
    })
    await expect(copyToClipboard({ writeText }, COMMAND)).resolves.toBe('failed')
  })

  test.each([
    ['no clipboard', undefined],
    ['a null clipboard', null],
    ['a clipboard without writeText', {}],
  ])('is failed with %s', async (_name, clipboard) => {
    await expect(copyToClipboard(clipboard, COMMAND)).resolves.toBe('failed')
  })
})
