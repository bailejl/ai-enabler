<!-- spec-version: 14.2.0 -->

# Spec: D3 Access, export, docs

Source: row 12 of `plans/mvp-order.md` and its "Rules that apply to every item", the row 12 card in `plans/mvp-cards.md`, D1's spec `docs/specs/diagnostics-core.md` (records, allow-list, session), D2's spec `docs/specs/repair-guides.md` (one guide per code), and N17's spec `docs/specs/help-frame.md` on `feat/help-frame` (help routes and registry, not merged). N14 (`docs/specs/goatcounter.md` on `feat/goatcounter`) is parked. No GitHub issue. Prototype not offered: the card fixes the surfaces.

Citations: **C** = row 12 card, **R** = mvp-order rules, **S** = existing spec, **Q** = stakeholder decision (accepted 2026-12-05), **inference** = Ambiguity Log.

**Status:** gate passed 2026-12-05. The user accepted all ten open decisions as recommended.

## Intent Description

D1 writes a coded, allow-listed JSON record to the browser console for every diagnostic, and D2 gives every catalog code a repair guide. Today a person who hits a problem cannot hand those records to anyone, the guides are reachable only by an AI through the MCP server, and a problem shown in the app does not say where to learn more.

This change does three things. A "Report a problem" help page has a "Copy diagnostics" button that copies this page load's recent records as JSONL, with a download fallback, so a person can paste them into a bug report. The app generates one help page per catalog code at `#/help/problems/<CODE>` from `catalog.json` and the D2 guides, with an index at `#/help/problems`, and every problem the app lists links to its page. And an AI agent debugging the app reads the records through Chrome DevTools MCP, which a help page explains; no global API ships in production builds.

## Architecture Specification

**Scope**

- In: the record buffer in the console sink; "Copy diagnostics" and its download fallback; the "Report a problem", problems index, per-code and DevTools help pages; links from the shared problems panel; one new catalog code with its guide; `llms.txt` link to the problems index; the catalog's `docs` field; a dev-only `window.aie`; `CHANGELOG.md`.
- Out: any `mcp/` change (C: docs links stay out of MCP results); save-file, command or schema changes (C: none); uploading diagnostics anywhere; the worked example; screenshots.

**Components** (named for responsibility; `/plan` picks files)

1. **Record buffer** in `src/shell/diagnostics.js`. The sink keeps the last N records it wrote (200), as the same single-line JSON strings it sends to the console, oldest dropped first. Only emitted records are kept; a rate-limited drop is not, and the next kept record carries D1's `suppressed` count. `records()` returns a copy. The buffer lives in memory for this page load only, like D1's session id. A pure helper in `src/flow/diagnostics/` builds the JSONL text (one record per line, trailing newline) so it is unit tested.
2. **Report a problem page** (`#/help/report-a-problem`, help registry entry, About group). It explains what is copied (codes, severities, app version, session id, times; never map content, names or file text), shows how many records this page load holds, and has "Copy diagnostics" and "Download diagnostics" buttons, plus a link to open a GitHub issue. The Help menu links to it (C).
3. **Clipboard edge.** Copy uses `navigator.clipboard.writeText`. On rejection or absence the page says the copy did not work and points to "Download diagnostics", and the sink reports `APP_CLIPBOARD_BLOCKED`. Download reuses `src/shell/download.js` with a `.jsonl` name and `application/x-ndjson` type.
4. **Problem pages.** `#/help/problems` lists every catalog code grouped by its prefix (FILE, STEP, CONN, MARK, CMD, GATE, APP, STORE), each with its title. `#/help/problems/<CODE>` shows the code as the `h1` with its title, then the catalog's people-facing text (summary and fix; not `message`, which holds placeholders only a live problem fills — plan review 2026-12-05), then the code's D2 guide. Both read `catalog.json` and the guides at build time through Vite (`import.meta.glob` with `?raw`); no network request. A small pure renderer turns the guide subset (headings, paragraphs, numbered lists, inline code) into elements; no Markdown dependency (S N17 page format).
5. **Routes.** `routes.js` resolves `#/help/problems` and `#/help/problems/<CODE>` for a catalog code. An unknown or lower-case code rewrites to `#/help/problems` with no history entry, matching N17's rewrite rule (S N17 AC3).
6. **Problem links.** `ProblemsPanel.jsx`, the one panel behind the import list, R4's edit rejections, store problems and the missing-project page, gives each item a "Help" link to its code's page. `toProblemsView` carries `code` on each item.
7. **Catalog `docs` field.** Each entry's `docs` becomes `#/help/problems/<CODE>`, and the panel reads it. The catalog test changes to match. The catalog is bundled into the plugin, so `npm run build:plugin` runs and the PR merges alone (R).
8. **DevTools page** (`#/help/devtools`, About group). How an AI agent reads the records with Chrome DevTools MCP: add the server, open the app, filter console messages for `"source":"aie"`, look up each code's page or `get_repair_guide`. It says records exist in production too and hold no map content.
9. **Dev-only `window.aie`**. In dev builds only, a frozen read-only object with `version` and `diagnostics()` (the buffer as JSONL). Gated by `import.meta.env.DEV`, so the production bundle has no such global (C "no global API in production builds").
10. **Usage**. Route template `/help/problems/:code` and event `diagnostics-copied` (C).

**Constraints**

- Follow `.claude/CLAUDE.md`: functional ES modules; pure logic (buffer, JSONL, routes, guide renderer, index grouping) has colocated Vitest tests; React stays thin.
- Copied and downloaded text is exactly the buffered records; nothing is added, so D1's allow-list is the only redaction (S D1 AC4).
- No network request from any new page or from copy (S N17 AC5). No runtime dependency.
- The new code follows D1 and D2: `APP_` prefix, `owner: "app"`, `status: "active"`, `since: "0.1.0"`, a guide that passes D2's shape tests and says "No tool repairs this."
- D1 gates hold: e2e tests that trigger the clipboard failure declare `APP_CLIPBOARD_BLOCKED`.
- Help text follows the repo documentation style and the app's on-screen labels.

**Dependencies**

- Merged: D1 (sink, records), D2 (guides, `get_repair_guide`), R4 (problems panel), E1 (homepage).
- Needed before build: N17 help frame (routes, registry, help view, Help menu, `troubleshooting` page). D3 builds on `main` after N17 merges.
- N14 is parked; see the Ambiguity Log for usage.
- Serial merge: E3a also edits `catalog.json`; the two merge one at a time (C).

## Acceptance Criteria

**Copy diagnostics**

1. The sink keeps the last 200 records it wrote this page load, in order; the 201st drops the oldest. A rate-limited record is not kept. Pass: unit tests with an injected console and clock.
2. The JSONL helper returns each record on its own line with a trailing newline, and an empty string for no records. Every line parses to an object with `source: "aie"`. Pass: unit tests.
3. On `#/help/report-a-problem`, after an import is rejected, "Copy diagnostics" puts on the clipboard exactly the records the console received, one per line, and the page announces "Copied N diagnostics". Pass: e2e reads the clipboard and the console.
4. A record from an import whose step name holds a marker string does not put the marker on the clipboard. Pass: e2e.
5. With no records, the page says "No problems recorded since this page loaded." and both buttons are disabled. Pass: e2e.
6. When the clipboard write fails, the page says the copy did not work and to use "Download diagnostics", and one `APP_CLIPBOARD_BLOCKED` record is written. Pass: e2e with the clipboard API stubbed to reject.
7. "Download diagnostics" saves `aie-diagnostics-<session>.jsonl` holding the same text as AC3. Pass: e2e reads the download.
8. A reload empties the buffer. Pass: e2e.
9. The Help menu and N17's `troubleshooting` page link to "Report a problem". Pass: e2e.

**Problem pages**

10. `#/help/problems` lists every catalog code, grouped by prefix in a fixed order, each a link with its title. Pass: unit test on the grouping; e2e counts links equal to the catalog size.
11. For every catalog code, `#/help/problems/<CODE>` renders with the code and title in the only `h1`, the catalog summary and fix with no `{name}` placeholder, and the guide's three section headings. A test fails and names any code whose page does not render this way (C). Pass: unit test over every code; e2e on three codes, one per guide shape (tool repair, "No tool repairs this.", `APP_`).
12. The guide renderer outputs headings, paragraphs, numbered lists and inline code from the guide subset, and renders any other text as plain text, never as HTML. Pass: unit tests with fixtures.
13. An unknown or lower-case code (`#/help/problems/NOPE`, `#/help/problems/conn_loop`) rewrites to `#/help/problems` with no new history entry. Pass: unit tests on `resolveHash` and `rewriteTarget`; one e2e.
14. Each item in the problems panel has a "Help" link to its code's page, with an accessible name that names the problem, such as "Help for CONN_LOOP". Pass: e2e on an import rejection and an edit rejection.
15. Each catalog entry's `docs` is `#/help/problems/<CODE>`; the panel link uses it. `npm run check:plugin` passes. Pass: catalog unit test; CI.
16. `public/llms.txt` links the problems index by its full URL and says it is a page for people that needs a browser, and that an AI uses `get_repair_guide`. `mcp/docs.test.js` passes. Pass: unit test.

**New code**

17. `APP_CLIPBOARD_BLOCKED` exists with every catalog field, severity `warning`, and a guide that passes D2's guide tests. Pass: existing catalog and guide tests.

**DevTools access**

18. `#/help/devtools` gives the command to add Chrome DevTools MCP, the steps to read records filtered on `"source":"aie"`, and links to the problems index and to `ai-tools`. Pass: e2e reads the command text.
19. In a dev build, `window.aie.version` equals `APP_VERSION` and `window.aie.diagnostics()` returns the same text as "Copy diagnostics"; the object is frozen. In a production build `window.aie` is `undefined`. Pass: e2e on dev; the `pages` Playwright project for production.

**Shell and docs**

20. New pages pass the axe scan, are keyboard operable with a visible focus indicator, and reflow at 320 px (S N17 AC20). Copy results are announced. Pass: e2e.
21. New pages make no network request (S N17 AC5). Pass: e2e with request interception.
22. `CHANGELOG.md` gains an Unreleased entry. Pass: diff.
23. Usage: if N14 has merged when the build starts, `/help/problems/:code` is in its route templates and "Copy diagnostics" counts `diagnostics-copied` once per successful copy; otherwise both are added to `docs/specs/goatcounter.md` and no usage code ships. Pass: unit test on N14's lists, or the spec diff; the plan records which applied.

## Glossary

| Term              | Definition                                                                                                 | Status       | Source    |
| ----------------- | ---------------------------------------------------------------------------------------------------------- | ------------ | --------- |
| Record            | One single-line JSON console entry for one diagnostic, built through D1's allow-list                       | `verified`   | D1 spec   |
| Record buffer     | The sink's in-memory list of the last N records written this page load                                     | `unverified` | This spec |
| Diagnostics JSONL | The buffered records joined one per line, the text "Copy diagnostics" copies                               | `unverified` | Card      |
| Problem page      | The generated help page for one catalog code at `#/help/problems/<CODE>`                                   | `unverified` | Card      |
| Problems index    | `#/help/problems`, the list of every problem page                                                          | `unverified` | This spec |
| Problems panel    | `ProblemsPanel.jsx`, the one list of problems shown for import, edit, store and missing-project rejections | `verified`   | R4, code  |

## Ambiguity Log

| Decision                            | Classification               | Resolved By | Rationale / Answer                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------- | ---------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where "Copy diagnostics" lives      | `requires-stakeholder-input` | human       | Accepted 2026-12-05 as recommended (C default): the "Report a problem" help page, linked from the Help menu and `troubleshooting`.                                                                                                                                                                                                                                                                                           |
| How many records it copies          | `requires-stakeholder-input` | human       | Accepted 2026-12-05 as recommended (C default): the last 200 from this page load.                                                                                                                                                                                                                                                                                                                                            |
| Docs links in MCP results           | `requires-stakeholder-input` | human       | Accepted 2026-12-05 as recommended (C default): no. D3 stays out of `mcp/`; AI tools use `get_repair_guide`.                                                                                                                                                                                                                                                                                                                 |
| Dev-only `window.aie`               | `requires-stakeholder-input` | human       | Accepted 2026-12-05 as recommended: dev builds expose a frozen `window.aie` with `version` and `diagnostics()` only; production has none. It lets an agent read the buffer in one `evaluate_script` call. Alternative: no global at all; agents read console messages only.                                                                                                                                                  |
| What a problem page shows           | `requires-stakeholder-input` | human       | Accepted 2026-12-05 as recommended: catalog title, message and fix for people first (summary instead of message, approved 2026-12-05, since 29 messages hold placeholders; see component 4), then the D2 guide verbatim under "For AI tools", since guides speak of MCP tools. Alternative: guide only.                                                                                                                      |
| Download fallback                   | `requires-stakeholder-input` | human       | Accepted 2026-12-05 as recommended: a "Download diagnostics" button always beside "Copy diagnostics"; a failed copy says to use it. Alternative: download automatically when the copy fails.                                                                                                                                                                                                                                 |
| Catalog `docs` field                | `requires-stakeholder-input` | human       | Accepted 2026-12-05 as recommended: rewrite all 54 `docs` values to `#/help/problems/<CODE>` and link from it, so the field points somewhere real. Costs a plugin rebuild and a serial merge. Alternative: leave `docs` as is and build links from the code.                                                                                                                                                                 |
| Usage while N14 is parked           | `requires-stakeholder-input` | human       | Accepted 2026-12-05 as recommended: do not wait. If N14 is not merged at build time, D3 adds `/help/problems/:code` and `diagnostics-copied` to N14's spec instead of code. If N14 has merged, D3 wires them. Hand-off route (2026-12-12): N14 had not merged, so both names went into N14's own spec on `feat/goatcounter-spec` (commits `a83939a` and `24b4bb1`, approved by the user 2026-12-12); D3 ships no usage code. |
| Link to file a GitHub issue         | `requires-stakeholder-input` | human       | Accepted 2026-12-05 as recommended: yes, a plain link to the repo's new-issue page; the person pastes the diagnostics. Nothing is prefilled or sent.                                                                                                                                                                                                                                                                         |
| "Help" link target from the panel   | `requires-stakeholder-input` | human       | Accepted 2026-12-05 as recommended: same tab, like N17's chips; Back returns to the project, which E1 has saved. The rejection list is not kept. Alternative: new tab, which keeps the list but opens a second app tab.                                                                                                                                                                                                      |
| Records kept vs rate-limited        | `inferable`                  | inference   | The buffer mirrors the console. D1's `suppressed` count already reports drops. Check passed: keeping dropped records would undo D1's flood guard.                                                                                                                                                                                                                                                                            |
| "This session" means this page load | `inferable`                  | inference   | D1's session id is per page load and in memory. Check passed: persisting across reloads would need storage the card does not mention.                                                                                                                                                                                                                                                                                        |
| Redaction                           | `inferable`                  | inference   | C says "redacted by D1's allow-list"; the buffer holds the built records, so no second filter. Dev records may hold `error.message` and `stack` (D1), which only dev builds write.                                                                                                                                                                                                                                           |
| New code name and severity          | `inferable`                  | inference   | `APP_` prefix per D1. `warning`: the asked action failed but nothing is lost and download works. Check passed: `hint` is for no-action-needed (N14's code).                                                                                                                                                                                                                                                                  |
| Problem page source                 | `inferable`                  | inference   | C: "from `catalog.json` and the D2 guides". Bundled through Vite so it works offline (S N17). D2 guide-coverage tests already guarantee a guide per code.                                                                                                                                                                                                                                                                    |
| Unknown code route                  | `inferable`                  | inference   | Codes are upper case in the catalog; N17 rewrites unknown help hashes. Rewriting to the problems index keeps the user nearer the answer than `#/help`.                                                                                                                                                                                                                                                                       |
| Guide rendering                     | `inferable`                  | inference   | N17 chose no Markdown dependency. Guides use only headings, paragraphs, numbered lists and inline code (checked across all 54). Text is never injected as HTML.                                                                                                                                                                                                                                                              |
| Problems-panel scope                | `inferable`                  | inference   | C names the import list and R4's surface; both are the one `ProblemsPanel`, so store and missing-project lists get links too.                                                                                                                                                                                                                                                                                                |
| DevTools page in production help    | `inferable`                  | inference   | D1 writes records in production too, so the steps apply to the deployed app. Only `window.aie` is dev-only.                                                                                                                                                                                                                                                                                                                  |
| CRUD: records, buffer               | `inferable`                  | inference   | Create by the sink, read by copy, download and `window.aie`; no update; deleted on reload. No "clear" button: reload does it.                                                                                                                                                                                                                                                                                                |
| CRUD: problem pages, catalog code   | `inferable`                  | inference   | Read-only, generated from bundled files. One code created; codes are never deleted (CAT-03).                                                                                                                                                                                                                                                                                                                                 |
| Auth, authorization                 | `inferable`                  | inference   | Static site, no accounts.                                                                                                                                                                                                                                                                                                                                                                                                    |
| Audit and logging                   | `inferable`                  | inference   | A failed copy is the one new record. A successful copy is counted only through usage, not logged.                                                                                                                                                                                                                                                                                                                            |
| Error handling                      | `inferable`                  | inference   | Clipboard failure is covered (AC6). A download cannot fail observably. A missing guide fails D2's test before build.                                                                                                                                                                                                                                                                                                         |

## Consistency Gate

- [x] Intent is unambiguous
- [x] Every behavior/goal maps to an acceptance criterion: copy (AC1–9), problem pages (AC10–16), new code (AC17), DevTools (AC18–19), shell (AC20–23)
- [x] Architecture constrains without over-engineering
- [x] Terminology consistent across artifacts
- [x] No contradictions between artifacts
- [x] Every gap/ambiguity finding is logged — inferable with rationale or resolved by human
