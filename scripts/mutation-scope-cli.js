import { existsSync, readFileSync } from 'node:fs'
import strykerConfig from '../stryker.config.mjs'
import { scopeFiles } from './mutation-scope.js'
import { loadReport, mutationSummary } from './mutation-summary.js'

// `scope`: reads changed paths on stdin and prints the ones to mutate, comma-separated.
// `summary <report.json>`: reads the same paths on stdin and prints the job-summary Markdown.
// The mode is checked before stdin is read, so a bad mode prints usage instead of blocking.
const USAGE_ERROR = 2
const [mode, reportPath] = process.argv.slice(2)
const mutateTargetsOnDisk = () =>
  scopeFiles({
    text: readFileSync(0, 'utf8'),
    mutateGlobs: strykerConfig.mutate,
    exists: existsSync,
  })

if (mode === 'scope') {
  process.stdout.write(mutateTargetsOnDisk().join(','))
} else if (mode === 'summary') {
  const report = loadReport({
    path: reportPath,
    exists: existsSync,
    read: (path) => readFileSync(path, 'utf8'),
  })
  process.stdout.write(mutationSummary({ files: mutateTargetsOnDisk(), report }))
} else {
  process.stderr.write('usage: node scripts/mutation-scope-cli.js scope|summary [report.json]\n')
  process.exitCode = USAGE_ERROR
}
