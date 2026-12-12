import { repowiseSkipReason } from './repowise-skip.js'

// Exit 0 skips the refresh, exit 1 runs it. The hook treats any other exit as "run".
const EXIT_SKIP = 0
const EXIT_RUN = 1

const reason = repowiseSkipReason({ env: process.env, root: process.argv[2] })
if (reason !== null) {
  process.stderr.write(`pre-commit: repowise update skipped (${reason})\n`)
}
process.exitCode = reason === null ? EXIT_RUN : EXIT_SKIP
