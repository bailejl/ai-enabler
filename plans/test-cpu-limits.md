# Plan: Cap test CPU use across worktrees

**Created**: 2026-12-06
**Branch**: fix/test-cpu-limits
**Status**: approved
**Gherkin persistence**: plan-file-only
**Examination**: not-applicable
**Examination reason**:
Standing rule for this repo: dev-team /build 7.6 examination is skipped; code review and CI gate the PR.

## Goal

Parallel agents in several git worktrees overloaded a 12-core Mac until it had to be force-killed.
Stop each worktree commit from running a heavy Repowise refresh, cap Vitest and Playwright
workers, let only one e2e suite run at a time on the machine, and print a CPU summary after
`npm test` and `npm run test:e2e` so the caps can be tuned.

Stance: scope is exactly the four approved fixes. Logic lives in pure `scripts/` modules; one thin
runner CLI (`scripts/test-run-cli.js`) does the spawning, signal forwarding, lock and sampling for
both npm scripts, so that subtle code exists once. No `src/` imports. README and the hook/test lines of
`.claude/CLAUDE.md` (user-authorized) get the env vars.

## Acceptance Criteria

- [ ] AC1: A commit from a checkout whose root is under `.claude/worktrees/` skips `repowise update`; the main checkout still runs it; any non-empty `SKIP_REPOWISE` still skips it anywhere (unchanged semantics).
- [ ] AC2: Vitest `maxWorkers` is 4 by default; a positive integer in `AIE_TEST_WORKERS` overrides it; any other value falls back to 4.
- [ ] AC3: Playwright `workers` is 2 by default; a positive integer in `AIE_E2E_WORKERS` overrides it; any other value falls back to 2.
- [ ] AC4: Full runs take a machine-wide lock: `npm test` and `test:gate` the unit lock; `npm run test:e2e` and every `test:e2e:gate*` script the e2e lock (both cover the pre-push hook). Unit and e2e locks are separate, so one of each may overlap. Targeted `npx vitest run <file>` stays unlocked. A second run of a kind prints `waiting for the <name> test lock held by PID <n>` once and runs after release; a lock whose PID is dead is taken over; after the timeout (`AIE_LOCK_TIMEOUT_MS`, default 2100000 = 35 min, invalid values use the default) it prints `gave up waiting for the <name> test lock held by PID <n> after <ms> ms` and exits 1 without running the command.
- [ ] AC5: `npm test` and `npm run test:e2e` end with one stderr line `cpu: load peak <x>, avg <y> over <n> samples, <c> cores`; lock wait is not sampled; the runner exits with the child's code, or 128+N when the child is killed by signal N.
- [ ] AC6: `corrections/` and `.ruff_cache/` are git-ignored (user-approved scope addition).
- [ ] AC7: On pull requests, CI runs Stryker on the changed source files only, puts the score in the job summary, skips when none changed, and never fails the PR.

## Slices

### Slice 1: Skip Repowise in agent worktrees

**Depends-on:** none
**Files:** `scripts/repowise-skip.js`, `scripts/repowise-skip-cli.js`, `scripts/repowise-skip.test.js`, `.husky/pre-commit`

**Behavior:**

```gherkin
Feature: Repowise refresh only in the main checkout

  Scenario: Commit in an agent worktree skips the refresh
    # Still passes if: worktrees made outside .claude/worktrees/ were also skipped
    Given the repo root is inside .claude/worktrees/
    When the pre-commit hook decides whether to refresh
    Then it skips the refresh

  Scenario: A lookalike path still refreshes
    # Still passes if: the root were compared case-insensitively
    Given the repo root is /x/claude/worktrees/y or /x/.claude/worktrees-old/y
    When the pre-commit hook decides whether to refresh
    Then it runs the refresh

  Scenario: The hook fails open and explains a skip
    # Still passes if: the skip line went to stdout instead of stderr
    Given the skip check exits with an unexpected code
    When the pre-commit hook runs
    Then it runs the refresh as before
    And when it does skip, it prints one line saying why

  Scenario Outline: SKIP_REPOWISE controls the main checkout
    # Still passes if: SKIP_REPOWISE values were trimmed before the check
    Given the repo root is the main checkout
    And SKIP_REPOWISE is <value>
    When the skip decision is made
    Then the decision <outcome> the refresh

    Examples:
      | value     | outcome |
      | unset     | runs    |
      | ""        | runs    |
      | "1"       | skips   |
      | "0"       | skips   |
```

**Steps:**

#### Step 1.1: Pure skip decision plus hook wiring

**Complexity**: standard
**IMPLEMENT**: `repowiseSkipReason({ env, root })` returns why to skip (or null) when `env.SKIP_REPOWISE` is non-empty or `root` (normalized, trailing slash tolerated) has a `/.claude/worktrees/` segment. The CLI exits 0 to skip, 1 to run. Pre-commit runs `node scripts/repowise-skip-cli.js "$(git rev-parse --show-toplevel)"` to decide. Path rule kept over a linked-worktree check because the user asked for it and the main checkout may itself be a linked worktree elsewhere.
**TEST**: Unit cases for every scenario row; spawn test for CLI exit codes; a test that reads `.husky/pre-commit` and asserts it calls the CLI before `repowise update` (same style as `proto-push-guard.test.js` reading pre-push). `npx vitest run scripts/repowise-skip.test.js`
**REFACTOR**: Hook comment names both skip reasons.
**Files**: `scripts/repowise-skip.js`, `scripts/repowise-skip-cli.js`, `scripts/repowise-skip.test.js`, `.husky/pre-commit`
**Covers**: AC1
**Commit**: `fix: skip the Repowise refresh in agent worktrees`

### Slice 2: Cap test workers

**Depends-on:** none
**Files:** `scripts/worker-cap.js`, `scripts/worker-cap.test.js`, `vitest.config.js`, `playwright.config.js`, `README.md`

**Behavior:**

```gherkin
Feature: Test worker caps

  Scenario: Default caps apply
    # Still passes if: the caps exceeded the core count on a small machine
    Given no worker override is set
    When the unit and e2e configs load
    Then Vitest uses 4 workers and Playwright uses 2

  Scenario: An env var overrides the cap
    # Still passes if: overrides above the core count were allowed
    Given AIE_TEST_WORKERS=2 and AIE_E2E_WORKERS=1
    When the configs load
    Then Vitest uses 2 workers and Playwright uses 1

  Scenario Outline: An invalid override falls back to the default
    # Still passes if: leading or trailing spaces around a valid number were rejected
    Given AIE_TEST_WORKERS and AIE_E2E_WORKERS are <value>
    When the configs load
    Then Vitest uses 4 workers and Playwright uses 2

    Examples:
      | value |
      | "0"   |
      | "-3"  |
      | "abc" |
      | "2.5" |
      | ""    |
```

**Steps:**

#### Step 2.1: Pure worker cap wired into both configs

**Complexity**: standard
**IMPLEMENT**: `positiveIntegerOr(value, fallback)` returns the number when `value` matches `/^[1-9]\d*$/`, else `fallback` (so "0x4", "1e1", " 2 " fall back). `testWorkers(env)` and `e2eWorkers(env)` apply defaults 4 and 2. `vitest.config.js` sets `test.maxWorkers`, `playwright.config.js` sets `workers`. README config list names both env vars.
**TEST**: Unit cases for every scenario row on both helpers; tests that import each config with `vi.stubEnv` and fresh module import and assert the resolved values (default and override). `npx vitest run scripts/worker-cap.test.js`
**REFACTOR**: One comment per config naming its env var.
**Files**: `scripts/worker-cap.js`, `scripts/worker-cap.test.js`, `vitest.config.js`, `playwright.config.js`, `README.md`
**Covers**: AC2, AC3
**Commit**: `fix: cap Vitest and Playwright workers`

### Slice 3: Machine-wide test locks (pure module)

**Depends-on:** none
**Files:** `scripts/test-lock.js`, `scripts/test-lock.test.js`

**Behavior:**

```gherkin
Feature: One suite of each kind at a time on the machine

  Scenario: Free lock is taken and released
    # Still passes if: the lock dir were created with a different mode
    Given no suite holds the lock
    When a run acquires and then releases the lock
    Then the lock names that run's PID while held and is gone after release

  Scenario: Held lock makes the run wait
    # Still passes if: the poll interval were ignored and it busy-waited
    Given a live process holds the lock
    When another run tries to acquire it over several polls
    Then it reports waiting once, naming the holder PID
    And it acquires the lock once the holder releases it

  Scenario: Stale lock is taken over
    # Still passes if: a holder that exited normally left its lock (release covers that)
    Given the lock names a PID that is no longer running
    When a run tries to acquire it
    Then it takes the lock without waiting

  Scenario: Lock with no PID yet is not stolen
    # Still passes if: the grace period were 1 ms longer or shorter
    Given the lock directory was just created and has no PID file yet
    When a run tries to acquire it within the grace period
    Then it waits instead of taking over
    And after the grace period the lock counts as stale

  Scenario: Only one waiter takes over a stale lock
    # Still passes if: the takeover renamed into the system temp dir instead of beside the lock
    Given the lock names a dead PID
    When two runs try to take it over at once
    Then exactly one holds it and the other waits for that one's PID

  Scenario: Waiting times out
    # Still passes if: the wait polled at a different interval
    Given a live process holds the lock past the timeout measured from the first attempt
    When another run waits
    Then it fails with a message naming the holder PID and the timeout in ms

  Scenario: Release of a missing lock is a no-op
    # Still passes if: release logged a warning
    Given the lock directory does not exist
    When this run releases
    Then it returns without error and nothing is created

  Scenario: Release never removes another run's lock
    # Still passes if: release also skipped a lock whose PID file were unreadable
    Given the lock names a different live PID
    When this run releases
    Then the lock is still there

  Scenario Outline: Invalid timeout uses the default
    # Still passes if: a timeout of 1 ms were accepted
    Given AIE_LOCK_TIMEOUT_MS is <value>
    When the timeout is read
    Then it is 2100000 ms

    Examples:
      | value |
      | "0"   |
      | "-5"  |
      | "abc" |
      | ""    |
```

**Steps:**

#### Step 3.1: Acquire, wait, stale takeover, timeout, release

**Complexity**: complex
**IMPLEMENT**: `acquireLock({ dir, pid, isAlive, timeoutMs, pollMs, graceMs, now, sleep, onWait })` uses atomic `mkdirSync` then writes `pid`. Holder dead, or no readable PID and dir older than `graceMs`, means stale. The guard records its owner's PID and is removed only by that owner. `onWait(pid, timeoutMs, dir)` is called once. Timeout fires when elapsed >= timeoutMs; a PID-less lock is stale when age >= graceMs (5 s). Stale takeover is serialized by a second mkdir guard (`<dir>.takeover`, itself stale after 10 s): the guard holder re-checks staleness, removes the lock, releases the guard, then retries `mkdir`, so a fresh lock is never removed. `lockTimeout(env)` uses the same `/^[1-9]\d*$/` rule. `releaseLock({ dir, pid })` removes the dir only if it names `pid`. `pidAlive(pid)` uses `process.kill(pid, 0)`, with EPERM counted as alive. `lockTimeout(env)` validates the timeout. Lock dir is `<AIE_LOCK_DIR or os.tmpdir()>/aie-<name>-<uid>.lock` (per user, so a shared /tmp can't block other users), with names `unit` and `e2e`, so a unit run and an e2e run can overlap but two of a kind cannot.
**TEST**: Real temp dirs, injected clock, sleep and liveness, one test per scenario; onWait call count asserted; the takeover race is forced by an injected hook between the staleness check and the guard; boundaries tested at exactly timeoutMs and graceMs. `npx vitest run scripts/test-lock.test.js`
**REFACTOR**: Keep time and liveness injected; no module state.
**Files**: `scripts/test-lock.js`, `scripts/test-lock.test.js`
**Covers**: AC4
**Commit**: `fix: add machine-wide test locks`

### Slice 4: CPU load summary (pure module)

**Depends-on:** none
**Files:** `scripts/cpu-summary.js`, `scripts/cpu-summary.test.js`

**Behavior:**

```gherkin
Feature: CPU summary after a test run

  Scenario: Summary of several samples
    # Still passes if: the average were computed over distinct values only
    Given load samples 2.0, 6.0 and 4.0 on a 12-core machine
    When the summary is formatted
    Then it reads "cpu: load peak 6.00, avg 4.00 over 3 samples, 12 cores"

  Scenario: A single sample
    # Still passes if: peak were taken from the first sample rather than the max
    Given one load sample 3.333
    When the summary is formatted
    Then peak and average both read 3.33 over 1 sample

  Scenario: No samples
    # Still passes if: the core count came from os.availableParallelism instead of os.cpus
    Given no load samples
    When the summary is formatted
    Then it reads "cpu: no load samples, 12 cores" with no NaN or Infinity
```

**Steps:**

#### Step 4.1: Pure summary and formatter

**Complexity**: standard
**IMPLEMENT**: `summarizeLoad(samples, cores)` returns `{ peak, average, count, cores }`; `formatCpuSummary(summary)` returns the one line; `SAMPLE_INTERVAL_MS = 2000`.
**TEST**: Unit cases for each scenario. `npx vitest run scripts/cpu-summary.test.js`
**REFACTOR**: Singular/plural "sample" in one place.
**Files**: `scripts/cpu-summary.js`, `scripts/cpu-summary.test.js`
**Covers**: AC5
**Commit**: `feat: summarize CPU load samples`

### Slice 5: Test runner CLI and npm wiring

**Depends-on:** 3, 4
**Files:** `scripts/test-run.js`, `scripts/test-run-cli.js`, `scripts/test-run.test.js`, `scripts/ci-workflow.test.js`, `package.json`, `README.md`, `.claude/CLAUDE.md`

**Behavior:**

```gherkin
Feature: Test runs report CPU and respect the test locks

  Scenario: Unit run prints a summary and keeps its exit code
    # Still passes if: the sample interval were 1 s instead of 2 s
    Given a test command that exits 2
    When it runs through the runner without the lock
    Then the runner prints one cpu line on stderr, over at least 2 samples, and exits 2

  Scenario: Child killed by a signal
    # Still passes if: SIGKILL and SIGTERM mapped to the same code
    Given a test command killed by SIGTERM
    When the runner reports its exit
    Then it exits 143

  Scenario: The runner forwards a signal and releases the lock after the child exits
    # Still passes if: the runner forwarded SIGINT but not SIGHUP
    Given a locked run whose child is still running
    When the runner receives SIGTERM
    Then the child receives SIGTERM, the lock is still held while the child is alive, the lock is gone after the runner exits, and the runner exits 143

  Scenario: Lock timeout skips the suite and the summary
    # Still passes if: the lock poll interval changed
    Given another live process holds the lock
    And the lock timeout is short
    When a locked run starts
    Then it prints the give-up message, prints no cpu line, and exits 1 without running the command

  Scenario: Signal while waiting for the lock
    # Still passes if: the wait poll interval changed
    Given another live process holds the lock
    And a locked run is waiting
    When the runner receives SIGINT
    Then it exits 130, the holder's lock is still present, no cpu line is printed, and the command never ran

  Scenario: Lock wait is not sampled
    # Still passes if: the child's command line were different
    Given a live holder releases the lock after about 1 s
    When a locked run waits, then runs a command that exits 0
    Then stderr has the waiting line exactly once
    And sampling starts only after the lock is acquired

  Scenario: Runner called without a command
    # Still passes if: the usage text wording changed
    Given no command after the runner's "--"
    When the runner starts
    Then it prints usage on stderr, takes no lock, and exits 2

  Scenario: Command not found
    # Still passes if: the error used different wording around the command name
    Given the command does not exist
    When the runner starts it
    Then it prints an error naming the command, releases any lock, and exits 127

  Scenario: npm scripts go through the runner
    Given package.json
    Then "test" and "test:gate" run vitest through the runner with the unit lock
    And "test:e2e" and every "test:e2e:gate*" script runs playwright through the runner with the e2e lock
    And "test:coverage" takes the unit lock, and the targeted "test:gate:*" scripts stay unlocked
    And extra arguments after the runner's "--" reach the command
```

**Steps:**

#### Step 5.1: Pure runner helpers

**Complexity**: standard
**IMPLEMENT**: `parseRunArgs(argv)` returns `{ lock, command, args }` from `[--lock unit|e2e] -- <cmd> [args...]`; `exitCodeOf({ code, signal })` returns `code`, or 128+N from `os.constants.signals`. `runTests({ spawn, acquire, release, sampler, onSignal, stderr, ... })` holds the lifecycle with injected deps (acquire, then sample, spawn, forward signals, stop sampler, print summary, release, exit code), so ordering rules get unit and mutation coverage. Message formatters for wait (`waiting for the e2e lock held by PID <n>, up to <m> min (AIE_LOCK_TIMEOUT_MS); lock: <dir>`) and give-up.
**TEST**: Unit cases for parsing (with and without `--lock`, an unknown lock name, missing `--`, empty command), exit mapping (code, SIGTERM 143, SIGKILL 137), and `runTests` ordering with fakes (no summary on lock timeout or signal during wait, release after child exit, summary on signal exit, none on 127). `npx vitest run scripts/test-run.test.js`
**REFACTOR**: None beyond naming.
**Files**: `scripts/test-run.js`, `scripts/test-run.test.js`
**Covers**: AC5
**Commit**: `feat: add test runner argument and exit helpers`

#### Step 5.2: Runner CLI and npm wiring

**Complexity**: complex
**IMPLEMENT**: `test-run-cli.js` wires real `child_process`, `os`, `process` and the lock into `runTests` (lock dir from `AIE_LOCK_DIR`); samples `os.loadavg()[0]` at start, every 2 s and at end; spawns with `shell: false` and inherited stdio; forwards SIGTERM and SIGHUP; SIGINT is forwarded only when repeated, because a terminal Ctrl-C already reaches the child through the process group and a forwarded copy would force-quit it (a process cannot tell where a SIGINT came from). The forwarding rule is the pure `shouldForward` in `test-run.js`. `package.json`: `test`, `test:gate` and `test:coverage` = `node scripts/test-run-cli.js --lock unit -- vitest run ...`; `test:e2e` and `test:e2e:gate*` = `node scripts/test-run-cli.js --lock e2e -- playwright test ...`. README and `.claude/CLAUDE.md` name the env vars and locks.
**TEST**: Spawn tests in `test-run.test.js` for each scenario, using a temp `AIE_LOCK_DIR`, short timeout, and `node -e` children; a package.json test for the wiring. `npx vitest run scripts/test-run.test.js scripts/ci-workflow.test.js scripts/proto-push-guard.test.js`
**REFACTOR**: Keep the CLI to wiring; any logic found in it moves to `test-run.js`.
**Files**: `scripts/test-run-cli.js`, `scripts/test-run.test.js`, `scripts/ci-workflow.test.js`, `package.json`, `README.md`, `.claude/CLAUDE.md`
**Covers**: AC4, AC5
**Commit**: `fix: run tests through a runner with a CPU summary and locks`

### Slice 6: Ignore review and lint leftovers

**Depends-on:** none
**Files:** `.gitignore`

**Behavior:**

```gherkin
Feature: Review and lint leftovers do not block worktree removal

  Scenario: Leftover folders are ignored
    # Still passes if: the patterns were not anchored to the repo root
    Given a checkout with corrections/ and .ruff_cache/ folders
    When untracked files are listed
    Then neither folder is listed
```

**Steps:**

#### Step 6.1: Add the two ignore patterns

**Complexity**: trivial
**IMPLEMENT**: Add `corrections/` and `.ruff_cache/` to `.gitignore` (user-approved scope addition: leftovers from code review and Python linting block worktree removal).
**TEST**: check-ignore on `corrections/x` and `.ruff_cache/x` reports both as ignored.
**REFACTOR**: Group them under a short comment.
**Files**: `.gitignore`
**Covers**: AC6
**Commit**: `chore: ignore code review corrections and ruff cache`

### Slice 7: Report-only mutation score on pull requests

**Depends-on:** 5
**Files:** `scripts/mutation-scope.js`, `scripts/mutation-scope-cli.js`, `scripts/mutation-scope.test.js`, `.github/workflows/ci.yml`, `scripts/ci-workflow.test.js`, `README.md`

User-approved scope addition (relayed by the coordinator).

**Behavior:**

```gherkin
Feature: Mutation score for a PR's changed source files

  Scenario: Changed source files are mutated
    # Still passes if: Stryker ran on a slower runner
    Given a pull request that changes a file the Stryker mutate globs select
    When CI runs
    Then Stryker mutates only that file and the score appears in the job summary

  Scenario: No source changes skips Stryker
    # Still passes if: the skip message wording changed
    Given a pull request that changes only docs or tests
    When CI runs
    Then Stryker does not run and the job summary says it was skipped

  Scenario: A low score never fails the PR
    # Still passes if: the job also ran on pushes to main
    Given Stryker reports surviving mutants or errors
    When CI finishes
    Then the PR's checks are not failed by the mutation job
```

**Steps:**

#### Step 7.1: Scope, score and CI job

**Complexity**: standard
**IMPLEMENT**: `mutateTargets(files, globs)` filters changed files by `stryker.config.mjs` globs (`!` excludes); `mutationStats`/`mutationSummary` (in `scripts/mutation-summary.js`) format the JSON report. CI `mutation` job (pull_request only, `continue-on-error: true`) diffs `origin/main...HEAD`, runs `npx stryker run --mutate "$MUTATE_FILES" --reporters json,clear-text` only when files exist, and always writes the summary.
**TEST**: Unit and CLI tests; `ci-workflow.test.js` pins the job. `npx vitest run scripts/mutation-scope.test.js scripts/ci-workflow.test.js`
**REFACTOR**: File list passed via env, not an inline expression, to avoid script injection.
**Files**: `scripts/mutation-scope.js`, `scripts/mutation-scope-cli.js`, `scripts/mutation-scope.test.js`, `.github/workflows/ci.yml`, `scripts/ci-workflow.test.js`, `README.md`
**Covers**: AC7
**Commit**: `ci: report mutation score for a PR's changed files`

## Parallelization

```mermaid
graph TD
  S1[Slice 1]
  S2[Slice 2]
  S3[Slice 3] --> S5[Slice 5]
  S4[Slice 4] --> S5
  S6[Slice 6]
  S5 --> S7[Slice 7]
```

| Wave | Slices (parallel) |
| ---- | ----------------- |
| 1    | 1, 2, 3, 4, 6     |
| 2    | 5                 |

Waves are dependency order only; built sequentially in one worktree to keep CPU low. Slices 2 and 5
both touch `README.md` (different lines); built in order, no conflict.

## Complexity Classification

Steps 3.1 and 5.2 are `complex` (concurrency, signals); the rest are `standard`.

## Pre-PR Quality Gate

- [ ] Targeted unit tests per step; full unit suite and e2e once each at the end, with the new caps
- [ ] `npm run lint` and `npm run format:check` pass
- [ ] `/code-review` passes (at most 4 reviewer agents at a time)
- [ ] No `src/` imports from `scripts/`

## Risks & Open Questions

- No spec artifacts; the approved task list is the spec.
- `os.tmpdir()` on macOS is per user, not per machine. All worktrees run as one user, so it covers the case. `AIE_LOCK_DIR` overrides it.
- `os.loadavg()` is a 1-minute moving average that includes other worktrees' load; short runs read low. Kept because the user asked for load average; a busy-percent from `os.cpus()` ticks could be added later.
- A hung run is capped (added after review, user-approved): a locked run gets SIGTERM after `AIE_UNIT_RUN_TIMEOUT_MS` (default 15 min) or `AIE_E2E_RUN_TIMEOUT_MS` (default 30 min), SIGKILL 10 s later if it is still running, then prints the CPU line, frees the lock and exits 124, even if the child exits 0 after SIGTERM. The runner waits for the child to exit after SIGKILL. The lock wait default was raised from 30 to 35 min so a waiter outlasts a hung e2e holder's cap plus grace. Grandchildren that ignore their parent's exit (a Playwright web server) are not tracked.
- Follow-ups filed after review: CLI-held signal state, test-lock.js bundling several jobs, and `lock` naming a string in parseRunArgs but a handle in runTests.
- SIGKILL of the runner leaves the lock and may orphan Playwright; stale-PID takeover then lets a second suite start while the orphan runs. Accepted.
- CI runs the lock uncontended; no CI bypass.
- SIGKILL leaves the lock; stale-PID takeover clears it. PID reuse could keep it until timeout; accepted.
- Unit and e2e locks are separate (user choice, agreed): one unit run (4 workers) plus one e2e run (2 workers plus servers) fit 12 cores; sharing would serialize pushes further for little gain.
- Stryker calls vitest directly: it gets the worker cap but no lock or summary. Intended. `test:coverage` goes through the runner with the unit lock.
- Clearing an abandoned takeover guard is check-then-remove. Two waiters that see the same crashed guard can let two runs overlap once. Needs a crash mid-takeover plus near-simultaneous waiters; the cost is one doubled run. Accepted and noted in `scripts/test-lock.js`.
- Windows: `os.loadavg()` returns zeros; dev machines are macOS, CI is Linux.
- `.claude/CLAUDE.md` hook/test lines and `.claude/settings.json` `MUTATION_GATE_SKIP`: the builder did not make these, because the approval reached it only as a relayed agent message. The user approved them directly and the coordinator committed them (6ef38d4).
- Built differently from Step 7.1: the job-summary functions live in `scripts/mutation-summary.js` (with its own test), not `scripts/mutation-scope.js`, so scoping and reporting stay separate.

## Approval

Approved by the user via the coordinator on 2026-12-06, with two additions: a separate unit lock for full `npm test` runs, and limited `.claude/CLAUDE.md` edits.

## Plan Review Summary

Plan tier: complex (5 slices, 2 waves, complex steps) - reviewers: Acceptance, Design, Strategic, Parallelization, UX.

- Round 1: Strategic and Parallelization approve. Design needs-revision (blocker: `scripts/ci-workflow.test.js` asserts the old npm scripts; fixed in Step 5.2). Acceptance needs-revision (warnings: untested wiring, ambiguous semantics; fixed).
- Round 2: Design approve (warnings folded in: lifecycle moved to pure `runTests`, SIGINT double delivery, takeover serialized by a guard dir). UX approve (warnings folded in: wait message names timeout, env var and lock dir; hook prints why it skipped; signal-while-waiting scenario). Acceptance needs-revision on warnings only (falsifiers that contradicted their Then, missing signal-while-waiting and wait-not-sampled scenarios); fixed after the 2-iteration cap without a third round.
- Not taken: renaming `AIE_TEST_WORKERS` (user's name kept); `os.cpus()` busy percent (user asked for load average); nothing else. After approval the user added a unit lock and authorized the limited `.claude/CLAUDE.md` edit.

## Build Progress

### Slices (grouped by wave)

#### Wave 1

- [x] Slice 1: Skip Repowise in agent worktrees
  - [x] Step 1.1: Pure skip decision plus hook wiring
- [x] Slice 2: Cap test workers
  - [x] Step 2.1: Pure worker cap wired into both configs
- [x] Slice 3: Machine-wide test locks (pure module)
  - [x] Step 3.1: Acquire, wait, stale takeover, timeout, release
- [x] Slice 4: CPU load summary (pure module)
  - [x] Step 4.1: Pure summary and formatter
- [x] Slice 6: Ignore review and lint leftovers
  - [x] Step 6.1: Add the two ignore patterns

#### Wave 2

- [x] Slice 5: Test runner CLI and npm wiring
  - [x] Step 5.1: Pure runner helpers
  - [x] Step 5.2: Runner CLI and npm wiring

#### Wave 3

- [x] Slice 7: Report-only mutation score on pull requests
  - [x] Step 7.1: Scope, score and CI job
