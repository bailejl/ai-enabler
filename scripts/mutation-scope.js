import { matchesGlob } from 'node:path'

// Picks the changed files Stryker should mutate on a pull request: those its `mutate` globs
// select. A `!`-prefixed glob excludes, as in stryker.config.mjs.
export const mutateTargets = (changedFiles, mutateGlobs) => {
  const includes = mutateGlobs.filter((glob) => !glob.startsWith('!'))
  const excludes = mutateGlobs.filter((glob) => glob.startsWith('!')).map((glob) => glob.slice(1))
  return changedFiles.filter(
    (file) =>
      includes.some((glob) => matchesGlob(file, glob)) &&
      !excludes.some((glob) => matchesGlob(file, glob)),
  )
}

// One path per line, as `git diff --name-only` prints them.
export const parseFileList = (text) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')

const DETECTED = ['Killed', 'Timeout']
const UNDETECTED = ['Survived', 'NoCoverage']

const countStatuses = (report) =>
  Object.values(report.files ?? {})
    .flatMap((file) => file.mutants ?? [])
    .reduce((counts, { status }) => ({ ...counts, [status]: (counts[status] ?? 0) + 1 }), {})

const sumOf = (counts, statuses) => statuses.reduce((sum, status) => sum + (counts[status] ?? 0), 0)

// Stryker's mutation score: detected mutants over detected plus undetected ones.
export const mutationScore = (report) => {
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
  const { detected, total, score } = mutationScore(report)
  const scoreText = score === null ? 'n/a (no mutants)' : `${score.toFixed(2)}%`
  return `${heading}\n\nScore: **${scoreText}** (${detected} of ${total} mutants detected)\n\n${fileList}\n`
}
