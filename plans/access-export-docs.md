# Plan: D3 Access, export, docs

**Created**: 2026-12-05
**Branch**: feat/d3-access-export-docs
**Status**: draft
**Examination**: not-applicable (standing rule: the plugin recorder bug does not credit file-redirected output, and summary reporters hide test names; code review and CI still gate the PR)
**Gherkin persistence**: plan-file-only
**Spec**: `docs/specs/access-export-docs.md` (AC1–AC23, gate passed 2026-12-05, all ten decisions accepted as recommended). Row 12 of `plans/mvp-order.md`.
**Build waits for**: N17 help frame (`feat/help-frame`) to merge. Step 0.1 re-checks the seams after it merges.

## Goal

Let a person hand their diagnostics to someone, and let people and agents find out what a problem code means. A "Report a problem" help page copies this page load's last 200 coded records as JSONL, with a Download button beside it. Every catalog code gets a generated help page at `#/help/problems/<CODE>` from `catalog.json` and its D2 guide, under a problems index, and every problem the app lists links to its page. A help page explains how an AI agent reads the records through Chrome DevTools MCP, and dev builds expose a read-only `window.aie`.

**Approach stances** (`knowledge/decision-defaults.md`):

- Scope: the spec's ACs only. No `mcp/` source change, no save-file field, no command, no schema bump. Usage wiring only if N14 has merged (spec AC23).
- Data change: none to the save file. `catalog.json` gains one entry, and every entry's `docs` value changes from `#<kebab-code>` to `#/help/problems/<CODE>` (accepted decision). Nothing reads `docs` today, so this is a value change with no reader to migrate.
- Replace vs. merge: N17's reserved `problems` prefix in `src/shell/help/pages.js` is extended, not replaced. Its unknown-help rewrite stays for every other path.
- Integration: one PR with green checks (default). `catalog.json` is bundled, so `npm run build:plugin` runs in Slice 2 and the PR merges alone; E3a also edits `catalog.json`, so the two merge one at a time.

**Design decisions** (correct them at this gate):

- **Buffer in the sink.** `createDiagnostics` keeps an array of the serialized lines it wrote, capped at `RECORD_BUFFER_SIZE = 200`, and returns `records()` (a copy). Only emitted lines enter it, after the console call. The module-level sink exports `diagnosticRecords`.
- **JSONL helper.** `src/flow/diagnostics/jsonl.js`: `toJsonl(lines)` joins with `\n` plus a trailing `\n`, `''` for none. Pure; it never re-serializes, so the text is byte-identical to the console.
- **Copy flow.** `src/flow/diagnostics/copyDiagnostics.js` (pure) maps `{ count, outcome }` to the page message and announcement: `Copied N diagnostics`, `Copy did not work. Use "Download diagnostics" instead.`, and the empty line. React (`ReportProblemPage.jsx`) calls `navigator.clipboard.writeText`, and on rejection or a missing API calls `report(problem('APP_CLIPBOARD_BLOCKED'))`. It reuses N17's `copyOutcome.js` if Step 0.1 finds it fits; otherwise it stays separate (recorded in Risks).
- **Download.** `downloadTextFile` gains an optional MIME type argument (default unchanged); the page saves `aie-diagnostics-<session>.jsonl` as `application/x-ndjson`. The sink exposes `sessionId`.
- **Problem pages.** `src/shell/help/problems.js` (pure): `PROBLEM_GROUPS` (FILE, STEP, CONN, MARK, CMD, GATE, APP, STORE, in that order), `groupProblems(catalog)`, and `resolveProblemPath(segments, catalog)`, which N17's `resolveHelpPath` calls for the `problems` prefix. `src/shell/help/guideBlocks.js` (pure): `parseGuide(text)` → blocks `{ heading | paragraph | list }` with inline parts `{ text } | { code }`. Unknown Markdown stays text. `ProblemPage.jsx` renders the blocks as elements; no `dangerouslySetInnerHTML`.
- **Guide loading.** `src/shell/help/guideTexts.js` uses `import.meta.glob('../../flow/diagnostics/guides/*.md', { query: '?raw', import: 'default', eager: true })` and keys by file name. Unit tests run under Vite (Vitest), so the glob works there too. D2's AC20 (no `src/` import of `readGuides.js`) still holds.
- **Problem page order.** `h1` "<CODE>: <title>", then "What you see" (catalog `message`) and "What to do" (catalog `fix`), then "For AI tools" with the guide's three sections as `h3`s. The guide's own line-1 heading is dropped, because the `h1` already says it.
- **Unknown code.** `resolveProblemPath` returns the index route for any segment that is not an own catalog key (`Object.hasOwn`), so lower case, `__proto__` and `../x` rewrite to `#/help/problems`.
- **Panel link.** `toProblemsView` items gain `code` and `docs`. `ProblemsPanel` renders `<a href={docs} aria-label={`Help for ${code}`}>Help</a>` after the fix, through E1's leave guard on the project route, like N17's links.
- **`window.aie`.** `src/shell/devAccess.js` exports `installDevAccess(target, { version, records })`, which sets a frozen `{ version, diagnostics }` object. `main.jsx` calls it only inside `if (import.meta.env.DEV)`, so Vite drops it from production.
- **Gherkin in e2e.** The clipboard is read with Playwright's `clipboard-read`/`clipboard-write` permissions in Chromium; the failure path stubs `navigator.clipboard.writeText` to reject with `page.addInitScript`. Download uses `page.waitForEvent('download')`.

## Acceptance Criteria

- [ ] AC1 The sink keeps the last 200 lines it wrote this page load, in order; the 201st drops the oldest; a rate-limited record is not kept.
- [ ] AC2 `toJsonl` returns one line per record with a trailing newline, and `''` for none; every line parses with `source: "aie"`.
- [ ] AC3 On `#/help/report-a-problem`, after a rejected import, "Copy diagnostics" puts exactly the console's records on the clipboard and announces "Copied N diagnostics" ("Copied 1 diagnostic" for one).
- [ ] AC4 A marker in an imported step name never reaches the clipboard.
- [ ] AC5 With no records, the page says "No problems recorded since this page loaded." and both buttons are disabled.
- [ ] AC6 A failed clipboard write shows and announces the "Download diagnostics" message and writes one `APP_CLIPBOARD_BLOCKED` record.
- [ ] AC7 "Download diagnostics" saves `aie-diagnostics-<session>.jsonl` with the same text as AC3.
- [ ] AC8 A reload empties the buffer.
- [ ] AC9 The Help menu and the `troubleshooting` page link to "Report a problem"; the page links to the repo's new-issue page.
- [ ] AC10 `#/help/problems` lists every catalog code in the fixed group order, each a link with its title.
- [ ] AC11 Every catalog code's page renders its `h1`, message, fix and the guide's three section headings; a unit test names any code that does not.
- [ ] AC12 The guide renderer emits headings, paragraphs, numbered lists and inline code, and renders anything else as plain text, never HTML.
- [ ] AC13 An unknown or lower-case code rewrites to `#/help/problems` with no new history entry.
- [ ] AC14 Each problems-panel item has a "Help" link named "Help for <CODE>" to its page, for import and edit rejections.
- [ ] AC15 Every catalog `docs` is `#/help/problems/<CODE>`; the panel link uses it; `npm run check:plugin` passes.
- [ ] AC16 `public/llms.txt` links the problems index by full URL, says it needs a browser, and points AIs to `get_repair_guide`; `mcp/docs.test.js` passes.
- [ ] AC17 `APP_CLIPBOARD_BLOCKED` exists with every catalog field, severity `warning`, and a guide that passes D2's tests.
- [ ] AC18 `#/help/devtools` shows the Chrome DevTools MCP add command and the steps to filter records on `"source":"aie"`, and links to the problems index and `ai-tools`.
- [ ] AC19 In dev, `window.aie.version` equals `APP_VERSION` and `window.aie.diagnostics()` equals the copied text; the object is frozen. In the production build `window.aie` is `undefined`.
- [ ] AC20 New pages pass axe, are keyboard operable with a visible focus indicator, and reflow at 320 px; copy results are announced.
- [ ] AC21 New pages make no request outside the app's origin.
- [ ] AC22 `CHANGELOG.md` has an Unreleased entry for D3.
- [ ] AC23 Usage: wired into N14's lists if N14 has merged; otherwise added to `docs/specs/goatcounter.md`. The plan records which.

## Slices

### Slice 0: Re-check the seams after N17 merges

**Depends-on:** none
**Files:** `plans/access-export-docs.md`

**Behavior:** none (plan bookkeeping).

**Steps:**

#### Step 0.1: Rebase and record the seams

**Complexity**: trivial
**IMPLEMENT**: If N17 is not on `origin/main`, stop and report; do not start Slice 1. Otherwise merge `origin/main`. Record in Risks: N17's actual names for `resolveHelpPath`, the registry entry shape, `bodies.jsx`, `HelpView`, the Help menu links, the `troubleshooting` page, `copyOutcome.js`, `e2e/help.js` helpers (`forEachHelpPage`), and the leave-guard call for links; whether N14 has merged (sets AC23's branch); whether E3a has merged (catalog size and merge order). Adjust file names below if they differ.
**TEST**: `npm test` and `npm run test:e2e` green on the merged base.
**REFACTOR**: None needed beyond correcting names in this plan.
**Files**: `plans/access-export-docs.md`
**Commit**: `docs: record the D3 seams after the help frame merged`

### Slice 1: Record buffer and JSONL

**Depends-on:** 0
**Files:** `src/flow/diagnostics/jsonl.js`, `src/flow/diagnostics/jsonl.test.js`, `src/shell/diagnostics.js`, `src/shell/diagnostics.test.js`

**Behavior:**

```gherkin
Feature: Recent diagnostics are kept for this page load

  Scenario: The sink keeps what it wrote, newest last
    # Still passes if: the buffer keeps the console method name alongside each line
    Given a sink with an injected console
    When it reports three problems with different codes
    Then its records are the three lines the console received, in order

  Scenario: The oldest record drops at the cap
    # Still passes if: the cap were 201 and the test only checks the first line
    Given a sink that has written 200 records
    When it writes one more
    Then it holds 200 records and the first written is gone

  Scenario: A rate-limited record is not kept
    # Still passes if: the sixth record were kept but the console still dropped it
    Given a sink and one code reported 6 times within 60 seconds
    Then it holds 5 records of that code

  Scenario: Records are a copy
    # Still passes if: records() returned a frozen array instead of a copy
    Given a sink with one record
    When the caller empties the returned list
    Then the sink still holds one record

  Scenario Outline: Joining records as JSONL
    # Still passes if: a line holding an embedded newline were split
    Given <lines>
    Then the JSONL text is <text>

    Examples:
      | lines              | text                 |
      | no lines           | an empty string      |
      | one line           | the line and "\n"    |
      | two lines          | both, each with "\n" |
```

**Steps:**

#### Step 1.1: toJsonl

**Complexity**: trivial
**IMPLEMENT**: `toJsonl(lines)` in `src/flow/diagnostics/jsonl.js`.
**TEST**: The outline rows; each output line parses with `source: "aie"` when given sink lines.
**REFACTOR**: Name the separator constant.
**Files**: `src/flow/diagnostics/jsonl.js`, `src/flow/diagnostics/jsonl.test.js`
**Covers**: AC2
**Commit**: `feat: join diagnostic records as JSONL`

#### Step 1.2: Buffer in the sink

**Complexity**: standard
**IMPLEMENT**: `createDiagnostics` keeps written lines (cap `RECORD_BUFFER_SIZE = 200`), returns `records()` and `sessionId`; module exports `diagnosticRecords` and `diagnosticSession`. `reset()` leaves the buffer alone (it is the limiter reset only).
**TEST**: The four buffer scenarios with an injected console and clock.
**REFACTOR**: Keep `write` one level deep; extract `remember(line)`.
**Files**: `src/shell/diagnostics.js`, `src/shell/diagnostics.test.js`
**Covers**: AC1
**Commit**: `feat: keep the last 200 diagnostic records in memory`

### Slice 2: Catalog code and docs links

**Depends-on:** 0
**Files:** `src/flow/diagnostics/catalog.json`, `src/flow/diagnostics/guides/APP_CLIPBOARD_BLOCKED.md`, `src/flow/diagnostics/guides.test.js`, `src/flow/diagnostics/problem.test.js`, `plugin/server/aie-mcp.js`

**Behavior:**

```gherkin
Feature: The catalog names the clipboard failure and points at help pages

  Scenario: The clipboard code is complete
    # Still passes if: the guide's "What it means" text were vague
    Given the catalog
    Then APP_CLIPBOARD_BLOCKED has every catalog field, severity "warning", owner "app" and since "0.1.0"
    And its guide says "No tool repairs this." and then tells the user what to do

  Scenario: Every docs value is the code's help page
    # Still passes if: the help route itself did not exist yet
    Given the catalog
    Then every entry's docs is "#/help/problems/" followed by its code

  Scenario: The plugin bundle matches the source
    # Still passes if: the bundle were rebuilt from a stale branch with the same catalog
    When the plugin bundle check runs
    Then it passes
```

**Steps:**

#### Step 2.1: APP_CLIPBOARD_BLOCKED and its guide

**Complexity**: standard
**IMPLEMENT**: Add the entry (title "Diagnostics could not be copied", message, fix "Use Download diagnostics instead, or allow clipboard access for this site.") and its guide; add the code to `NO_TOOL_CODES`.
**TEST**: Existing catalog and guide tests over every code; `NO_TOOL_CODES` row.
**REFACTOR**: None beyond keeping the guide to the D2 shape.
**Files**: `src/flow/diagnostics/catalog.json`, `src/flow/diagnostics/guides/APP_CLIPBOARD_BLOCKED.md`, `src/flow/diagnostics/guides.test.js`
**Covers**: AC17
**Commit**: `feat: add the APP_CLIPBOARD_BLOCKED code and guide`

#### Step 2.2: docs points at the problem page

**Complexity**: standard
**IMPLEMENT**: Rewrite every `docs` to `#/help/problems/<CODE>`; update `docsAnchor` in `problem.test.js`; run `npm run build:plugin`.
**TEST**: Catalog test per code; `npm run check:plugin`.
**REFACTOR**: Rename `docsAnchor` to `docsLink`.
**Files**: `src/flow/diagnostics/catalog.json`, `src/flow/diagnostics/problem.test.js`, `plugin/server/aie-mcp.js`
**Covers**: AC15
**Commit**: `feat: point each catalog docs link at its help page`

### Slice 3: Report a problem page

**Depends-on:** 1, 2
**Files:** `src/flow/diagnostics/copyDiagnostics.js`, `src/flow/diagnostics/copyDiagnostics.test.js`, `src/shell/download.js`, `src/shell/help/ReportProblemPage.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `src/shell/help/TroubleshootingPage.jsx`, `src/shell/HelpMenu.jsx`, `src/index.css`, `e2e/report-problem.spec.js`, `e2e/help.js`

**Behavior:**

```gherkin
Feature: Report a problem

  Scenario: Copy the diagnostics after a rejected import
    # Still passes if: the announcement used a different verb than "Copied"
    Given the browser allows clipboard writes
    And an import of a non-JSON file was rejected
    When the user opens "Report a problem" and presses "Copy diagnostics"
    Then the clipboard holds exactly the coded records the console received, one per line
    And "Copied 1 diagnostic" is shown and announced

  Scenario: Map content never reaches the clipboard
    # Still passes if: the marker appeared in a dev-only error stack
    Given an import rejected for a step named "ZZMARKERZZ"
    When the user copies the diagnostics
    Then the clipboard text does not contain "ZZMARKERZZ"

  Scenario: Nothing recorded yet
    # Still passes if: the buttons were hidden instead of disabled
    Given a fresh page load with no problems
    When the user opens "Report a problem"
    Then the page says "No problems recorded since this page loaded."
    And "Copy diagnostics" and "Download diagnostics" are disabled

  Scenario: The clipboard refuses
    # Still passes if: the record's severity were "error"
    Given the clipboard write is refused
    And one problem has been recorded
    When the user presses "Copy diagnostics"
    Then the page shows and announces "Copy did not work. Use "Download diagnostics" instead."
    And one APP_CLIPBOARD_BLOCKED record is written

  Scenario: Download the diagnostics
    # Still passes if: the file used a .txt extension but the same text
    Given one problem has been recorded
    When the user presses "Download diagnostics"
    Then a file "aie-diagnostics-<session>.jsonl" is saved with the same text Copy would give

  Scenario: A reload starts empty
    # Still passes if: the session id stayed the same across reloads
    Given one problem has been recorded
    When the page reloads and the user opens "Report a problem"
    Then the page says "No problems recorded since this page loaded."

  Scenario: The page is reachable
    # Still passes if: the Help menu link pointed at the right page with a different label
    Then the Help menu and the "When something goes wrong" page link to "Report a problem"
    And the page links to the repo's new-issue page
```

**Steps:**

#### Step 3.1: Copy outcome wording

**Complexity**: trivial
**IMPLEMENT**: `copyDiagnostics.js`: `describeDiagnostics(count)` and `describeCopy(outcome, count)` return the page line and announcement.
**TEST**: Unit tests for 0, 1 and many records, and copied vs failed.
**REFACTOR**: Share wording constants with the page.
**Files**: `src/flow/diagnostics/copyDiagnostics.js`, `src/flow/diagnostics/copyDiagnostics.test.js`
**Covers**: AC3, AC5, AC6
**Commit**: `feat: word the diagnostics copy outcome`

#### Step 3.2: The page with Copy and Download

**Complexity**: standard
**IMPLEMENT**: Register `report-a-problem` (About group) and its body. The page reads `diagnosticRecords()` when opened and on each button press, writes with `navigator.clipboard.writeText(toJsonl(...))`, reports `APP_CLIPBOARD_BLOCKED` on failure, and downloads through `downloadTextFile(name, text, 'application/x-ndjson')`. It holds the new-issue link `https://github.com/bailejl/ai-enabler/issues/new`.
**TEST**: The copy, marker, empty, refused, download and reload scenarios in `e2e/report-problem.spec.js`; the refused test declares `APP_CLIPBOARD_BLOCKED` through the D1 fixture; registry test updated.
**REFACTOR**: Reuse N17's `copyOutcome.js` if it fits (Step 0.1 note).
**Files**: `src/shell/download.js`, `src/shell/help/ReportProblemPage.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `src/index.css`, `e2e/report-problem.spec.js`, `e2e/help.js`
**Covers**: AC3, AC4, AC5, AC6, AC7, AC8, AC20, AC21
**Commit**: `feat: copy or download diagnostics from Report a problem`

#### Step 3.3: Links into the page

**Complexity**: trivial
**IMPLEMENT**: Help menu link and a line on `troubleshooting`.
**TEST**: The reachability scenario.
**REFACTOR**: None needed.
**Files**: `src/shell/HelpMenu.jsx`, `src/shell/help/TroubleshootingPage.jsx`, `e2e/report-problem.spec.js`
**Covers**: AC9
**Commit**: `feat: link to Report a problem from help`

### Slice 4: Problem pages

**Depends-on:** 2, 3
**Files:** `src/shell/help/problems.js`, `src/shell/help/problems.test.js`, `src/shell/help/guideBlocks.js`, `src/shell/help/guideBlocks.test.js`, `src/shell/help/guideTexts.js`, `src/shell/help/ProblemPage.jsx`, `src/shell/help/ProblemPage.test.jsx`, `src/shell/help/ProblemsIndexPage.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/HelpView.jsx`, `src/shell/routes.test.js`, `src/index.css`, `public/llms.txt`, `mcp/docs.test.js`, `e2e/problem-pages.spec.js`

**Behavior:**

```gherkin
Feature: A help page for every problem code

  Scenario: The problems index lists every code
    # Still passes if: codes within a group were in a different order
    When the user opens "#/help/problems"
    Then every catalog code is a link with its title
    And the groups read File, Step, Connection, AI mark, Command, Gate, App, Storage

  Scenario Outline: A problem page explains the code
    # Still passes if: the "For AI tools" heading level changed
    When the user opens "#/help/problems/<code>"
    Then the only h1 reads "<code>: <title>"
    And the page shows the catalog message and fix
    And under "For AI tools" it shows "What it means", "Repair with the tools" and "Ask the user first"

    Examples:
      | code                  | title                                  |
      | CONN_LOOP             | Connections form a loop                |
      | FILE_NOT_JSON         | File is not JSON                       |
      | APP_CLIPBOARD_BLOCKED | Diagnostics could not be copied        |

  Scenario: Every code renders
    # Still passes if: a guide's numbered steps rendered as paragraphs
    Given the catalog and the guides
    Then rendering each code's page yields its h1, message, fix and three guide sections
    And a code that does not is named in the failure

  Scenario: Guide text is never HTML
    # Still passes if: a bold marker were shown with its asterisks
    Given guide text holding "<img src=x>" and "**bold**"
    When it is rendered
    Then the page shows those characters as text and adds no image

  Scenario Outline: Unknown codes go to the index
    # Still passes if: the rewrite added the index's trailing slash
    When the user opens "<hash>"
    Then the address becomes "#/help/problems" with no new history entry

    Examples:
      | hash                         |
      | #/help/problems/NOPE         |
      | #/help/problems/conn_loop    |
      | #/help/problems/__proto__    |
      | #/help/problems/CONN_LOOP/x  |

  Scenario: llms.txt points people at the pages
    # Still passes if: the sentence said "web browser" instead of "browser"
    Then llms.txt links "https://bailejl.github.io/ai-enabler/#/help/problems" as a page for people that needs a browser
    And it says an AI uses get_repair_guide
```

**Steps:**

#### Step 4.1: Guide parser

**Complexity**: standard
**IMPLEMENT**: `parseGuide(text)` in `guideBlocks.js`: drops line 1, `##` → heading, `1. ` runs → list, blank-separated text → paragraph, backtick spans → `{ code }`.
**TEST**: Fixtures for each block type, the HTML and bold text, and every real guide parses to exactly three headings.
**REFACTOR**: Share the inline-code split with N17's changelog parser if its shape matches.
**Files**: `src/shell/help/guideBlocks.js`, `src/shell/help/guideBlocks.test.js`
**Covers**: AC11, AC12
**Commit**: `feat: parse repair guides for help pages`

#### Step 4.2: Problem routes and grouping

**Complexity**: standard
**IMPLEMENT**: `problems.js`: `PROBLEM_GROUPS`, `groupProblems(catalog)`, `resolveProblemPath(segments, catalog)`; wire into N17's `resolveHelpPath` for the `problems` prefix.
**TEST**: Grouping order and completeness; `routes.test.js` rows for the index, a code, a trailing slash, and the four unknown hashes.
**REFACTOR**: Keep `routes.js` free of catalog knowledge.
**Files**: `src/shell/help/problems.js`, `src/shell/help/problems.test.js`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/routes.test.js`
**Covers**: AC10, AC13
**Commit**: `feat: route problem codes to help pages`

#### Step 4.3: Index and problem pages

**Complexity**: standard
**IMPLEMENT**: `guideTexts.js` (glob), `ProblemsIndexPage.jsx`, `ProblemPage.jsx`; `HelpView` renders them for problem routes, with titles "<CODE> · Help · AI Enabler" and "Problems · Help · AI Enabler".
**TEST**: `ProblemPage.test.jsx` loops every catalog code (AC11 failure names the code); `e2e/problem-pages.spec.js` covers the index count, the outline rows, unknown-hash history length, axe, 320 px reflow and the offline check.
**REFACTOR**: Extract the inline-parts renderer shared by both pages.
**Files**: `src/shell/help/guideTexts.js`, `src/shell/help/ProblemPage.jsx`, `src/shell/help/ProblemPage.test.jsx`, `src/shell/help/ProblemsIndexPage.jsx`, `src/shell/help/HelpView.jsx`, `src/index.css`, `e2e/problem-pages.spec.js`
**Covers**: AC10, AC11, AC13, AC20, AC21
**Commit**: `feat: generate a help page for every problem code`

#### Step 4.4: llms.txt link

**Complexity**: trivial
**IMPLEMENT**: One line under the problems section of `public/llms.txt`.
**TEST**: `mcp/docs.test.js` asserts the URL, the browser note and `get_repair_guide`.
**REFACTOR**: None needed.
**Files**: `public/llms.txt`, `mcp/docs.test.js`
**Covers**: AC16
**Commit**: `docs: link the problem pages from llms.txt`

### Slice 5: Help links on listed problems

**Depends-on:** 4
**Files:** `src/flow/problemsView.js`, `src/flow/problemsView.test.js`, `src/shell/ProblemsPanel.jsx`, `e2e/problem-links.spec.js`

**Behavior:**

```gherkin
Feature: Each listed problem links to its help page

  Scenario: A rejected import links each problem
    # Still passes if: the link text were "More help"
    Given an import of a non-JSON file was rejected
    Then the problem has a link named "Help for FILE_NOT_JSON"
    And following it opens "#/help/problems/FILE_NOT_JSON"

  Scenario: A rejected edit links each problem
    # Still passes if: only the first of several problems had a link
    Given an edit that would make a loop was rejected
    Then the problem has a link named "Help for CONN_LOOP" to its page
    And Back returns to the project with its map unchanged

  Scenario: The link comes from the catalog
    # Still passes if: the view built the link from the code instead of docs
    Given a problems view built from one problem
    Then its item carries the problem's code and the catalog docs link
```

**Steps:**

#### Step 5.1: Items carry code and docs

**Complexity**: trivial
**IMPLEMENT**: `toItem` adds `code` and `docs` from the catalog.
**TEST**: `problemsView.test.js`.
**REFACTOR**: None needed.
**Files**: `src/flow/problemsView.js`, `src/flow/problemsView.test.js`
**Covers**: AC14, AC15
**Commit**: `feat: problems view items carry their help link`

#### Step 5.2: Panel renders the link

**Complexity**: standard
**IMPLEMENT**: `ProblemsPanel` renders the "Help" link through the leave guard on the project route.
**TEST**: `e2e/problem-links.spec.js` import and edit scenarios, axe on the panel.
**REFACTOR**: Keep the list item markup in one place.
**Files**: `src/shell/ProblemsPanel.jsx`, `e2e/problem-links.spec.js`
**Covers**: AC14, AC20
**Commit**: `feat: link each listed problem to its help page`

### Slice 6: DevTools access

**Depends-on:** 4
**Files:** `src/shell/devAccess.js`, `src/shell/devAccess.test.js`, `src/main.jsx`, `src/shell/help/DevToolsPage.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `e2e/devtools.spec.js`, `e2e/pages.spec.js`

**Behavior:**

```gherkin
Feature: An AI agent can read the diagnostics

  Scenario: The DevTools help page
    # Still passes if: the command named a pinned version of the server
    When the user opens "#/help/devtools"
    Then it shows the command to add Chrome DevTools MCP
    And the steps to filter console messages on "source":"aie"
    And links to the problems index and "AI tools and skills"

  Scenario: window.aie in a dev build
    # Still passes if: diagnostics() returned the records with a different line order across reloads
    Given a dev build where one problem has been recorded
    Then window.aie.version is the app version
    And window.aie.diagnostics() equals the text "Copy diagnostics" gives
    And window.aie cannot be changed

  Scenario: No window.aie in production
    # Still passes if: the production bundle held dead code that never runs
    Given the production build
    Then window.aie is undefined
```

**Steps:**

#### Step 6.1: installDevAccess

**Complexity**: standard
**IMPLEMENT**: `devAccess.js`; `main.jsx` calls it inside `if (import.meta.env.DEV)` with `APP_VERSION` and `() => toJsonl(diagnosticRecords())`.
**TEST**: Unit test on the frozen object and values; dev e2e in `e2e/devtools.spec.js`; production check in `e2e/pages.spec.js` (the `pages` project).
**REFACTOR**: None beyond naming.
**Files**: `src/shell/devAccess.js`, `src/shell/devAccess.test.js`, `src/main.jsx`, `e2e/devtools.spec.js`, `e2e/pages.spec.js`
**Covers**: AC19
**Commit**: `feat: expose read-only diagnostics on window.aie in dev builds`

#### Step 6.2: DevTools help page

**Complexity**: trivial
**IMPLEMENT**: Register `devtools` (About group); the page uses N17's copy-command component for `claude mcp add chrome-devtools -- npx chrome-devtools-mcp@latest`.
**TEST**: Page scenario, axe and reflow through the registry loop.
**REFACTOR**: None needed.
**Files**: `src/shell/help/DevToolsPage.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `e2e/devtools.spec.js`
**Covers**: AC18, AC20, AC21
**Commit**: `docs: add the DevTools help page`

### Slice 7: Usage and changelog

**Depends-on:** 5, 6
**Files:** `CHANGELOG.md`, `docs/specs/goatcounter.md`, `src/shell/usage.js`, `src/shell/usage.test.js`, `src/shell/help/ReportProblemPage.jsx`

**Behavior:**

```gherkin
Feature: D3 is counted and recorded

  Scenario: Usage names exist when counting is live
    # Still passes if: the event fired before the clipboard write settled
    Given N14 has merged
    Then "/help/problems/:code" is a route template and "diagnostics-copied" is an event
    And a successful copy counts "diagnostics-copied" once and a failed copy counts nothing

  Scenario: Usage names are handed to N14 when it has not merged
    # Still passes if: the note were worded differently
    Given N14 has not merged
    Then the GoatCounter spec lists the route template and the event for N14 to add

  Scenario: The changelog says what shipped
    # Still passes if: the entry sat under Changed instead of Added
    Then CHANGELOG.md's Unreleased section names Report a problem, problem pages and DevTools access
```

**Steps:**

#### Step 7.1: Usage per N14 state

**Complexity**: standard
**IMPLEMENT**: Branch recorded in Step 0.1: either add the template and event to N14's lists and call the sender after a successful copy, or add both to `docs/specs/goatcounter.md`.
**TEST**: N14 merged: unit tests on its lists and an e2e that a copy counts once. Not merged: the spec diff.
**REFACTOR**: None needed.
**Files**: `src/shell/usage.js`, `src/shell/usage.test.js`, `src/shell/help/ReportProblemPage.jsx`, `docs/specs/goatcounter.md`
**Covers**: AC23
**Commit**: `feat: count diagnostics copies and problem page views`

#### Step 7.2: Changelog

**Complexity**: trivial
**IMPLEMENT**: Unreleased "Added" entry.
**TEST**: The D1 changelog test still passes.
**REFACTOR**: None needed.
**Files**: `CHANGELOG.md`
**Covers**: AC22
**Commit**: `docs: add D3 to the changelog`

## Parallelization

```mermaid
graph TD
  S0[Slice 0] --> S1[Slice 1]
  S0 --> S2[Slice 2]
  S1 --> S3[Slice 3]
  S2 --> S3
  S2 --> S4[Slice 4]
  S3 --> S4
  S4 --> S5[Slice 5]
  S4 --> S6[Slice 6]
  S5 --> S7[Slice 7]
  S6 --> S7
```

| Wave | Slices (parallel) |
| ---- | ----------------- |
| 1    | 0                 |
| 2    | 1, 2              |
| 3    | 3                 |
| 4    | 4                 |
| 5    | 5, 6              |
| 6    | 7                 |

## Complexity Classification

| Rating     | Criteria                                                                         | Review depth                                        |
| ---------- | -------------------------------------------------------------------------------- | --------------------------------------------------- |
| `trivial`  | Single-file rename, config change, typo fix, documentation-only                  | Skip inline review; covered by final `/code-review` |
| `standard` | New function, test, module, or behavioral change within existing patterns        | Spec-compliance + relevant quality agents           |
| `complex`  | Architectural change, security-sensitive, cross-cutting concern, new abstraction | Full agent suite including opus-tier agents         |

## Pre-PR Quality Gate

- [ ] `npm test` passes
- [ ] `npm run test:e2e` passes
- [ ] `npm run lint` and `npm run lint:deep` pass
- [ ] `npm run format:check` passes
- [ ] `npm run check:plugin` passes
- [ ] `/code-review` passes
- [ ] `CHANGELOG.md` updated

## Risks & Open Questions

- N17 is not built yet. Every slice from 3 on uses its registry, `HelpView`, `bodies.jsx` and leave guard; Step 0.1 corrects the names. If N17 changes the reserved `problems` prefix, Slice 4 adapts to its resolver.
- `catalog.json` and the plugin bundle: E3a edits both. Whichever merges second rebases and rebuilds; this PR merges alone.
- Clipboard e2e runs in Chromium only (permissions API). The refused path is stubbed, so it runs in every browser project.
- Guide bundle size: about 216 KB of Markdown in the main chunk. If the build warns, `guideTexts.js` switches to a lazy glob behind the problem page; recorded here so a reviewer does not treat it as scope creep.
- Dev-only `error.message` and `error.stack` can appear in copied text from a dev build. Production copies hold `error.name` only (D1).

## Build Progress

### Slices (grouped by wave)

#### Wave 1

- [ ] Slice 0: Re-check the seams after N17 merges
  - [ ] Step 0.1: Rebase and record the seams

#### Wave 2

- [ ] Slice 1: Record buffer and JSONL
  - [ ] Step 1.1: toJsonl
  - [ ] Step 1.2: Buffer in the sink
- [ ] Slice 2: Catalog code and docs links
  - [ ] Step 2.1: APP_CLIPBOARD_BLOCKED and its guide
  - [ ] Step 2.2: docs points at the problem page

#### Wave 3

- [ ] Slice 3: Report a problem page
  - [ ] Step 3.1: Copy outcome wording
  - [ ] Step 3.2: The page with Copy and Download
  - [ ] Step 3.3: Links into the page

#### Wave 4

- [ ] Slice 4: Problem pages
  - [ ] Step 4.1: Guide parser
  - [ ] Step 4.2: Problem routes and grouping
  - [ ] Step 4.3: Index and problem pages
  - [ ] Step 4.4: llms.txt link

#### Wave 5

- [ ] Slice 5: Help links on listed problems
  - [ ] Step 5.1: Items carry code and docs
  - [ ] Step 5.2: Panel renders the link
- [ ] Slice 6: DevTools access
  - [ ] Step 6.1: installDevAccess
  - [ ] Step 6.2: DevTools help page

#### Wave 6

- [ ] Slice 7: Usage and changelog
  - [ ] Step 7.1: Usage per N14 state
  - [ ] Step 7.2: Changelog
