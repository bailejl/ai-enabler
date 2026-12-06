import { describe, expect, it } from 'vitest'
import { COPIED, FAILED } from './copyOutcome.js'

describe('copy outcomes', () => {
  it('are the words the clipboard helper answers with', () => {
    expect(COPIED).toBe('copied')
    expect(FAILED).toBe('failed')
  })
})
