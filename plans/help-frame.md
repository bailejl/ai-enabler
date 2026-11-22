# Plan: N17 Help frame

**Created**: 2026-11-22
**Branch**: feat/help-frame
**Status**: draft
**Examination**: not-applicable
**Examination reason**: standing rule for the MVP series. Code review and CI gate the PR.
**Gherkin persistence**: plan-file-only
**Spec**: `docs/specs/help-frame.md` (AC1–AC21), gate passed 2026-11-22. Row 10 of `plans/mvp-order.md`, issue #41.

## Goal

Add a help section inside the app at `#/help` and `#/help/<page>`: one page per shipped feature, a VSM primer, the glossary (moved out of the left menu), the `aie` plugin install steps, and "Works with" chips that link features to their help page. A footer on every route shows the app version and links an in-app "What's new" page built from `CHANGELOG.md`. Help is bundled, so it works offline and matches the running version. The frame is what N14 (Privacy page) and D3 (problem pages) add to.

**Build waits for E1.** Step 1.1 checks that E1 (homepage) is on `main` and rebases this branch onto it. The plan names E1's files as its plan describes them (`HomePage.jsx`, `ProjectMissing.jsx`, the route switch in `App.jsx`, the header brand link, the three "How to use" lines).

**Approach stances** (`decision-defaults.md`): scope — only the spec's pages; no Privacy page, problem pages, screenshots or sample project. Replace-vs-merge — the left menu's three sections are replaced by links; ui-shell AC4–AC6 are marked superseded, not deleted; E1's "How to use" lines move to the Projects page. Format fidelity — `CHANGELOG.md` is shown from its own text, never copied. Integration — open a PR to `main` through `/pr`; no direct merge.

## Acceptance Criteria

- [ ] AC1 `#/help` shows an `h1` "Help" and every registry page as a link with its summary, under the groups Get started, Files and links, AI tools, Learn VSM, About, in the spec's order. Title "Help · AI Enabler".
- [ ] AC2 `#/help/<slug>` shows that page with its title as the only `h1` and the title "<Page title> · Help · AI Enabler"; a direct load and a reload show the same page, for every registry slug.
- [ ] AC3 `#/help/nope`, `#/help/problems/X` and `#/help/a/b` rewrite to `#/help` with no new history entry; `#/help/` rewrites to `#/help` and `#/help/map/` to `#/help/map`.
- [ ] AC4 On a help route change, focus moves to the page `h1`; the "Help pages" list marks the current page with `aria-current="page"`.
- [ ] AC5 With every request outside the app's own origin aborted, each help page renders, and no help route requests anything outside the origin.
- [ ] AC6 Every page in the spec's Pages table exists with its coverage; each checks its `h1` and the key lines named in its slice.
- [ ] AC7 The `projects` page holds E1's three lines (saved automatically in this browser; two tabs, last change wins; clearing site data deletes projects), and E1's help-line test reads them there.
- [ ] AC8 The VSM primer has the headings "Value stream or process flow", "Percent complete and accurate", "Units" and "Ranges", and says the app takes one value per field today.
- [ ] AC9 The glossary page lists every `glossary.js` entry as `dt` and `dd`, ui-shell AC5's terms included.
- [ ] AC10 The `ai-tools` page shows `/plugin marketplace add bailejl/ai-enabler`, `/plugin install aie@ai-enabler` and `claude mcp add aie-mcp -- npm run --silent mcp` each in a `code` element with a "Copy" button that copies the exact text and announces "Copied"; a refused clipboard announces "Copy failed. Select the command and copy it." and leaves the text selectable. Each skill has a one-line purpose and one example prompt.
- [ ] AC11 The `whats-new` page shows each `CHANGELOG.md` version heading with its section headings and bullets; the parser handles headings, sections, bullets, Unreleased and an empty section.
- [ ] AC12 If R4 or D2 is on `main` at Step 1.1, `troubleshooting` covers the problems panel (R4) and `ai-tools` says an AI tool can look up the repair guide for any problem code (D2); the plan's Risks section records which applied.
- [ ] AC13 `map`, `metrics` and `import-export` each show a "Works with" section: each skill's name, purpose and a link to the install steps on `ai-tools`.
- [ ] AC14 The project view header shows "Works with:" and two links, `aie-guide` and `aie-review`, with accessible names "Works with aie-guide: help" and "Works with aie-review: help", each to `#/help/map`.
- [ ] AC15 Every skill named in the registry is a folder in `plugin/skills/`, and every folder there is named by at least one page.
- [ ] AC16 Home, project, not-found and help routes show a footer "AI Enabler 0.1.0" (from `APP_VERSION`) with a "What's new" link to `#/help/whats-new`.
- [ ] AC17 The header shows a "Help" link to `#/help` on every route; on help routes it shows the brand link home and no project name, Import or Export.
- [ ] AC18 The project route's left "Help" navigation holds links Help, The map, VSM primer, Glossary, AI tools and skills, with no collapsible sections; ui-shell AC4–AC6 are marked superseded; old menu tests are replaced.
- [ ] AC19 `public/llms.txt` links `https://bailejl.github.io/ai-enabler/#/help/vsm-primer` and `…/#/help/glossary` as pages for people that need a browser; `mcp/docs.test.js` and `npm run check:plugin` pass.
- [ ] AC20 Every help route, the footer and the chips pass axe; every link is keyboard reachable with a visible focus ring; at 320 px the "Help pages" list stacks above the body with no horizontal scroll.
- [ ] AC21 `CHANGELOG.md` Unreleased lists the help section.

## Slices

All slices run in order: each one adds to the help registry, so they share `src/shell/help/pages.js`.

### Slice 1: Help routes, view and glossary

**Depends-on:** none
**Files:** `plans/help-frame.md`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `src/shell/help/GlossaryPage.jsx`, `src/shell/HelpView.jsx`, `src/shell/routes.js`, `src/shell/routes.test.js`, `src/shell/Header.jsx`, `src/App.jsx`, `src/index.css`, `e2e/help.spec.js`, `e2e/help.js`

**Behavior:**

```gherkin
Feature: Help routes

  Scenario: The help index lists every page by group
    # Still passes if: a page's summary is reworded
    When the user opens the help link
    Then the page heading is "Help" and the tab title is "Help · AI Enabler"
    And every help page is listed under its group, in order

  Scenario: A help page opens at its own link and survives a reload
    # Still passes if: the page list is in a different order
    When the user opens the Glossary help page and reloads
    Then the only page heading is "Glossary" and the tab title is "Glossary · Help · AI Enabler"
    And the Help pages list marks Glossary as the current page

  Scenario: An unknown help link goes to the help index without a new history entry
    # Still passes if: the browser back button skips two entries on an unrelated route
    Given the user is on the homepage
    When the user follows a link to the help page "nope"
    Then the help index shows and going back returns to the homepage

  Scenario: Reserved and nested help links go to the help index
    # Still passes if: an uppercase slug is treated as unknown
    When the user opens "#/help/problems/X" or "#/help/a/b"
    Then the help index shows

  Scenario: A trailing slash is dropped
    # Still passes if: two trailing slashes go to the help index
    When the user opens "#/help/" and then "#/help/glossary/"
    Then the address shows "#/help" and then "#/help/glossary"

  Scenario: Moving between help pages moves focus to the heading
    # Still passes if: focus moves on the first load too
    Given the help index is open
    When the user follows the Glossary link
    Then focus is on the "Glossary" heading

  Scenario: The header links to help and hides project actions on help pages
    # Still passes if: the Help link sits before the brand
    Given a project is open
    Then the header has a "Help" link
    When the user follows it
    Then the header shows the brand link home and no project name, Import or Export

  Scenario: Help works offline
    # Still passes if: the app's own origin serves a stale bundle
    Given every request outside the app's origin is refused
    When the user opens the help index and the glossary
    Then both pages render and nothing outside the origin was requested

  Scenario: The glossary lists every term
    # Still passes if: the terms are in a different order
    When the user opens the Glossary help page
    Then every glossary term is listed with its definition, including PT, LT, %C&A, Queue and Flow efficiency
```

**Steps:**

#### Step 1.1: Start from E1

**Complexity**: trivial
**IMPLEMENT**: Confirm E1 is merged (`git log origin/main`), rebase `feat/help-frame` onto `origin/main`, and record in Risks whether R4 and D2 are merged (AC12). Re-read `App.jsx`, `Header.jsx`, `HelpMenu.jsx` and `routes.js` as E1 left them.
**TEST**: `npm test` and `npm run test:e2e` green on the rebased branch before any change.
**REFACTOR**: none needed beyond the rebase; note any E1 file names that differ from this plan in Risks.
**Files**: `plans/help-frame.md`
**Commit**: none (rebase only), or `docs: note what merged before the help frame` if Risks change

#### Step 1.2: Help registry and help routes

**Complexity**: standard
**IMPLEMENT**: `pages.js` exports `HELP_GROUPS`, `HELP_PAGES` (frozen `{ slug, title, summary, group, skills }`, starting with `glossary`), `helpPage(slug)` and `helpTitle(page)`. `routes.js` gains `ROUTE.HELP`: `#/help` → `{ name: HELP }`, `#/help/<slug>` → `{ name: HELP, page: slug }` for a registered slug; anything else under `#/help` resolves to `#/help`; `toHash` builds both.
**TEST**: `routes.test.js`: index, known slug, trailing slash, unknown slug, `problems/X`, nested path, bad percent-encoding, `rewriteTarget` for each; `pages.test.js`: unique slugs, every page's group is in `HELP_GROUPS`, titles and summaries non-empty.
**REFACTOR**: One prefix constant per route; a table-driven route test.
**Files**: `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/routes.js`, `src/shell/routes.test.js`
**Covers**: AC3
**Commit**: `feat: add help routes and the help page registry`

#### Step 1.3: Help view, index and glossary page

**Complexity**: standard
**IMPLEMENT**: `HelpView.jsx` renders a "Help pages" navigation from the registry (current page `aria-current="page"`), then the index (groups with links and summaries) or the page body from `bodies.jsx`, with one `h1`, the document title, and focus to `h1` on route change (E1's pattern). `GlossaryPage.jsx` renders `glossary.js` as a `dl`. `App.jsx` renders `HelpView` for `ROUTE.HELP` with no canvas or project state. Add `e2e/help.js` helpers (`openHelp`, `helpPagesNav`).
**TEST**: `e2e/help.spec.js`: index, glossary, reload, focus, `aria-current`, unknown and nested links with history length, trailing slash, offline (`page.route` aborts any other origin and records the attempt).
**REFACTOR**: Share the focus-on-route-change hook with E1's views if E1 has one.
**Files**: `src/shell/HelpView.jsx`, `src/shell/help/bodies.jsx`, `src/shell/help/GlossaryPage.jsx`, `src/App.jsx`, `src/index.css`, `e2e/help.spec.js`, `e2e/help.js`
**Covers**: AC1, AC2, AC4, AC5, AC9
**Commit**: `feat: show help pages with the glossary`

#### Step 1.4: Header Help link

**Complexity**: standard
**IMPLEMENT**: `Header.jsx` shows a "Help" link to `#/help` on every route. On the help route it renders without project name, Import or Export.
**TEST**: e2e on home, project and help routes.
**REFACTOR**: Pass header parts as props rather than branching on route inside the header.
**Files**: `src/shell/Header.jsx`, `src/App.jsx`, `e2e/help.spec.js`
**Covers**: AC17
**Commit**: `feat: link help from the header`

### Slice 2: Footer and What's new

**Depends-on:** 1
**Files:** `src/shell/help/changelog.js`, `src/shell/help/changelog.test.js`, `src/shell/help/WhatsNewPage.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `src/shell/Footer.jsx`, `src/shell/Footer.test.jsx`, `src/App.jsx`, `src/index.css`, `e2e/help.spec.js`

**Behavior:**

```gherkin
Feature: Version footer and What's new

  Scenario: Every route shows the version
    # Still passes if: the footer sits above the metrics bar
    When the user opens the homepage, a project, a missing project and the help index in turn
    Then each shows "AI Enabler 0.1.0" and a "What's new" link

  Scenario: What's new shows the changelog of this version
    # Still passes if: Unreleased is listed after 0.1.0
    When the user follows "What's new"
    Then the page heading is "What's new"
    And it shows the 0.1.0 heading with its Added entries about Pages, the MCP server and diagnostics

  Scenario: A changelog with an empty section still reads cleanly
    # Still passes if: a version heading with no date shows no date
    Given a changelog whose Unreleased section has no entries
    When it is read
    Then Unreleased shows with no entries and the next version shows all of its own
```

**Steps:**

#### Step 2.1: Changelog parser

**Complexity**: standard
**IMPLEMENT**: `changelog.js` exports `parseChangelog(text)` → `[{ version, date, sections: [{ heading, items }] }]`, reading `## [x] - date`, `### Heading` and `- item` lines (continuation lines join the item); other lines are ignored.
**TEST**: Unit: the real `CHANGELOG.md` (read with `?raw`), Unreleased with and without items, an empty section, a multi-line item, a heading with no date, text before the first version.
**REFACTOR**: One line classifier; no regex per call site.
**Files**: `src/shell/help/changelog.js`, `src/shell/help/changelog.test.js`
**Covers**: AC11
**Commit**: `feat: parse the changelog for the help section`

#### Step 2.2: What's new page and footer

**Complexity**: standard
**IMPLEMENT**: Register `whats-new`; `WhatsNewPage.jsx` imports `../../../CHANGELOG.md?raw` and renders the parsed versions (inline code shown as `code`). `Footer.jsx` renders `AI Enabler {APP_VERSION}` and a "What's new" link; `App.jsx` renders it on every route except the crash screen.
**TEST**: `Footer.test.jsx` (text uses `APP_VERSION`, link target); e2e on home, project, not-found and help routes; e2e reads the 0.1.0 entries.
**REFACTOR**: Keep the version text built in one place.
**Files**: `src/shell/help/WhatsNewPage.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `src/shell/Footer.jsx`, `src/shell/Footer.test.jsx`, `src/App.jsx`, `src/index.css`, `e2e/help.spec.js`
**Covers**: AC11, AC16
**Commit**: `feat: show the app version and What's new`

### Slice 3: Feature pages

**Depends-on:** 2
**Files:** `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `src/shell/help/ProjectsPage.jsx`, `src/shell/help/MapPage.jsx`, `src/shell/help/ConnectionsPage.jsx`, `src/shell/help/MetricsPage.jsx`, `src/shell/help/ImportExportPage.jsx`, `src/shell/help/LinksPage.jsx`, `src/shell/help/TroubleshootingPage.jsx`, `e2e/help-pages.spec.js`, `e2e/shell.spec.js`

**Behavior:**

```gherkin
Feature: A help page for every shipped feature

  Scenario: The Projects page explains saving
    # Still passes if: the three lines are in a different order
    When the user opens the Projects help page
    Then it says projects save automatically in this browser
    And it says that with one project open in two tabs, the last change wins
    And it says that clearing this site's data deletes its projects

  Scenario: Each feature page covers its feature
    # Still passes if: a page adds a line beyond those checked
    When the user opens each of The map, Connect and delete, Metrics, Import and export, Links and When something goes wrong
    Then each shows its heading and its key lines

  Scenario: The Metrics page explains each rating
    # Still passes if: the ratings' colours are not described
    When the user opens the Metrics help page
    Then it names every metrics tile the app shows
    And it explains On target, Watch and Needs attention

  Scenario: The Links page warns that project links stay in one browser
    # Still passes if: the example link uses a different id
    When the user opens the Links help page
    Then it says a project link opens only in the browser that holds the project
```

**Steps:**

#### Step 3.1: Projects page with E1's lines

**Complexity**: standard
**IMPLEMENT**: Register `projects` and write `ProjectsPage.jsx` (list, sort, new, rename, duplicate, delete, Replace from file, export; E1's three lines, using E1's on-screen labels). Move E1's "Help says how saving works" e2e to read this page.
**TEST**: `e2e/help-pages.spec.js` Projects scenario; the moved E1 test.
**REFACTOR**: A `helpPageTest(slug, heading, lines)` helper for content checks.
**Files**: `src/shell/help/ProjectsPage.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `e2e/help-pages.spec.js`, `e2e/shell.spec.js`
**Covers**: AC6, AC7
**Commit**: `feat: add the Projects help page`

#### Step 3.2: Map, Connect and delete, and Metrics pages

**Complexity**: standard
**IMPLEMENT**: Register `map`, `connections`, `metrics` with their pages. Metrics names each tile from `toMetricTiles` labels and the three ratings from `glossary.js` terms.
**TEST**: Content e2e per page; unit test that every tile label from `toMetricTiles` appears in the Metrics page's list.
**REFACTOR**: Read labels from the source modules, not copied strings.
**Files**: `src/shell/help/MapPage.jsx`, `src/shell/help/ConnectionsPage.jsx`, `src/shell/help/MetricsPage.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `e2e/help-pages.spec.js`
**Covers**: AC6
**Commit**: `feat: add help pages for the map, connections and metrics`

#### Step 3.3: Import and export, Links, and troubleshooting pages

**Complexity**: standard
**IMPLEMENT**: Register `import-export`, `links`, `troubleshooting`. Troubleshooting covers the crash screen, Reload and console records with no map content, plus R4's problems panel if merged (AC12).
**TEST**: Content e2e per page.
**REFACTOR**: Reuse the content-check helper.
**Files**: `src/shell/help/ImportExportPage.jsx`, `src/shell/help/LinksPage.jsx`, `src/shell/help/TroubleshootingPage.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `e2e/help-pages.spec.js`
**Covers**: AC6, AC12
**Commit**: `feat: add help pages for files, links and troubleshooting`

### Slice 4: AI tools page and Works with

**Depends-on:** 3
**Files:** `src/shell/help/AiToolsPage.jsx`, `src/shell/help/CopyCommand.jsx`, `src/shell/help/WorksWith.jsx`, `src/shell/help/skills.js`, `src/shell/help/skills.test.js`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `src/shell/help/MapPage.jsx`, `src/shell/help/MetricsPage.jsx`, `src/shell/help/ImportExportPage.jsx`, `src/shell/Header.jsx`, `src/App.jsx`, `src/index.css`, `e2e/help-pages.spec.js`, `e2e/works-with.spec.js`

**Behavior:**

```gherkin
Feature: AI tools and Works with

  Scenario: The install commands copy exactly
    # Still passes if: the Copy button's icon changes
    Given the browser allows clipboard writes
    When the user opens AI tools and skills and copies the plugin install command
    Then the clipboard holds "/plugin install aie@ai-enabler" and "Copied" is announced

  Scenario: A refused copy leaves the command selectable
    # Still passes if: the failure line is announced twice
    Given the browser refuses clipboard writes
    When the user copies the marketplace command
    Then "Copy failed. Select the command and copy it." is announced and the command text is still shown

  Scenario: Each skill has a purpose and an example prompt
    # Still passes if: the example prompts are reworded
    When the user opens AI tools and skills
    Then aie-guide and aie-review each show a one-line purpose and an example prompt

  Scenario: Feature pages say which skills work with them
    # Still passes if: the skills are listed in a different order
    When the user opens The map help page
    Then a "Works with" section lists aie-guide and aie-review with a link to the install steps

  Scenario: The project header links each skill to the map help
    # Still passes if: the chips wrap onto a second line
    Given a project is open
    When the user follows "Works with aie-guide: help"
    Then The map help page shows

  Scenario: Pages name only shipped skills
    # Still passes if: a skill folder has no SKILL.md
    Given the skills named on help pages and the skill folders in the plugin
    Then each named skill has a folder and each folder is named by a page
```

**Steps:**

#### Step 4.1: Skills data and the skill-folder check

**Complexity**: standard
**IMPLEMENT**: `skills.js` exports each skill's name, purpose and example prompt (`aie-guide`, `aie-review`). Registry entries get `skills` (`map`: both; `metrics`: `aie-review`; `import-export`: `aie-guide`; `ai-tools`: both).
**TEST**: `skills.test.js` reads `plugin/skills/` with `node:fs` and checks both directions; every registry skill is in `skills.js`.
**REFACTOR**: Freeze the data.
**Files**: `src/shell/help/skills.js`, `src/shell/help/skills.test.js`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`
**Covers**: AC15
**Commit**: `feat: name the skills each help page works with`

#### Step 4.2: AI tools page with copy buttons

**Complexity**: standard
**IMPLEMENT**: Register `ai-tools`; `AiToolsPage.jsx` (install, the local server, `./projects/`, `llms.txt`, `AGENTS.md`, each skill's purpose and prompt; D2's repair guides if merged). `CopyCommand.jsx` writes with `navigator.clipboard.writeText` and announces through the app's announcer.
**TEST**: e2e with clipboard permission granted (reads back the text) and with `writeText` rejected by an init script.
**REFACTOR**: One announce call site for both outcomes.
**Files**: `src/shell/help/AiToolsPage.jsx`, `src/shell/help/CopyCommand.jsx`, `src/shell/help/pages.js`, `src/shell/help/bodies.jsx`, `src/index.css`, `e2e/help-pages.spec.js`
**Covers**: AC10, AC12
**Commit**: `feat: add the AI tools help page with install steps`

#### Step 4.3: Works-with sections and header chips

**Complexity**: standard
**IMPLEMENT**: `WorksWith.jsx` renders a section (on pages) or chips (in the header) from a list of skill names. Pages with `skills` render the section; the project route header renders the chips after Export, linking to `#/help/map`.
**TEST**: `e2e/works-with.spec.js`: sections on `map`, `metrics`, `import-export`; chips' accessible names and target; no chips on home or help routes.
**REFACTOR**: One component, two variants by prop.
**Files**: `src/shell/help/WorksWith.jsx`, `src/shell/help/MapPage.jsx`, `src/shell/help/MetricsPage.jsx`, `src/shell/help/ImportExportPage.jsx`, `src/shell/Header.jsx`, `src/App.jsx`, `src/index.css`, `e2e/works-with.spec.js`
**Covers**: AC13, AC14
**Commit**: `feat: show which skills work with each feature`

### Slice 5: VSM primer and llms.txt links

**Depends-on:** 4
**Files:** `src/shell/help/PrimerPage.jsx`, `src/shell/help/pages.js`, `src/shell/help/pages.test.js`, `src/shell/help/bodies.jsx`, `public/llms.txt`, `mcp/docs.test.js`, `e2e/help-pages.spec.js`

**Behavior:**

```gherkin
Feature: VSM primer

  Scenario: The primer covers the four topics
    # Still passes if: the topics are in a different order
    When the user opens the VSM primer
    Then it has sections on value stream or process flow, percent complete and accurate, units and ranges
    And it says the app takes one value per field today

  Scenario: The primer states the working-time units
    # Still passes if: the month line is phrased as "four weeks"
    When the user opens the VSM primer
    Then it says a working day is 8 hours, a week 5 days and a month 4 weeks

  Scenario: llms.txt points people to the primer and glossary
    # Still passes if: the links are in a different section of llms.txt
    When an AI reads llms.txt
    Then it finds the primer and glossary links and the note that they need a browser
```

**Steps:**

#### Step 5.1: VSM primer page

**Complexity**: standard
**IMPLEMENT**: Register `vsm-primer`; write `PrimerPage.jsx` with the four `h2` sections, "step" vs "box" note, and the units line.
**TEST**: Content e2e.
**REFACTOR**: Reuse the content-check helper.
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

### Slice 6: Left menu, accessibility and docs

**Depends-on:** 5
**Files:** `src/shell/HelpMenu.jsx`, `src/index.css`, `e2e/shell.spec.js`, `e2e/a11y.spec.js`, `e2e/views.js`, `e2e/help.spec.js`, `docs/specs/ui-shell.md`, `CHANGELOG.md`

**Behavior:**

```gherkin
Feature: The left menu links into help

  Scenario: The menu offers help links
    # Still passes if: the links are styled as buttons
    Given a project is open
    Then the Help navigation has links Help, The map, VSM primer, Glossary and AI tools and skills
    And it has no collapsible sections

  Scenario: A menu link opens its help page
    # Still passes if: the link opens in the same tab with no transition
    Given a project is open
    When the user follows Glossary in the Help navigation
    Then the Glossary help page shows

  Scenario: Help is accessible
    # Still passes if: a page's text colour changes within the contrast limit
    When each help page, the footer and the chips are scanned
    Then there are no accessibility violations

  Scenario: Help reflows on a narrow screen
    # Still passes if: the page list is collapsed behind a toggle at 320 px
    Given a 320 pixel wide window
    When the user opens a help page
    Then the Help pages list is above the page body and nothing scrolls sideways
```

**Steps:**

#### Step 6.1: Left menu becomes links

**Complexity**: standard
**IMPLEMENT**: `HelpMenu.jsx` renders a "Help" navigation list of five links built from the registry. Remove `openAllHelpSections` and the section tests; mark ui-shell AC4–AC6 superseded by `docs/specs/help-frame.md`.
**TEST**: e2e menu scenarios; existing landmark and tab-order tests updated.
**REFACTOR**: Drop the old menu CSS.
**Files**: `src/shell/HelpMenu.jsx`, `src/index.css`, `e2e/shell.spec.js`, `e2e/a11y.spec.js`, `e2e/views.js`, `docs/specs/ui-shell.md`
**Covers**: AC18
**Commit**: `feat: turn the help menu into links to help pages`

#### Step 6.2: Accessibility, reflow and changelog

**Complexity**: standard
**IMPLEMENT**: Axe over every registry page, the footer and the chips; focus-ring contrast entries for the new links; 320 px reflow check. Add the Unreleased entry to `CHANGELOG.md`.
**TEST**: `e2e/a11y.spec.js` loops the registry; `e2e/help.spec.js` reflow; the What's new e2e reads the new entry.
**REFACTOR**: Loop the registry rather than listing slugs.
**Files**: `e2e/a11y.spec.js`, `e2e/help.spec.js`, `src/index.css`, `CHANGELOG.md`
**Covers**: AC20, AC21
**Commit**: `test: check help pages for accessibility and reflow`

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

- E1 is not merged. Its file names come from its approved plan; Step 1.1 re-reads them and records any difference here.
- R4 and D2: unknown until Step 1.1, which records whether AC12 applies to each.
- Help copy is the bulk of the work. Each content e2e checks only the heading and key lines, so wording can change without breaking tests.
- `?raw` imports of `CHANGELOG.md` put its text in the bundle. It holds no secrets; D1's test keeps it current.
- E2 (row 9) may merge first; if so, its help page lands in this branch (card rule).
- N14 adds `/help` and `/help/:page` route templates and the Privacy page; D3 adds `problems/<code>` pages and their route. Neither is done here.

## Build Progress

### Slices (grouped by wave)

#### Wave 1

- [ ] Slice 1: Help routes, view and glossary
  - [ ] Step 1.1: Start from E1
  - [ ] Step 1.2: Help registry and help routes
  - [ ] Step 1.3: Help view, index and glossary page
  - [ ] Step 1.4: Header Help link

#### Wave 2

- [ ] Slice 2: Footer and What's new
  - [ ] Step 2.1: Changelog parser
  - [ ] Step 2.2: What's new page and footer

#### Wave 3

- [ ] Slice 3: Feature pages
  - [ ] Step 3.1: Projects page with E1's lines
  - [ ] Step 3.2: Map, Connect and delete, and Metrics pages
  - [ ] Step 3.3: Import and export, Links, and troubleshooting pages

#### Wave 4

- [ ] Slice 4: AI tools page and Works with
  - [ ] Step 4.1: Skills data and the skill-folder check
  - [ ] Step 4.2: AI tools page with copy buttons
  - [ ] Step 4.3: Works-with sections and header chips

#### Wave 5

- [ ] Slice 5: VSM primer and llms.txt links
  - [ ] Step 5.1: VSM primer page
  - [ ] Step 5.2: Link the primer and glossary from llms.txt

#### Wave 6

- [ ] Slice 6: Left menu, accessibility and docs
  - [ ] Step 6.1: Left menu becomes links
  - [ ] Step 6.2: Accessibility, reflow and changelog
