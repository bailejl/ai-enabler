# ai-enabler

ai-enabler aims to be a value stream mapping tool. A value stream map shows every step from an idea,
through release, to users in production. The focus is automation from code to deployment. The goal
is to find waste, handoffs, and delays in the delivery pipeline, and to recommend fixes so teams
know where they stand. The intent is to improve the delivery environment so AI adoption succeeds.

## Status

Early scaffold. The UI is React with [React Flow](https://reactflow.dev) (`@xyflow/react`), served
by Vite. It shows a starter value stream (Idea to Production) on a canvas you can pan, zoom, and
drag nodes around on. None of the analysis goals above are built yet.

The live site is at <https://bailejl.github.io/ai-enabler/>. It deploys after CI passes on `main`.
Links use hash routes (`#/`, `#/projects/<id>`), not path-style URLs, so they survive a refresh on
GitHub Pages.

## Prerequisites

- Node.js `>=24.11.0` (set in `engines` in `package.json`). `.nvmrc` pins `24.11.0`, so `nvm use`
  picks a matching release.
- npm.

## Setup

```sh
npm install
npx playwright install chromium
```

`npm install` also runs `husky` (the `prepare` script) to set up the Git hooks.

## Commands

| Task                      | Command                 |
| ------------------------- | ----------------------- |
| Dev server (:3000)        | `npm run dev`           |
| Prototype server (:3001+) | `npm run dev:prototype` |
| Production build          | `npm run build`         |
| Preview build             | `npm run preview`       |
| Unit tests                | `npm test`              |
| Unit tests (watch)        | `npm run test:watch`    |
| Coverage                  | `npm run test:coverage` |
| E2E tests                 | `npm run test:e2e`      |
| Lint                      | `npm run lint`          |
| Lint (deep, ESLint)       | `npm run lint:deep`     |
| Lint fix                  | `npm run lint:fix`      |
| Format                    | `npm run format`        |
| Check formatting          | `npm run format:check`  |
| Mutation testing          | `npx stryker run`       |
| Run the MCP server        | `npm run mcp`           |
| Rebuild the plugin bundle | `npm run build:plugin`  |
| Check the plugin bundle   | `npm run check:plugin`  |

Mutation testing (changing code on purpose to check that tests catch it) runs on `src/**/*.{js,jsx}`,
`scripts/**/*.js` and `mcp/**/*.js`, excluding test files, `src/**/testHelpers.js`, the diagnostics
gate self-test fixtures, `scripts/**/*-cli.js`, `mcp/server.js`, `src/main.jsx`,
`src/shell/DevCrashTrigger.jsx`, and `src/App.jsx`. `App.jsx` is only wiring for React Flow; the e2e tests cover it.
`mcp/server.js` is a thin stdio shell over the tested tools. `plugin/server/` is a generated
bundle and is excluded. On pull requests, the CI `mutation` job runs Stryker on just the changed
files those globs select and puts the score in the job summary. It is report-only and never fails
the PR. Stryker is stopped after 24 minutes, so a PR that changes many source files may get a
"stopped early" note instead of a score.

`npm test` and `npm run test:e2e` run through `scripts/test-run-cli.js`, so parallel git worktrees
don't overload the machine:

- Each takes a machine-wide lock, one for unit runs (`npm test`, `test:gate`, `test:coverage`) and
  one for e2e runs, so one of each can run at once. A second run prints that it is waiting and
  starts when the lock frees. Targeted runs such as `npx vitest run <file>` take no lock.
- Each ends with a CPU line on stderr: peak and average 1-minute load, sample count, and cores. A
  run that never starts its command (lock timeout, interrupt while waiting, or a command that
  cannot start) prints none.
- SIGTERM and SIGHUP are passed on to the tests. A single SIGINT is not, because Ctrl-C in a
  terminal already reaches them; a second SIGINT is. A lone SIGINT sent to the runner alone leaves
  the run going, holding its lock until it ends or hits its cap. To stop a run from a script, send
  SIGTERM.

| Variable                  | Default         | Effect                                                                 |
| ------------------------- | --------------- | ---------------------------------------------------------------------- |
| `AIE_TEST_WORKERS`        | `4`             | Vitest workers                                                         |
| `AIE_E2E_WORKERS`         | `2`             | Playwright workers                                                     |
| `AIE_LOCK_TIMEOUT_MS`     | `2100000`       | How long a run waits for a lock before it fails                        |
| `AIE_UNIT_RUN_TIMEOUT_MS` | `900000`        | Longest a locked unit run may take; then it is stopped and exits 124   |
| `AIE_E2E_RUN_TIMEOUT_MS`  | `1800000`       | Longest a locked e2e run may take; then it is stopped and exits 124    |
| `AIE_LOCK_DIR`            | system temp dir | Where the per-user `aie-unit-<uid>.lock` and `aie-e2e-<uid>.lock` live |

## Project layout

- `index.html`, `src/main.jsx` - app entry point.
- `src/App.jsx` - the React Flow canvas.
- `src/flow/` - value stream data and logic, kept as plain functions so it can be unit tested.
- `src/shell/` - app shell code, including hash routes (`routes.js`) and the `useRoute` hook.
- `design/` - the AI Enabler design system, the source of truth for the UI: brand book (`README.md`), tokens (`tokens.json`), component guidelines and previews, shared styles (`components/bundle.css`), logos, and the spec changes and adoption plan. Agents read `design/README.md` first.
- Unit tests sit next to the code as `*.test.js` or `*.test.jsx`.
- `e2e/` - Playwright end-to-end tests. Playwright starts its own dev server, and a production
  preview under `/ai-enabler/` for the `pages` project. Each checkout gets its own ports, derived
  from its path: dev on 3100-3999, preview on the dev port + 1000. Set `PORT` to choose the dev
  port (an existing server on it is reused outside CI), and `PREVIEW_PORT` to choose the preview
  port.
- `mcp/` - the MCP server (stdio) that lets an AI assistant read and edit project files. It imports
  from `src/flow/` only.
- `plugin/` - the Claude Code plugin: skills, `.mcp.json`, and the generated, committed server bundle
  (`plugin/server/`) and schema copy (`plugin/schema/`).
- `public/` - files served as-is on the site: `llms.txt` and the JSON Schema under `schema/`.
- `.claude-plugin/` - the plugin marketplace manifest.
- `vite.config.js` - Vite dev server and build settings.
- `vite.mcp.config.js` - builds the MCP server into `plugin/server/` (`npm run build:plugin`).
- `vitest.config.js` - unit test and coverage settings. Defaults to 4 workers; a positive integer in
  `AIE_TEST_WORKERS` overrides it.
- `playwright.config.js` - Playwright settings (Chromium only). Defaults to 2 workers; a positive
  integer in `AIE_E2E_WORKERS` overrides it.
- `stryker.config.mjs` - mutation testing settings.
- `eslint.config.js` - deep lint rules.
- `prettier.config.js` - formatting rules.
- `scripts/` - Node tooling: push guards, the e2e port and Pages base-path helpers, a GitHub
  Actions expression evaluator, the test runner with its machine-wide locks and CPU summary, the
  worker caps, the Repowise skip check, and the CI mutation scope, with colocated `*.test.js`.
- `.husky/` - Git hooks.
- `.claude/` - Claude Code settings, project instructions, and agent files.

## Conventions

- Functional style: no classes, no `this`, prefer `const`, no parameter reassignment. ESLint
  enforces this.
- ES modules only: use `import` and `export`. Do not use `require`, `module.exports`, or
  `__dirname`.
- Prettier formats code and docs: 2-space indent, single quotes, no semicolons, trailing commas,
  100-character lines.
- oxlint is the fast, everyday linter. ESLint is the deeper check (`npm run lint:deep`).

More detail is in `.claude/CLAUDE.md`.

## Git hooks

The repo ships two Husky hooks.

- `.husky/pre-commit` refreshes the Repowise index if `repowise` is installed and the checkout is
  not an agent worktree under `.claude/worktrees/` (`SKIP_REPOWISE=1` also skips it), and stages the
  regenerated `.claude/CLAUDE.md` and `.github/copilot-instructions.md` unless they had unstaged
  edits. It then runs `lint-staged`: oxlint and Prettier on JavaScript and JSX files, Prettier on JSON,
  Markdown, and YAML.
- `.husky/pre-push` runs the proto push guard, then `npm test` and `npm run test:e2e`, each under its machine-wide lock. The tests are skipped when every pushed ref is a delete.

If Graphify is installed, it adds local `post-checkout`, `post-commit`, `post-merge`, and
`post-rewrite` hooks in `.husky/` that rebuild `graphify-out/`. They are gitignored, so they only
exist on machines where `graphify hook install` was run.

## Prototyping

Use the `/prototype` Claude Code skill (`.claude/skills/prototype`) to try a UI idea fast, before you
write a spec.

- `/prototype start <name>` creates the local branch `proto/<name>` from `main` and starts the
  prototype server. On `proto/*` branches only, Claude skips tests and review.
- `/prototype graduate` writes a handoff under `docs/prototypes/` and commits it on `feat/<name>`.
  If you approve, it pushes that branch and opens a GitHub issue for `/dev-team:specs`.
- `npm run dev:prototype` serves on port 3001, or the next free port if 3001 is taken. `npm run dev` stays on port 3000.

Prototype branches are meant to stay local. Two guards block pushes of them:

- `.husky/pre-push` runs `scripts/proto-push-guard-cli.js`, which calls `scripts/proto-push-guard.js`.
  It refuses to push any `proto/*` ref.
- A Claude Code `PreToolUse` hook runs `scripts/claude-push-guard-cli.js`, which calls
  `scripts/claude-push-guard.js`. It blocks `--no-verify` and `HUSKY=0` pushes and pushes of
  `proto/*` refs.

## AI tooling

You do not need any of this to build or test the project.

- The `aie` Claude Code plugin gives an assistant an MCP server and the `aie-guide` and `aie-review`
  skills for building and reviewing value stream maps. Install it with
  `/plugin marketplace add bailejl/ai-enabler`, then `/plugin install aie@ai-enabler`.
- For local development, register the server from a checkout with
  `claude mcp add aie-mcp -- npm run --silent mcp`. It reads and writes `./projects/` in the folder
  it starts in.
- [`public/llms.txt`](public/llms.txt) tells an assistant the file format, tools, and rules.
  [`AGENTS.md`](AGENTS.md) is the entry point for agents working in this repo.
- `.claude/agents/` holds agent files for Claude Code: `esm-enforcer.md` and
  `front-end-testing.md`.
- Repowise keeps a code index in `.repowise/`. The pre-commit hook refreshes it.
- CodeGraph keeps a code index in `.codegraph/`.
- Graphify keeps a knowledge graph in `graphify-out/`.
