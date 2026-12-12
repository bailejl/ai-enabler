---
# ACCEPTED-RISKS — project-local policy for suppressing reviewed findings.
#
# Each rule must carry a specific rationale, an owner, and an expiry date.
# Consumed by /code-review, /review-agent, and security-review.
# Schema reference: plugins/dev-team/knowledge/accepted-risks-schema.md
rules:
  - id: test-lock-symlink-check-race
    rule_id: check-then-act
    files:
      - 'scripts/test-lock.js'
    rationale: >
      removeDir in scripts/test-lock.js refuses a lock path that is a symlink (lstat), then removes
      the pid and pid.tmp files in a separate call. A user who can swap the entry between those calls
      could aim the two removals at files named pid or pid.tmp elsewhere. Exploiting it needs a
      shared, world-writable lock dir (macOS temp dirs are per user; CI is single-user) plus exact
      file names, and Node has no no-follow unlink to close it. Accepted by the user on 2026-12-12;
      documented in the code comment (commit b11df33).
    expires: 2027-06-12
    owner: bailejl
    scope: finding
    broad: false
---

# Accepted Risks

This file is a project policy, not a todo list. Every rule is a deliberate
acceptance with a date when it MUST be re-reviewed.

## How to add a rule

1. Read the dev-team plugin's `knowledge/accepted-risks-schema.md`, especially
   the rationale and expiry requirements.
2. Add an entry under `rules:` in the frontmatter above.
3. Commit with a message explaining the acceptance decision.

## How to remove a rule

Deleting a rule is a real decision. The commit message must state why the risk
is no longer accepted: fixed upstream, scoped out, moved to a runbook, etc.
