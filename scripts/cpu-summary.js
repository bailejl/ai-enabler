// Load samples taken during a test run, summarized so the worker caps can be tuned.
export const SAMPLE_INTERVAL_MS = 2000

export const summarizeLoad = (samples, cores) => {
  const count = samples.length
  if (count === 0) return { count, cores, peak: null, average: null }
  const total = samples.reduce((sum, sample) => sum + sample, 0)
  return { count, cores, peak: Math.max(...samples), average: total / count }
}

const plural = (count, word) => `${count} ${count === 1 ? word : `${word}s`}`

export const formatCpuSummary = ({ count, cores, peak, average }) =>
  count === 0
    ? `cpu: no load samples, ${cores} cores`
    : `cpu: load peak ${peak.toFixed(2)}, avg ${average.toFixed(2)} over ${plural(count, 'sample')}, ${cores} cores`
