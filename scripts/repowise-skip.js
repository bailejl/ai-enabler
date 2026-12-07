// The Repowise refresh is a heavy Python job. Agent worktrees under .claude/worktrees/ skip it so
// parallel agents do not each run one; only the main checkout keeps the index fresh.
const WORKTREE_SEGMENT = '/.claude/worktrees/'

const withTrailingSlash = (path) => (path.endsWith('/') ? path : `${path}/`)

export const isAgentWorktree = (root) =>
  typeof root === 'string' && withTrailingSlash(root).includes(WORKTREE_SEGMENT)

// Returns why the refresh is skipped, or null to run it. Any non-empty SKIP_REPOWISE skips,
// matching the hook's earlier `[ -z "$SKIP_REPOWISE" ]` check.
export const repowiseSkipReason = ({ env, root }) => {
  if (env.SKIP_REPOWISE) return 'SKIP_REPOWISE is set'
  if (isAgentWorktree(root)) return 'agent worktree; run it from the main checkout'
  return null
}
