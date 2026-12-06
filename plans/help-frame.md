# Plan: N17 Help frame

**Created**: 2026-11-22
**Branch**: feat/help-frame
**Status**: in-progress
**Examination**: not-applicable
**Examination reason**: standing rule for the MVP series. Code review and CI gate the PR.
**Gherkin persistence**: plan-file-only
**Spec**: `docs/specs/help-frame.md` (AC1–AC21), gate passed 2026-11-22. Row 10 of `plans/mvp-order.md`, issue #41. Plan AC22–AC24 come from plan review.

## Goal

Add a help section inside the app at `#/help` and `#/help/<page>`: one page per shipped feature, a VSM primer, the glossary (moved out of the left menu), the `aie` plugin install steps, and "Works with" chips that link features to their help page. A footer on every app route shows the app version and links an in-app "What's new" page built from `CHANGELOG.md`. Help is bundled, so it works offline and matches the running version. The frame is what N14 (Privacy page with an opt-out control) and D3 (generated `#/help/problems/<code>` pages) add to.

**Build waits for E1.** Step 1.1 is a hard stop: if E1 is not on `origin/main`, the build does not start. The plan names E1's files as its approved plan describes them (`HomePage.jsx`, `ProjectMissing.jsx`, `StoreNotice.jsx`, the route switch in `App.jsx`, the header brand link, the three "How to use" lines); Step 1.1 re-reads them and records any difference in Risks.

**Approach stances** (`decision-defaults.md`): scope — only the spec's pages; no Privacy page, problem pages, screenshots or sample project. Replace-vs-merge — the left menu's three sections are replaced by links; ui-shell AC4–AC6 are marked superseded, not deleted; the menu's "How to use" lines move to the help pages listed in Step 6.1. Format fidelity — `CHANGELOG.md` is shown from its own text, never copied. Integration — one PR to `main` through `/pr`; no direct merge. Slices 1–3 are a coherent cut if the PR must split.

**Design rules**

- `src/shell/help/pages.js` is pure and imports nothing from `routes.js`; `routes.js` imports `resolveHelpPath(segments)` from it. The `problems` prefix is reserved in `pages.js` (resolves to null until D3 extends the resolver). Registry slugs are stable public URLs.
- Page bodies live in `src/shell/help/bodies.jsx` as a slug → component map. A body may use hooks, so N14's Privacy page can hold state.
- Follow E1's page pattern (decided 2026-12-05): each page owns its announcer and sets its tab title, and focuses its `h1` when it opens, first load included. Help pages use E1's plain `page` layout (no app header) with a "Go to the homepage" link. The header, with its Help link and chips, is in the project view only.
- Every in-app help link is built with `toHash`, never a literal string. Every link that can leave a project (header Help, footer What's new, left menu, chips) calls E1's `useLeaveGuard`. The header chips read `helpPage('map').skills`.

## Acceptance Criteria

- [ ] AC1 `#/help` shows an `h1` "Help" and every registry page as a link followed by its registry summary, under the groups Get started, Files and links, AI tools, Learn VSM, About, in the spec's order. Title "Help · AI Enabler".
- [ ] AC2 For every registry slug, `#/help/<slug>` loaded directly shows that page with its title as the only `h1` and the title "<Page title> · Help · AI Enabler", and a reload shows the same.
- [ ] AC3 `#/help/nope`, `#/help/problems/X`, `#/help/a/b`, `#/help/Glossary` (slugs are lower case), `#/help/glossary//` and `#/help/%E0` rewrite to `#/help` with no new history entry; `#/help/` rewrites to `#/help` and `#/help/map/` to `#/help/map`.
- [ ] AC4 Every help page focuses its `h1` when it opens: on first load and on every hash change that lands on it (from the index, the left menu, the footer, a chip, Back or Forward). The "Help pages" list marks the current page with `aria-current="page"`.
- [ ] AC5 With every request outside the app's own origin aborted, every registry page renders and no help route requests anything outside the origin.
- [ ] AC6 Every page in the spec's Pages table exists and shows the key phrases in Slice 3's and Slice 4's Examples tables; actions are named with the app's on-screen labels.
- [ ] AC7 The `projects` page holds E1's three lines ("Projects save automatically in this browser after every change.", "With one project open in two tabs, the last change wins.", "Clearing this site's data deletes its projects. Export to keep a copy."), and E1's help-line test reads them there.
- [ ] AC8 The VSM primer has the headings "Value stream or process flow", "Percent complete and accurate", "Units" and "Ranges"; Units says durations are whole minutes of working time with "8 hours", "5 days" and "4 weeks"; Ranges shows "The app takes one value per field today."
- [ ] AC9 The glossary page lists every `glossary.js` entry as `dt` and `dd`, ui-shell AC5's terms included.
- [ ] AC10 The `ai-tools` page shows `/plugin marketplace add bailejl/ai-enabler`, `/plugin install aie@ai-enabler` and `claude mcp add aie-mcp -- npm run --silent mcp`, each in a `code` element with its own Copy button ("Copy marketplace command", "Copy plugin install command", "Copy local server command"). Copy writes the exact text, shows "Copied" beside the button and announces it. A refused or missing clipboard shows and announces "Copy failed. Select the command and copy it." and selects the command text. The command strings match `.claude-plugin/marketplace.json`, `plugin/.claude-plugin/plugin.json`, `plugin/.mcp.json` and the `mcp` script in `package.json`. Each skill shows a purpose and an example prompt from `skills.js`.
- [ ] AC11 The `whats-new` page shows every `CHANGELOG.md` version heading in file order (Unreleased first) with its section headings and bullets; a version with no items shows "No changes yet." (the parser keeps an empty `###` heading with `items: []`; the page shows a version's sections only when it has items)
- [ ] AC12 Step 1.1's record decides: when R4 is on `main`, `troubleshooting` covers the problems panel, otherwise it does not mention one; when D2 is on `main`, `ai-tools` says an AI tool can look up the repair guide for any problem code, otherwise it does not. A later merge of R4 or D2 before the PR means rebase and re-run Step 1.1.
- [ ] AC13 `map` (aie-guide, aie-review), `metrics` (aie-review) and `import-export` (aie-guide) each show a "Works with" section with each skill's name, purpose and a link to `#/help/ai-tools`; pages without skills show no such section.
- [ ] AC14 The project view header shows a group labelled "Works with" with two links, `aie-guide` and `aie-review`, named "Works with aie-guide: help" and "Works with aie-review: help", each to `#/help/map`. Home and help routes show no chips.
- [ ] AC15 Every skill named in the registry is a folder in `plugin/skills/` holding a `SKILL.md`, every such folder is named by at least one page, and no rendered help page names an `aie-…` skill that is not a folder (`aie-mcp`, the server name, is allowed).
- [ ] AC16 Home, project, project-not-found, cannot-open and help routes show a `footer` landmark with "AI Enabler <package.json version>", a "What's new" link to `#/help/whats-new` and a "Help" link to `#/help`. The crash screen has no footer: it replaces the app tree and offers Reload.
- [ ] AC17 The project view's header shows a "Help" link to `#/help`. Help pages have no app header and show a "Go to the homepage" link.
- [ ] AC18 The project route's left "Help" navigation holds the links Help (`#/help`), The map (`#/help/map`), VSM primer (`#/help/vsm-primer`), Glossary (`#/help/glossary`) and AI tools and skills (`#/help/ai-tools`), with no collapsible sections; ui-shell AC4–AC6 are marked superseded.
- [ ] AC19 `public/llms.txt` links `https://bailejl.github.io/ai-enabler/#/help/vsm-primer` and `…/#/help/glossary` as pages for people that need a browser; `mcp/docs.test.js` and `npm run check:plugin` pass.
- [ ] AC20 Every help route, the footer and the chips pass axe from Slice 1 on; tabbing through the help index, a help page with a Copy button, the footer and the project header reaches every link and button in page order, each with a visible focus outline; at 320 px, `ai-tools`, `whats-new` and the project header have no horizontal scroll, the "Help pages" list sits above the body, and a "Skip to page" link moves focus to the body.
- [ ] AC21 `CHANGELOG.md` Unreleased has an Added item mentioning the help section, and What's new shows it.
- [ ] AC22 Following a help link from a project and going Back shows the project with its latest saved change. After a failed save, the Help link asks "Leave without saving?": Stay keeps the change on the map; Leave opens help and discards the unsaved change, as E1 designed (decided 2026-12-05).
- [ ] AC23 Every registry slug has a body and every body key is a registry slug.
- [ ] AC24 The registry's group order and slug order equal the spec's list.

## Slices

All slices run in order: each one adds to the help registry, so they share `src/shell/help/pages.js` and `src/shell/help/bodies.jsx`. The registry loops in `e2e/help.spec.js` (direct load, title, reload, offline, axe) cover each page as soon as a slice registers it.

### Slice 1: Help routes, view and glossary

**Depends-on:** none
**Files:** `plans/help-frame.md`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `src/shell/help/bodies.test.js`, `src/shell/help/GlossaryPage.jsx`, `src/shell/help/GlossaryPage.test.jsx`, `src/shell/help/HelpView.jsx`, `src/shell/routes.js`, `src/shell/routes.test.js`, `src/shell/Header.jsx`, `src/App.jsx`, `src/index.css`, `e2e/help.spec.js`, `e2e/help.js`

**Behavior:**

```gherkin
Feature: Help routes

  Scenario: The help index lists every page by group with its summary
    # Still passes if: a group heading is styled differently
    When the user opens the help link
    Then the page heading is "Help" and the tab title is "Help · AI Enabler"
    And every help page is listed under its group, in order, each link followed by its summary

  Scenario Outline: Each help page loads directly and survives a reload
    # Still passes if: the Help pages list is in a different order
    # Runs for every registry slug; the row below is the first.
    When the user opens "<hash>" and reloads
    Then the only page heading is "<title>" and the tab title is "<title> · Help · AI Enabler"
    And the Help pages list marks "<title>" as the current page

    Examples:
      | hash            | title    |
      | #/help/glossary | Glossary |

  Scenario Outline: Unknown help links go to the help index without a new history entry
    # Still passes if: the help index takes longer to render
    Given the user is on the homepage
    When the user follows a link to "<hash>"
    Then the address shows "#/help" and the help index shows
    And going back returns to the homepage

    Examples:
      | hash                |
      | #/help/nope         |
      | #/help/problems/X   |
      | #/help/a/b          |
      | #/help/Glossary     |
      | #/help/glossary//   |
      | #/help/%E0          |

  Scenario: A trailing slash is dropped
    # Still passes if: the rewrite happens after a short delay
    When the user opens "#/help/" and then "#/help/glossary/"
    Then the address shows "#/help" and then "#/help/glossary"

  Scenario: Moving into and within help moves focus to the heading
    # Still passes if: the heading has no visible focus style
    When the user loads "#/help/glossary" directly
    Then focus is on the "Glossary" heading
    Given a project is open
    When the user follows the header Help link
    Then focus is on the "Help" heading
    When the user follows the Glossary link and then goes back
    Then focus is on the "Glossary" heading and then on the "Help" heading

  Scenario: The project header links to help
    # Still passes if: the Help link sits before the brand
    Given a project is open
    Then the header has a "Help" link to "#/help"

  Scenario: Help pages have a way home and no project header
    # Still passes if: the homepage link is worded differently
    Given a project is open
    When the user follows the header Help link
    Then the help index shows a "Go to the homepage" link and no project name, Import or Export

  Scenario: Opening help from a project loses no change
    # Still passes if: help opens with a different page heading
    Given a project is open and the user has just deleted a step
    When the user follows the header Help link and then goes back
    Then the project shows without that step

  Scenario: Opening help after a failed save asks first, and Stay keeps the change
    # Still passes if: the question's body text is reworded
    Given a project is open, the browser refuses the next save, and the user deletes a step
    When the user follows the header Help link
    Then "Leave without saving?" is asked
    When the user chooses Stay
    Then the project still shows without that step and help is not open

  Scenario: Leave after a failed save opens help and discards the change
    # Still passes if: the help index takes longer to render
    Given a project is open, the browser refuses the next save, and the user deletes a step
    When the user follows the header Help link and chooses Leave
    Then the help index shows
    When the user goes back
    Then the project shows its last saved map, with that step

  Scenario: Help works offline
    # Still passes if: a help page is rendered by a different component
    Given every request outside the app's origin is refused
    When the user opens the help index and every help page
    Then each page renders its heading and nothing outside the origin was requested

  Scenario: The glossary lists every term
    # Still passes if: the terms are in a different order
    When the user opens the Glossary help page
    Then every glossary term is listed with its definition, including PT, LT, %C&A, Queue and Flow efficiency

  Scenario: Help pages have no accessibility violations
    # Still passes if: a page's text colour changes within the contrast limit
    When the user opens the help index and every help page
    Then none has an accessibility violation
```

**Steps:**

#### Step 1.1: Start from E1 (hard stop)

**Complexity**: trivial
**IMPLEMENT**: If E1 is not on `origin/main`, stop and report; do not start Step 1.2. Otherwise rebase `feat/help-frame` onto `origin/main`. Record in Risks: whether R4 and D2 are merged (this snapshot decides AC12, and sets `HAS_PROBLEMS_PANEL` and `HAS_REPAIR_GUIDES` in `e2e/help.js`, so tests never read git state); E1's actual file names and labels; and how E1 keeps a failed-save project in memory across in-app routes. E1 owns the unsaved-change fix (user decision 2026-11-22): it adds a `useLeaveGuard` hook that every in-app link calls (E1 spec AC32). Confirm the hook exists and how it is called; every N17 link that leaves a project (header Help, footer What's new, left menu links, Works-with chips) must call it. If the hook is missing, stop and report.
**TEST**: `npm test` and `npm run test:e2e` green on the rebased branch before any change.
**REFACTOR**: none beyond recording the findings.
**Files**: `plans/help-frame.md`
**Commit**: `docs: record what merged before the help frame`

#### Step 1.2: Help registry and help routes

**Complexity**: standard
**IMPLEMENT**: `pages.js` exports `HELP_GROUPS`, `HELP_PAGES` (frozen `{ slug, title, summary, group, skills }`, starting with `glossary`), `helpPage(slug)`, `helpTitle(page)` and `resolveHelpPath(segments)` → `{ page }`, `{ index: true }` or null (`problems` reserved, slugs case-sensitive). `routes.js` gains `ROUTE.HELP`: `#/help` and `#/help/<slug>` through `resolveHelpPath`; anything else under `#/help` resolves to `#/help`; `toHash` builds both.
**TEST**: `routes.test.js` table: index, known slug, trailing slash, double slash, unknown, uppercase, `problems/X`, nested, `%E0`, each with its `rewriteTarget`. `pages.test.js`: unique lowercase slugs, groups valid, non-empty titles and summaries, group and slug order equal the spec's list, and `pages.js` imports nothing from `routes.js`.
**REFACTOR**: One prefix constant per route; table-driven tests.
**Files**: `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/routes.js`, `src/shell/routes.test.js`
**Covers**: AC3, AC24
**Commit**: `feat: add help routes and the help page registry`

#### Step 1.3: Help view, index and glossary page

**Complexity**: complex
**IMPLEMENT**: `HelpView.jsx` follows E1's `page` layout: it sets its own title, has its own announcer, focuses its `h1` on open (first load included), and shows a "Go to the homepage" link, a "Skip to page" link, a "Help pages" navigation (current page `aria-current="page"`), then the index or the body from `bodies.jsx`, with one `h1`. `GlossaryPage.jsx` renders `glossary.js` as a `dl`. `App.jsx` renders `HelpView` for `ROUTE.HELP`. `e2e/help.js` adds `openHelp`, `helpPagesNav` and `forEachHelpPage` (loops the registry).
**TEST**: `bodies.test.js` (slugs ⇔ body keys); `GlossaryPage.test.jsx` (each term a `dt`, each definition a `dd`); `e2e/help.spec.js`: index with summaries, per-slug load/title/reload loop, unknown-link outline with history length, trailing slash, focus on entry and Back, offline loop (`page.route` aborts and records other origins), axe loop, failed-save round trip.
**REFACTOR**: Extract a shared focus-and-title helper only if HelpView repeats E1's code verbatim.
**Files**: `src/shell/help/HelpView.jsx`, `src/shell/help/bodies.jsx`, `src/shell/help/bodies.test.js`, `src/shell/help/GlossaryPage.jsx`, `src/shell/help/GlossaryPage.test.jsx`, `src/shell/Header.jsx`, `src/App.jsx`, `src/index.css`, `e2e/help.spec.js`, `e2e/help.js`
**Covers**: AC1, AC2, AC4, AC5, AC9, AC20, AC22, AC23
**Commit**: `feat: show help pages with the glossary`

#### Step 1.4: Header Help link

**Complexity**: standard
**IMPLEMENT**: `Header.jsx` (project view) shows a "Help" link (`toHash`) that calls the leave guard's `guardLink`.
**TEST**: e2e project-header Help link and the help-page homepage link.
**REFACTOR**: Share the guarded-link props with the brand link.
**Files**: `src/shell/Header.jsx`, `src/App.jsx`, `e2e/help.spec.js`
**Covers**: AC17
**Commit**: `feat: link help from the header`

### Slice 2: Footer and What's new

**Depends-on:** 1
**Files:** `src/shell/help/changelog.js`, `src/shell/help/changelog.test.js`, `src/shell/help/WhatsNewPage.jsx`, `src/shell/help/WhatsNewPage.test.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `src/shell/Footer.jsx`, `src/shell/Footer.test.jsx`, `src/App.jsx`, `src/index.css`, `e2e/help.spec.js`

**Behavior:**

```gherkin
Feature: Version footer and What's new

  Scenario Outline: Every app route shows the version
    # Still passes if: the footer text is centred instead of left-aligned
    When the user opens <route>
    Then a footer shows "AI Enabler" with the app's version, a "What's new" link and a "Help" link

    Examples:
      | route                  |
      | the homepage           |
      | a project              |
      | a missing project      |
      | a project that can't be opened |
      | the help index         |

  Scenario: The crash screen shows no footer
    # Still passes if: the crash screen text is reworded
    Given the dev crash event forces a render crash (the trigger `e2e/crash.spec.js` uses)
    Then no version footer is shown and Reload is offered

  Scenario: What's new shows the changelog
    # Still passes if: bullets inside a section are shown in a different font
    When the user follows "What's new"
    Then the page heading is "What's new"
    And the Unreleased heading is shown first, then the 0.1.0 heading
    And 0.1.0 lists "GitHub Pages deploy of the app.", "AI contract with the MCP server" and "Coded console diagnostics"

  Scenario: Reading a changelog keeps every version and section (parser)
    # Still passes if: a version heading with no date keeps an empty date
    Given changelog text whose Unreleased section has no entries and whose 0.1.0 section has a two-line item
    When it is read
    Then Unreleased has no sections and 0.1.0 has its Added section with the two lines joined into one item

  Scenario: An empty section reads as no changes (component)
    # Still passes if: the message is shown in italics
    Given changelog text whose Unreleased section has no entries
    When the What's new page renders it
    Then Unreleased shows "No changes yet."
```

**Steps:**

#### Step 2.1: Changelog parser

**Complexity**: standard
**IMPLEMENT**: `changelog.js` exports `parseChangelog(text)` → `[{ version, date, sections: [{ heading, items }] }]`, reading `## [x] - date`, `### Heading` and `- item` lines; indented continuation lines join the item; other lines are ignored. Items keep inline backtick spans as `{ code }` parts.
**TEST**: Unit: the real `CHANGELOG.md` via `?raw`; empty text → `[]`; text with no version → `[]`; Unreleased empty and non-empty; an empty section; a two-line item; a nested bullet joins its parent; an item with a link and with bold keeps its text; a heading with no date; a backtick span.
**REFACTOR**: One line classifier.
**Files**: `src/shell/help/changelog.js`, `src/shell/help/changelog.test.js`
**Covers**: AC11
**Commit**: `feat: parse the changelog for the help section`

#### Step 2.2: What's new page and footer

**Complexity**: standard
**IMPLEMENT**: Register `whats-new`; `WhatsNewPage.jsx` takes changelog text as a prop and renders the parsed versions, with "No changes yet." for an empty version; `bodies.jsx` wires in `../../CHANGELOG.md?raw`. `Footer.jsx` is a `footer` element, one line, the last row of the shell below the metrics bar on the project route: `AI Enabler {APP_VERSION}`, a "What's new" link and a "Help" link, both through the leave guard on the project route. `App.jsx` renders it on every route; the crash screen is outside the app tree.
**TEST**: `WhatsNewPage.test.jsx` with a fixture whose Unreleased is empty; `Footer.test.jsx` (text from `APP_VERSION`, link target); e2e outline reading the version from `package.json`; crash-screen scenario; What's new order and 0.1.0 entries.
**REFACTOR**: Version text built in one place.
**Files**: `src/shell/help/WhatsNewPage.jsx`, `src/shell/help/WhatsNewPage.test.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `src/shell/Footer.jsx`, `src/shell/Footer.test.jsx`, `src/App.jsx`, `src/index.css`, `e2e/help.spec.js`
**Covers**: AC11, AC16
**Commit**: `feat: show the app version and What's new`

### Slice 3: Feature pages

**Depends-on:** 2
**Files:** `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `src/shell/help/HelpLink.jsx`, `src/shell/help/ProjectsPage.jsx`, `src/shell/help/MapPage.jsx`, `src/shell/help/ConnectionsPage.jsx`, `src/shell/help/MetricsPage.jsx`, `src/shell/help/MetricsPage.test.jsx`, `src/shell/help/ImportExportPage.jsx`, `src/shell/help/LinksPage.jsx`, `src/shell/help/TroubleshootingPage.jsx`, `e2e/help-pages.spec.js`, `e2e/shell.spec.js`

**Behavior:**

```gherkin
Feature: A help page for every shipped feature

  Scenario Outline: Each feature page covers its feature
    # Still passes if: the page has extra paragraphs beyond the phrases checked
    When the user opens the "<title>" help page
    Then it shows "<phrase 1>" and "<phrase 2>"

    Examples:
      | title                     | phrase 1                                        | phrase 2                                   |
      | Projects                  | saved automatically in this browser             | the last change wins                       |
      | Projects                  | Clearing this site's data deletes its projects  | Replace from file                          |
      | Projects                  | New project                                     | Import project                             |
      | Projects                  | Rename                                          | Duplicate                                  |
      | Projects                  | Delete                                          | Export                                     |
      | The map                   | Drag a step                                     | minimap                                    |
      | Connect and delete        | Connections can't form a loop                   | Backspace or Delete                        |
      | Metrics                   | Flow efficiency                                 | Total PT ÷ total LT                        |
      | Import and export         | asks before replacing a map                     | changed outside AI Enabler                 |
      | Links                     | survive a refresh                               | opens only in the browser that holds it    |
      | When something goes wrong | Something went wrong                            | no map or project content                  |
      | Projects                  | Project type                                    | can't change later                         |
      | Projects                  | Duplicate as office                             | Duplicate as software                      |

  Scenario: The Metrics page names every tile and gives each rating its meaning
    # Still passes if: the ratings' colours are not described
    When the user opens the Metrics help page
    Then it names every metrics tile the app shows
    And On target, Watch and Needs attention each show their glossary definition

  Scenario: Troubleshooting covers the problems panel
    # Still passes if: the crash screen paragraph is reworded
    Given R4 is merged (HAS_PROBLEMS_PANEL)
    When the user opens When something goes wrong
    Then it shows "Problems are listed with what to do about each"
```

The phrases are literal targets for the page copy; Step 3.x may change a phrase only by updating this table at the same time.

**Steps:**

#### Step 3.1: Projects page with E1's lines

**Complexity**: standard
**IMPLEMENT**: Register `projects` and write `ProjectsPage.jsx` (list, sort, New project, Rename, Duplicate, Delete, Replace from file, Export, Import project; E1's three lines). Labels come from E1's exported constants where it has them. Move E1's "Help says how saving works" e2e to this page.
**TEST**: Outline rows for Projects; the moved E1 test.
**REFACTOR**: A `pagePhrases(slug, phrases)` e2e helper.
**Files**: `src/shell/help/ProjectsPage.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `e2e/help-pages.spec.js`, `e2e/shell.spec.js`
**Covers**: AC6, AC7
**Commit**: `feat: add the Projects help page`

#### Step 3.2: Map, Connect and delete, and Metrics pages

**Complexity**: standard
**IMPLEMENT**: Register `map`, `connections`, `metrics`. Metrics lists tiles from `toMetricTiles` labels and the ratings from `glossary.js` entries.
**TEST**: Outline rows; `MetricsPage.test.jsx`: every tile label and each rating's definition renders.
**REFACTOR**: Read labels from the source modules.
**Files**: `src/shell/help/MapPage.jsx`, `src/shell/help/ConnectionsPage.jsx`, `src/shell/help/MetricsPage.jsx`, `src/shell/help/MetricsPage.test.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `e2e/help-pages.spec.js`
**Covers**: AC6
**Commit**: `feat: add help pages for the map, connections and metrics`

#### Step 3.3: Import and export, Links, and troubleshooting pages

**Complexity**: standard
**IMPLEMENT**: Register `import-export`, `links`, `troubleshooting`. Troubleshooting adds the problems panel only if Step 1.1 recorded R4 as merged.
**TEST**: Outline rows; the R4 scenario as recorded.
**REFACTOR**: Reuse `pagePhrases`.
**Files**: `src/shell/help/ImportExportPage.jsx`, `src/shell/help/LinksPage.jsx`, `src/shell/help/TroubleshootingPage.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `e2e/help-pages.spec.js`
**Covers**: AC6, AC12
**Commit**: `feat: add help pages for files, links and troubleshooting`

#### Step 3.4: Project types on the Projects page

**Complexity**: standard
**IMPLEMENT**: Add a "Project types" section to `ProjectsPage.jsx` for E2 (merged first, so its help lands here; decided 2026-12-05): the "Project type" choice in New project (Software preselected, Office), the type cannot change later, the type label on each card and in the project header, "Duplicate as office" / "Duplicate as software" and the copy's name, and an import replace from a file of the other type being refused. Labels from `projectType.js` and E2's exported constants where it has them.
**TEST**: Outline rows for Projects (Project type; Duplicate as).
**REFACTOR**: Read labels from the source modules.
**Files**: `src/shell/help/ProjectsPage.jsx`, `e2e/help-pages.spec.js`
**Covers**: AC6
**Commit**: `feat: explain project types on the Projects help page`

### Slice 4: AI tools page and Works with

**Depends-on:** 3
**Files:** `src/shell/help/AiToolsPage.jsx`, `src/shell/help/CopyCommand.jsx`, `src/shell/help/copyOutcome.js`, `src/shell/help/copyOutcome.test.js`, `src/shell/help/commands.js`, `src/shell/help/commands.test.js`, `src/shell/help/WorksWith.jsx`, `src/shell/help/skills.js`, `src/shell/help/skills.test.js`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `src/shell/help/HelpView.jsx`, `src/shell/Header.jsx`, `src/App.jsx`, `src/index.css`, `e2e/help-pages.spec.js`, `e2e/works-with.spec.js`

**Behavior:**

```gherkin
Feature: AI tools and Works with

  Scenario Outline: Each command copies exactly
    # Still passes if: the Copy button's icon changes
    Given the browser allows clipboard writes
    When the user presses "<button>" on AI tools and skills
    Then the clipboard holds exactly "<command>"
    And "Copied" shows beside the button and is announced

    Examples:
      | button                       | command                                        |
      | Copy marketplace command     | /plugin marketplace add bailejl/ai-enabler     |
      | Copy plugin install command  | /plugin install aie@ai-enabler                 |
      | Copy local server command    | claude mcp add aie-mcp -- npm run --silent mcp |

  Scenario Outline: A failed copy selects the command
    # Still passes if: the failure line is shown in a different colour
    Given the browser <clipboard>
    When the user presses "Copy plugin install command"
    Then "Copy failed. Select the command and copy it." shows beside the button and is announced
    And the command text is selected

    Examples:
      | clipboard               |
      | refuses clipboard writes |
      | has no clipboard API    |

  Scenario: Each skill has a purpose and an example prompt
    # Still passes if: the skills are listed in a different order
    When the user opens AI tools and skills
    Then aie-guide and aie-review each show their purpose and example prompt
    And, with D2 merged (HAS_REPAIR_GUIDES), it shows "get_repair_guide" and "repair guide for any problem code"

  Scenario Outline: Feature pages say which skills work with them
    # Still passes if: each skill's purpose is shown in a smaller font
    When the user opens the "<title>" help page
    Then a "Works with" section lists <skills>, each with its purpose
    When the user follows its install steps link
    Then AI tools and skills shows

    Examples:
      | title             | skills                  |
      | The map           | aie-guide and aie-review |
      | Metrics           | aie-review              |
      | Import and export | aie-guide               |

  Scenario: Pages without skills show no Works with section
    # Still passes if: the map's skills change order
    When the user opens Projects, Connect and delete, Links, Glossary and AI tools and skills
    Then none of them shows a "Works with" section

  Scenario: The project header links each skill to the map help
    # Still passes if: the chips wrap onto a second line
    Given a project is open
    Then the header has a "Works with" group with "Works with aie-guide: help" and "Works with aie-review: help"
    When the user follows "Works with aie-review: help"
    Then The map help page shows with focus on its heading

  Scenario: No chips outside the project view
    # Still passes if: the chips are in a different order on the project view
    When the user opens the homepage and the help index
    Then neither shows a "Works with" group

  Scenario: Pages name only shipped skills
    # Still passes if: a SKILL.md has no description
    Given the skills named by help pages and the skill folders in the plugin
    Then each named skill has a folder with a SKILL.md, and each such folder is named by a page
```

**Steps:**

#### Step 4.1: Skills, commands and the skill-folder check

**Complexity**: standard
**IMPLEMENT**: `skills.js` exports each skill's name, user-facing purpose and example prompt. Registry `skills`: `map` both, `metrics` `aie-review`, `import-export` `aie-guide`. `ai-tools` lists no `skills` (it is the install page itself); its skills come from `skills.js`. `commands.js` exports the three command strings.
**TEST**: `skills.test.js` reads `plugin/skills/` (`node:fs`): folders with `SKILL.md` ⇔ registry skills ⇔ `skills.js`. `commands.test.js`: the marketplace name and owner repo, plugin name and `mcp` script match `.claude-plugin/marketplace.json`, `plugin/.claude-plugin/plugin.json`, `plugin/.mcp.json` (server name `aie-mcp`) and `package.json`.
**REFACTOR**: Freeze the data.
**Files**: `src/shell/help/skills.js`, `src/shell/help/skills.test.js`, `src/shell/help/commands.js`, `src/shell/help/commands.test.js`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`
**Covers**: AC10, AC15
**Commit**: `feat: name the skills and commands help uses`

#### Step 4.2: AI tools page with copy buttons

**Complexity**: standard
**IMPLEMENT**: Register `ai-tools`; `AiToolsPage.jsx` (install, the local server, `./projects/`, `llms.txt`, `AGENTS.md`, each skill's purpose and prompt; D2's repair-guide line only if Step 1.1 recorded D2). `copyOutcome(clipboard, text)` returns `copied` or `failed`, treating a missing API, a throw and a rejection as `failed`. `CopyCommand.jsx` shows the outcome text beside its button for 5 s, announces it, and on failure selects the `code` text. `code` blocks wrap (`overflow-wrap: anywhere`).
**TEST**: `copyOutcome.test.js` (resolve, reject, throw, missing); e2e outlines assert the outcome text while it shows, never waiting out the 5 s; (Chromium, clipboard permission granted; `writeText` rejected and `navigator.clipboard` removed by init scripts); selection checked with `window.getSelection()`.
**REFACTOR**: One announce call for both outcomes.
**Files**: `src/shell/help/AiToolsPage.jsx`, `src/shell/help/CopyCommand.jsx`, `src/shell/help/copyOutcome.js`, `src/shell/help/copyOutcome.test.js`, `src/shell/help/pages.js`, `src/shell/help/bodies.jsx`, `src/index.css`, `e2e/help-pages.spec.js`
**Covers**: AC10, AC12
**Commit**: `feat: add the AI tools help page with install steps`

#### Step 4.3: Works-with sections and header chips

**Complexity**: standard
**IMPLEMENT**: `WorksWith.jsx` has two variants: a page section (name, purpose, link to `ai-tools`) and a header group (`role="group"`, label "Works with", one link per skill to `toHash` of `map`). `HelpView` renders the section for pages with `skills`. The project header renders the group after Export from `helpPage('map').skills`; header and chips wrap at narrow widths.
**TEST**: `e2e/works-with.spec.js`: page outline, no-section pages, header chips' names and target with focus, no chips on home or help; a rendered-text scan for `aie-[a-z-]+` names against the skill folders, with `aie-mcp` (the MCP server name, from `plugin/.mcp.json`) and `aie@ai-enabler` allowed.
**REFACTOR**: One component, two variants.
**Files**: `src/shell/help/WorksWith.jsx`, `src/shell/help/HelpView.jsx`, `src/shell/Header.jsx`, `src/App.jsx`, `src/index.css`, `e2e/works-with.spec.js`
**Covers**: AC13, AC14, AC15
**Commit**: `feat: show which skills work with each feature`

### Slice 5: VSM primer and llms.txt links

**Depends-on:** 4
**Files:** `src/shell/help/PrimerPage.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `public/llms.txt`, `mcp/docs.test.js`, `e2e/help-pages.spec.js`

**Behavior:**

```gherkin
Feature: VSM primer

  Scenario: The primer covers the four topics
    # Still passes if: each section has an extra example
    When the user opens the VSM primer
    Then it has the sections "Value stream or process flow", "Percent complete and accurate", "Units" and "Ranges"
    And Ranges shows "The app takes one value per field today."

  Scenario: The primer states the working-time units
    # Still passes if: the units are shown as a list instead of a sentence
    When the user opens the VSM primer
    Then Units says durations are whole minutes of working time, with "8 hours", "5 days" and "4 weeks"

  Scenario: llms.txt points people to the primer and glossary
    # Still passes if: the links are in a different section of llms.txt
    When an AI reads llms.txt
    Then it finds the primer and glossary links and the note that they need a browser
```

**Steps:**

#### Step 5.1: VSM primer page

**Complexity**: standard
**IMPLEMENT**: Register `vsm-primer`; `PrimerPage.jsx` with the four `h2` sections, why each step needs wait, queue and %C&A, the "step" vs "box" note, and the units line.
**TEST**: e2e for both primer scenarios.
**REFACTOR**: Reuse `pagePhrases`.
**Files**: `src/shell/help/PrimerPage.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `e2e/help-pages.spec.js`
**Covers**: AC6, AC8
**Commit**: `feat: add the VSM primer help page`

#### Step 5.2: Link the primer and glossary from llms.txt

**Complexity**: trivial
**IMPLEMENT**: Add a "Help for people" section to `public/llms.txt` with both links and the browser note.
**TEST**: `mcp/docs.test.js` checks both URLs and the note; `npm run check:plugin` passes.
**REFACTOR**: Build the URLs from the site base the test already uses.
**Files**: `public/llms.txt`, `mcp/docs.test.js`
**Covers**: AC19
**Commit**: `docs: link the VSM primer and glossary from llms.txt`

### Slice 6: Left menu, keyboard, reflow and changelog

**Depends-on:** 5
**Files:** `src/shell/HelpMenu.jsx`, `src/index.css`, `e2e/shell.spec.js`, `e2e/a11y.spec.js`, `e2e/views.js`, `e2e/help.spec.js`, `docs/specs/ui-shell.md`, `CHANGELOG.md`

**Behavior:**

```gherkin
Feature: The left menu links into help

  Scenario Outline: The menu links go to their help pages
    # Still passes if: the links are styled as buttons
    Given a project is open
    When the user follows "<link>" in the Help navigation
    Then the "<heading>" help page shows with focus on its heading

    Examples:
      | link                | heading             |
      | Help                | Help                |
      | The map             | The map             |
      | VSM primer          | VSM primer          |
      | Glossary            | Glossary            |
      | AI tools and skills | AI tools and skills |

  Scenario: The menu has no collapsible sections
    # Still passes if: the menu is wider
    Given a project is open
    Then the Help navigation has exactly those five links and no collapsible sections

  Scenario: Help is usable by keyboard
    # Still passes if: the focus outline colour changes within the contrast limit
    When the user tabs through the help index, AI tools and skills, the footer and the project header
    Then every link and button receives focus in page order and shows a visible focus outline

  Scenario Outline: Nothing scrolls sideways on a narrow screen
    # Still passes if: the header wraps onto three lines
    Given a 320 pixel wide window
    When the user opens <view>
    Then nothing scrolls sideways

    Examples:
      | view                  |
      | AI tools and skills   |
      | What's new            |
      | a project             |

  Scenario: Help pages stack on a narrow screen
    # Still passes if: the Skip to page link is visible only on focus
    Given a 320 pixel wide window
    When the user opens AI tools and skills
    Then the Help pages list is above the body and "Skip to page" moves focus to the body

  Scenario: The project view with chips has no accessibility violations
    # Still passes if: the chips are in a different order
    Given a project is open
    Then the page, with its header chips and footer, has no accessibility violation

  Scenario: What's new lists the help section
    # Still passes if: the entry is worded differently but still names help
    When the user opens What's new
    Then Unreleased has an Added entry that mentions the help section
```

**Steps:**

#### Step 6.1: Left menu becomes links

**Complexity**: standard
**IMPLEMENT**: `HelpMenu.jsx` renders the five links from the registry with `toHash`. The old "How to use" lines are already on help pages: connect → `connections`, delete → `connections`, export and import → `import-export`, working day → `vsm-primer` Units, ratings → `metrics`, E1's three lines → `projects`. Remove `openAllHelpSections` and the section tests; the glossary-term tests now read the glossary page (AC9). Mark ui-shell AC4–AC6 superseded.
**TEST**: Menu outline and no-sections scenario; landmark and tab-order tests updated.
**REFACTOR**: Drop the old menu CSS.
**Files**: `src/shell/HelpMenu.jsx`, `src/index.css`, `e2e/shell.spec.js`, `e2e/a11y.spec.js`, `e2e/views.js`, `docs/specs/ui-shell.md`
**Covers**: AC18
**Commit**: `feat: turn the help menu into links to help pages`

#### Step 6.2: Keyboard, reflow and changelog

**Complexity**: standard
**IMPLEMENT**: Add the project-route axe check with chips and footer, the keyboard pass (tab order, `:focus-visible` outline width > 0 and ui-shell AC38 contrast entries for the new links and buttons), the 320 px checks, and the Unreleased Added item in `CHANGELOG.md`.
**TEST**: `e2e/a11y.spec.js` keyboard and reflow outlines; What's new reads the new item.
**REFACTOR**: Loop the registry rather than listing slugs.
**Files**: `e2e/a11y.spec.js`, `e2e/help.spec.js`, `src/index.css`, `CHANGELOG.md`
**Covers**: AC20, AC21
**Commit**: `test: check help by keyboard and on narrow screens`

## Parallelization

```mermaid
graph TD
  S1[Slice 1] --> S2[Slice 2] --> S3[Slice 3] --> S4[Slice 4] --> S5[Slice 5] --> S6[Slice 6]
```

| Wave | Slices (parallel) |
| ---- | ----------------- |
| 1    | 1                 |
| 2    | 2                 |
| 3    | 3                 |
| 4    | 4                 |
| 5    | 5                 |
| 6    | 6                 |

Serial by design: every slice writes the help registry.

## Complexity Classification

| Rating     | Criteria                                                                  | Review depth                                        |
| ---------- | ------------------------------------------------------------------------- | --------------------------------------------------- |
| `trivial`  | Single-file rename, config change, typo fix, documentation-only           | Skip inline review; covered by final `/code-review` |
| `standard` | New function, test, module, or behavioral change within existing patterns | Spec-compliance + relevant quality agents           |
| `complex`  | Architectural change, security-sensitive, cross-cutting concern           | Full agent suite                                    |

## Pre-PR Quality Gate

- [ ] `npm test` passes
- [ ] `npm run test:e2e` passes
- [ ] `npm run lint` and `npm run lint:deep` pass
- [ ] `npm run format:check` passes
- [ ] `npm run build` passes
- [ ] `npm run check:plugin` passes
- [ ] `/code-review` passes
- [ ] `CHANGELOG.md` matches what shipped
- [ ] `graphify update .` run if `graphify-out/` exists

## Risks & Open Questions

- E1 is not merged. Step 1.1 stops the build until it is, and records E1's real file names, labels and focus code.
- Failed-save round trip (AC22): E1's `useLeaveGuard` asks before leaving; Leave discards the unsaved change by E1's design. Every N17 link that leaves a project calls it.
- R4 and D2: Step 1.1's record decides AC12; a later merge before the PR means rebase and re-run Step 1.1.
- Help copy is the bulk of the work. Content tests check literal key phrases per page, so other wording can change freely.
- `?raw` imports of `CHANGELOG.md` put its text in the bundle. It holds no secrets. Help bodies ship in the main bundle; a lazy chunk can come later if size matters (still same-origin, so AC5 holds).
- Clipboard read-back in e2e needs Chromium permissions; the e2e projects are Chromium today.
- Registry slugs are public URLs (`llms.txt` links two). Renaming one later needs a redirect entry in `resolveHelpPath`.
- E2 (row 9) may merge first; if so, its help page lands in this branch (card rule).
- Help routes exist from this plan; N14 adds their usage route templates and the Privacy page; D3 extends `resolveHelpPath` for `problems/<code>`.

- **Step 1.1 record (2026-12-05).** E1 merged (PR #55); R4 (#53) and D2 (#52) are both on `main`, so AC12's positive cases apply (`HAS_PROBLEMS_PANEL` and `HAS_REPAIR_GUIDES` true; D2's tool is `get_repair_guide`). `useLeaveGuard` exists in `src/shell/useLeaveGuard.js`: it holds any hash change through `addRouteGuard` and offers `guardLink` for links. E1's shape differs from the first plan in three ways, decided 2026-12-05 (see Design rules): the homepage and project-not-found pages have no app header (each is a `page` with its own `h1`), so a header Help link reaches only the project view; every view focuses its `h1` on mount, first load included; and each view owns its announcer and sets its own title, so no hoist is needed.

- **AC22 narrowed (2026-12-05, user chose "match E1").** After a failed save, following the header Help link, choosing Leave and going Back shows the project from its last stored file: the deleted step is back (6 cards, not 5) while the lasting "Not saved in this browser" notice and the storage problem still show. Cause: `ProjectRoute` unmounts on the help route, and `useStoredProject` reopens the project from the store on remount (`library.open(id)`); `StoreProvider` keeps only `storeStatus` (the failed-save flag), not the in-memory project. The passing round trip (saved project, no failed save) holds. AC22 now matches E1: the leave guard asks first; Stay keeps the change, Leave discards it. E1 is unchanged.

- **Files beyond the slice lists (code review, 2026-12-05).** Code review added shared pieces that no slice's Files line names:
  - `src/shell/documentTitle.js`: the app name and tab-title format, used by every route.
  - `src/shell/useRouteHeading.js`: one hook that sets the title and focuses the heading, used by `HelpView`, `HomePage` and `ProjectMissing`.
  - `src/shell/RoutePage.jsx`: the page routes' outer box. It changes `HomePage`, `ProjectMissing` and App's loading screen.
  - `src/shell/help/HelpLink.jsx`: every in-app help link.
  - `src/shell/help/TermList.jsx`: the term lists on the Glossary and Metrics pages.
  - `copyName` in `src/flow/projectLibrary.js` and `duplicateAsLabel` in `src/shell/ProjectCard.jsx`, so the Projects page quotes the names the app gives.
  - `e2e/crash.spec.js`: Slice 2's crash-screen scenario (no footer on the crash screen).
  - `src/shell/HelpMenu.test.jsx`: Slice 6's menu-link tests.

  None of them changes behaviour; each removes code that was repeated.

## Plan Review Summary

Plan tier: complex (6 slices, a `complex` step) — reviewers: Acceptance, Design, UX, Strategic, Parallelization.

- **Resolved blocker**: Slice 3 - key lines per page were not named; now an Examples table of literal phrases.
- **Resolved blocker**: Slice 6 - AC20 keyboard reachability and focus outline had no scenario; added.
- **Resolved blocker**: Slice 4 - Works-with covered one page only; now an outline over three pages plus a no-section case.
- **Resolved blocker**: Slice 1 - the help route unmounts the project shell, so a failed-save change could be lost; AC22, two round-trip scenarios and a Step 1.1 stop condition added.
- Design warnings applied: `resolveHelpPath` in `pages.js` for D3; bodies may hold state for N14; announcer, title and focus follow E1 per page (decided 2026-12-05); slugs ⇔ bodies test; `HelpView` moved under `help/`; chips from the registry; links through `toHash`; pure `copyOutcome`.
- UX warnings applied: crash screen excluded from the footer by rule (it replaces the app tree); distinct Copy names with visible outcome text, missing-API failure and text selection; wrapping commands and header at 320 px; "Skip to page"; focus rule for every entry into help; footer landmark and position; "No changes yet." for empty sections.
- Acceptance warnings applied: per-slug load, title, reload, offline and axe loops from Slice 1; pinned registry order (AC24); AC3 edge outcomes; three-command copy outline; command strings checked against manifests; AC12 positive and negative cases; version read from `package.json`; primer headings and units as literals; menu links with targets.
- Strategic: approved. Slices 1–3 noted as a coherent cut. Not applied: adding a "help updated" line to later items' gates; `plans/mvp-order.md` already carries that rule.
- Not applied (UX): a "Back to <project>" link on help pages. Browser Back is the path, tested by AC22; a back link is new UI the spec did not include.
- Parallelization: approved; serial chain, no collisions.
- Second pass: Design approved. Acceptance raised one blocker, fixed without a third pass (max two iterations): **Resolved blocker**: Slice 2 - the empty-section scenario could not run against the real changelog; now a component test with a fixture. Its warnings were also applied: first-load focus scenario, every-slug note, build-time flags for R4 and D2, the reflow outline split, project-route axe with chips, no waiting on the 5 s outcome. Observation kept: Step 1.3 is large; the builder may split the hoisting into its own commit.

## Build Progress

### Slices (grouped by wave)

#### Wave 1

- [x] Slice 1: Help routes, view and glossary
  - [x] Step 1.1: Start from E1 (hard stop)
  - [x] Step 1.2: Help registry and help routes
  - [x] Step 1.3: Help view, index and glossary page
  - [x] Step 1.4: Header Help link

#### Wave 2

- [x] Slice 2: Footer and What's new
  - [x] Step 2.1: Changelog parser
  - [x] Step 2.2: What's new page and footer

#### Wave 3

- [x] Slice 3: Feature pages
  - [x] Step 3.1: Projects page with E1's lines
  - [x] Step 3.2: Map, Connect and delete, and Metrics pages
  - [x] Step 3.3: Import and export, Links, and troubleshooting pages
  - [x] Step 3.4: Project types on the Projects page

#### Wave 4

- [x] Slice 4: AI tools page and Works with
  - [x] Step 4.1: Skills, commands and the skill-folder check
  - [x] Step 4.2: AI tools page with copy buttons
  - [x] Step 4.3: Works-with sections and header chips

#### Wave 5

- [x] Slice 5: VSM primer and llms.txt links
  - [x] Step 5.1: VSM primer page
  - [x] Step 5.2: Link the primer and glossary from llms.txt

#### Wave 6

- [x] Slice 6: Left menu, keyboard, reflow and changelog
  - [x] Step 6.1: Left menu becomes links
  - [x] Step 6.2: Keyboard, reflow and changelog

## Approval

Approved by the user 2026-11-22, with the three open questions answered as recommended: E1 owns the unsaved-change fix (`useLeaveGuard`, E1 AC32), no "Back to <project>" link, no extra checklist line for later items. Build waits for E1 to merge.
