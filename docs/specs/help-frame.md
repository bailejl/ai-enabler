<!-- spec-version: 14.2.0 -->

# Spec: N17 Help frame

Source: issue #41 (the source of truth for the item), row 10 of `plans/mvp-order.md`, the row 10 card in `plans/mvp-cards.md` (its defaults are accepted by the user), the N17 entry, "Skills: catalog and how users get them" and "Keeping things current" in `docs/product/ai-enabler-plan.md`, `docs/specs/ui-shell.md` AC4–AC6, and E1's spec `docs/specs/homepage.md` (approved, not merged). The D3 and N14 cards (rows 11 and 12) build on this frame. The worked-example sample is row 25 and is out of scope.

Citations: **I** = issue #41, **C** = row 10 card, **P** = product plan, **S** = existing spec, **Q** = stakeholder decision, **inference** = Ambiguity Log.

**Status:** gate passed 2026-11-22. The user declined a prototype and accepted all four open decisions as recommended.

## Intent Description

Today help is a left menu with three collapsed sections: a five-line "How to use" list, the glossary, and a "Help content is coming soon." placeholder. Most users do not know VSM conventions, and AI Enabler's value depends on using them correctly.

This change adds a help section inside the app at `#/help` and `#/help/<page>`. It has one page for each shipped feature, a VSM primer, the glossary (moved out of the menu), and the steps to install the `aie` plugin with its skills. Features that an AI skill can work with show a "Works with: aie-…" chip that links to that feature's help page. Help ships in the app bundle, so it works offline and always matches the app version, which a footer shows with a link to what changed.

The frame is what later items build on: every item from row 11 on adds or updates its help page, N14 adds a Privacy page with a control on it, and D3 adds generated problem pages under `#/help/problems/<code>`.

## Architecture Specification

**Scope**

- In: the help routes; the help index and one page per shipped item (N13, E13 PR1–PR3, D1, E1; R4 and D2 if merged by build time); the VSM primer; the glossary page; the plugin install steps; "Works with" chips; the app version footer and a "What's new" page; the left menu reduced to links; `llms.txt` links to the primer and glossary.
- Out: the worked-example sample (row 25); screenshots (C: added later from Playwright captures); the Privacy page and route templates (N14); problem pages and "Report a problem" (D3); E2's project-type page (whichever of E2 and N17 merges second adds it, C); claude.ai skill zip files (not built yet, so not documented).

**Components** (named for responsibility; `/plan` chooses files)

1. **Help routes** in `src/shell/routes.js`. `#/help` resolves to the help index; `#/help/<page>` resolves to a page when `<page>` is a registered slug. Any other `#/help/...` hash, including `#/help/problems/<code>` before D3, rewrites to `#/help` through the existing `rewriteTarget`, so it adds no history entry. `toHash` builds help hashes. A trailing slash is accepted, as for project links.
2. **Help registry** (pure, `src/shell/help/`). An ordered list of pages, each `{ slug, title, summary, group, skills }` plus its body. Slugs are a fixed set. The registry is the only list of pages; the routes, the index, the menu links and the tests read it. D3 and N14 add entries to it.
3. **Page bodies.** Plain JS/JSX content modules, one per page, under `src/shell/help/`. No Markdown or docs dependency (C). A body is a React component, so N14's Privacy page can hold a control.
4. **Help view.** On a help route the app shows the plain page layout of E1's not-found page (no app header, a link to the homepage), a "Help pages" navigation list (from the registry, current page marked), and the page body with one `h1`. No canvas, metrics bar or project state renders. Narrow screens stack the list above the body.
5. **Glossary page** renders `src/shell/glossary.js` as a description list. `glossary.js` stays the one source of terms.
6. **"What's new" page** renders `CHANGELOG.md` from the repo root, bundled at build time (Vite `?raw` import) and parsed by a small pure function that keeps version headings, section headings and bullet items. No network fetch.
7. **Works-with chips.** A small component that renders "Works with:" and one chip per skill, each a link to a help page. It reads skill names from the registry entry of the feature it labels.
8. **Footer** on every route: "AI Enabler <APP_VERSION>", a "What's new" link to `#/help/whats-new` and a "Help" link to `#/help`. It reads `APP_VERSION` from `src/shell/version.js` (D1).
9. **Left help menu** (`HelpMenu.jsx`) on the project route: the three collapsible sections are replaced by a short list of links into help (see Ambiguity Log).
10. **Header** (project view only, as in E1) gains a "Help" link to `#/help`.

**Pages** (slug, title, what it covers, skills it lists)

| Slug              | Title                     | Covers                                                                                                                                                                                                                                                                   | Item              | Skills                |
| ----------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------- | --------------------- |
| (index)           | Help                      | Every page, grouped, with its one-line summary                                                                                                                                                                                                                           | N17               | —                     |
| `projects`        | Projects                  | The homepage list, sort, new, rename, duplicate, delete, per-card import and export; saved automatically in this browser; two tabs: a tab that falls behind asks to reload before it saves again (was "last change wins" until #54); clearing site data deletes projects | E1                | —                     |
| `map`             | The map                   | Steps as cards; pan, zoom, drag, minimap; the empty-map hint                                                                                                                                                                                                             | ui-shell          | aie-guide, aie-review |
| `connections`     | Connect and delete        | Drag to connect; no loops, self-links or duplicates; Backspace or Delete removes a step or connection                                                                                                                                                                    | ui-shell          | —                     |
| `metrics`         | Metrics                   | Each metrics tile, how it is computed, and what On target, Watch and Needs attention mean                                                                                                                                                                                | ui-shell          | aie-review            |
| `import-export`   | Import and export         | The file format in brief, the confirm question, the "changed outside AI Enabler" and AI-tools notices, and the problems list for a rejected file                                                                                                                         | ui-shell, E13 PR1 | aie-guide             |
| `links`           | Links                     | Hash links (`#/`, `#/projects/<id>`, `#/help/<page>`), that they survive a refresh, and that a project link opens only in the browser that holds it                                                                                                                      | N13, E1           | —                     |
| `ai-tools`        | AI tools and skills       | The `aie` plugin: install steps, what `aie-guide` and `aie-review` do, an example prompt each, the MCP server, `./projects/`, `llms.txt` and `AGENTS.md`; D2's repair guides if merged                                                                                   | E13 PR2–PR3, D2   | aie-guide, aie-review |
| `troubleshooting` | When something goes wrong | The crash screen and Reload; that the app writes coded records to the browser console with no map content; R4's problems panel if merged                                                                                                                                 | D1, R4            | —                     |
| `vsm-primer`      | VSM primer                | Value stream vs process flow, why each step needs wait, queue and %C&A, units (working-time minutes, 8 h day), ranges as a concept                                                                                                                                       | N17               | —                     |
| `glossary`        | Glossary                  | Every term in `glossary.js`                                                                                                                                                                                                                                              | N17               | —                     |
| `whats-new`       | What's new                | `CHANGELOG.md`                                                                                                                                                                                                                                                           | D1                | —                     |

Groups on the index, in order: Get started (`projects`, `map`, `connections`, `metrics`), Files and links (`import-export`, `links`), AI tools (`ai-tools`), Learn VSM (`vsm-primer`, `glossary`), About (`troubleshooting`, `whats-new`).

**Constraints**

- Follow `.claude/CLAUDE.md`: functional ES modules; pure logic (routes, registry, changelog parsing) has colocated Vitest tests; React stays thin.
- No runtime dependency. No network request from any help route.
- No save-file change, no schema bump, no command or MCP tool. No new catalog code (C): an unknown help page is a route rewrite, not a problem.
- Help text follows the repo's documentation style and uses the app's words: "step" in the app, "box" only where the primer explains that VSM books use it (as `llms.txt` does).
- Durations in help use the accepted rule: integer minutes of working time, 8 h day, 5-day week, 4-week month.
- Skill names in chips and pages must name a skill folder in `plugin/skills/`.
- No usage route templates yet: N14 adds `/help` and `/help/:page` when it lands (row 11 rule).

**Dependencies**

- Merged: N13 (routes), E13 PR1–PR3 (`llms.txt`, `AGENTS.md`, plugin and skills), D1 (`APP_VERSION`, `CHANGELOG.md`).
- Not merged, needed before build: E1 (homepage, header home link, the help lines its AC27 and AC35 add to "How to use"). R4 and D2 get their help content only if merged by build time.

## Acceptance Criteria

**Routes**

1. `#/help` shows the help index: an `h1` "Help" and every registry page as a link with its summary, in the groups and order above. The document title is "Help · AI Enabler". Pass: e2e; unit test on the registry order. (C; inference for groups)
2. `#/help/<slug>` shows that page with its title as the only `h1`, and the title "<Page title> · Help · AI Enabler". A direct load and a reload show the same page. Pass: e2e for every registry slug. (C)
3. An unknown help hash (`#/help/nope`, `#/help/problems/X`, `#/help/a/b`) rewrites to `#/help` with no new history entry; `#/help/` and `#/help/map/` rewrite to their canonical form. Pass: unit tests on `resolveHash` and `rewriteTarget`; one e2e. (C "rewrites to `#/help`, like today's route rewrite")
4. When a help page opens, first load included, focus moves to the page `h1` (E1's rule for every page), and the "Help pages" list marks the current page with `aria-current="page"`. Pass: e2e. (S E1 plan focus rule; inference)
5. Help routes make no network requests beyond the app's own bundle: with all other requests blocked, every page renders. Pass: e2e with request interception. (I "works offline"; P)

**Content**

6. Every page in the Pages table exists with the coverage listed. Each page names the actions using the app's on-screen labels. Pass: e2e per page checks its `h1` and at least one key line named in the plan. (I; C)
7. The `projects` page holds E1's three lines (saved automatically in this browser; two tabs, a tab that falls behind asks to reload before it saves again, changed from "last change wins" by #54; clearing site data deletes projects), and E1's "How to use" tests move to this page. Pass: e2e. (S homepage AC27, AC35)
8. The VSM primer explains value stream vs process flow, %C&A, units, and ranges. It says the app takes one value per field today. Pass: e2e reads each of the four headings. (I scope; inference for the "one value today" line)
9. The glossary page lists every entry in `glossary.js`, with each term as a `dt` and its definition as a `dd`. ui-shell AC5's required terms are all present. Pass: e2e; unit test that the page reads `glossary.js`. (C; S ui-shell AC5)
10. The `ai-tools` page gives the install steps `/plugin marketplace add bailejl/ai-enabler` then `/plugin install aie@ai-enabler`, the local server command `claude mcp add aie-mcp -- npm run --silent mcp`, and for each skill its one-line purpose and one example prompt. Each command is in a code element with a "Copy" button that copies the exact text. Pass: e2e reads the text and the clipboard. (P "one-line install and an example prompt"; README; inference for Copy)
11. The `whats-new` page shows each `CHANGELOG.md` version heading and its bullets. Pass: unit tests on the parser (headings, sections, bullets, the Unreleased section, an empty section); e2e reads the 0.1.0 entries. (C footer link; inference for in-app rendering)
12. If R4 or D2 is merged when the build starts, the `troubleshooting` page covers the problems panel (R4) and the `ai-tools` page says an AI tool can look up a repair guide for any problem code (D2). Pass: e2e for each merged item; the plan records which applied. (task scope)

**Works with**

13. Each page that lists skills shows a "Works with" section: each skill's name, one-line purpose, and a link to the install steps on `ai-tools`. Pass: e2e on `map`, `metrics`, `import-export`. (P "Each feature page lists the skills it uses and how to install them")
14. The project view shows "Works with:" chips for `aie-guide` and `aie-review`, each a link to `#/help/map`. Chips are links, not buttons, with an accessible name such as "Works with aie-guide: help". Pass: e2e. (P "Works with" chip; placement per Ambiguity Log)
15. Every skill named in the registry is a folder in `plugin/skills/`, and every folder in `plugin/skills/` is named by at least one page. Pass: unit test that reads the folder. (P DoD; inference)

**Shell**

16. Every route shows a footer with "AI Enabler 0.1.0" (from `APP_VERSION`), a "What's new" link to `#/help/whats-new` and a "Help" link to `#/help`. Pass: e2e on home, project and help routes; unit test that the footer text uses `APP_VERSION`. (C)
17. The project view's header shows a "Help" link to `#/help`. Help pages have no app header; they show a "Go to the homepage" link. Pass: e2e. (Q 2026-12-05)
18. The left menu on the project route is a "Help" navigation with links to Help, The map, VSM primer, Glossary and AI tools and skills. Its collapsible sections are gone. ui-shell AC4–AC6 are marked superseded by this spec, and the e2e tests that read the old sections are replaced. Pass: e2e; `docs/specs/ui-shell.md` diff. (I "glossary moved from the menu"; C "The Help menu links into these pages")
19. `public/llms.txt` links the primer and the glossary by their full URLs (`https://bailejl.github.io/ai-enabler/#/help/vsm-primer`, `…/#/help/glossary`) as pages for people, and states that they need a browser. `mcp/docs.test.js` and `npm run check:plugin` pass. Pass: unit test reads both links. (C; inference for the browser note)
20. All help routes, the footer and the chips pass the axe scan; every link is reachable by keyboard and has a visible focus indicator (ui-shell AC38). At 320 px wide the "Help pages" list stacks above the body with no horizontal scroll. Pass: e2e axe and reflow checks. (S ui-shell AC38–AC40)
21. `CHANGELOG.md` gains an Unreleased entry for the help section. Pass: diff. (P DoD)

## Glossary

| Term            | Definition                                                                                     | Status       | Source               |
| --------------- | ---------------------------------------------------------------------------------------------- | ------------ | -------------------- |
| Help page       | One registered page at `#/help/<slug>`                                                         | `unverified` | Row 10 card          |
| Help registry   | The ordered list of help pages; the single source for routes, index, menu links and tests      | `unverified` | This spec            |
| Help index      | The `#/help` page that lists every help page                                                   | `unverified` | This spec            |
| Works-with chip | A link labelled with a skill name that leads to the help page for the feature it sits on       | `verified`   | Product plan, Skills |
| VSM primer      | The help page that teaches VSM conventions the app relies on                                   | `verified`   | Issue #41            |
| Skill           | A Claude Code skill in the `aie` plugin (`plugin/skills/`): today `aie-guide` and `aie-review` | `verified`   | Product plan, E13    |

## Ambiguity Log

| Decision                              | Classification               | Resolved By | Rationale / Answer                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------- | ---------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Help in the SPA or a docs site        | `requires-stakeholder-input` | human       | Accepted (C, issue default): inside the SPA.                                                                                                                                                                                                                                                                                                     |
| Page format                           | `requires-stakeholder-input` | human       | Accepted (C): plain JS content modules under `src/shell/help/`, no Markdown dependency. Bodies are components so N14 can add a control.                                                                                                                                                                                                          |
| Screenshots                           | `requires-stakeholder-input` | human       | Accepted (C): none in the frame. The DoD's screenshot line applies once captures exist.                                                                                                                                                                                                                                                          |
| Prototype first                       | `requires-stakeholder-input` | human       | Declined by the user 2026-11-22. Recommended: no. The build order does not mark N17 _prototype first_, and the open layout points below have conventional answers a reviewer can judge in words.                                                                                                                                                 |
| What the left menu becomes            | `requires-stakeholder-input` | human       | Accepted 2026-11-22 as recommended: a short "Help" link list on the project route (AC18) plus a header Help link on every route (AC17). Alternative: remove the left menu and rely on the header link, giving the canvas the width back.                                                                                                         |
| Where the in-app chips sit            | `requires-stakeholder-input` | human       | Accepted 2026-11-22 as recommended: one "Works with: aie-guide · aie-review" group in the project view, after Export in the header, linking to `#/help/map` (AC14). Alternative: link each chip to `#/help/ai-tools` instead of the feature page; the plan says feature page, so the recommendation follows it.                                  |
| Version footer and "What's new"       | `requires-stakeholder-input` | human       | Accepted 2026-11-22 as recommended: footer on every route, and "What's new" renders `CHANGELOG.md` in the app (AC11, AC16), so it works offline and matches the version. Alternative: link to `CHANGELOG.md` on GitHub, which shows `main`, not the running version.                                                                             |
| What `llms.txt` links                 | `requires-stakeholder-input` | human       | Accepted 2026-11-22 as recommended: link the hash URLs as pages for people, with a note that they need a browser (AC19); `llms.txt` keeps its own field definitions. An AI that fetches a hash URL gets only the app shell. Alternative: copy the glossary text into `llms.txt`, which makes two sources.                                        |
| Help is a full page, not a side panel | `inferable`                  | inference   | The card fixes routes `#/help` and `#/help/<page>`. Check passed: a side panel beside the map is ruled out by routing help to its own URL. Back returns to the map with its last saved change. After a failed save, E1's leave guard asks "Leave without saving?" first; Leave discards the unsaved change, as E1 designed (decided 2026-12-05). |
| Page list and slugs                   | `inferable`                  | inference   | From the card's list (canvas basics, connect and delete, metrics, import/export, homepage, AI tools), plus `links` for N13 and `troubleshooting` and `whats-new` for D1, so every shipped item has a page. Check passed: "one page per issue number" is ruled out by the issue's "one page per feature".                                         |
| Skills per page                       | `inferable`                  | inference   | `aie-guide` builds and edits maps and its saves are imported; `aie-review` runs the gates the metrics reflect. Check passed: no other skill exists in `plugin/skills/`.                                                                                                                                                                          |
| One install location                  | `inferable`                  | inference   | Install steps live once on `ai-tools`; feature pages link to it, so the commands are written once. Check passed: repeating them on every page is ruled out by the single-source rule for docs.                                                                                                                                                   |
| Ranges in the primer                  | `inferable`                  | inference   | The issue lists ranges in the primer scope. Check passed: omitting them until N16 is ruled out by the issue; a one-line "one value today" note keeps it honest.                                                                                                                                                                                  |
| Copy buttons for commands             | `inferable`                  | inference   | A copied install command is the plan's "one-line install". Clipboard failure leaves the selectable text, so no catalog code. Check passed: N14's `skill-install-clicked` event will hook here later.                                                                                                                                             |
| No claude.ai zip steps                | `inferable`                  | inference   | The plan names zips, but none are built. Documenting them would be wrong today.                                                                                                                                                                                                                                                                  |
| Unknown page is not a problem         | `inferable`                  | inference   | Card: catalog none; the rewrite matches today's project-route rewrite.                                                                                                                                                                                                                                                                           |
| Header on help routes                 | `requires-stakeholder-input` | human       | Decided 2026-12-05 after E1 merged: E1's homepage and not-found pages have no app header, so help pages use that plain layout, the footer carries a Help link on every page, and the header Help link is in the project view only. Each page owns its announcer and title, and focuses its `h1` on open, as E1 does.                             |
| CRUD: help page, glossary entry, chip | `inferable`                  | inference   | Read-only content in the bundle; created and changed only by code changes. Nothing is deleted at run time.                                                                                                                                                                                                                                       |
| Auth, authorization                   | `inferable`                  | inference   | Static site, no accounts.                                                                                                                                                                                                                                                                                                                        |
| Audit and logging                     | `inferable`                  | inference   | No new diagnostics; D1 gates still pass on every help route.                                                                                                                                                                                                                                                                                     |
| Error handling                        | `inferable`                  | inference   | No runtime dependency can fail: content is bundled. A missing `CHANGELOG.md` fails the build; D1's test already requires it.                                                                                                                                                                                                                     |
| Route templates                       | `inferable`                  | inference   | Row 11 rule applies after N14; N14's card already lists `/help` and `/help/:page`.                                                                                                                                                                                                                                                               |

## Consistency Gate

- [x] Intent is unambiguous
- [x] Every behavior/goal maps to an acceptance criterion: routes (AC1–5), pages (AC6–12), works-with (AC13–15), shell (AC16–20), DoD (AC21)
- [x] Architecture constrains without over-engineering
- [x] Terminology consistent across artifacts
- [x] No contradictions between artifacts
- [x] Every gap/ambiguity finding is logged — inferable with rationale or resolved by human
