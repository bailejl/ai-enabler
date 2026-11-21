<!-- spec-version: dev-team 14.2.0 -->

# Spec: GoatCounter usage counts

**Format:** dev-team specs 14.2.0 (validate mode)
**Source:** [Issue #26, N14 · We know which features people use, without collecting their data](https://github.com/bailejl/ai-enabler/issues/26), the same text as `docs/product/ai-enabler-plan.md` §N14.
**Status:** Draft. Blocked on S1–S6 (stakeholder input).

Citation keys:

- `[I §<field>]`: a field of issue #26 (Why, Scope, Open questions).
- `[P §<section>]`: a section of the product plan.
- `[S<n>]`: stakeholder decision n in the Ambiguity Log.
- `[Inferred I<n>]`: an inference, logged in the Ambiguity Log.

## Intent Description

The backlog needs a cheap, privacy-safe signal of which features people use [I §Why]. This change counts route views and a fixed set of feature events with GoatCounter's free hosted plan [I §Scope], so the maintainer can see adoption without collecting anyone's data.

Privacy is the hard constraint. No map content, project name, project ID, step text, or file content ever leaves the browser [I §Scope "Never send map contents, names or IDs"]. A count carries only a route template (for example `/projects/:id`) or a fixed event name. The Help menu says what is counted, and a setting lets the person opt out [I §Scope].

This change adds the counting module, page-view counts, events for the features that exist today, the privacy note, and the opt-out. Features that do not exist yet (Monte Carlo, GitHub import, versions, scorecard, and so on) add their own events when they ship [S1].

## Architecture Specification

**Components**

- **Usage module** (`src/flow/usage.js` or `src/shell/usage.js`; the plan picks): pure functions. `toCountPath(route)` maps a route value from `src/shell/routes.js` to a template path (`/`, `/projects/:id`). `EVENTS` is a frozen allowlist of event names. `buildCount({ path | event })` returns the exact payload to send. No React import; unit tested [Inferred I1].
- **Sender** (`src/shell/`): the one place that talks to GoatCounter. It sends a payload only when counting is enabled (AC9–AC12). How it sends (GoatCounter's `count.js` with `no_onload`, or a direct request to the `/count` endpoint with no third-party script) is S2.
- **Route hook** (`src/shell/useRoute.js`): after it resolves the canonical route on load and on each `hashchange`, it asks the sender to count that route's template path [I §Scope "call `count()` on each `hashchange`"].
- **Feature call sites**: each counted feature calls the sender with its event name from `EVENTS` after the action succeeds [Inferred I4].
- **Privacy note and opt-out** (`src/shell/HelpMenu.jsx`): a Privacy section with a short note and a control that turns counting off and on [I §Scope, S4]. The choice is stored in `localStorage` for this browser only.

**Constraints**

- A payload holds only: a template path or an event name, the event flag, and GoatCounter's non-identifying fields. It never holds `document.title` (the title contains the project name, `src/shell/Header.jsx`), the URL hash, a query string, a project ID, or any map data [I §Scope, Inferred I2].
- Event names come only from the `EVENTS` allowlist. The sender drops any other name, so a call site cannot pass user data as an event name [Inferred I3].
- Counting runs only on the production origin `https://bailejl.github.io`. The dev server, `vite preview`, e2e runs, and forks deployed to other origins send nothing [Inferred I5, S5].
- A blocked, failed, or slow count never throws, never blocks the UI, and shows nothing to the user. No new failure-mode catalog code [Inferred I6].
- The opt-out is a browser preference, not a save-file field. It is not exported, imported, or listed in `llms.txt`, so the AC23 parity rule does not apply [Inferred I7].
- No new npm dependency [Inferred I8].

**Dependencies**

- A GoatCounter account and site code, created by the user by hand before the first deploy [S5].

## Acceptance Criteria

### Page views

- **AC1:** On load, and on each `hashchange`, one page view is counted with the canonical route's template path: `/` for home, `/projects/:id` for a project. [I §Scope]
- **AC2:** A non-canonical hash that `useRoute` rewrites (ui-shell/pages-deploy AC8) counts once, as the canonical route, not twice. [Inferred I9]
- **AC3:** The path never contains the real project ID, in any encoding. Unit tested with an ID that looks like a path, a name, and an encoded string. [I §Scope]

### Events

- **AC4:** These events are counted, each once per successful action [S1]: `project-exported`, `project-imported` (after the import is confirmed and applied), `help-opened` (a Help menu section opened). An import the user cancels or that fails validation sends no event. [I §Open questions, Inferred I4]
- **AC5:** `EVENTS` also reserves the names from the issue's proposed list for features not yet built, so later items reuse them: `project-created`, `map-saved`, `version-saved`, `monte-carlo-run`, `github-import`, `event-import`, `scorecard-viewed`, `ai-stress-test-run`, `report-exported`, `skill-install-clicked`, `autosave-enabled`. Nothing calls them in this change. [I §Open questions, S1]
- **AC6:** The sender ignores an event name not in `EVENTS` and sends nothing. Unit tested. [Inferred I3]

### Payload privacy

- **AC7:** Every payload sent is exactly the output of `buildCount`. It has no title (or an explicit fixed title equal to the path), no hash, no query string, and no field derived from project data. An e2e test captures every request to GoatCounter during a session that opens, edits, imports and exports a project, and asserts that no request contains the project name, the project ID, or any step name. [I §Scope, Inferred I2]
- **AC8:** No GoatCounter cookie and no other storage is written by the counter. [Inferred I10]

### When counting is on

- **AC9:** Counting is on by default on the production origin. [I §Scope "a setting to opt out"]
- **AC10:** Turning counting off in the Help menu stops all counts at once, with no final "opted out" count, and the choice survives a reload in that browser. Turning it back on resumes counting from the next route change or event. [I §Scope, Inferred I11]
- **AC11:** When the browser signals Global Privacy Control or Do Not Track, counting is off and the Help menu says why. [S3]
- **AC12:** On any origin other than `https://bailejl.github.io`, no request goes to GoatCounter. An e2e test on the dev server asserts zero GoatCounter requests. [Inferred I5]

### Privacy note

- **AC13:** The Help menu has a Privacy section that says, in plain language: AIE counts which pages and features are used, through GoatCounter; it never sends map contents, names, or IDs; and how to turn counting off. It links to GoatCounter's privacy page. [I §Scope, S4]
- **AC14:** The opt-out control is keyboard operable, has a visible label, and its state is announced to screen readers. [Inferred I12]

### Failure

- **AC15:** With GoatCounter blocked (request fails or the script never loads), every feature works and no error is shown or thrown. E2E or unit tested. [Inferred I6]

### Out of scope

- Events for features not yet built (each later item wires its own reserved name, S1, S6).
- A public stats dashboard, custom domain, or self-hosted GoatCounter.
- Counting in the MCP server or skills (they run outside the browser app).

## Glossary

| Term          | Definition                                                                                                    | Status       | Source           |
| ------------- | ------------------------------------------------------------------------------------------------------------- | ------------ | ---------------- |
| Page view     | One GoatCounter count of a route's template path.                                                             | `unverified` | I §Scope         |
| Template path | A route path with the project ID replaced by `:id`, for example `/projects/:id`.                              | `unverified` | I §Scope         |
| Event         | One GoatCounter count with the event flag set and a fixed name from `EVENTS`, for example `project-exported`. | `unverified` | I §Scope         |
| Opt-out       | The per-browser setting that stops all counts.                                                                | `unverified` | I §Scope         |
| Site code     | The GoatCounter account subdomain that receives counts, for example `ai-enabler.goatcounter.com`.             | `unverified` | GoatCounter docs |

## Ambiguity Log

| Decision                                                                                                                                                                                             | Classification               | Resolved By | Rationale / Answer                                                                                                                                                                                                                |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1. Which events ship now? Most proposed events belong to features not built yet.                                                                                                                    | `requires-stakeholder-input` | pending     | Recommended: count only features that exist (export, import, help opened) plus page views; reserve the issue's proposed names so later items reuse them.                                                                          |
| S2. Load GoatCounter's `count.js` from its CDN, or send counts with our own few lines of code?                                                                                                       | `requires-stakeholder-input` | pending     | Recommended: our own sender, no third-party script. Any script on the page can read the map, so a compromised CDN script is the one real leak path. The issue names `count.js`/`no_onload`, so this departs from the source text. |
| S3. Treat Global Privacy Control / Do Not Track as an automatic opt-out?                                                                                                                             | `requires-stakeholder-input` | pending     | Recommended: yes. Cheap, and matches "privacy-safe". Check: alternative "ignore them" is plausible since GoatCounter needs no consent.                                                                                            |
| S4. Where does the opt-out live? No settings page exists.                                                                                                                                            | `requires-stakeholder-input` | pending     | Recommended: a Privacy section in the Help menu, next to the note.                                                                                                                                                                |
| S5. GoatCounter site code and account                                                                                                                                                                | `requires-stakeholder-input` | pending     | Recommended: `ai-enabler` (`ai-enabler.goatcounter.com`), created by the user by hand before deploy; the code is a constant in source, not a secret.                                                                              |
| S6. Add a rule to `plans/mvp-order.md`: "A change that adds a feature adds its usage event to `EVENTS`." (Outside this spec; the product plan already schedules an events-list review each release.) | `requires-stakeholder-input` | pending     | Recommended: yes, so later items do not forget.                                                                                                                                                                                   |
| I1. Pure logic placement                                                                                                                                                                             | `inferable`                  | inference   | CLAUDE.md: plain functions, unit tested without rendering.                                                                                                                                                                        |
| I2. `document.title` holds the project name                                                                                                                                                          | `inferable`                  | inference   | `count.js` sends the title by default; "never send names" requires overriding or omitting it. Privacy flag.                                                                                                                       |
| I3. Event-name allowlist                                                                                                                                                                             | `inferable`                  | inference   | "Never send names or IDs" is only enforceable if free-form names are impossible.                                                                                                                                                  |
| I4. Count after success only                                                                                                                                                                         | `inferable`                  | inference   | A cancelled or rejected import is not feature use. Check: counting attempts is plausible but would inflate use.                                                                                                                   |
| I5. Production origin only                                                                                                                                                                           | `inferable`                  | inference   | GoatCounter ignores localhost by default; e2e must not hit the network; forks must not pollute counts.                                                                                                                            |
| I6. Silent failure, no catalog code                                                                                                                                                                  | `inferable`                  | inference   | Ad blockers routinely block GoatCounter; the user takes no action, so no repair guide applies.                                                                                                                                    |
| I7. Opt-out not in save file                                                                                                                                                                         | `inferable`                  | inference   | It is a per-browser preference, not project data; AC23 parity does not apply.                                                                                                                                                     |
| I8. No new dependency                                                                                                                                                                                | `inferable`                  | inference   | Either S2 option needs none.                                                                                                                                                                                                      |
| I9. Rewritten hash counts once                                                                                                                                                                       | `inferable`                  | inference   | `replaceState` fires no `hashchange`; counting the canonical route once matches "each hashchange".                                                                                                                                |
| I10. No counter storage                                                                                                                                                                              | `inferable`                  | inference   | GoatCounter sets no cookies; stated to keep it that way.                                                                                                                                                                          |
| I11. No count on opt-out                                                                                                                                                                             | `inferable`                  | inference   | Natural reading of opt-out.                                                                                                                                                                                                       |
| I12. Accessible control                                                                                                                                                                              | `inferable`                  | inference   | Existing ui-shell a11y bar.                                                                                                                                                                                                       |
| Completeness: opt-out CRUD                                                                                                                                                                           | `inferable`                  | inference   | Read (AC9–11), update (AC10). Create/delete are the default and `localStorage` clear.                                                                                                                                             |
| Completeness: counts CRUD                                                                                                                                                                            | `inferable`                  | inference   | Write-only from the app; reading stats is on GoatCounter's dashboard.                                                                                                                                                             |
| Completeness: auth, authz, audit                                                                                                                                                                     | `inferable`                  | inference   | No accounts or backend in AIE. The site code is public by design.                                                                                                                                                                 |
| Completeness: error handling                                                                                                                                                                         | `inferable`                  | inference   | AC15.                                                                                                                                                                                                                             |

## Consistency Gate

- [x] Intent is unambiguous
- [x] Every behavior/goal maps to an acceptance criterion: page views (AC1–3), events (AC4–6), privacy (AC7–8), opt-out (AC9–12), note (AC13–14), failure (AC15)
- [x] Architecture constrains without over-engineering
- [x] Terminology consistent across artifacts
- [x] No contradictions between artifacts
- [ ] Every gap/ambiguity finding is logged — inferable with rationale or resolved by human (S1–S6 pending)
