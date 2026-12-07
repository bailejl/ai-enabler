import { repowiseSkipReason } from './repowise-skip.js'

// Exit 0 skips the refresh, exit 1 runs it. The hook treats any other exit as "run".
const reason = repowiseSkipReason({ env: process.env, root: process.argv[2] })
if (reason !== null) {
  process.stderr.write(`pre-commit: repowise update skipped (${reason})\n`)
}
process.exitCode = reason === null ? 1 : 0
