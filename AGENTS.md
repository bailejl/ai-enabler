# AGENTS.md

AI Enabler draws and calculates value stream maps. This file is for AI agents working with a project file or in this repo.

## Working with a project file

Read [llms.txt](public/llms.txt) first. It is the single source for the file format, every field with its meaning and unit, the MCP tools, the gates and the rules the JSON Schema cannot express. It is served at <https://bailejl.github.io/ai-enabler/llms.txt>, with the JSON Schema beside it at `/schema/project-0.2.0.json`.

## UI work and the design system

The AI Enabler design system lives in [design/](design/README.md) and is the source of truth for how the app looks.

- Read [design/README.md](design/README.md) first, then the README of each component you touch under `design/components/`.
- Take colours, fonts, radii and shadows from `src/shell/tokens.js` or as CSS variables (`var(--brand)`), and build markup from the `aie-` classes in `design/components/bundle.css`. Never hard-code them; `src/shell/designSystem.test.js` fails on hard-coded ones outside `design/` and `src/shell/tokens.js`.
- Agents don't edit `design/` unless the user asks; log a missing state, component or token in `design/requests.md` and build the closest match.
- Show durations exactly, every unit, largest first (`1w 2d 3h 30m`); never round.
- Where a spec and the design system disagree, the design system wins: see `design/spec-changes.md`. Items marked _Recommended_ need a spec before they are built.

## Working in this repo

The conventions are in [.claude/CLAUDE.md](.claude/CLAUDE.md). In short:

- Stack: JavaScript ES modules, Node 24, npm; React 19 and React Flow on Vite. Functional style, no classes.
- Commands: `npm test`, `npm run lint`, `npm run lint:deep`, `npm run format:check`, `npm run build`.
- Value stream logic lives in plain functions under `src/flow/`, with colocated Vitest tests.
- `mcp/` may import `src/flow/` only; `src/` never imports `mcp/`.
- A change that adds a save-file field also adds its command, MCP tool and `llms.txt` entry.
