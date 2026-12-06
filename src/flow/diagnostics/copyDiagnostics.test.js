import { describe, expect, it } from 'vitest'
import {
  COPY_LABEL,
  DOWNLOAD_LABEL,
  EMPTY_HINT,
  describeCopy,
  describeReady,
} from './copyDiagnostics.js'

describe('describeReady', () => {
  it('says there is nothing recorded when the count is 0', () => {
    expect(describeReady(0)).toBe('No problems recorded since this page loaded.')
  })

  it('uses the singular for 1', () => {
    expect(describeReady(1)).toBe('1 diagnostic ready')
  })

  it('uses the plural for 2', () => {
    expect(describeReady(2)).toBe('2 diagnostics ready')
  })

  it('counts a full ring of 200', () => {
    expect(describeReady(200)).toBe('200 diagnostics ready')
  })
})

describe('describeCopy', () => {
  it('names the count that was copied, singular for 1', () => {
    expect(describeCopy('copied', 1)).toBe('Copied 1 diagnostic')
  })

  it('names the count that was copied, plural for 2 and 200', () => {
    expect(describeCopy('copied', 2)).toBe('Copied 2 diagnostics')
    expect(describeCopy('copied', 200)).toBe('Copied 200 diagnostics')
  })

  it('points to the download when the copy failed, whatever the count', () => {
    const text = 'Copy did not work. Use "Download diagnostics" instead.'
    expect(describeCopy('failed', 1)).toBe(text)
    expect(describeCopy('failed', 0)).toBe(text)
  })
})

describe('shared wording', () => {
  it('exports the button labels and the empty-page hint', () => {
    expect(COPY_LABEL).toBe('Copy diagnostics')
    expect(DOWNLOAD_LABEL).toBe('Download diagnostics')
    expect(EMPTY_HINT).toBe('Reproduce the problem, then come back here.')
  })

  it('keeps the failure text pointing at the real download label', () => {
    expect(describeCopy('failed', 1)).toContain(`"${DOWNLOAD_LABEL}"`)
  })
})
