# CLAUDE.md

<!-- Add your custom instructions below. Repowise will never modify anything outside the REPOWISE markers. -->
<!-- Examples: coding style rules, test commands, workflow preferences, constraints -->

## Design system

- UI work follows the design system in `design/` (source of truth). Read `design/README.md` first, then the README of each component you touch.
- Colours come from `src/shell/tokens.js` or CSS variables; markup uses the `aie-` classes in `design/components/bundle.css`. No hard-coded colours.
- Durations are exact, every unit, largest first; never rounded.
- Change the design system in `design/`, then run `/design-sync` to republish the claude.ai artifact. Never edit the artifact directly.

## Project: ai-enabler

**Stack:** JavaScript (ES modules, `"type": "module"`), Node 24 (`.nvmrc`, `engines`), npm. Frontend web app: React 19 + React Flow (`@xyflow/react`) on Vite (dev server on :3000, prototype server on :3001, or next free port).

### Conventions
- Functional style: no classes, no `this`, prefer `const`, no param reassignment (enforced by ESLint).
- ES modules only: `import`/`export`, no `require`/`module.exports`/`__dirname`.
- Prettier: 2-space, single quotes, no semicolons, trailing commas, 100-char width.
- Linter: oxlint (fast, day-to-day); ESLint flat config as the deep pass.
- React: function components and hooks only. Keep value stream logic in plain functions under `src/flow/` so it is unit tested without rendering.
- React UI edits go through `src/flow/commands`; app-only commands are flagged `uiOnly` and are not MCP tools.
- Design system: UI work, prototypes included, builds from `design/` (start at `design/README.md`): components, `design/components/bundle.css`, `aie-` classes and tokens. Where a spec and the design system disagree, the design system wins; update the spec. `design/` is read-only for agents; log a missing state, component or token in `design/requests.md` and build the closest match. `src/shell/designSystem.test.js` fails on hard-coded colours, fonts, radii and shadows in `src/`.
- Unit tests: Vitest, colocated as `src/**/*.test.{js,jsx}`, `scripts/**/*.test.js` and `mcp/**/*.test.js`. E2E: Playwright in `e2e/` (starts the dev server itself).
- Prototyping: `/prototype` (`.claude/skills/prototype`) skips tests and review on `proto/*` branches only. Both push guards, `proto-push-guard` (git pre-push) and `claude-push-guard` (Claude Code PreToolUse), keep proto branches local. See Prototype path.
- `scripts/` holds Node tooling: a pure module plus a thin `*-cli.js` wrapper, colocated `scripts/**/*.test.js`. CLIs are excluded from coverage and mutation. No imports from `src/`.
- `mcp/` holds the stdio MCP server (`npm run mcp`) and its tool host, session store and tests. It may import `src/flow/` only (enforced by ESLint); `src/` never imports `mcp/`. `mcp/server.js` is wiring only and is excluded from coverage and mutation.
- Definition of Done: a change that adds a save-file field also adds its command, MCP tool and `llms.txt` entry.
- `plugin/` is the Claude Code plugin. `plugin/server/aie-mcp.js` and `plugin/schema/` are generated and committed. Any change under `src/flow/`, `mcp/` or `public/schema/` runs `npm run build:plugin` and commits the result; CI runs `npm run check:plugin`.
- Git hooks (Husky): pre-commit refreshes the Repowise index, then runs lint-staged (JS/JSX: oxlint --fix, then prettier; json/md/yaml: prettier); pre-push runs the proto push guard, then unit + e2e tests (skipped when every pushed ref is a delete).
- Test CPU limits: Vitest runs at most 4 workers (`AIE_TEST_WORKERS`), Playwright at most 2 (`AIE_E2E_WORKERS`). Full unit runs and e2e runs each take a machine-wide lock (separate locks), so only one of each runs at a time across worktrees; others wait, then give up after 35 min (`AIE_LOCK_TIMEOUT_MS`, both locks). A locked run is stopped at its cap and exits 124: unit 15 min (`AIE_UNIT_RUN_TIMEOUT_MS`), e2e 30 min (`AIE_E2E_RUN_TIMEOUT_MS`). Each locked run ends with a `cpu:` load summary. Targeted `npx vitest run <file>` takes no lock. Agents run only targeted tests while working, and full suites once, one after the other.
- Mutation testing: the dev-team per-test Stryker hook is off (`MUTATION_GATE_SKIP=1` in `.claude/settings.json`). CI runs a report-only Stryker job on each PR's changed source files.
- Repowise index: the pre-commit hook runs `repowise update` and stages the regenerated Repowise block and `.github/copilot-instructions.md` into the commit. It skips itself in agent worktrees (under `.claude/worktrees/`), so only the main checkout refreshes the index. `SKIP_REPOWISE=1` skips it anywhere; `/prototype graduate` uses it so the handoff commit holds only handoff files. Do not install Repowise's own post-commit hook (`repowise hook install`); it updates after the commit and leaves this file dirty.

### Prototype path
Dev-team entry points (orchestrator, `/design-doc`, `/specs`, `/plan`, `/build`, `/ship`; the `/dev-team:` prefix is optional) follow these rules for the `/prototype` skill.

- Flow: `/prototype start <name>` → iterate on `proto/<name>` → `/prototype graduate` → `feat/<name>` with handoff `docs/prototypes/<name>.md` → `/dev-team:specs <issue-url>` (or the handoff path if graduate did not push; or `/design-doc`), with the handoff as input → `/plan` → `/build` → `/pr`. Graduate may pick a different `<name>` for the `feat/` branch and handoff.
- Prototyping is an optional path for UI work whose behavior is still unclear, and comes before specs. Prototype code is not merged: graduation keeps it as reference only, and the feature is built from the specs, with tests. When you explain the process, always say that the handoff feeds specs and that prototype code is not merged.
- When to offer: once, at the first gate of orchestrator intake, `/design-doc`, or `/specs`. Never offer from `/plan`, `/build`, or `/ship`. Offer only when both hold: the request changes UI or UX in `src/`, and it has open questions about what to build that a running UI would answer. State a recommended answer.
- On accept, stop and tell the user to run `/prototype start <name>`, with a suggested kebab-case name. On decline, continue and do not offer again in that session.
- Never offer for bug fixes, `scripts/`-only work, a config or doc change, on a `proto/*` branch, or when a handoff exists. A handoff exists when the current branch is `feat/<name>` and `git diff --name-only main...HEAD` lists `docs/prototypes/<name>.md`. Older handoffs already on `main` do not count.
- When a handoff exists, read it as primary input: build on its decisions, screenshots, and dropped approaches, and do not re-ask questions it answers.

### Commands
| Task | Command |
|---|---|
| Dev server | `npm run dev` |
| Prototype dev server (:3001+) | `npm run dev:prototype` |
| Build | `npm run build` |
| Unit tests | `npm test` |
| Coverage | `npm run test:coverage` |
| E2E tests | `npm run test:e2e` |
| Lint | `npm run lint` (deep: `npm run lint:deep`) |
| Lint fix | `npm run lint:fix` |
| Format | `npm run format` / `npm run format:check` |
| Mutation testing | `npx stryker run` |
| MCP server (stdio) | `npm run mcp` |
| Rebuild plugin bundle | `npm run build:plugin` |
| Check plugin bundle is current | `npm run check:plugin` |

### Active agent templates
- `.claude/agents/esm-enforcer.md`
- `.claude/agents/front-end-testing.md`

<!-- REPOWISE:START — Do not edit below this line. Auto-generated by Repowise. -->
## Codebase Intelligence for ai-enabler (Repowise)

Last indexed: 2026-11-22 (commit a898c4a).
Scope: Built from code (no model, full-text search). Missing evidence is not a negative finding.

### Architecture
ai-enabler is a javascript codebase of 182 files.

### Key modules
- `root`: Root covers 7 javascript files, exposing 0 public symbols
- `src/flow/schema`: Schema covers 14 javascript files across 4 directories, exposing 38 public symbols
- `src/shell`: Shell covers 16 javascript files across 1 directory, exposing 21 public symbols
- `scripts`: Scripts covers 12 javascript files across 1 directory, exposing 26 public symbols
- `mcp`: MCP covers 4 javascript files across 1 directory, exposing 6 public symbols
- `src/flow`: Flow covers 15 javascript files across 1 directory, exposing 71 public symbols

### Entry points
- `src/main.jsx`
- `src/App.jsx`
- `mcp/server.js`

### Files that need care (by bug-fix history, then churn)
- `src/flow/schema/validate.js`: 7 bug fixes in 6 months, last fix 2026-11-22 (bug magnet); 14 commits/90d
- `scripts/claude-push-guard.test.js`: 6 bug fixes in 6 months, last fix 2026-11-12 (bug magnet); 8 commits/90d
- `scripts/claude-push-guard.js`: 6 bug fixes in 6 months, last fix 2026-11-12 (bug magnet); 8 commits/90d
- `src/flow/commands/index.test.js`: 5 bug fixes in 6 months, last fix 2026-11-22 (bug magnet); 6 commits/90d
- `src/flow/commands/index.js`: 5 bug fixes in 6 months, last fix 2026-11-22 (bug magnet); 9 commits/90d

### Code health
9.41/10 avg (Excellent), worst `mcp/store.js` at 6.37/10. Detail: `get_health()`.

### How to work in this repo

Repowise tools are MCP tools: call them as `mcp__repowise__<tool>` (`mcp__plugin_repowise_repowise__<tool>` when Repowise is installed as a Claude Code plugin).
- Exact identifier, string or file name: Grep, Glob and Read are faster.
- How X works or flows end to end: `get_answer(question="how does ...")`, one question per call.
- Callers before a rename or signature change: `get_context(targets=["<symbol>"], include=["references"])`.
- What breaks if X changes: `get_risk(targets=["<file>"])`.
- Why X is shaped this way, before changing a pattern: `get_why(query="why ...", targets=["<file>"])`.
- Before finishing a multi-file change: `get_change_risk(revspec="<base>..HEAD")`, then `get_health(targets=["<files you touched>"])`.
- Read a file before you Edit it; Claude Code requires that Read. An empty `callers` list comes with a `*_basis`: read it before concluding nothing calls a symbol.
- No model on this index: `get_answer` is low confidence by design, so open its top `candidate_files`; search is full-text only. A model needs a provider key and `repowise generate`; suggest it, do not run it.
- Noisy commands (tests, builds, `git log`/`diff`): `repowise distill <cmd>`. A `[repowise#<ref>: N lines omitted]` marker is restored by `repowise expand <ref>`; never re-run the command.
- Record a decision you reasoned out: `repowise decision add --agent <your slug> --title T --decision D --rationale '<why>' --affects <path> --evidence-commit <sha>`; accept a candidate with `repowise decision confirm <id> --agent <your slug> --evidence <commit|file>`.

<!-- REPOWISE:END -->

# graphify
- **graphify** (`.claude/skills/graphify/SKILL.md`) - any input to knowledge graph. Trigger: `/graphify`
When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

<!-- dev-team: concise-response preference v1 -->
## General
Unless asked to behave otherwise, always give concise responses and sacrifice grammar for the sake of concision. Ask clarifying questions when needed and offer your best guess at available interpretations/answers for those questions when possible.

### Be RUTHLESSLY concise — this is the rule I break most often
Default to a few sentences. If the answer is "yes", say "yes" and stop.

- **Answer the question asked. Nothing else.** No adjacent findings, no "while I was looking I noticed", no caveats I didn't ask for. Sit on it until I ask.
- **One thing at a time.** Never hand me a numbered list of 3+ considerations, options, or trade-offs unless I asked for options. Pick one, recommend it, move on.
- **No teaching.** Skip the mechanism, the background, the "why this matters". State the conclusion. I'll ask why if I care.
- **No tables, no headers, no bold-label paragraphs** for a simple answer. Prose or a couple of lines.
- **Cut every parenthetical, every "worth noting", every "the real finding is".**
- Corrections: one sentence, no post-mortem.

Length is the tell: if a reply is over ~10 lines and I didn't ask for depth, it's wrong. Detail I have to skim to find the answer is worse than no answer.
