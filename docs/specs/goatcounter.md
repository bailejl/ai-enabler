<!-- spec-version: dev-team 15.1.0 -->

# Spec: GoatCounter usage counts

**Format:** dev-team specs 15.1.0, validate mode, regenerated 2026-12-06.

## Intent Description

The backlog needs a cheap, privacy-safe signal of which features people use [I §Why]. This change counts page views and a fixed set of feature events with GoatCounter's free hosted plan [I §Scope], so the maintainer can see adoption without collecting anyone's data.

Privacy is the hard constraint. No map content, project name, project ID, step text, or file content ever leaves the browser [I §Scope "Never send map contents, names or IDs"]. A count carries only a fixed path (for example `/projects/:id` or `/help/glossary`) or a fixed event name. A Privacy help page says what is counted and holds the control that turns counting off [I §Scope, C].

The change adds a usage module and its sender, page views for every route that exists (home, project, help, and D3's problem pages), events for the features that exist today, the Privacy page and its opt-out, and one diagnostics code for a failed send. Features that do not exist yet add their own events when they ship [S1, `plans/mvp-order.md` rule "A new route or countable feature adds its route template or usage event"].

**Sources and citation keys.** Every criterion cites one of these, or an inference logged in the Ambiguity Log.

- `[I §<field>]`: [issue #26](https://github.com/bailejl/ai-enabler/issues/26) (Why, Scope, Open questions), the same text as `docs/product/ai-enabler-plan.md` §N14.
- `[C]`: the row 11 card in `plans/mvp-cards.md`. Its decisions were accepted on 2026-11-22.
- `[D3]`: D3's spec `docs/specs/access-export-docs.md` (component 10, AC23) and plan `plans/access-export-docs.md` Slice 7, on `feat/d3-access-export-docs`, not merged.
- `[S<n>]`: a stakeholder decision in the Ambiguity Log.
- `[Inferred I<n>]`: an inference in the Ambiguity Log.

## Architecture Specification

**Components**

- **Usage module** (`src/shell/usage.js`, pure) [C]. `toCountPath(route)` maps a route value from `src/shell/routes.js` to the path that is sent. `EVENTS` is a frozen allowlist of event names. `buildCount({ path } | { event })` returns the exact payload to send. No React import; unit tested [Inferred I1].
- **Sender** (`src/shell/`). The one place that talks to GoatCounter. Our own few lines post to `https://ai-enabler.goatcounter.com/count`; no third-party script [S2, S5]. It sends only when counting is enabled (AC11–AC14).
- **Route hook** (`src/shell/useRoute.js`). After `sync()` resolves the canonical route, on load and on each followed `hashchange`, it asks the sender to count that route's path [I §Scope "call `count()` on each `hashchange`"].
- **Feature call sites.** Each counted feature calls the sender with its event name after the action succeeds [Inferred I4]: `useHomepage.js` (create, homepage import, card import, card export), `useProject.js` and `useImportFlow.js` (in-project import and export), the AI tools page's `/plugin install` copy (`src/shell/help/AiToolsPage.jsx`, `CopyCommand.jsx`), and, after D3 merges, `src/shell/help/useReportProblem.js`.
- **Privacy page** (`#/help/privacy`). A help registry entry in `src/shell/help/pages.js` (group About, added to `HELP_SLUG` and `PLANNED_SLUG_ORDER`) and a body in `bodies.jsx` holding the note and the control [C, S4]. N17 made bodies components so this page can hold state (`docs/specs/help-frame.md` component 3). The opt-out is stored in `localStorage`, for this browser only.
- **Diagnostics code** `USAGE_SEND_FAILED` in `src/flow/diagnostics/catalog.json`, severity `hint`, with a D2 guide that says no action is needed [C; `docs/specs/diagnostics-core.md` Ambiguity Log "Allowed severities"]. The sender writes it as a D1 record through D1's rate limiter. The UI never shows it. The catalog is bundled into the plugin, so `npm run build:plugin` runs and the PR merges alone.

**Constraints**

- A payload holds only the path from `toCountPath` or an event name, the event flag, and a title equal to that path or name. It never holds `document.title` (on a project route the tab title is the project name, `src/shell/documentTitle.js`), the raw hash, a query string, a referrer, screen size, a project ID, or any map data [I §Scope, Inferred I2, I17].
- Event names come only from `EVENTS`. The sender drops any other name, so a call site cannot pass user data as an event name [Inferred I3].
- Counting runs only on the production deploy: origin `https://bailejl.github.io` and a path under `/ai-enabler/` (`docs/specs/pages-deploy.md` AC1). The dev server, `vite preview`, e2e runs, other repos on the same origin, and forks send nothing [C, Inferred I5].
- A blocked, failed, or slow count never throws, never blocks the UI, and shows nothing. Its only trace is the `USAGE_SEND_FAILED` record [C, Inferred I6].
- The opt-out is a browser preference, not a save-file field: not exported, not imported, not in `llms.txt`, no command or MCP tool. The save-file Definition of Done does not apply [C, Inferred I7].
- No new npm dependency [Inferred I8].

**Dependencies**

- The GoatCounter site `ai-enabler.goatcounter.com`, created by the user by hand before N14 goes live [S5].
- D3 for the problem pages and the "Copy diagnostics" button. Whichever of N14 and D3 merges second wires D3's paths and event [Inferred I15].

## Acceptance Criteria

### Page views

- **AC1:** On load, and on each followed `hashchange`, one page view is counted with the canonical route's path: `/` for home, `/projects/:id` for a project, `/help` for the help index, and `/help/<slug>` for a help page, with the real slug [I §Scope, C, S7]. Pass: unit test on `toCountPath` for each route kind; hook test on the send count.
- **AC2:** A non-canonical hash that `useRoute` rewrites counts once, as the canonical route. A hash change that a route guard holds (`useLeaveGuard`) counts nothing [Inferred I9, I13]. Pass: unit test.
- **AC3:** The path never contains the real project ID, in any encoding. Pass: unit test with an ID that looks like a path, a name, and an encoded string [I §Scope].
- **AC4:** A help path holds only a slug from `HELP_PAGES`; any other help hash counts as the index it rewrites to [S7, Inferred I9]. Pass: unit test over every registry slug.
- **AC5:** D3's pages count as `/help/problems` (the index) and `/help/problems/<CODE>` with the real catalog code. "Copy diagnostics" sends `diagnostics-copied` once per `'copied'` result; a refused copy sends nothing [D3 AC23, S7]. If D3 has not merged when N14 builds, `diagnostics-copied` is in `EVENTS` and `toCountPath` has a test for the problem paths, and D3's merge wires the route and call site [Inferred I15].

### Events

- **AC6:** These events are counted, once per successful action, from every entry point that offers it [C, S1]:
  - `project-created`, after the store write succeeds. One event for both project types [S8].
  - `project-imported`, after the import is confirmed and applied, from the homepage, a card, or the open project.
  - `project-exported`, after the download starts, from a card or the open project.
  - `skill-install-clicked`, after a `'copied'` result for the `/plugin install aie@ai-enabler` command only; the marketplace and local-server copies send nothing [S9].

  A cancelled, rejected, or failed action sends no event [I §Open questions, Inferred I4]. Pass: unit or hook test per event and entry point, including one cancelled and one failed case.

- **AC7:** `EVENTS` reserves the issue's other proposed names for later items: `map-saved`, `version-saved`, `monte-carlo-run`, `github-import`, `event-import`, `scorecard-viewed`, `ai-stress-test-run`, `report-exported`, `autosave-enabled`. Nothing calls them in this change. `help-opened` is dropped, because help page views already count help use [I §Open questions, C, S1].
- **AC8:** The sender ignores an event name not in `EVENTS` and sends nothing [Inferred I3]. Pass: unit test.

### Payload privacy

- **AC9:** Every payload sent is exactly the output of `buildCount` (Constraints, first bullet). An e2e test with the production check forced on and the GoatCounter endpoint routed by Playwright captures every request during a session that creates, opens, edits, imports and exports a project, and asserts that no request contains the project name, the project ID, or any step name [I §Scope, Inferred I2, I16].
- **AC10:** The counter writes no cookie. The only storage this change writes is the opt-out preference [Inferred I10]. Pass: e2e reads cookies and `localStorage` after the AC9 session.

### When counting is on

- **AC11:** Counting is on by default on the production deploy [I §Scope "a setting to opt out"].
- **AC12:** Turning counting off on the Privacy page stops all counts at once, with no final "opted out" count, and the choice survives a reload in that browser. Turning it back on resumes counting from the next route change or event [I §Scope, Inferred I11].
- **AC13:** When `navigator.globalPrivacyControl === true` or `navigator.doNotTrack === '1'`, counting is off, the control shows off and is disabled, and the Privacy page says the browser's privacy setting turned it off [S3, C].
- **AC14:** Off the production deploy, no request goes to GoatCounter. Pass: e2e on the dev server asserts zero GoatCounter requests across the AC9 session [C, Inferred I5].

### Privacy page

- **AC15:** `#/help/privacy` is a help page in the About group, listed in the help index and linked from the Help menu. In plain language it says: AIE counts which pages and features are used, through GoatCounter; it never sends map contents, names, or IDs; GoatCounter sees what any web request carries (IP address and browser type) and its privacy page says what it keeps; whether counting is on, off, or off because of the browser's privacy setting; and how to turn it off. It links to GoatCounter's privacy page. It passes N17's per-page checks (title, focus, announcer, `forEachHelpPage` e2e) [I §Scope, C, S4, Inferred I14, I18].
- **AC16:** The opt-out control is a native checkbox, keyboard operable, with a visible label, and its state is announced to screen readers [C, Inferred I12]. Pass: component test and the help a11y e2e.

### Failure

- **AC17:** With GoatCounter blocked (the request fails or never answers), every feature works and no error is shown or thrown. The sender writes a `USAGE_SEND_FAILED` record (severity `hint`), rate limited by D1. The code has a D2 guide that says no action is needed [C, Inferred I6]. Pass: sender unit test with a rejecting `fetch`; the catalog and guide tests.

### Out of scope

- Events for features not yet built; each later item wires its reserved name [S1].
- Events for rename, duplicate, "Duplicate as", and delete; the card lists what exists now [C].
- A public stats dashboard, custom domain, or self-hosted GoatCounter.
- Counting in the MCP server or skills, which run outside the browser app [C].

## Glossary

| Term              | Definition                                                                                                      | Status       | Source           |
| ----------------- | --------------------------------------------------------------------------------------------------------------- | ------------ | ---------------- |
| Page view         | One GoatCounter count of a route's count path.                                                                  | `unverified` | I §Scope         |
| Count path        | The path sent for a route: the real help slug or catalog code, with only the project ID replaced by `:id`.      | `verified`   | S7               |
| Route template    | A count path's shape as the plans list it, for example `/help/problems/:code`. Documentation, not what is sent. | `unverified` | C, D3, S7        |
| Event             | One GoatCounter count with the event flag set and a name from `EVENTS`, for example `project-exported`.         | `unverified` | I §Scope         |
| Opt-out           | The per-browser setting on the Privacy page that stops all counts.                                              | `unverified` | I §Scope, C      |
| Production deploy | The app served from `https://bailejl.github.io/ai-enabler/`.                                                    | `unverified` | pages-deploy AC1 |
| Site code         | The GoatCounter account subdomain that receives counts: `ai-enabler` (`ai-enabler.goatcounter.com`).            | `verified`   | S5               |

## Ambiguity Log

Predictability check: each row records the one plausible alternative considered and whether the sources rule it out, or that none exists.

| Decision                                                                          | Classification               | Resolved By | Rationale / Answer                                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------- | ---------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1. Which events ship now?                                                        | `requires-stakeholder-input` | human       | Accepted 2026-11-22 (card): features that exist now (`project-created`, `project-imported`, `project-exported`, `skill-install-clicked`), plus D3's `diagnostics-copied`; the rest reserved; `help-opened` dropped.                             |
| S2. GoatCounter's `count.js` from its CDN, or our own sender?                     | `requires-stakeholder-input` | human       | Accepted 2026-11-22 (card): our own few lines posting to the endpoint, no third-party script. A compromised CDN script could read the map. Departs from the issue's `count.js`/`no_onload` text.                                                |
| S3. Treat Global Privacy Control and Do Not Track as an opt-out?                  | `requires-stakeholder-input` | human       | Accepted 2026-11-22 (card): yes.                                                                                                                                                                                                                |
| S4. Where does the opt-out live?                                                  | `requires-stakeholder-input` | human       | Accepted (card): a Privacy help page at `#/help/privacy` in N17's frame.                                                                                                                                                                        |
| S5. GoatCounter site code and account                                             | `requires-stakeholder-input` | human       | Accepted 2026-11-22 (card): `ai-enabler.goatcounter.com`, created by the user before N14 goes live. The code is a constant in source, not a secret.                                                                                             |
| S6. Rule that a new feature adds its usage event                                  | `requires-stakeholder-input` | human       | Done: in `plans/mvp-order.md` ("A new route or countable feature adds its route template or usage event").                                                                                                                                      |
| S7. Help and problem pages: real slug and code, or only the template?             | `requires-stakeholder-input` | human       | Accepted 2026-12-06: real slug and code (`/help/glossary`, `/help/problems/FILE_NOT_JSON`). Both are fixed sets the route resolver checks, so they carry no user data.                                                                          |
| S8. Count project type on create?                                                 | `requires-stakeholder-input` | human       | Accepted 2026-12-06: no; one `project-created` event for both types.                                                                                                                                                                            |
| S9. Which AI tools page copy counts as `skill-install-clicked`?                   | `requires-stakeholder-input` | human       | Accepted 2026-12-06: only the `/plugin install aie@ai-enabler` copy, so one install counts once.                                                                                                                                                |
| Spec format                                                                       | `requires-stakeholder-input` | human       | Accepted 2026-12-06: regenerate in the 15.1.0 format rather than update the 14.2.0 file in place.                                                                                                                                               |
| I1. Pure logic in `src/shell/usage.js`                                            | `inferable`                  | inference   | CLAUDE.md: plain functions, unit tested without rendering; the card names the file. Check passed: `src/flow/` ruled out, because the module maps route values from `src/shell/routes.js`, and `src/flow/` holds value stream logic (CLAUDE.md). |
| I2. Payload omits `document.title`                                                | `inferable`                  | inference   | The project route's tab title is the project name. Check passed: sending the title is ruled out by "never send names".                                                                                                                          |
| I3. Event-name allowlist                                                          | `inferable`                  | inference   | Check passed: free-form names are ruled out, because "never send names or IDs" is only enforceable with a fixed list.                                                                                                                           |
| I4. Count after success only                                                      | `inferable`                  | inference   | Check passed: counting attempts is ruled out by D3 AC23's "once per successful copy" precedent; a cancelled import is not use.                                                                                                                  |
| I5. Production deploy check uses origin and path                                  | `inferable`                  | inference   | Card: nothing from dev, preview, e2e or forks. Check passed: origin-only is ruled out, because other repos on `bailejl.github.io` would count.                                                                                                  |
| I6. Silent failure                                                                | `inferable`                  | inference   | Ad blockers routinely block GoatCounter and the user can do nothing. Check passed: a visible notice is ruled out by the card ("never shown in the UI").                                                                                         |
| I7. Opt-out not in the save file                                                  | `inferable`                  | inference   | Check passed: a save-file field is ruled out by the card (`localStorage`, not exported, not in `llms.txt`).                                                                                                                                     |
| I8. No new dependency                                                             | `inferable`                  | inference   | `fetch` needs none. Check passed: no plausible alternative.                                                                                                                                                                                     |
| I9. A rewritten hash counts once                                                  | `inferable`                  | inference   | `replaceState` fires no `hashchange`. Check passed: counting both hashes is ruled out by "each hashchange", since only one fired.                                                                                                               |
| I10. No counter cookie                                                            | `inferable`                  | inference   | Our sender sets none. Check passed: no plausible alternative.                                                                                                                                                                                   |
| I11. No count on opt-out                                                          | `inferable`                  | inference   | Check passed: a final "opted out" count is ruled out by the meaning of opt-out.                                                                                                                                                                 |
| I12. Accessible control                                                           | `inferable`                  | inference   | Card: "keyboard operable and announced". Check passed: no plausible alternative.                                                                                                                                                                |
| I13. A held hash change counts nothing                                            | `inferable`                  | inference   | `useLeaveGuard` keeps the current route, so no new page was viewed. Check passed: counting the held attempt is ruled out by "page view".                                                                                                        |
| I14. The Help menu links the Privacy page                                         | `inferable`                  | inference   | Issue: the Help menu says what is counted. Check passed: an index-only listing is ruled out by that text.                                                                                                                                       |
| I15. Whichever of N14 and D3 merges second wires D3's names                       | `inferable`                  | inference   | D3 took its hand-off branch, so it ships no usage code. Check passed: "N14 waits for D3" is ruled out by the row order (N14 is row 11, D3 row 12); N17 and E2 used the same second-to-merge rule.                                               |
| I16. E2e forces the production check on and routes the endpoint                   | `inferable`                  | inference   | AC14 keeps real requests off in e2e, and AC9 needs captured payloads. Check passed: hitting the real endpoint is ruled out by AC14.                                                                                                             |
| I17. No screen size, referrer, or query in the payload                            | `inferable`                  | inference   | The goal is which features are used; the card's privacy stance sends nothing it does not need. Check passed: sending GoatCounter's optional screen size is ruled out by the issue's "without collecting their data".                            |
| I18. The note names what any web request carries                                  | `inferable`                  | inference   | GoatCounter receives the IP address and browser type with every request, whatever we send. Check passed: saying "nothing about you is sent" is ruled out, because it would be false.                                                            |
| Glossary: Page view, Event, Route template, Opt-out, Production deploy unverified | `inferable`                  | inference   | Each follows from the issue, the card, or pages-deploy AC1, and the AC text uses them one way. Check passed: no second reading appears in the sources.                                                                                          |
| Completeness: entities enumerated                                                 | `inferable`                  | inference   | Page view, event, opt-out preference, `USAGE_SEND_FAILED` record, Privacy page.                                                                                                                                                                 |
| Completeness: page views and events, CRUD                                         | `inferable`                  | inference   | Create only (AC1–AC8). Read is GoatCounter's dashboard, outside the app. Update and delete do not apply: counts are write-only from the app.                                                                                                    |
| Completeness: opt-out preference, CRUD                                            | `inferable`                  | inference   | Read (AC11–AC13), update (AC12). Create is the default; delete is clearing site data, which falls back to the default (on).                                                                                                                     |
| Completeness: `USAGE_SEND_FAILED` record, CRUD                                    | `inferable`                  | inference   | Created by the sender (AC17); read through D1's console and D3's copy; D1 owns the rest.                                                                                                                                                        |
| Completeness: Privacy page, CRUD                                                  | `inferable`                  | inference   | Static content plus the control (AC15–AC16); read only.                                                                                                                                                                                         |
| Completeness: authentication and authorization                                    | `inferable`                  | inference   | No accounts or backend in AIE. The site code is public by design.                                                                                                                                                                               |
| Completeness: audit and logging                                                   | `inferable`                  | inference   | `USAGE_SEND_FAILED` is the only record (AC17). A successful count writes none.                                                                                                                                                                  |
| Completeness: error handling                                                      | `inferable`                  | inference   | AC17.                                                                                                                                                                                                                                           |
| Completeness: retention                                                           | `inferable`                  | inference   | GoatCounter holds only counts of fixed paths and names; its retention is its own policy, linked from the Privacy page (AC15).                                                                                                                   |

## Consistency Gate

- [x] Intent is unambiguous
- [x] Every behavior/goal maps to an acceptance criterion: page views (AC1–AC5), events (AC6–AC8), privacy (AC9–AC10), opt-out (AC11–AC14), Privacy page (AC15–AC16), failure (AC17)
- [x] Architecture constrains without over-engineering
- [x] Terminology consistent across artifacts
- [x] No contradictions between artifacts
- [x] Every gap/ambiguity finding is logged — inferable with rationale or resolved by human
