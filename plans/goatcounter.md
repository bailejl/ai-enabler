# Plan: N14 GoatCounter usage counts

**Created**: 2026-12-12
**Branch**: feat/goatcounter-spec
**Status**: implemented; approved (2026-12-12, by the user: all five recommendations accepted — feature events tested end to end; user checks GoatCounter dashboard counts after the first deploy; keep the ad-blocker USAGE_SEND_FAILED record; no first-visit notice; problem events may move to a follow-up PR)
**Examination**: not-applicable
**Examination reason**: standing rule: the plugin recorder bug does not credit file-redirected output, and summary reporters hide test names; code review and CI still gate the PR
**Gherkin persistence**: plan-file-only
**Spec**: `docs/specs/goatcounter.md` (AC1–AC22, specs gate approved by the user 2026-12-12). Row 11 of `plans/mvp-order.md`.

## Goal

Count page views and a fixed set of feature and problem events with GoatCounter, so the maintainer can see which features are used, without sending any map content, name, ID or message. Counting runs only on the production deploy, stops on opt-out, Global Privacy Control or Do Not Track, and never shows or throws an error. A Privacy help page says what is counted and holds the opt-out.

**Approach stances** (`knowledge/decision-defaults.md`):

- Scope: the spec's ACs only. No `mcp/` source change, no save-file field, no command, no MCP tool, no `llms.txt` entry (the opt-out is a browser preference, spec Constraints). No new npm dependency.
- Data change: none to the save file. `catalog.json` gains one entry, `USAGE_SEND_FAILED`, additive only.
- Replace vs. merge: extend existing modules (`useRoute`, the console sink, `CopyCommand`, `createReportActions`, the help registry). Nothing is replaced.
- Integration: one PR from this branch. **The PR merges alone**, one at a time with any other PR that touches `catalog.json` or the plugin: it adds a catalog code, so it rebuilds the plugin bundle (`npm run build:plugin`, `plugin/server/aie-mcp.js`), and CI's `npm run check:plugin` fails on any other bundle change merged in between.
- Format fidelity: not applicable (no file format change).

**Design decisions** (correct them at this gate):

- **Pure core.** `src/shell/usage.js` holds `toCountPath(route)`, `problemCountPath(code, catalog)`, `EVENTS`, `buildCount`, `countUrl`, `problemEvent(code, catalog)`, `countingState(...)` and `createProblemTracker()`. No React, no `window`, no network.
- **Kill switch.** `USAGE_ENABLED = true` in `usage.js`; when false, `countingState` is `site-off` everywhere. A one-line disable if a privacy defect ships.
- **Preference module.** `src/shell/usagePreference.js`: `readOptOut(storage)`, `writeOptOut(storage, value)` (answers `{ saved: boolean }`) `readCountingPreference({ location, navigator, storage, forceSite })` (answers `{ state, saved, optedOut }`) `subscribe(listener)` (follows another tab's change to the choice; returns an unsubscribe) and `followOtherTabs()` (the same with no listener; `main.jsx` starts it once, after `wireProblemCounts`). Key `aie.usage.optOut`, value `'1'` for off; absent means on. Storage is read on every call, so an opt-out in one tab stops counts in every tab at once. A storage that throws reads as on with `saved: false`; a failed write keeps an in-memory value for the page load and answers `saved: false`, which the Privacy page shows (UX review blocker). The Privacy page imports this module, not the sender.
- **Sender.** `src/shell/usageSender.js` follows `diagnostics.js`: `createUsageSender({ send, report, readPreference })` for tests and module exports `countPage`, `countEvent`, `countProblem` from one instance. Transport is one injected function, `send(url)`, defaulting to `fetch(url, { mode: 'no-cors', credentials: 'omit', keepalive: true, referrerPolicy: 'no-referrer', cache: 'no-store' })`: a GET to `https://ai-enabler.goatcounter.com/count` with `p`, `t` and (events) `e=true` only. `no-cors` avoids CORS failures but makes the response opaque, so **a rejected send (blocked, network error, or no answer within `SEND_TIMEOUT_MS = 10_000`, via `AbortSignal.timeout`) writes `USAGE_SEND_FAILED`** (spec AC17: "fails or never answers"); an HTTP error status cannot be seen. Callers never await it.
- **Production check and the e2e force flag.** `countingState` is `site-off` unless the origin is `https://bailejl.github.io` and the path starts with `/ai-enabler/`. In dev builds only (`import.meta.env.DEV`), `globalThis.__AIE_USAGE_FORCE_SITE__ === true` forces the site check on, so e2e can capture payloads (spec I16). It is a window global set by `page.addInitScript`, not storage, so the AC10 storage check needs no exemption. Vite drops the branch from production.
- **Problem events, no cycle.** The sink gains `onRecord(listener)` (returns an unsubscribe). After a record is written it calls each listener with the code only, each inside `try/catch`. `main.jsx` calls `wireProblemCounts({ onRecord, countProblem })` (`usageWiring.js`) as its first statement, before `installGlobalHandlers`. `diagnostics.js` never imports the sender.
- **Once per code.** `createProblemTracker()` marks a code only when its event was handed to `send` with counting on (spec AC20: nothing is queued while off).
- **Route counting.** `useRoute`'s `sync` moves into `createRouteSync({ location, history, setRoute, countPage })` in `src/shell/routeSync.js`, a plain function tested with fakes (the repo has no DOM renderer for hooks). `useRoute` calls it with the module's `countPage`, kept out of the effect's deps, so a changed function never recounts.
- **Feature call sites.** `project-created`: `useHomepage.create` after `created.ok`. `project-imported`: `useHomepage.importNew` after `imported.ok`, and `useImportFlow` when `onReplace` keeps the replacement (`kept !== false`), which covers the open project's import and a card's "Replace from file". `project-exported`: `useHomepage.exportProject` and `useProject.exportProject`, each after `downloadTextFile`. `skill-install-clicked`: `CopyCommand` gains an optional `onCopied`, called on each `'copied'` result before the stale-press check; only the `/plugin install aie@ai-enabler` instance passes it. `diagnostics-copied`: `createReportActions` gains an optional `onCopied` dep, called when the outcome is `COPIED`.
- **How call sites are tested.** The repo has no DOM renderer for hooks or clicks (tests use plain functions and `renderToStaticMarkup`), so the hook and component call sites are proved by an e2e per entry point against the routed endpoint, including a cancelled import and a failed create (`abortFileWrites`). `createReportActions` gets unit tests. This meets spec AC6's "unit or hook test" in substance through e2e; see Risks.
- **Privacy page.** Slug `privacy`, title "Privacy", summary "What AI Enabler counts, and how to turn it off.", group About, after `report-a-problem` and before `whats-new` in `PLANNED_SLUG_ORDER`; `HelpMenu` adds it after Report a problem; with seven links, the narrow menu lets them share rows (`.menu__links` wraps, in `src/index.css`) so the header stays in view, and the `ul` keeps `role="list"` for list semantics. Body `src/shell/help/PrivacyPage.jsx`, in `h2` sections of one or two sentences each: "What is counted" (pages, features and problem codes, through GoatCounter; a problem's code once per page load; link to Report a problem for the codes), "What is never sent" (map contents, names, IDs, problem messages), "What GoatCounter sees" (IP address and browser type, as with any web request; link to GoatCounter's privacy page `https://www.goatcounter.com/help/privacy`, new tab, marked; counts already recorded hold no name or ID, so they cannot be traced to you or removed), then "Your choice": a native checkbox "Count the pages, features and problem codes I use", with the status paragraph right after it and linked by `aria-describedby`. The checkbox stays mounted across status changes, so focus stays on it; a toggle announces only the new status text once. The page re-reads the status through `preference.subscribe`, which follows another tab's `storage` events, so that tab's change shows. Until D3 PR B merges, the problem-codes link is a `HelpLink` to `report-a-problem` (user-approved).
- **Privacy view per counting state** (`privacyView({ state, saved })`, `src/shell/help/privacyView.js`, unit tested). Precedence: site, then browser, then opt-out.

  | State               | Checked           | Disabled | Status text                                                                                                                                 |
  | ------------------- | ----------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
  | `on`                | yes               | no       | "Counting is on in this browser."                                                                                                           |
  | `opted-out`         | no                | no       | "Counting is off in this browser."                                                                                                          |
  | `browser-off`       | no                | yes      | "Your browser's Global Privacy Control or Do Not Track setting turned counting off. Change that setting in your browser to allow counting." |
  | `site-off`          | the stored choice | no       | "Counting is not active on this copy of the app." plus the stored choice's sentence                                                         |
  | any, `saved: false` | as above          | as above | adds "Your browser will not remember a choice here, so it resets when you reload." The announcement on a toggle includes this sentence too. |

- **D3 PR B.** `problemCountPath(code)` and the problems-index path are isolated in `usage.js`, with a test comment that PR B owns the real route object. Whichever PR merges second maps PR B's route to them in `toCountPath`. PR B's `groupProblems` throws on an unknown prefix, so the second PR also adds a `USAGE` group ("Usage"). Step 8.3 writes both into D3's plan, and records that N14 already wires `diagnostics-copied`, so PR B does not wire it twice.
- **Problem events are separable.** Steps 1.4, 3.3, 4.1 and 4.2 and the problem-code sentences on the Privacy page are their own commits. If review stalls on them, they move to a follow-up PR and the rest ships.

## Acceptance Criteria

- [ ] AC1 Page view per load and followed `hashchange`, canonical path
- [ ] AC2 Rewritten hash counts once; held hash counts nothing
- [ ] AC3 No project ID in any encoding in the path
- [ ] AC4 Help path holds only a registry slug
- [ ] AC5 D3 paths; `diagnostics-copied` once per copied result; download sends nothing
- [ ] AC6 Feature events once per successful action from every entry point; cancelled, rejected or failed sends nothing
- [ ] AC7 Reserved event names, uncalled; no `help-opened`
- [ ] AC8 Unknown event name sends nothing
- [ ] AC9 Payload is exactly `buildCount`; e2e finds no name, ID or step text
- [ ] AC10 No cookie; only the opt-out in storage
- [ ] AC11 On by default on the production deploy
- [ ] AC12 Opt-out stops at once, survives reload, resumes on re-enable
- [ ] AC13 GPC or DNT turns counting off and disables the control
- [ ] AC14 Off the production deploy, zero requests
- [ ] AC15 Privacy page content, links, N17 per-page checks
- [ ] AC16 Accessible native checkbox
- [ ] AC17 Blocked GoatCounter breaks nothing; `USAGE_SEND_FAILED` hint record and guide
- [ ] AC18 Problem event per written record; dropped record counts nothing
- [ ] AC19 `problem-<CODE>` from catalog keys only; nothing else in payload
- [ ] AC20 Once per code per page load; nothing queued while off
- [ ] AC21 `USAGE_SEND_FAILED` never a problem event
- [ ] AC22 Problem events obey opt-out, GPC, DNT and the site check

## Slices

### Slice 1: Usage core (pure)

**Depends-on:** none
**Files:** `src/shell/usage.js`, `src/shell/usage.test.js`

**Behavior:**

```gherkin
Feature: What a count holds

  Scenario Outline: A project ID never reaches the path
    # Still passes if: the help index counts as "/help/" with a trailing slash
    Given a project route whose ID is <id>
    When its count path is made
    Then the path is "/projects/:id"

    Examples:
      | id                 |
      | "../help/glossary" |
      | "Acme%20Corp"      |
      | "a/b%2Fc name"     |

  Scenario: A help page counts with its real slug
    # Still passes if: a problem page path drops the code's case
    Given the help page "glossary"
    When its count path is made
    Then the path is "/help/glossary"

  Scenario: The help index counts as "/help"
    # Still passes if: a help page path gains a trailing slash
    Given the help index route
    When its count path is made
    Then the path is "/help"

  Scenario: The problems index counts as "/help/problems"
    # Still passes if: a problem code path gains a trailing slash
    Given the problems index
    When its count path is made
    Then the path is "/help/problems"

  Scenario: The event list holds the shipped and reserved names only
    # Still passes if: the reserved names are listed in another order
    Given the event list
    Then it holds "project-created", "project-imported", "project-exported", "skill-install-clicked" and "diagnostics-copied"
    And it holds the nine reserved names from the spec
    And it does not hold "help-opened"

  Scenario: A problem code makes its page path
    # Still passes if: the problems index path gains a trailing slash
    Given the catalog code "CONN_LOOP"
    When its problem page path is made
    Then the path is "/help/problems/CONN_LOOP"

  Scenario: An unknown event name builds no count
    # Still passes if: a reserved name is sent by a call site
    Given the event name "Acme Corp map"
    When a count is built for it
    Then there is no count

  Scenario: A count holds only its path or name and title
    # Still passes if: the query keys are emitted in a different order
    Given the event "project-exported"
    When its count URL is made
    Then the URL carries only the name, the same text as title, and the event flag

  Scenario: A problem code becomes its event name
    # Still passes if: the event title differs in case from the name
    Given a catalog that holds "CONN_LOOP"
    When the problem event for "CONN_LOOP" is made
    Then the event is "problem-CONN_LOOP"

  Scenario: A code outside the catalog makes no problem event
    # Still passes if: the catalog gains an unrelated entry
    Given a catalog without "NOT_A_CODE"
    When the problem event for "NOT_A_CODE" is made
    Then there is no event

  Scenario: The failed-send code never makes a problem event
    # Still passes if: other USAGE_ codes added later also count
    Given a catalog that holds "USAGE_SEND_FAILED"
    When the problem event for "USAGE_SEND_FAILED" is made
    Then there is no event

  Scenario Outline: Browser privacy settings decide counting
    # Still passes if: doNotTrack "yes" is treated as on
    Given the production site and no opt-out
    When Global Privacy Control is <gpc> and Do Not Track is <dnt>
    Then counting is <state>

    Examples:
      | gpc   | dnt  | state                                          |
      | true  | null | off because of the browser's privacy setting   |
      | false | "1"  | off because of the browser's privacy setting   |
      | false | "0"  | on                                             |
      | false | null | on                                             |

  Scenario Outline: The strongest reason for off wins
    # Still passes if: the stored opt-out is also reported alongside
    Given the site is <site>, Global Privacy Control is <gpc> and the person <optout>
    When counting status is read
    Then the state is <state>

    Examples:
      | site       | gpc   | optout          | state       |
      | production | true  | opted out       | browser-off |
      | localhost  | true  | did not opt out | site-off    |
      | production | false | opted out       | opted-out   |

  Scenario Outline: Only the production deploy counts
    # Still passes if: the address also carries a query string or hash
    Given the page address <address> and no force flag
    When counting status is read
    Then counting is off for this site

    Examples:
      | address                                   |
      | http://localhost:3000/                    |
      | http://localhost:4173/ai-enabler/         |
      | https://bailejl.github.io/other-repo/     |
      | https://bailejl.github.io/ai-enabler-fork/ |
      | https://someone.github.io/ai-enabler/     |

  Scenario: A code counts once per page load
    # Still passes if: the tracker keeps codes in insertion order
    Given "CONN_LOOP" was counted with counting on
    When "CONN_LOOP" is recorded again in the same page load
    Then it is not counted again
    And "FILE_NOT_JSON" is still counted once
```

**Steps:**

#### Step 1.1: Count paths

**Complexity**: standard
**IMPLEMENT**: `toCountPath(route)` for home, project, help index and help page; `problemCountPath(code)` and the problems-index path, isolated for D3 PR B.
**TEST**: Table test per route kind; project IDs that look like a path, a name and an encoded string (AC3); every `HELP_PAGES` slug (AC4); problem paths through `problemCountPath`, which `toCountPath` will call for PR B's route, with a comment that PR B owns the route object (AC5; the spec's "`toCountPath` has a test for the problem paths" is met by this function until PR B's route exists).
**REFACTOR**: One path constant per prefix; no string building outside these functions.
**Files**: `src/shell/usage.js`, `src/shell/usage.test.js`
**Covers**: AC1, AC3, AC4, AC5
**Commit**: `feat: map routes to GoatCounter count paths`

#### Step 1.2: Events, payloads and problem events

**Complexity**: standard
**IMPLEMENT**: Frozen `EVENTS` (shipped and reserved names), `buildCount({ path } | { event })` returning `{ p, t, e? }` or `null`, `countUrl(count)`, and `problemEvent(code, catalog)`.
**TEST**: Every `EVENTS` name builds; reserved names present, `help-opened` absent (AC7); a source scan of `src/` finds no `countEvent(` call with a reserved name (AC7 "uncalled"); unknown names give `null` (AC8); URL query keys are exactly `p`, `t`, `e` (AC9); `problemEvent` over every real catalog key except `USAGE_SEND_FAILED` (Slice 2 adds it in the same wave), an unknown code, and `USAGE_SEND_FAILED` in an injected fixture catalog (AC19, AC21).
**REFACTOR**: Derive the title from the same value as the path or name, never a second argument.
**Files**: `src/shell/usage.js`, `src/shell/usage.test.js`
**Covers**: AC7, AC8, AC9, AC19, AC21
**Commit**: `feat: allowlist usage events and problem events`

#### Step 1.3: Counting status

**Complexity**: standard
**IMPLEMENT**: `countingState({ origin, pathname, gpc, dnt, optedOut, forceSite })` returning `on`, `opted-out`, `browser-off` or `site-off`.
**TEST**: The two outlines above; default on (AC11); opted out (AC12); `forceSite` on localhost is on.
**REFACTOR**: Order checks site, browser, opt-out, so the Privacy page names the strongest reason.
**Files**: `src/shell/usage.js`, `src/shell/usage.test.js`
**Covers**: AC11, AC12, AC13, AC14
**Commit**: `feat: decide when usage counting is on`

#### Step 1.4: Once-per-code tracker

**Complexity**: trivial
**IMPLEMENT**: `createProblemTracker()` with `shouldSend(code)` and `markSent(code)`.
**TEST**: Two records of one code, two codes, a code checked but not marked (the off case), and a new tracker (a reload) counts it again (AC20).
**REFACTOR**: Keep state inside the closure.
**Files**: `src/shell/usage.js`, `src/shell/usage.test.js`
**Covers**: AC20
**Commit**: `feat: count each problem code once per page load`

### Slice 2: `USAGE_SEND_FAILED` code and guide

**Depends-on:** none
**Files:** `src/flow/diagnostics/catalog.json`, `src/flow/diagnostics/guides/USAGE_SEND_FAILED.md`, `src/flow/diagnostics/guides.test.js`, `src/flow/diagnostics/problem.test.js`, `plugin/server/aie-mcp.js`

**Behavior:**

```gherkin
Feature: The failed-send code

  Scenario: The code is a hint with a no-action guide
    # Still passes if: the guide's first section wording changes
    Given the diagnostics catalog
    When "USAGE_SEND_FAILED" is looked up
    Then its severity is "hint"
    And its guide says no tool repairs it and no action is needed
```

**Steps:**

#### Step 2.1: Add the code, guide and plugin bundle

**Complexity**: standard
**IMPLEMENT**: Catalog entry (severity `hint`, owner `app`, docs `#usage-send-failed`); D2 guide with the three sections and "No tool repairs this."; add it to the guide test's no-tool-repair list; `npm run build:plugin`.
**TEST**: The existing catalog, guide and plugin-manifest tests cover the new entry; `npm run check:plugin` passes (CI).
**REFACTOR**: Match the wording of `APP_CLIPBOARD_BLOCKED`'s guide.
**Files**: `src/flow/diagnostics/catalog.json`, `src/flow/diagnostics/guides/USAGE_SEND_FAILED.md`, `src/flow/diagnostics/guides.test.js`, `src/flow/diagnostics/problem.test.js`, `plugin/server/aie-mcp.js`
**Covers**: AC17
**Commit**: `feat: add the USAGE_SEND_FAILED diagnostic`

### Slice 3: Preference, sender and e2e capture helper

**Depends-on:** 1, 2
**Files:** `src/shell/usagePreference.js`, `src/shell/usagePreference.test.js`, `src/shell/usageSender.js`, `src/shell/usageSender.test.js`, `e2e/usage.js`

**Behavior:**

```gherkin
Feature: Sending counts

  Scenario: A count goes to GoatCounter when counting is on
    # Still passes if: the request also carries a cache-busting header
    Given counting is on
    When the page "/help/glossary" is counted
    Then one request goes to the GoatCounter endpoint with only that path and title

  Scenario: Opting out sends no final count and stops everything
    # Still passes if: the opt-out is stored under another key
    Given counting is on
    When the person turns counting off
    And a page, an event and a problem are counted
    Then no request is made

  Scenario: The choice survives a reload and holds in another tab
    # Still passes if: the stored value is "true" rather than "1"
    Given the person turned counting off in one tab
    When another tab of the app, or the same tab after a reload, counts a page
    Then no request is made

  Scenario: Counting resumes when turned back on
    # Still passes if: the next page is reached by a different link
    Given the person turned counting off
    When the person turns it back on and the next page is counted
    Then one request is made for that page

  Scenario: A blocked send is recorded once and does not loop
    # Still passes if: the record also carried the blocked URL's host
    Given every request to GoatCounter is blocked
    When the problem "CONN_LOOP" is counted
    Then exactly one request is attempted
    And one "USAGE_SEND_FAILED" record is written
    And no error is thrown

  Scenario: A send that never answers blocks nothing
    # Still passes if: the hung request is later recorded as failed
    Given GoatCounter never answers
    When a page is counted
    Then the count call returns at once
    And one request was started
    And when the send times out one "USAGE_SEND_FAILED" record is written

  Scenario: A choice the browser will not save is reported
    # Still passes if: the in-memory choice is kept under another name
    Given the browser refuses to save the choice
    When the person turns counting off
    Then no request is made for the rest of the page load
    And the status says the choice was not saved

  Scenario: A problem recorded while off is not queued
    # Still passes if: the re-enable announcement wording changes
    Given counting is off and "CONN_LOOP" is recorded
    When counting is turned on
    Then no request is made
    When "CONN_LOOP" is recorded again
    Then one "problem-CONN_LOOP" request is made
```

**Steps:**

#### Step 3.1: Opt-out preference

**Complexity**: standard
**IMPLEMENT**: `usagePreference.js`: read and write the opt-out, and `readCountingPreference` from location, navigator (GPC, DNT), storage and the dev force global.
**TEST**: Off persists across a fresh read of the same storage (reload, other tab) and resumes on write (AC12); a throwing storage reads as on with `saved: false`; a failed write keeps the in-memory value and answers `saved: false`; production builds and `USAGE_ENABLED = false` give `site-off` (AC14); only `aie.usage.optOut` is ever written (AC10).
**REFACTOR**: Keys as named constants.
**Files**: `src/shell/usagePreference.js`, `src/shell/usagePreference.test.js`
**Covers**: AC10, AC11, AC12, AC13, AC14
**Commit**: `feat: store the usage opt-out per browser`

#### Step 3.2: Send a count

**Complexity**: standard
**IMPLEMENT**: `createUsageSender({ send, report, readPreference })` with `countPage(route)` and `countEvent(name)`: preference read per call, `buildCount`, `countUrl`, fire-and-forget `send`, and on rejection `report({ code: 'USAGE_SEND_FAILED' })`. A count that cannot be built (a missing route) or a preference read that throws sends nothing and records nothing: it is not a failed send (AC17), and the guard keeps every `count*` call from throwing.
**TEST**: URL for a page and an event; unknown name sends nothing (AC8); any off state sends nothing, including right after opting out (AC12, AC13, AC14); a rejecting `send` writes one record and does not throw; a missing route or a throwing preference read sends nothing, records nothing and does not throw; a never-answering request does not block and writes one record when the timeout fires (fake timers) (AC17, with `expectDiagnostics`).
**REFACTOR**: One `dispatch(count)` path shared by pages, events and problems.
**Files**: `src/shell/usageSender.js`, `src/shell/usageSender.test.js`
**Covers**: AC8, AC12, AC13, AC14, AC17
**Commit**: `feat: send usage counts to GoatCounter`

#### Step 3.3: Problem counts

**Complexity**: standard
**IMPLEMENT**: `countProblem(code)` using `problemEvent` and the tracker, marking only when a send is started with counting on.
**TEST**: Once per code; second code counts; off, then on with no request, then a new record counts (AC20); `USAGE_SEND_FAILED` sends nothing (AC21); a table over the four off reasons (opt-out, GPC, DNT, site-off) blocks it (AC22).
**REFACTOR**: None expected beyond the shared path.
**Files**: `src/shell/usageSender.js`, `src/shell/usageSender.test.js`
**Covers**: AC20, AC21, AC22
**Commit**: `feat: count problem codes once per page load`

#### Step 3.4: E2e capture helper

**Complexity**: trivial
**IMPLEMENT**: `e2e/usage.js`: `captureCounts(page, { force })` sets `__AIE_USAGE_FORCE_SITE__` with `addInitScript` when `force`, routes `https://ai-enabler.goatcounter.com/**` to a 204, and returns the captured URLs parsed into `{ p, t, e }`.
**TEST**: Used by the Slice 6 and Slice 8 specs; it holds no assertions of its own.
**REFACTOR**: None.
**Files**: `e2e/usage.js`
**Covers**: AC9
**Commit**: `test: e2e helper to capture usage counts`

### Slice 4: Problem events through the sink

**Depends-on:** 3
**Files:** `src/shell/diagnostics.js`, `src/shell/diagnostics.test.js`, `src/shell/usageWiring.js`, `src/shell/usageWiring.test.js`, `src/main.jsx`

**Behavior:**

```gherkin
Feature: Problems the app records are counted

  Scenario: A recorded problem is counted by its code only
    # Still passes if: listeners run in reverse order
    Given counting is on
    When a problem with a message, a field and a step name is recorded
    Then one "problem-<CODE>" count is sent
    And the count holds no message, field or name

  Scenario: A rate-limited record is not counted
    # Still passes if: the suppressed count is not passed on
    Given one code has used its record limit for the minute
    When it is recorded again
    Then nothing more is counted for it

  Scenario: A failing counter does not stop the record
    # Still passes if: the counter's error is swallowed without a record
    Given counting throws an error
    When a problem is recorded
    Then the record is still written to the console

  Scenario: A blocked send in the real wiring does not loop
    # Still passes if: the failure record carried a suppressed count
    Given the real diagnostics sink wired to the real sender and every send blocked
    When "CONN_LOOP" is recorded
    Then exactly one request is attempted
    And exactly one "USAGE_SEND_FAILED" record is written
```

**Steps:**

#### Step 4.1: `onRecord` on the sink

**Complexity**: standard
**IMPLEMENT**: `onRecord(listener)` on `createDiagnostics` and the module exports; listeners get `record.code` after the console write and the buffer, each in `try/catch`.
**TEST**: Code-only argument for `report` and `reportError` (AC18, AC19); a dropped record calls nothing (AC18); a throwing listener leaves the record written; unsubscribe works.
**REFACTOR**: Keep `write` linear; the listener call is last.
**Files**: `src/shell/diagnostics.js`, `src/shell/diagnostics.test.js`
**Covers**: AC18, AC19
**Commit**: `feat: let the diagnostics sink notify record codes`

#### Step 4.2: Wire and prove the loop guard

**Complexity**: standard
**IMPLEMENT**: `wireProblemCounts({ onRecord, countProblem })` in `src/shell/usageWiring.js`; `main.jsx` calls it with the module singletons as its first statement, with a comment on why it comes first.
**TEST**: `usageWiring.test.js` calls `wireProblemCounts` with a real `createDiagnostics` and a real `createUsageSender`: a recorded problem sends one `problem-<CODE>` (AC18), and with a rejecting `send` there is one request and one `USAGE_SEND_FAILED` record (AC21). This is Slice 4's own gate; the Slice 8 rejected-import e2e is a regression check on the `main.jsx` call.
**REFACTOR**: None.
**Files**: `src/main.jsx`, `src/shell/usageWiring.js`, `src/shell/usageWiring.test.js`
**Covers**: AC18, AC21
**Commit**: `feat: count recorded problem codes`

### Slice 5: Page views

**Depends-on:** 3
**Files:** `src/shell/routeSync.js`, `src/shell/routeSync.test.js`, `src/shell/useRoute.js`

**Behavior:**

```gherkin
Feature: Page views

  Scenario: Each followed route change counts once
    # Still passes if: the count happens before the hash rewrite
    Given the app is on the home page
    When the person follows a link to a help page
    Then one page view is counted for that help page

  Scenario: A rewritten hash counts once as the canonical route
    # Still passes if: the rewrite also logged the original hash locally
    Given the hash "#/help/not-a-page"
    When the app loads
    Then one page view is counted, for "/help"

  Scenario: A held route change counts nothing
    # Still passes if: the held hash is counted after the person confirms leaving
    Given a route guard holds the next hash change
    When the hash changes
    Then no page view is counted
```

**Steps:**

#### Step 5.1: Count in route sync

**Complexity**: standard
**IMPLEMENT**: `createRouteSync({ location, history, setRoute, countPage })` in `routeSync.js` (the existing `sync` body plus `countPage(route)` last); `useRoute` uses it with the sender's `countPage`, not in the effect deps.
**TEST**: Fakes for location and history: load, followed change, rewritten hash, guarded change (AC1, AC2). The Slice 8 e2e counts per navigation in the browser.
**REFACTOR**: Resolve the hash once per sync.
**Files**: `src/shell/routeSync.js`, `src/shell/routeSync.test.js`, `src/shell/useRoute.js`
**Covers**: AC1, AC2
**Commit**: `feat: count a page view per route`

### Slice 6: Feature events

**Depends-on:** 3
**Files:** `src/shell/useHomepage.js`, `src/shell/useImportFlow.js`, `src/shell/useProject.js`, `src/shell/help/CopyCommand.jsx`, `src/shell/help/AiToolsPage.jsx`, `src/shell/help/useReportProblem.js`, `src/shell/help/useReportProblem.test.jsx`, `src/shell/help/ReportProblemPage.jsx`, `e2e/usage-events.spec.js`, `e2e/home.js`

**Behavior:**

```gherkin
Feature: Feature events

  Scenario Outline: Creating a <type> project counts once
    # Still passes if: the project's name changes
    Given counting is on
    When the person creates a <type> project
    Then "project-created" is counted once

    Examples:
      | type                                       |
      | each project type the create dialog offers |

  Scenario: A failed create counts nothing
    # Still passes if: the failure message wording changes
    Given the browser store refuses writes
    When the person creates a project
    Then "project-created" is not counted

  Scenario Outline: A confirmed import counts once from <entry>
    # Still passes if: the imported file's step count changes
    Given counting is on
    When the person imports a valid file from <entry>
    Then "project-imported" is counted once

    Examples:
      | entry                       |
      | the homepage                |
      | a card's Replace from file  |
      | the open project            |

  Scenario: A rejected import counts no import event
    # Still passes if: the rejection message wording changes
    Given counting is on
    When the person imports a file that is not JSON
    Then "project-imported" is not counted

  Scenario: A cancelled import counts nothing
    # Still passes if: the confirmation dialog wording changes
    Given an import into the open project waiting for confirmation
    When the person cancels it
    Then "project-imported" is not counted

  Scenario Outline: An export counts once from <entry>
    # Still passes if: the exported file name changes
    Given counting is on
    When the person exports from <entry>
    Then "project-exported" is counted once

    Examples:
      | entry            |
      | a project card   |
      | the open project |

  Scenario: Copying the install command counts
    # Still passes if: the copy outcome text changes
    Given the AI tools page
    When the plugin install command is copied
    Then "skill-install-clicked" is counted once

  Scenario: Other AI tools copies count no feature event
    # Still passes if: the plugin install copy fails
    Given the AI tools page
    When the marketplace command and the local-server command are copied
    Then no feature event is counted

  Scenario: A refused copy counts no feature event
    # Still passes if: the refused text selects a different element
    Given the clipboard refuses writes
    When the plugin install command is copied
    Then "skill-install-clicked" is not counted

  Scenario: Copying diagnostics counts; downloading does not
    # Still passes if: the download status wording changes
    Given the Report a problem page with records
    When diagnostics are copied, then downloaded
    Then "diagnostics-copied" is counted once and no other feature event is counted

  Scenario: A refused diagnostics copy counts no feature event
    # Still passes if: the refused copy wording changes
    Given the clipboard refuses writes
    When diagnostics are copied
    Then "diagnostics-copied" is not counted
```

**Steps:**

#### Step 6.1: Copy events

**Complexity**: standard
**IMPLEMENT**: Optional `onCopied` on `CopyCommand` and on `createReportActions`; `AiToolsPage` passes it for the install command only; `ReportProblemPage` passes `diagnostics-copied`.
**TEST**: `createReportActions` unit tests for copied, failed and download (AC5); the copy scenarios in `e2e/usage-events.spec.js` (AC6). Slice 6 e2e assertions look only at event requests (`e=true`), never page views or `problem-` events, because Slices 5 and 4 in the same wave add those.
**REFACTOR**: Name the `'copied'` check once per file.
**Files**: `src/shell/help/CopyCommand.jsx`, `src/shell/help/AiToolsPage.jsx`, `src/shell/help/useReportProblem.js`, `src/shell/help/useReportProblem.test.jsx`, `src/shell/help/ReportProblemPage.jsx`, `e2e/usage-events.spec.js`
**Covers**: AC5, AC6
**Commit**: `feat: count install and diagnostics copies`

#### Step 6.2: Project events

**Complexity**: standard
**IMPLEMENT**: `countEvent` calls on the success lines in `useHomepage` (create, importNew, exportProject), `useImportFlow` (kept replacement) and `useProject` (exportProject).
**TEST**: The project scenarios in `e2e/usage-events.spec.js`, grouped into as few tests as can share one session, with the failed create forced by `abortFileWrites` and declared with `diagnostics.expect`, and the cancel through the confirmation dialog (AC6). The rejected import's `problem-FILE_NOT_JSON` count is asserted in Slice 8, after Slice 4's wiring.
**REFACTOR**: Keep each call beside the existing success announce or dispatch.
**Files**: `src/shell/useHomepage.js`, `src/shell/useImportFlow.js`, `src/shell/useProject.js`, `e2e/usage-events.spec.js`, `e2e/home.js` (shared create and import helpers)
**Covers**: AC6
**Commit**: `feat: count project create, import and export`

### Slice 7: Privacy page

**Depends-on:** 3
**Files:** `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `src/shell/help/privacyView.js`, `src/shell/help/privacyView.test.js`, `src/shell/help/PrivacyPage.jsx`, `src/shell/help/PrivacyPage.test.jsx`, `src/shell/HelpMenu.jsx`, `src/shell/HelpMenu.test.jsx`, `src/index.css`, `e2e/views.js`, `e2e/shell.spec.js`

**Behavior:**

```gherkin
Feature: Privacy page

  Scenario: The page is listed and linked
    # Still passes if: the menu link text differs from the page title
    Given the help index and the Help menu
    Then "Privacy" is listed in the About group
    And the Help menu links to it

  Scenario: The page says what is counted and offers the opt-out
    # Still passes if: the GoatCounter link text changes
    Given the Privacy help page
    Then it says pages, features and problem codes are counted through GoatCounter
    And it says a problem's code counts once per page load
    And it says map contents, names, IDs and problem messages are never sent
    And it says GoatCounter sees what any web request carries: IP address and browser type
    And it links to GoatCounter's privacy page in a new tab, marked as such
    And it links to the Report a problem page for the list of codes
    And it has a checked "Count the pages, features and problem codes I use" checkbox
    And the checkbox is described by the status text that follows it

  Scenario: Turning counting off by keyboard is announced and kept
    # Still passes if: the announcement wording changes
    Given counting is on
    When the person moves to the checkbox with Tab and presses Space
    Then the checkbox is unchecked and still has focus
    And one status announcement says counting is off in this browser
    And the choice is kept after a reload

  Scenario: The browser's privacy setting locks counting off
    # Still passes if: the status names GPC and DNT together
    Given Global Privacy Control is on
    When the Privacy page opens
    Then the checkbox is unchecked and disabled
    And the page says the browser's privacy setting turned counting off and how to change it

  Scenario: Off the live site the page says nothing is counted here
    # Still passes if: the status wording changes
    Given the app is served from the dev server without the force flag
    When the Privacy page opens
    Then the page says counting is not active on this copy of the app
    And the checkbox shows the stored choice and can be changed

  Scenario: A choice the browser will not save is shown
    # Still passes if: the warning sits in another paragraph
    Given the browser refuses to save the choice
    When the person unchecks the box
    Then the status says the choice resets when the page reloads
    And the announcement says so too

  Scenario: A change in another tab shows here
    # Still passes if: the other tab used the keyboard instead
    Given the Privacy page is open in two tabs
    When counting is turned off in one tab
    Then the other tab's checkbox shows counting off
```

**Steps:**

#### Step 7.1: Register the page

**Complexity**: standard
**IMPLEMENT**: `privacy` in `HELP_SLUG`, `PLANNED_SLUG_ORDER` (after `report-a-problem`) and `HELP_PAGES` (About); `HelpMenu` link after Report a problem; `.menu__links` wraps on narrow screens and the `ul` has `role="list"`.
**TEST**: Registry and menu tests updated (AC15).
**REFACTOR**: None.
**Files**: `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/HelpMenu.jsx`, `src/shell/HelpMenu.test.jsx`, `src/index.css`, `e2e/views.js` (`HELP_MENU_LINKS` gains Privacy), `e2e/shell.spec.js` (the menu has seven links)
**Covers**: AC15
**Commit**: `feat: add the Privacy help page to the registry`

#### Step 7.2: Page body and control

**Complexity**: standard
**IMPLEMENT**: `privacyView({ state, saved, optedOut })` gives the status line, announcement, checked and disabled; `PrivacyPage.jsx` renders the note, the native labelled checkbox, the status and the links, reads `readCountingPreference`, writes `writeOptOut`, follows other tabs through `subscribe`, and announces through the view's `announce`.
**TEST**: `privacyView` for every row of the status table, including `saved: false` (AC12, AC13); `renderToStaticMarkup` of the page for every AC15 statement, the section headings, the link targets, the labelled checkbox and its `aria-describedby` (AC15, AC16). Keyboard, focus, announcement, reload and the other-tab update are in the Slice 8 e2e and the existing `forEachHelpPage` a11y checks.
**REFACTOR**: Status text in one map keyed by counting state.
**Files**: `src/shell/help/privacyView.js`, `src/shell/help/privacyView.test.js`, `src/shell/help/PrivacyPage.jsx`, `src/shell/help/PrivacyPage.test.jsx`, `src/shell/help/bodies.jsx`
**Covers**: AC12, AC13, AC15, AC16
**Commit**: `feat: Privacy page with the counting opt-out`

### Slice 8: End-to-end privacy checks

**Depends-on:** 4, 5, 6, 7
**Files:** `e2e/usage.spec.js`, `e2e/usage.js`, `e2e/pages.spec.js`, `CHANGELOG.md`, `plans/access-export-docs.md`

**Behavior:**

```gherkin
Feature: Nothing private leaves the browser

  Scenario: A full session sends only fixed paths and names
    # Still passes if: the session also visits the AI tools page
    Given counting is forced on and GoatCounter answers every request
    When the person creates a project "Acme Secret Plan" through the homepage, adds steps "Zebra Intake" and "Quokka Review", exports and re-imports it, and imports a file that is not JSON
    Then at least one request was captured
    And every request's path is a count path or its event is in the event list or "problem-" plus a catalog code
    And no request holds the project name, the project ID or a step name, raw, encoded or lower-cased
    And "problem-FILE_NOT_JSON" was counted once
    And "project-imported" was counted for the valid re-import only
    And each followed page was counted once

  Scenario: No cookie and only the opt-out in storage
    # Still passes if: the session also opens the Help menu
    Given the storage keys and cookies were noted before the session
    And the full session above ran with counting on
    Then the browser holds no cookie
    And no storage key was added except the project store's own keys present in a run with counting off
    When the person turns counting off on the Privacy page
    Then "aie.usage.optOut" is the only storage key added

  Scenario: The dev server sends nothing
    # Still passes if: requests to another analytics host were made
    Given the dev server without the force flag
    When the person creates a project, visits help and imports a file that is not JSON
    Then no request goes to GoatCounter

  Scenario: Opted out with the keyboard, nothing is sent and it lasts
    # Still passes if: the status line wording changes
    Given counting is forced on
    When the person turns counting off with the keyboard on the Privacy page
    Then focus stays on the checkbox and one announcement says counting is off
    When the person creates a project, imports a file that is not JSON and reloads
    Then no request goes to GoatCounter after the opt-out
    And the Privacy page still shows counting off
    When the person turns counting back on and follows a link
    Then one page view is counted

  Scenario: A change in another tab shows on an open Privacy page
    # Still passes if: the change was made by mouse
    Given counting is forced on and the Privacy page is open in two tabs
    When counting is turned off in one tab
    Then the other tab's checkbox shows counting off without a reload

  Scenario: Browser privacy blocks every count
    # Still passes if: the status names only Global Privacy Control
    Given counting is forced on and Global Privacy Control is on
    When the person creates a project and imports a file that is not JSON
    Then no request goes to GoatCounter
```

**Steps:**

#### Step 8.1: Usage e2e

**Complexity**: standard
**IMPLEMENT**: `e2e/usage.spec.js` with the six scenarios, using `captureCounts`; GPC via an init script; `FILE_NOT_JSON` declared with `diagnostics.expect`. Share one session where the scenarios allow, to hold down e2e time.
**TEST**: Each scenario is one named test that asserts captured request count and parameters, including one page view per followed navigation and one for a rewritten hash (AC1, AC2, wiring of `useRoute`). For AC10 the test compares the full set of `localStorage` keys and cookies with a counting-off control run of the same session, so any key this change adds is caught (AC9, AC10, AC12, AC13, AC14, AC18, AC19, AC22); `forEachHelpPage` a11y and per-page checks pick up `privacy` (AC15, AC16).
**REFACTOR**: Share the session steps between tests.
**Files**: `e2e/usage.spec.js`, `e2e/usage.js` (`captureCounts`), `e2e/pages.spec.js` (the production build ignores the e2e force flag and sends no count, AC14)
**Covers**: AC1, AC2, AC9, AC10, AC12, AC13, AC14, AC16, AC18, AC19, AC22
**Commit**: `test: e2e usage privacy checks`

#### Step 8.2: Changelog

**Complexity**: trivial
**IMPLEMENT**: Unreleased "Added" line: anonymous usage counts through GoatCounter, the Privacy page and its opt-out. Documentation only; no criterion.
**TEST**: The existing changelog test.
**REFACTOR**: None.
**Files**: `CHANGELOG.md`
**Commit**: `docs: changelog for usage counts`

#### Step 8.3: Hand-off note in D3's plan

**Complexity**: trivial
**IMPLEMENT**: In `plans/access-export-docs.md` Slice 7 and the AC23 line, record that N14 already wires `diagnostics-copied` and adds `USAGE_SEND_FAILED`, so PR B only maps its problem routes to `problemCountPath` and adds a `USAGE` group ("Usage") to `groupProblems`. Documentation only; no criterion.
**TEST**: None (plan text); PR B's own grouping test fails if the group is missing.
**REFACTOR**: None.
**Files**: `plans/access-export-docs.md`
**Commit**: `docs: tell D3 PR B what N14 already wires`

## Parallelization

```mermaid
graph TD
  S1[Slice 1] --> S3[Slice 3]
  S2[Slice 2] --> S3
  S3 --> S4[Slice 4]
  S3 --> S5[Slice 5]
  S3 --> S6[Slice 6]
  S3 --> S7[Slice 7]
  S4 --> S8[Slice 8]
  S5 --> S8
  S6 --> S8
  S7 --> S8
```

| Wave | Slices (parallel) |
| ---- | ----------------- |
| 1    | 1, 2              |
| 2    | 3                 |
| 3    | 4, 5, 6, 7        |
| 4    | 8                 |

## Complexity Classification

| Rating     | Criteria                                                                         | Review depth                                        |
| ---------- | -------------------------------------------------------------------------------- | --------------------------------------------------- |
| `trivial`  | Single-file rename, config change, typo fix, documentation-only                  | Skip inline review; covered by final `/code-review` |
| `standard` | New function, test, module, or behavioral change within existing patterns        | Spec-compliance + relevant quality agents           |
| `complex`  | Architectural change, security-sensitive, cross-cutting concern, new abstraction | Full agent suite including opus-tier agents         |

## Pre-PR Quality Gate

- [x] All tests pass (`npm test`, `npm run test:e2e`)
- [x] Linter passes (`npm run lint`, `npm run lint:deep`)
- [x] `npm run check:plugin` passes
- [ ] `/code-review` passes
- [x] Documentation updated (`CHANGELOG.md`)
- [ ] PR merges alone (plugin bundle rebuilt)
- [ ] Before deploy: the user has created the GoatCounter site `ai-enabler`. After the first deploy: one page view and one event are seen on the GoatCounter dashboard (owner: the user)

## Risks & Open Questions

- **Rollback.** A privacy defect after release needs a code change and a Pages deploy: `USAGE_ENABLED = false` or a revert. Accepted: the allowlist, the code-only listener and the AC9 e2e make a leak unlikely.
- **`USAGE_SEND_FAILED` on Report a problem.** With an ad blocker, a clean session holds one hint record, so "Copy diagnostics" is enabled with one record. Recommend leaving it: it is true, harmless, and PR B's problem page explains it. The alternative is hiding hints from that page's count, a change to D3's page.
- **No first-visit notice.** Counting is on by default and the Privacy page is reached through the Help menu and the help index only (spec I14). A footer link or a link from Report a problem would be additions to the spec; not planned.
- **AC6 test layer.** The spec's AC6 pass names "unit or hook test per event and entry point". The repo has no DOM renderer for hooks, and adding one is a new dependency (spec I8), so call sites are proved by e2e per entry point, with `createReportActions` unit tested. Recommend accepting; the alternative is adding `@testing-library/react` and jsdom.
- **Transport.** GET with `no-cors` means an HTTP error from GoatCounter is invisible; only a blocked or failed network send writes `USAGE_SEND_FAILED`. Confirm one count by hand against the live site before deploy. The transport is one injected `send`, so a change touches one line.
- **D3 PR B.** Whichever of N14 and PR B merges second maps PR B's problem route to `problemCountPath` in `toCountPath` and adds a `USAGE` group ("Usage") to `groupProblems`. Tell the D3 owner.
- The GoatCounter site `ai-enabler.goatcounter.com` must exist before deploy (spec S5); until then sends may fail silently.
- Strict Mode runs the route effect twice in dev. Counting is off in dev except under the e2e force flag; the e2e asserts one count per followed navigation and checks the first load as "at least one", since production has no Strict Mode double run.

## Plan Review Summary

Plan tier: complex (8 slices, 4 waves). Reviewers: Acceptance, Design, UX, Strategic, Parallelization, run at most two at a time.

- **Acceptance**: needs-revision, then approve on pass 2. Pass 1 blockers fixed: the AC10 storage check was made checkable (the force flag became a window global and the check covers only `aie.usage.` keys), and AC6 got scenarios for each entry point. Pass 2 warnings were applied: precedence rows, the event list, the problems index, the site-off view, a rejected import and both project types, and stronger falsifiers. One open warning: AC6 is proved by e2e, not hook tests (see Risks).
- **Design**: needs-revision on warnings only, no blocker. Applied: the force flag is not kept in storage, transport goes through one injected `send` (`no-cors` GET), the preference module is split from the sender and storage is read on every call, `routeSync` was extracted, the listener is registered first in `main.jsx`, and `problemCountPath` is isolated.
- **UX**: needs-revision, then approve on pass 2. Pass 1 blocker fixed: a failed opt-out save now shows on the page. Applied: a status table for all four states, h2 sections, label scope, `aria-describedby`, a single announcement that includes the not-saved sentence, focus kept, and other tabs' changes shown. Declined, with reasons in Risks: a first-visit or footer link, and hiding `USAGE_SEND_FAILED` from Report a problem.
- **Strategic**: needs-revision on warnings only, no blocker. Applied: Step 8.3 writes the D3 PR B hand-off into D3's plan, problem events can be split into a follow-up PR, a post-deploy dashboard check was added to the gate, and `USAGE_ENABLED` serves as a kill switch. The AC6 test layer is left to the user (see Risks).
- **Parallelization**: needs-revision twice. Pass 1 blocker fixed: Slice 6 asserts only event requests. Pass 2 blocker fixed after the second pass, so not re-reviewed (the 2-iteration cap): the `problem-FILE_NOT_JSON` line moved out of Slice 6, and Slice 4 got its own gate through `wireProblemCounts`. Pass 2 warning fixed the same way: Slice 4 no longer depends on Slice 8 to count as done.
- Deterministic checks: `plan_waves.py` shows no collisions and no scope mismatches, `plan_lint.py` shows no faults, and `plan_falsifiers.py` reports nothing missing.

## Build Progress

### Slices (grouped by wave)

#### Wave 1

- [x] Slice 1: Usage core (pure)
  - [x] Step 1.1: Count paths
  - [x] Step 1.2: Events, payloads and problem events
  - [x] Step 1.3: Counting status
  - [x] Step 1.4: Once-per-code tracker
- [x] Slice 2: `USAGE_SEND_FAILED` code and guide
  - [x] Step 2.1: Add the code, guide and plugin bundle

#### Wave 2

- [x] Slice 3: Preference, sender and e2e capture helper
  - [x] Step 3.1: Opt-out preference
  - [x] Step 3.2: Send a count
  - [x] Step 3.3: Problem counts
  - [x] Step 3.4: E2e capture helper

#### Wave 3

- [x] Slice 4: Problem events through the sink
  - [x] Step 4.1: `onRecord` on the sink
  - [x] Step 4.2: Wire and prove the loop guard
- [x] Slice 5: Page views
  - [x] Step 5.1: Count in route sync
- [x] Slice 6: Feature events
  - [x] Step 6.1: Copy events
  - [x] Step 6.2: Project events
- [x] Slice 7: Privacy page
  - [x] Step 7.1: Register the page
  - [x] Step 7.2: Page body and control

#### Wave 4

- [x] Slice 8: End-to-end privacy checks
  - [x] Step 8.1: Usage e2e
  - [x] Step 8.2: Changelog
  - [x] Step 8.3: Hand-off note in D3's plan
