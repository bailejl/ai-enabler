import { describe, expect, test } from 'vitest'
import { formatCpuSummary, summarizeLoad } from './cpu-summary.js'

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
