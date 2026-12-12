// Turns a Stryker JSON report into the Markdown the CI mutation job writes to its summary.
const DETECTED = ['Killed', 'Timeout']
const UNDETECTED = ['Survived', 'NoCoverage']

const countStatuses = (report) =>
  Object.values(report.files ?? {})
    .flatMap((file) => file.mutants ?? [])
    .reduce((counts, { status }) => ({ ...counts, [status]: (counts[status] ?? 0) + 1 }), {})

const sumOf = (counts, statuses) => statuses.reduce((sum, status) => sum + (counts[status] ?? 0), 0)

// Stryker's mutation score: detected mutants over detected plus undetected ones.
export const mutationStats = (report) => {
  const counts = countStatuses(report)
  const detected = sumOf(counts, DETECTED)
  const undetected = sumOf(counts, UNDETECTED)
  const total = detected + undetected
  return { detected, undetected, total, score: total === 0 ? null : (detected / total) * 100 }
}

export const mutationSummary = ({ files, report }) => {
  const heading = '## Mutation testing (changed files, report-only)'
  if (files.length === 0) return `${heading}\n\nNo mutable source files changed; Stryker skipped.\n`
  const fileList = files.map((file) => `- \`${file}\``).join('\n')
  if (!report) return `${heading}\n\n${fileList}\n\nNo Stryker report was produced.\n`
  const { detected, total, score } = mutationStats(report)
  const scoreText = score === null ? 'n/a (no mutants)' : `${score.toFixed(2)}%`
  return `${heading}\n\nScore: **${scoreText}** (${detected} of ${total} mutants detected)\n\n${fileList}\n`
}

// A missing, unreadable or malformed report counts as no report.
export const loadReport = ({ path, exists, read }) => {
  if (!path || !exists(path)) return null
  try {
    return parseReport(read(path))
  } catch {
    return null
  }
}

// A missing or unreadable report counts as no report, so the summary step never crashes.
export const parseReport = (text) => {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}
