import { existsSync, readFileSync } from 'node:fs'
import strykerConfig from '../stryker.config.mjs'
import { mutateTargets, parseFileList } from './mutation-scope.js'
import { mutationSummary, parseReport } from './mutation-summary.js'

// `scope`: reads changed paths on stdin and prints the ones to mutate, comma-separated.
// `summary <report.json>`: reads the same paths on stdin and prints the job-summary Markdown.
const [mode, reportPath] = process.argv.slice(2)
const files = mutateTargets(parseFileList(readFileSync(0, 'utf8')), strykerConfig.mutate).filter(
  (file) => existsSync(file),
)

if (mode === 'scope') {
  process.stdout.write(files.join(','))
} else if (mode === 'summary') {
  const report =
    reportPath && existsSync(reportPath) ? parseReport(readFileSync(reportPath, 'utf8')) : null
  process.stdout.write(mutationSummary({ files, report }))
} else {
  process.stderr.write('usage: node scripts/mutation-scope-cli.js scope|summary [report.json]\n')
  process.exitCode = 2
}
