# Plan: D3 Access, export, docs

**Created**: 2026-12-05
**Branch**: feat/d3-access-export-docs
**Status**: approved (2026-12-05, by the user: two PRs, summary on problem pages, settled UX trade-offs kept)
**Examination**: not-applicable
**Examination reason**: standing rule: the plugin recorder bug does not credit file-redirected output, and summary reporters hide test names; code review and CI still gate the PR
**Gherkin persistence**: plan-file-only
**Spec**: `docs/specs/access-export-docs.md` (AC1–AC23, gate passed 2026-12-05, all ten decisions accepted as recommended). Row 12 of `plans/mvp-order.md`.
**Build waits for**: N17 help frame (`feat/help-frame`) to merge. Step 0.1 is a hard gate: it checks N17's seams, and if more than names differ, plan review re-runs before Slice 1.

## Goal

Let a person hand their diagnostics to someone, and let people and agents find out what a problem code means. A "Report a problem" help page copies this page load's last 200 coded records as JSONL, with a Download button beside it. Every catalog code gets a generated help page at `#/help/problems/<CODE>` from `catalog.json` and its D2 guide, under a problems index, and every problem the shared problems panel lists links to its page. A help page explains how an AI agent reads the records through Chrome DevTools MCP, and dev builds expose a read-only `window.aie`.

**Approach stances** (`knowledge/decision-defaults.md`):

- Scope: the spec's ACs only. No `mcp/` source change, no save-file field, no command, no schema bump. Problems shown outside `ProblemsPanel` (the announcer line, the crash screen) get no link; the crash screen already shows the code.
- Data change: none to the save file. `catalog.json` gains one entry, and every entry's `docs` value changes from `#<kebab-code>` to `#/help/problems/<CODE>` (accepted decision). Nothing reads `docs` today, so there is no reader to migrate.
- Replace vs. merge: N17's reserved `problems` prefix is extended, not replaced. Its unknown-help rewrite stays for every other path; N17's own `#/help/problems/X → #/help` test rows change to the new target.
- Integration: **two PRs** (approved) from this branch, in order. PR A = Slices 1–3 (copy and download, the new code, help links into the page) plus its changelog line: useful alone. PR B = Slices 4–7 (problem pages, the `docs` rewrite, panel links, DevTools, usage). Each touches `catalog.json` and the plugin bundle, so each merges alone and one at a time with E3a. One PR is the fallback if you prefer it.

**Design decisions** (correct them at this gate):

- **Buffer in the sink.** `createDiagnostics` keeps the serialized lines it wrote, capped at `RECORD_BUFFER_SIZE = 200`, and returns `records()` (a new array each call) and `session`. Only emitted lines enter it, after the console call, so a kept line carries D1's `suppressed` count. The module exports `diagnosticRecords` and `diagnosticSession`.
- **JSONL helper.** `src/flow/diagnostics/jsonl.js`: `toJsonl(lines)` joins with `\n` plus a trailing `\n`, `''` for none. It never re-serializes, so the text is byte-identical to the console.
- **One clipboard helper.** N17's `copyToClipboard(clipboard, text)` in `src/shell/help/copyOutcome.js` already returns `'copied' | 'failed'` (a missing API, a throw or a rejection is `'failed'`). The report page reuses it; `CopyCommand` is unchanged; each page keeps its own wording. (Step 0.1 found it; this replaces the planned `src/shell/clipboard.js`.)
- **Report page hook.** `src/shell/help/useReportProblem.js` takes `{ records, session, writeText, download, report }`, so it is unit tested without Playwright. It re-reads `records()` on each render and after each press, so the count and button state stay current, and a failed copy's `APP_CLIPBOARD_BLOCKED` record is in the next count, copy and download (intended). Wording comes from `src/flow/diagnostics/copyDiagnostics.js` (pure).
- **Announcements.** One persistent `role="status"` element on the page. Each press clears it, then sets the new text on the next frame, so the same result twice is spoken twice. Focus stays on the pressed button. The failure text is visible, not colour only.
- **Report page content.** In order: what the records hold ("codes, severities, app version, a session id and times; never map content, names or file text"); "Records are kept only until you reload or close this tab."; three steps (copy or download, open a new issue, paste or attach); the count line (`N diagnostics ready` or the empty line); the two buttons; the status; the new-issue link, marked "(opens GitHub in a new tab)" with `target="_blank" rel="noopener"`. The empty line sits before the disabled buttons and adds "Reproduce the problem, then come back here."
- **Wording.** Buttons and the file name say "diagnostics"; the count uses `formatCount`, so one reads "Copied 1 diagnostic". The empty line is the spec's "No problems recorded since this page loaded."
- **Problem hash.** `src/flow/diagnostics/problemHash.js`: `problemHash(code)` and `PROBLEMS_HASH = '#/help/problems'` are the one place the URL scheme lives. The catalog test asserts `docs === problemHash(code)`; the router, the index page and the panel use the function or the `docs` it equals.
- **Problem routes.** `src/shell/help/problems.js` (pure): `PROBLEM_GROUPS` (FILE, STEP, CONN, MARK, CMD, GATE, APP, STORE, with display names File, Step, Connection, AI mark, Command, Gate, App, Storage), `groupProblems(codes)` (catalog order within a group; throws on a prefix outside the groups, so E3a's codes cannot vanish), and `resolveProblemPath(rest)`. N17's `resolveHelpPath` returns `{ page: 'problems' }` for the index and `{ page: 'problems', code }` for a code, using `isCatalogCode` from `problem.js`; anything else under the prefix returns the index route, so its canonical hash differs and `rewriteTarget` replaces it. `#/help/problems/` and `#/help/problems/CONN_LOOP/` rewrite to the slashless form. `problems` is a registry entry (About group), so the index is in the help index, the nav, and N17's registry loops; codes are not registry entries.
- **Guide blocks.** `src/flow/diagnostics/guideBlocks.js` (pure, beside D2's checker): `parseGuide(text)` → `[{ heading, blocks }]` with blocks `{ paragraph | list }` and inline parts `{ text } | { code }`. It drops line 1 and reads section names from constants `guideChecks.js` now exports (`SECTION_HEADINGS`, `NUMBERED_STEP`). Anything else stays text. React renders parts as elements; no `dangerouslySetInnerHTML`.
- **Guide loading, lazy.** `src/shell/help/guideTexts.js` holds an eager `import.meta.glob('../../flow/diagnostics/guides/*.md', { query: '?raw', import: 'default', eager: true })`. Only `ProblemPage.jsx` and `ProblemsIndexPage.jsx` import it, and `HelpView` loads both through `React.lazy`, so the guide text is a separate same-origin chunk fetched on the first problem route (offline still works after load; the Pages build serves it). A test asserts the glob's codes equal `readGuides()`'s codes (test files may import it under D2 AC20). Under `Suspense`, `HelpView` moves focus to the `h1` once the lazy page renders.
- **Problem page order.** `h1` "<CODE>: <title>" (`overflow-wrap: anywhere`), then `h2` "What it means" (catalog `summary`) and `h2` "What to do" (catalog `fix`), then `h2` "For AI tools" with the guide's three sections as `h3`s. The page shows `summary`, not `message`: 29 messages hold `{placeholders}` that only a live problem fills (review finding; spec component 4 and AC11 updated to match). The index uses one `h2` per group and a `ul` of links.
- **Panel link.** `toProblemsView` items already carry `code`; they gain `docs` through `docsFor(code)` exported from `problem.js`. `ProblemsPanel` renders `<a href={docs} aria-label={`Help for ${code}`}>Help</a>` after the fix. Same tab (accepted): Back returns to the project, which E1 has saved, and the rejection list is gone. The leave guard: Step 0.1 records how N17's in-app links call E1's `useLeaveGuard`; the panel uses the same mechanism. If that is a prop, Slice 5 adds the four call sites (`App.jsx`, `ImportStatus.jsx`, `StoreProblems.jsx`, `ProjectMissing.jsx`) to its files.
- **`window.aie`.** `src/shell/devAccess.js` exports `installDevAccess(target, { version, records })`, which sets a frozen `{ version, diagnostics }`. `main.jsx` calls it only inside `if (import.meta.env.DEV)`, so Vite drops it from production.
- **E2e mechanics.** Chromium grants `clipboard-read`/`clipboard-write`; the refused path stubs `writeText` to reject and the absent path deletes `navigator.clipboard`, both with `page.addInitScript`. Records are compared with the console messages whose text parses with `source: "aie"`, in arrival order. Download uses `page.waitForEvent('download')`.

## Acceptance Criteria

- [ ] AC1 The sink keeps the last 200 lines it wrote this page load, in order; the 201st drops the oldest; a rate-limited record is not kept, and the next kept record of that code has `suppressed` equal to the number dropped since its last kept record.
- [ ] AC2 `toJsonl` returns one line per record with a trailing newline, and `''` for none; every line parses with `source: "aie"`.
- [ ] AC3 On `#/help/report-a-problem`, after a rejected import, "Copy diagnostics" puts on the clipboard, in order, exactly the `source: "aie"` console messages, and shows and announces "Copied N diagnostics" ("Copied 1 diagnostic" for one).
- [ ] AC4 After an import rejected with `CONN_SELF` for a step named `ZZMARKERZZ`, the copied text contains the `CONN_SELF` record and does not contain `ZZMARKERZZ`.
- [ ] AC5 With no records, the page says "No problems recorded since this page loaded." and both buttons are disabled.
- [ ] AC6 On each press of "Copy diagnostics" with a refused or absent clipboard, the page shows and announces `Copy did not work. Use "Download diagnostics" instead.` and writes one `APP_CLIPBOARD_BLOCKED` record with severity `warning` (two presses, two records).
- [ ] AC7 "Download diagnostics" saves `aie-diagnostics-<session>.jsonl`, where `<session>` is the sink's session id, containing exactly the text Copy would give at that moment, including any `APP_CLIPBOARD_BLOCKED` records already written.
- [ ] AC8 A reload empties the buffer.
- [ ] AC9 The Help menu on a project page and the `troubleshooting` page link to "Report a problem"; the page links to `https://github.com/bailejl/ai-enabler/issues/new` with `target="_blank"`, `rel="noopener"` and text saying it opens GitHub in a new tab.
- [ ] AC10 `#/help/problems` lists every catalog code under its group heading, groups in the fixed order and codes in catalog order, each a link with its title.
- [ ] AC11 Every catalog code's page renders its `h1`, summary, fix and the guide's three `h3` sections, with no `{name}` placeholder; a unit test names any code that does not.
- [ ] AC12 The guide renderer emits headings, paragraphs, ordered lists and inline code, and renders anything else as plain text, never HTML.
- [ ] AC13 An unknown or lower-case code rewrites to `#/help/problems` with no new history entry.
- [ ] AC14 Each problems-panel item has a "Help" link named "Help for <CODE>" to its page, for import and edit rejections.
- [ ] AC15 Every catalog `docs` equals `problemHash(code)`; the panel link uses it; `npm run check:plugin` passes.
- [ ] AC16 `public/llms.txt` links the problems index by full URL, says it needs a browser, and points AIs to `get_repair_guide`; `mcp/docs.test.js` passes.
- [ ] AC17 `APP_CLIPBOARD_BLOCKED` exists with every field the catalog tests require of an entry, severity `warning`, owner `app`, since `0.1.0`, is in `NO_TOOL_CODES`, and has a guide that passes D2's tests.
- [ ] AC18 `#/help/devtools` shows the Chrome DevTools MCP add command, says Chrome is needed and the tab must stay open, gives the steps to filter records on `"source":"aie"`, says `window.aie` is dev-only, and links to the problems index and `ai-tools`.
- [ ] AC19 In dev, `window.aie.version` equals `APP_VERSION`, `window.aie.diagnostics()` equals the copied text, and assigning to it throws in strict mode. In the production build `window.aie` is `undefined` and the built JS has no `installDevAccess`.
- [ ] AC20 New pages, with no records and after a rejected import, report zero axe violations for the `e2e/axe.js` WCAG 2.0/2.1 A and AA tags; Tab reaches every control and each focused control shows a solid outline of at least 2 px (the `e2e/a11y.spec.js` check); at 320 CSS px the document's `scrollWidth` does not exceed its `clientWidth`; each copy outcome is text in a `role="status"` element.
- [ ] AC21 New pages make no request to another origin, other than a navigation the user starts from the new-issue link.
- [ ] AC22 `CHANGELOG.md` has Unreleased "Added" entries for D3: PR A adds a line naming "Report a problem" and copying or downloading diagnostics; PR B adds problem pages and DevTools access.
- [ ] AC23 Usage: if N14 had merged at Step 0.1, N14 already wires `diagnostics-copied` and adds `USAGE_SEND_FAILED`, so PR B only maps its problem routes to `problemCountPath` (`src/shell/usage.js`, takes `(code, catalog)`) and adds a `USAGE` group ("Usage") to `groupProblems`; otherwise `docs/specs/goatcounter.md` names `/help/problems/:code` and `diagnostics-copied`.

## Slices

### Slice 0: Re-check the seams after N17 merges

**Depends-on:** none
**Files:** `plans/access-export-docs.md`

**Behavior:** none (plan bookkeeping).

**Steps:**

#### Step 0.1: Rebase and record the seams

**Complexity**: trivial
**IMPLEMENT**: If N17 is not on `origin/main`, stop and report. Otherwise merge `origin/main` and fill this checklist in Risks, each "exists: yes/no, plan edit made": `resolveHelpPath` and its return shape; the registry entry shape; `bodies.jsx`; `HelpView` (lazy-friendly); the Help menu links; `TroubleshootingPage.jsx`; N17's copy-command component and its clipboard call; `e2e/help.js` `forEachHelpPage`; how in-app links call `useLeaveGuard`; N17's `#/help/problems/X` rows in `routes.test.js`, `pages.test.js`, `e2e/help.spec.js`. Record whether N14 has merged (picks AC23's branch; delete the other branch's scenario from Slice 7) and whether E3a has merged. If a seam differs in more than a name, stop and re-run plan review.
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

  Scenario: The sink keeps what it wrote, in order
    # Still passes if: the buffer stored each record re-serialized with the same key order
    Given a sink with an injected console
    When it reports three problems with different codes
    Then its records equal, in order, the three strings the console received

  Scenario: The oldest record drops at the cap
    # Still passes if: the cap were applied after a copy instead of on write
    Given a sink that has written records numbered 1 to 200
    When it writes record 201
    Then it holds 200 records, the first is record 2 and the last is record 201

  Scenario: A rate-limited record is not kept, and the next kept one counts it
    # Still passes if: the suppressed count were reset by a different code
    Given one code reported 6 times within 60 seconds
    Then the sink holds 5 records of that code
    When the same code is reported again after the window
    Then the last record has suppressed 1

  Scenario: The caller cannot change the buffer
    # Still passes if: records() returned the same new array to two callers in one tick
    Given a sink with one record
    When the caller empties the list it got
    Then the sink still returns one record

  Scenario Outline: Joining records as JSONL
    # Still passes if: toJsonl trimmed trailing spaces inside a line
    Given <lines>
    Then the JSONL text is <text>

    Examples:
      | lines     | text                          |
      | no lines  | an empty string               |
      | one line  | the line followed by "\n"     |
      | two lines | line 1, "\n", line 2, "\n"    |
```

**Steps:**

#### Step 1.1: toJsonl

**Complexity**: trivial
**IMPLEMENT**: `toJsonl(lines)` in `src/flow/diagnostics/jsonl.js`.
**TEST**: The outline rows; lines from a real sink parse with `source: "aie"`.
**REFACTOR**: Name the separator constant.
**Files**: `src/flow/diagnostics/jsonl.js`, `src/flow/diagnostics/jsonl.test.js`
**Covers**: AC2
**Commit**: `feat: join diagnostic records as JSONL`

#### Step 1.2: Buffer in the sink

**Complexity**: standard
**IMPLEMENT**: `createDiagnostics` keeps written lines (cap 200) and returns `records()` and `session`; the module exports `diagnosticRecords` and `diagnosticSession`. `reset()` stays the limiter reset only.
**TEST**: The four buffer scenarios with an injected console and clock.
**REFACTOR**: Extract `remember(line)` so `write` stays one level deep.
**Files**: `src/shell/diagnostics.js`, `src/shell/diagnostics.test.js`
**Covers**: AC1
**Commit**: `feat: keep the last 200 diagnostic records in memory`

### Slice 2: The clipboard code

**Depends-on:** 0
**Files:** `src/flow/diagnostics/catalog.json`, `src/flow/diagnostics/guides/APP_CLIPBOARD_BLOCKED.md`, `src/flow/diagnostics/guides.test.js`, `plugin/server/aie-mcp.js`

**Behavior:**

```gherkin
Feature: The catalog names the clipboard failure

  Scenario: The clipboard code is complete
    # Still passes if: the guide's wording changed but kept its shape
    Given the catalog
    Then APP_CLIPBOARD_BLOCKED has every catalog field, severity "warning", owner "app" and since "0.1.0"
    And its guide has the three D2 sections, "No tool repairs this." and then a line starting "Tell the user"

  Scenario: The plugin bundle carries the new guide
    # Still passes if: the bundle were rebuilt with an older guide text for another code
    When the plugin bundle check runs
    Then it passes
```

**Steps:**

#### Step 2.1: APP_CLIPBOARD_BLOCKED and its guide

**Complexity**: standard
**IMPLEMENT**: Add the entry (title "Diagnostics could not be copied"; fix "Use Download diagnostics instead, or allow clipboard access for this site.") and its guide; add the code to `NO_TOOL_CODES`; run `npm run build:plugin`.
**TEST**: Existing catalog and guide tests over every code; `npm run check:plugin`.
**REFACTOR**: None beyond keeping the guide to the D2 shape.
**Files**: `src/flow/diagnostics/catalog.json`, `src/flow/diagnostics/guides/APP_CLIPBOARD_BLOCKED.md`, `src/flow/diagnostics/guides.test.js`, `plugin/server/aie-mcp.js`
**Covers**: AC17
**Commit**: `feat: add the APP_CLIPBOARD_BLOCKED code and guide`

### Slice 3: Report a problem page

**Depends-on:** 1, 2
**Files:** `src/flow/diagnostics/copyDiagnostics.js`, `src/flow/diagnostics/copyDiagnostics.test.js`, `src/shell/download.js`, `src/shell/help/useReportProblem.js`, `src/shell/help/useReportProblem.test.jsx`, `src/shell/help/ReportProblemPage.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `src/shell/help/TroubleshootingPage.jsx`, `src/shell/HelpMenu.jsx`, `src/index.css`, `e2e/report-problem.spec.js`, `e2e/help.js`, `e2e/a11y.spec.js`, `e2e/shell.spec.js`, `e2e/views.js`, `src/shell/HelpMenu.test.jsx`, `src/flow/copyOutcome.js`, `src/flow/copyOutcome.test.js`, `src/shell/help/copyOutcome.js`, `CHANGELOG.md`

**Behavior:**

```gherkin
Feature: Report a problem

  Scenario: Copy the diagnostics after a rejected import
    # Still passes if: the status text were set without clearing it first
    Given the browser allows clipboard writes
    And an import of a non-JSON file was rejected
    When the user opens "Report a problem" and presses "Copy diagnostics"
    Then the clipboard lines equal, in order, the console messages with source "aie"
    And the status shows and announces "Copied 1 diagnostic"
    And focus stays on "Copy diagnostics"

  Scenario: Map content never reaches the clipboard
    # Still passes if: dev builds added error.message to APP_ records, which this rejection does not write
    Given an import rejected with CONN_SELF for a step named "ZZMARKERZZ"
    When the user copies the diagnostics
    Then the clipboard holds a CONN_SELF record
    And the clipboard text does not contain "ZZMARKERZZ"

  Scenario: Nothing recorded yet
    # Still passes if: the empty line came after the buttons in reading order
    Given a fresh page load with no problems
    When the user opens "Report a problem"
    Then the page says "No problems recorded since this page loaded."
    And "Copy diagnostics" and "Download diagnostics" are disabled

  Scenario Outline: The clipboard is not available
    # Still passes if: the failure message were shown in red only and also in text
    Given <clipboard>
    And one problem has been recorded
    When the user presses "Copy diagnostics"
    Then the status shows and announces "Copy did not work. Use "Download diagnostics" instead."
    And one APP_CLIPBOARD_BLOCKED record with severity "warning" is written
    And the count line says "2 diagnostics ready"

    Examples:
      | clipboard                         |
      | the clipboard write is refused    |
      | the browser has no clipboard API  |

  Scenario: Two refused copies
    # Still passes if: the second press wrote its record but the test read only the status
    Given the clipboard write is refused
    When the user presses "Copy diagnostics" twice
    Then two APP_CLIPBOARD_BLOCKED records are written
    And the status announces the failure each time

  Scenario: Download after a refused copy
    # Still passes if: the file name used the date instead of the session id
    Given a refused copy wrote one APP_CLIPBOARD_BLOCKED record
    When the user presses "Download diagnostics"
    Then a file "aie-diagnostics-<session>.jsonl" is saved
    And its text equals the console messages with source "aie", its last line the APP_CLIPBOARD_BLOCKED record

  Scenario: The clipboard holds the last 200
    # Still passes if: the count line read the console instead of the buffer
    Given 201 coded problems were recorded
    When the user presses "Copy diagnostics"
    Then the clipboard holds 200 lines and the first problem's record is not among them
    And the status announces "Copied 200 diagnostics"

  Scenario: A reload starts empty
    # Still passes if: the buffer were kept but hidden after reload
    Given one problem has been recorded
    When the page reloads and the user opens "Report a problem"
    Then the page says "No problems recorded since this page loaded."

  Scenario: The page is reachable and says what to do next
    # Still passes if: the steps were in a different order
    Given a project is open
    When the user follows "Report a problem" from the Help menu, and again from "When something goes wrong"
    Then each opens "#/help/report-a-problem"
    And the page says records are kept only until reload, lists the three steps, and has a "new issue" link that opens in a new tab

  Scenario Outline: The page meets the shell checks
    # Still passes if: only the desktop width were scanned
    When the user opens "#/help/report-a-problem" <state> at 320 px wide and tabs through it
    Then axe reports no violations, each focused control shows a focus indicator, nothing scrolls sideways, and no request leaves the app's origin

    Examples:
      | state                  |
      | with no records        |
      | after a rejected import |
```

**Steps:**

#### Step 3.1: Copy wording

**Complexity**: trivial
**IMPLEMENT**: `copyDiagnostics.js`: `describeReady(count)` and `describeCopy(outcome, count)` using `formatCount`.
**TEST**: Unit tests for 0, 1, 2 and 200 records, copied and failed.
**REFACTOR**: Share wording constants with the page.
**Files**: `src/flow/diagnostics/copyDiagnostics.js`, `src/flow/diagnostics/copyDiagnostics.test.js`
**Covers**: AC3, AC5, AC6
**Commit**: `feat: word the diagnostics copy outcome`

#### Step 3.2: Clipboard helper

**Complexity**: trivial
**IMPLEMENT**: None. N17's `copyToClipboard` (`src/shell/help/copyOutcome.js`) is the helper; Step 3.3 injects it.
**TEST**: `copyOutcome.test.js` already covers success, rejection and a missing API.
**REFACTOR**: None needed.
**Files**: `src/shell/help/copyOutcome.js`
**Covers**: AC6
**Commit**: none (no change)

#### Step 3.3: Report page state

**Complexity**: standard
**IMPLEMENT**: `useReportProblem` with injected `records`, `session`, `writeText`, `download`, `report`; `downloadTextFile` gains an optional MIME type (default unchanged).
**TEST**: Hook tests: empty, copy success, refused, two refused presses, count refresh after a press, download name and text.
**REFACTOR**: Keep the hook free of DOM access.
**Files**: `src/shell/help/useReportProblem.js`, `src/shell/help/useReportProblem.test.jsx`, `src/shell/download.js`
**Covers**: AC3, AC5, AC6, AC7
**Commit**: `feat: report page state for copying diagnostics`

#### Step 3.4: The page

**Complexity**: standard
**IMPLEMENT**: Register `report-a-problem` (About group) and its body with the content order above.
**TEST**: All Slice 3 scenarios except reachability in `e2e/report-problem.spec.js`; refused tests declare `APP_CLIPBOARD_BLOCKED` through D1's fixture; the registry loop covers axe, reload and offline.
**REFACTOR**: Extract the status element if N17 has one.
**Files**: `src/shell/help/ReportProblemPage.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `src/index.css`, `e2e/report-problem.spec.js`, `e2e/help.js`
**Covers**: AC3, AC4, AC5, AC6, AC7, AC8, AC20, AC21
**Commit**: `feat: copy or download diagnostics from Report a problem`

#### Step 3.5: Links into the page and changelog

**Complexity**: trivial
**IMPLEMENT**: Help menu link, a line on `troubleshooting`, and the PR A changelog line.
**TEST**: The reachability scenario.
**REFACTOR**: None needed.
**Files**: `src/shell/HelpMenu.jsx`, `src/shell/help/TroubleshootingPage.jsx`, `e2e/report-problem.spec.js`, `CHANGELOG.md`
**Covers**: AC9, AC22
**Commit**: `feat: link to Report a problem from help`

### Slice 4: Problem pages

**Depends-on:** 3
**Files:** `src/flow/diagnostics/problemHash.js`, `src/flow/diagnostics/problemHash.test.js`, `src/flow/diagnostics/catalog.json`, `src/flow/diagnostics/problem.test.js`, `plugin/server/aie-mcp.js`, `src/flow/diagnostics/guideChecks.js`, `src/flow/diagnostics/guideBlocks.js`, `src/flow/diagnostics/guideBlocks.test.js`, `src/shell/help/problems.js`, `src/shell/help/problems.test.js`, `src/shell/help/guideTexts.js`, `src/shell/help/guideTexts.test.js`, `src/shell/help/ProblemPage.jsx`, `src/shell/help/ProblemPage.test.jsx`, `src/shell/help/ProblemsIndexPage.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `src/shell/help/HelpView.jsx`, `src/shell/routes.test.js`, `src/index.css`, `public/llms.txt`, `mcp/docs.test.js`, `e2e/problem-pages.spec.js`, `e2e/help.spec.js`

**Behavior:**

```gherkin
Feature: A help page for every problem code

  Scenario: Every docs value is the code's help page
    # Still passes if: problemHash encoded the code although codes need no encoding
    Given the catalog
    Then every entry's docs equals "#/help/problems/" followed by its code

  Scenario: The problems index lists every code
    # Still passes if: the group headings were h3 instead of h2
    When the user opens "#/help/problems"
    Then the groups read File, Step, Connection, AI mark, Command, Gate, App, Storage, in that order
    And each group lists its codes in catalog order, each a link with its title
    And the number of links equals the number of catalog codes

  Scenario: A code with an unknown prefix fails the build
    # Still passes if: the error named only the prefix, not the code
    Given a catalog with a code "ZZZ_NEW"
    When the codes are grouped
    Then grouping fails and names "ZZZ_NEW"

  Scenario Outline: A problem page explains the code
    # Still passes if: the "What to do" heading were reworded
    When the user opens "#/help/problems/<code>"
    Then the only h1 reads "<code>: <title>"
    And the page shows the catalog summary and fix
    And under the h2 "For AI tools" it shows the h3s "What it means", "Repair with the tools" and "Ask the user first"

    Examples:
      | code                  | title                           |
      | CONN_LOOP             | Connections form a loop         |
      | FILE_NOT_JSON         | File is not JSON                |
      | APP_CLIPBOARD_BLOCKED | Diagnostics could not be copied |

  Scenario: Every code renders without placeholders
    # Still passes if: a guide's inline code lost its code element but kept its text
    Given the catalog and the guides
    Then each code's page has its h1, summary, fix, three h3 sections and at least one paragraph or list item under each
    And no page text outside code elements matches "{name}"
    And a code that fails is named in the failure

  Scenario: Guide blocks render as elements
    # Still passes if: the list rendered as ul instead of ol
    Given guide text with a section heading, a paragraph, a 2-item numbered list and "`inline code`"
    When it is rendered
    Then the page has one h3, one paragraph, an ordered list with 2 items, and a code element holding "inline code"

  Scenario: Guide text is never HTML
    # Still passes if: the renderer stripped the asterisks instead of showing them
    Given guide text holding "<img src=x>"
    When it is rendered
    Then the page shows "<img src=x>" as text and has no img element

  Scenario: The browser and the MCP server read the same guides
    # Still passes if: one guide's text differed between the two
    Then the codes the browser bundle loads equal the codes readGuides lists

  Scenario Outline: Unknown codes go to the index
    # Still passes if: the history length were checked before the rewrite settled
    When the user opens "<hash>"
    Then the address becomes "<target>" with no new history entry

    Examples:
      | hash                        | target                     |
      | #/help/problems/NOPE        | #/help/problems            |
      | #/help/problems/conn_loop   | #/help/problems            |
      | #/help/problems/__proto__   | #/help/problems            |
      | #/help/problems/CONN_LOOP/x | #/help/problems            |
      | #/help/problems/            | #/help/problems            |
      | #/help/problems/CONN_LOOP/  | #/help/problems/CONN_LOOP  |

  Scenario Outline: Problem pages meet the shell checks
    # Still passes if: focus moved to the h1 only on a direct load
    When the user navigates to "<page>" from the help index at 320 px wide
    Then focus is on the h1, axe reports no violations, nothing scrolls sideways, and no request leaves the app's origin

    Examples:
      | page                                  |
      | #/help/problems                       |
      | #/help/problems/APP_CLIPBOARD_BLOCKED |

  Scenario: llms.txt points people at the pages
    # Still passes if: the line sat in a different section
    Then llms.txt contains "https://bailejl.github.io/ai-enabler/#/help/problems", says the page needs a browser, and names get_repair_guide
```

**Steps:**

#### Step 4.1: problemHash and the docs rewrite

**Complexity**: standard
**IMPLEMENT**: `problemHash.js`; rewrite every `docs`; `problem.js` exports `docsFor(code)`; `npm run build:plugin`.
**TEST**: Catalog test per code against `problemHash`; `docsFor` test; `npm run check:plugin`.
**REFACTOR**: Rename `docsAnchor` to use `problemHash`.
**Files**: `src/flow/diagnostics/problemHash.js`, `src/flow/diagnostics/problemHash.test.js`, `src/flow/diagnostics/catalog.json`, `src/flow/diagnostics/problem.test.js`, `plugin/server/aie-mcp.js`
**Covers**: AC15
**Commit**: `feat: point each catalog docs link at its help page`

#### Step 4.2: Guide parser

**Complexity**: standard
**IMPLEMENT**: `guideChecks.js` exports its heading and step constants; `parseGuide(text)` in `guideBlocks.js`.
**TEST**: Fixtures for each block type and the HTML text; every real guide parses to three sections with a non-empty block each; D2's guide tests still pass.
**REFACTOR**: Share the backtick-span regex with `guideChecks.js`.
**Files**: `src/flow/diagnostics/guideChecks.js`, `src/flow/diagnostics/guideBlocks.js`, `src/flow/diagnostics/guideBlocks.test.js`
**Covers**: AC11, AC12
**Commit**: `feat: parse repair guides into blocks`

#### Step 4.3: Problem routes and grouping

**Complexity**: standard
**IMPLEMENT**: `problems.js`; extend `resolveHelpPath`; register `problems`; change N17's `problems/X` rows to the new target.
**TEST**: Grouping order, catalog order, unknown prefix; `routes.test.js` and `pages.test.js` rows for the outline.
**REFACTOR**: Keep the URL scheme only in `problemHash.js`.
**Files**: `src/shell/help/problems.js`, `src/shell/help/problems.test.js`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/routes.test.js`
**Covers**: AC10, AC13
**Commit**: `feat: route problem codes to help pages`

#### Step 4.4: Index and problem pages, lazy

**Complexity**: complex
**IMPLEMENT**: `guideTexts.js`, `ProblemsIndexPage.jsx`, `ProblemPage.jsx`; `HelpView` lazy-loads both under `Suspense` and focuses the `h1` after load; titles "<CODE> · Help · AI Enabler" and "Problems · Help · AI Enabler".
**TEST**: `guideTexts.test.js` (codes equal `readGuides()`); `ProblemPage.test.jsx` loops every code (AC11, no placeholders, names the failing code) and the two renderer scenarios; `e2e/problem-pages.spec.js` for the index, the outline rows, unknown hashes with history length, and the shell checks; `e2e/help.spec.js` row updated; `npm run build` shows the guides outside the entry chunk.
**REFACTOR**: Extract the inline-parts renderer shared by both pages.
**Files**: `src/shell/help/guideTexts.js`, `src/shell/help/guideTexts.test.js`, `src/shell/help/ProblemPage.jsx`, `src/shell/help/ProblemPage.test.jsx`, `src/shell/help/ProblemsIndexPage.jsx`, `src/shell/help/bodies.jsx`, `src/shell/help/HelpView.jsx`, `src/index.css`, `e2e/problem-pages.spec.js`, `e2e/help.spec.js`
**Covers**: AC10, AC11, AC12, AC13, AC20, AC21
**Commit**: `feat: generate a help page for every problem code`

#### Step 4.5: llms.txt link

**Complexity**: trivial
**IMPLEMENT**: One line in `public/llms.txt`.
**TEST**: `mcp/docs.test.js` asserts the URL, the browser note and `get_repair_guide`.
**REFACTOR**: None needed.
**Files**: `public/llms.txt`, `mcp/docs.test.js`
**Covers**: AC16
**Commit**: `docs: link the problem pages from llms.txt`

### Slice 5: Help links on listed problems

**Depends-on:** 4
**Files:** `src/flow/problemsView.js`, `src/flow/problemsView.test.js`, `src/shell/ProblemsPanel.jsx`, `e2e/problem-links.spec.js`

No CSS: the link uses the existing link styles.

**Behavior:**

```gherkin
Feature: Each listed problem links to its help page

  Scenario: A rejected import links every problem
    # Still passes if: the links were in a different order from the problems
    Given an import rejected with CONN_SELF and CONN_DUPLICATE
    Then the panel has links named "Help for CONN_SELF" and "Help for CONN_DUPLICATE"
    And following the first opens "#/help/problems/CONN_SELF"

  Scenario: A rejected edit links its problem, and Back returns
    # Still passes if: Back restored focus to the page body rather than the map
    Given a project with 3 steps and 2 connections and an edit rejected with CONN_LOOP
    When the user follows "Help for CONN_LOOP" and then goes Back
    Then the project shows 3 steps and 2 connections
    And the rejection panel is no longer shown

  Scenario: The item's link comes from docs
    # Still passes if: docsFor were memoized per code
    Given a catalog whose entry X_OTHER has docs "#/help/problems/X_OTHER_PAGE"
    When a problems view is built from an X_OTHER problem
    Then its item carries docs "#/help/problems/X_OTHER_PAGE"
```

**Steps:**

#### Step 5.1: Items carry docs

**Complexity**: trivial
**IMPLEMENT**: `toItem` adds `docs` through `docsFor(code)` (catalog injectable for the test).
**TEST**: `problemsView.test.js`, including the stub-catalog row.
**REFACTOR**: None needed.
**Files**: `src/flow/problemsView.js`, `src/flow/problemsView.test.js`
**Covers**: AC14, AC15
**Commit**: `feat: problems view items carry their help link`

#### Step 5.2: Panel renders the link

**Complexity**: standard
**IMPLEMENT**: `ProblemsPanel` renders the "Help" link through the leave-guard mechanism Step 0.1 recorded.
**TEST**: `e2e/problem-links.spec.js` import and edit scenarios; axe on the panel.
**REFACTOR**: Keep the list item markup in one place.
**Files**: `src/shell/ProblemsPanel.jsx`, `e2e/problem-links.spec.js`
**Covers**: AC14, AC20
**Commit**: `feat: link each listed problem to its help page`

### Slice 6: DevTools access

**Depends-on:** 4
**Files:** `src/shell/devAccess.js`, `src/shell/devAccess.test.js`, `src/main.jsx`, `src/shell/help/DevToolsPage.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `e2e/devtools.spec.js`, `e2e/pages.spec.js`

No CSS: the page uses N17's page and copy-command styles.

**Behavior:**

```gherkin
Feature: An AI agent can read the diagnostics

  Scenario: The DevTools help page
    # Still passes if: the steps were a bulleted list instead of numbered
    When the user opens "#/help/devtools"
    Then it shows the command "claude mcp add chrome-devtools -- npx chrome-devtools-mcp@latest" with a Copy button
    And it says Chrome is needed, the tab must stay open, and records are cleared on reload
    And it gives the steps to filter console messages on "source":"aie"
    And it says window.aie exists only in development builds
    And it links to the problems index and "AI tools and skills"

  Scenario: window.aie in a dev build
    # Still passes if: window.aie were also enumerable
    Given a dev build where one problem has been recorded
    Then window.aie.version is the app version
    And window.aie.diagnostics() equals the text "Copy diagnostics" gives
    And Object.isFrozen(window.aie) is true

  Scenario: No window.aie in production
    # Still passes if: the global existed under another name
    Given the production build
    Then window.aie is undefined
    And no built script contains "installDevAccess"
```

**Steps:**

#### Step 6.1: installDevAccess

**Complexity**: standard
**IMPLEMENT**: `devAccess.js`; `main.jsx` calls it inside `if (import.meta.env.DEV)` with `APP_VERSION` and `() => toJsonl(diagnosticRecords())`.
**TEST**: Unit test on values and freezing; dev e2e in `e2e/devtools.spec.js`; production check in `e2e/pages.spec.js` (the `pages` project, which runs the built app), including the built-text check.
**REFACTOR**: None beyond naming.
**Files**: `src/shell/devAccess.js`, `src/shell/devAccess.test.js`, `src/main.jsx`, `e2e/devtools.spec.js`, `e2e/pages.spec.js`
**Covers**: AC19
**Commit**: `feat: expose read-only diagnostics on window.aie in dev builds`

#### Step 6.2: DevTools help page

**Complexity**: trivial
**IMPLEMENT**: Register `devtools` (About group); the page uses N17's copy-command component.
**TEST**: Page scenario; the registry loop covers axe, reflow and offline.
**REFACTOR**: None needed.
**Files**: `src/shell/help/DevToolsPage.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `e2e/devtools.spec.js`
**Covers**: AC18, AC20, AC21
**Commit**: `docs: add the DevTools help page`

### Slice 7: Usage and changelog

**Depends-on:** 5, 6
**Files:** `CHANGELOG.md`, `docs/specs/goatcounter.md`, `src/shell/usage.js`, `src/shell/usage.test.js`, `src/shell/help/useReportProblem.js`, `src/shell/help/useReportProblem.test.jsx`

**Behavior:** Step 0.1 keeps exactly one of the first two scenarios.

```gherkin
Feature: D3 is counted and recorded

  Scenario: Usage is counted (N14 merged at Step 0.1)
    # Still passes if: a refused copy then a successful copy counted once in total
    # N14 already wires "diagnostics-copied" (its createReportActions onCopied) and adds USAGE_SEND_FAILED; PR B does not wire the copy again.
    Then a problem route counts as "/help/problems/<code>" through problemCountPath(code, catalog)
    And the problems index counts as "/help/problems"
    And groupProblems puts USAGE_SEND_FAILED in a "Usage" group and does not throw

  Scenario: Usage is handed to N14 (N14 not merged at Step 0.1)
    # Still passes if: the two names sat in different sections of the spec
    Then docs/specs/goatcounter.md contains "/help/problems/:code" and "diagnostics-copied"

  Scenario: The changelog says what shipped
    # Still passes if: the problem pages were described in a separate bullet
    Then CHANGELOG.md's Unreleased "Added" section names problem pages and DevTools access
```

**Steps:**

#### Step 7.1: Usage per N14 state

**Complexity**: standard
**IMPLEMENT**: The branch Step 0.1 recorded. Merged: N14 already wires `diagnostics-copied` and adds `USAGE_SEND_FAILED`, so do not call the sender from `useReportProblem`. Map PR B's problem routes to `problemCountPath` in `toCountPath` (`src/shell/usage.js`; it takes `(code, catalog)`), and add a `USAGE` group ("Usage") to `groupProblems`, which throws on an unknown prefix. Not merged: add both names to `docs/specs/goatcounter.md`.
**TEST**: Merged: unit tests on `toCountPath` for a problem route and the problems index, and `groupProblems` placing `USAGE_SEND_FAILED` in "Usage". Not merged: the scenario is checked by reading the spec diff at code review.
**REFACTOR**: None needed.
**Files**: `src/shell/usage.js`, `src/shell/usage.test.js`, `src/shell/help/useReportProblem.js`, `src/shell/help/useReportProblem.test.jsx`, `docs/specs/goatcounter.md`
**Covers**: AC23
**Commit**: merged: `feat: count diagnostics copies and problem page views`; not merged: `docs: hand D3's usage names to N14`

#### Step 7.2: Changelog

**Complexity**: trivial
**IMPLEMENT**: Unreleased "Added" lines for problem pages and DevTools access.
**TEST**: The D1 changelog test still passes.
**REFACTOR**: None needed.
**Files**: `CHANGELOG.md`
**Covers**: AC22
**Commit**: `docs: add D3 problem pages to the changelog`

## Parallelization

```mermaid
graph TD
  S0[Slice 0] --> S1[Slice 1]
  S0 --> S2[Slice 2]
  S1 --> S3[Slice 3]
  S2 --> S3
  S3 --> S4[Slice 4]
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

PR A ends after Slice 3; PR B is Slices 4–7.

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
- [ ] `npm run build` passes
- [ ] `/code-review` passes
- [ ] `CHANGELOG.md` updated

## Risks & Open Questions

- N17 is not built. Slices 3–6 use its registry, `HelpView`, `bodies.jsx`, copy-command component and link guard by the names in N17's approved plan. Step 0.1 fills the seam checklist here and re-runs plan review if any seam differs in more than a name.
- Step 0.1 seam checklist (2026-12-06, N17 merged as #65; N14 not merged, so AC23 takes the hand-off branch; E3a not merged):
  - `resolveHelpPath(segments)`: exists. Returns `{ page: <registry entry> }`, `{ index: true }` or null, not a slug; `routes.js` `resolveHelpHash` reads `resolved.page.slug`. Problem routes need a new return shape and a `code` on the route. Shape difference: PR B, plan review re-runs on Slice 4.
  - Registry entry: exists, `{ slug, title, summary, group, skills }`, plus `HELP_SLUG` and `PLANNED_SLUG_ORDER`. New pages add to both. Name only.
  - `bodies.jsx`: exists, `HELP_BODIES[slug]`; a body gets `announce` and renders no `h1`. Name only.
  - `HelpView`: exists and owns the `h1` and its focus (`useRouteHeading`) plus one `Announcer` (clear, then set next task). A lazy body works, but the problem page's `h1` must come from `HelpView`. Shape difference: PR B.
  - Help menu: `src/shell/HelpMenu.jsx` `MENU_PAGES`, shown on the project route only; homepage has the Header and Footer Help links. The reachability e2e opens a project first. Plan edit: scenario setup only.
  - `TroubleshootingPage.jsx`: exists. Name only.
  - Copy command: `CopyCommand.jsx` calls `copyToClipboard(clipboard, text)` from `copyOutcome.js`, which already returns `'copied' | 'failed'` for a missing API or a rejection. Step 3.2 reuses it: no `clipboard.js`, `CopyCommand` unchanged.
  - `e2e/help.js` `forEachHelpPage`: exists. Name only.
  - Leave guard: in-app links take `onClick={leaveGuard.guardLink}` (a prop). Slice 5 adds the call sites, as planned.
  - N17's `problems/X` rows: `src/shell/routes.test.js:44,45,99`, `src/shell/help/pages.test.js:132,133`, `e2e/help.spec.js:69`.
  - Merged base: `npm test` 3342 passed, `npm run test:e2e` 413 passed.
  - Main's decision (2026-12-06): build PR A now; Slice 4 and PR B wait for a plan-review re-run on the two shape differences.
- Same-tab Help links (accepted decision): after Back, the rejection list is gone. Slice 5 asserts this so it is a known trade-off, not a surprise. Opening in a new tab is the alternative if users complain.
- Unknown and lower-case codes rewrite to the index silently (spec AC13). Case-folding `conn_loop` to `CONN_LOOP` is a later nicety, not in the spec.
- Problem pages show the catalog `summary`, not `message`, because 29 messages hold placeholders. The spec's component 4 and AC11 are updated to say so; approved 2026-12-05.
- Copied text from a dev build can include `error.message` and `error.stack` on `APP_` records (D1). Production copies hold `error.name` only.
- Clipboard e2e with real reads runs in Chromium only. The refused and absent paths are stubbed and run in every browser project.
- `catalog.json` and the plugin bundle: PR A (new code) and PR B (`docs` rewrite) each rebuild and merge alone, one at a time with E3a.
- PR A code review (user decisions, 2026-12-12): each Copy press writes at once inside the click, so two quick successful copies may settle out of order (accepted trade-off). Download shows and announces "Download started: N diagnostics". The count does not refresh while the page is open (spec decision; live refresh is a follow-up issue).

## Plan Review Summary

Plan tier: complex (6 waves, 8 slices, one complex step). Reviewers: Acceptance, Design, UX, Strategic, Parallelization.

- Acceptance: needs-revision, then approve. **Resolved blocker**: Slice 4 - problem pages showed raw `{placeholders}` from catalog `message`; now `summary`, with a no-placeholder assertion. **Resolved blocker**: Slice 3 - no scenario for an absent clipboard API; added, with two refused presses. Missing scenarios added (guide render positive path, 200 cap on the clipboard, suppressed count, download after a refused copy, shell checks); Thens sharpened; AC23 branch chosen in Step 0.1.
- Design: 6 warnings, all applied: one `problemHash` for the URL scheme; `docsFor` in `problem.js`; guide parser in `src/flow/diagnostics/` reusing D2's constants, with a glob-vs-`readGuides` parity test; lazy problem pages; N17's `problems/X` test rows listed; one clipboard helper (N17's `copyToClipboard`, per Step 0.1) and an injectable `useReportProblem` hook. The leave-guard seam is recorded at Step 0.1.
- UX: 9 warnings. Applied: persistent status region with focus kept on the button; page content order, next steps, keep-until-reload note, external-link marking; index semantics and `overflow-wrap`; DevTools page context. Kept per accepted decisions and logged in Risks: same-tab Help links (the list is gone after Back, now asserted), silent unknown-code rewrite, native `disabled` buttons with the empty line read first.
- Strategic: 3 warnings, all applied: lazy guide loading; Step 0.1 is a hard gate that re-runs review if N17 seams differ; two PRs recommended (A = Slices 1–3, B = Slices 4–7), with the `docs` rewrite moved into Slice 4.
- Parallelization: approve. Wave 5 slices now state they add no CSS.
- `plan_waves.py`: no collisions, no scope mismatches. `plan_falsifiers.py`: none missing.

## Build Progress

### Slices (grouped by wave)

#### Wave 1

- [x] Slice 0: Re-check the seams after N17 merges
  - [x] Step 0.1: Rebase and record the seams

#### Wave 2

- [x] Slice 1: Record buffer and JSONL
  - [x] Step 1.1: toJsonl
  - [x] Step 1.2: Buffer in the sink
- [x] Slice 2: The clipboard code
  - [x] Step 2.1: APP_CLIPBOARD_BLOCKED and its guide

#### Wave 3

- [x] Slice 3: Report a problem page
  - [x] Step 3.1: Copy wording
  - [x] Step 3.2: Clipboard helper
  - [x] Step 3.3: Report page state
  - [x] Step 3.4: The page
  - [x] Step 3.5: Links into the page and changelog

#### Wave 4

- [ ] Slice 4: Problem pages
  - [ ] Step 4.1: problemHash and the docs rewrite
  - [ ] Step 4.2: Guide parser
  - [ ] Step 4.3: Problem routes and grouping
  - [ ] Step 4.4: Index and problem pages, lazy
  - [ ] Step 4.5: llms.txt link

#### Wave 5

- [ ] Slice 5: Help links on listed problems
  - [ ] Step 5.1: Items carry docs
  - [ ] Step 5.2: Panel renders the link
- [ ] Slice 6: DevTools access
  - [ ] Step 6.1: installDevAccess
  - [ ] Step 6.2: DevTools help page

#### Wave 6

- [ ] Slice 7: Usage and changelog
  - [ ] Step 7.1: Usage per N14 state
  - [ ] Step 7.2: Changelog
