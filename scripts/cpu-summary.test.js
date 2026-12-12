import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  SAMPLE_INTERVAL_MS,
  createStartSampler,
  formatCpuSummary,
  summarizeLoad,
} from './cpu-summary.js'

describe('createStartSampler', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  const loads = (...values) => {
    const remaining = [...values]
    return () => remaining.shift()
  }

  test('samples at start, on every interval, and at stop, then stops its timer', () => {
    vi.useFakeTimers()
    const start = createStartSampler({ readLoad: loads(1, 7, 3, 2), setInterval, clearInterval })
    const stop = start()
    vi.advanceTimersByTime(SAMPLE_INTERVAL_MS * 2)
    expect(stop()).toEqual([1, 7, 3, 2])
    expect(vi.getTimerCount()).toBe(0)
  })

  test('a run shorter than one interval still has the start and stop samples', () => {
    vi.useFakeTimers()
    const stop = createStartSampler({ readLoad: loads(4, 5), setInterval, clearInterval })()
    vi.advanceTimersByTime(SAMPLE_INTERVAL_MS - 1)
    expect(stop()).toEqual([4, 5])
  })
})

const line = (samples, cores = 12) => formatCpuSummary(summarizeLoad(samples, cores))

describe('summarizeLoad', () => {
  test('finds the peak and the average', () => {
    expect(summarizeLoad([2, 6, 4], 12)).toEqual({ count: 3, cores: 12, peak: 6, average: 4 })
  })

  test('has no peak or average without samples', () => {
    expect(summarizeLoad([], 8)).toEqual({ count: 0, cores: 8, peak: null, average: null })
  })
})

describe('formatCpuSummary', () => {
  test('reports peak, average, sample count and cores', () => {
    expect(line([2.0, 6.0, 4.0])).toBe('cpu: load peak 6.00, avg 4.00 over 3 samples, 12 cores')
  })

  test('a single sample is both peak and average', () => {
    expect(line([3.333])).toBe('cpu: load peak 3.33, avg 3.33 over 1 sample, 12 cores')
  })

  test('the peak is the largest sample, not the first', () => {
    expect(line([1, 9, 5], 4)).toBe('cpu: load peak 9.00, avg 5.00 over 3 samples, 4 cores')
  })

  test('no samples prints no numbers', () => {
    expect(line([])).toBe('cpu: no load samples, 12 cores')
  })
})
