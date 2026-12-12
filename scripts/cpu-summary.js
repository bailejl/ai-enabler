// Load samples taken during a test run, summarized so the worker caps can be tuned. The load is
// the 1-minute load average, so short runs mostly show the load from just before they started.
export const SAMPLE_INTERVAL_MS = 2000

// Returns startSampler(). It samples at start, every interval, and at stop; startSampler() returns
// stop(), which returns the samples.
export const createStartSampler =
  ({ readLoad, setInterval, clearInterval, intervalMs = SAMPLE_INTERVAL_MS }) =>
  () => {
    const samples = [readLoad()]
    const timer = setInterval(() => samples.push(readLoad()), intervalMs)
    return () => {
      clearInterval(timer)
      return [...samples, readLoad()]
    }
  }

export const summarizeLoad = (samples, cores) => {
  const count = samples.length
  if (count === 0) return { count, cores, peak: null, average: null }
  const total = samples.reduce((sum, sample) => sum + sample, 0)
  return { count, cores, peak: Math.max(...samples), average: total / count }
}

const countedNoun = (count, word) => `${count} ${count === 1 ? word : `${word}s`}`

export const formatCpuSummary = ({ count, cores, peak, average }) =>
  count === 0
    ? `cpu: no load samples, ${cores} cores`
    : `cpu: load peak ${peak.toFixed(2)}, avg ${average.toFixed(2)} over ${countedNoun(count, 'sample')}, ${cores} cores`
