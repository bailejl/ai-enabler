# Plan: E2 Project type

**Created**: 2026-11-22
**Branch**: feat/project-type
**Status**: in-progress (approved 2026-11-22, by the user, with AC18, AC19 and Duplicate as on cards only)
**Examination**: not-applicable
**Examination reason**: standing rule: the plugin recorder bug does not credit file-redirected output, and summary reporters hide test names; code review and CI still gate the PR
**Gherkin persistence**: plan-file-only
**Spec**: `docs/specs/project-type.md` (AC1–AC17, gate passed 2026-11-22). Issue #28, row 9 of `plans/mvp-order.md`.
**Build waits for**: E1 (`feat/homepage`, plan `plans/homepage.md`) to merge, and with it R4 and D2. Slice 0 is blocked on that merge and re-checks E1's names.

## Goal

Give every project a fixed type, `software` or `office`, chosen at creation. The save file gains `project.type` at schema 0.2.0, and older files open as software. `create_project` takes an optional `type`. E1's create dialog gets a Software/Office choice, cards and the header show the type, and a card can duplicate its project as the other type. Replacing a project from a file of the other type is refused. No profile extras ship yet.

**Approach stances** (`knowledge/decision-defaults.md`):

- Scope: the spec's AC1–AC17, plus the plan-review rules R1 and R2 (AC18, AC19), which need the user's yes at this gate. No profile extras, office-to-software link, type filter or type change.
- Data change: expand only. Schema 0.1.0 → 0.2.0 is a minor bump with an upgrade hop that sets `software`. Released fixtures stay unchanged. E1's store index entry gains an optional `type`; an entry without it reads as Software, so no store migration and no IndexedDB version bump. Opening a stored 0.1.0 project writes nothing (E1 AC8); it is rewritten at 0.2.0 only on its next accepted change.
- One-way: once users save or export 0.2.0 files, a revert of E2 leaves an app that reports `FILE_NEWER_SCHEMA` for them. A bad release is fixed by rolling forward, not by reverting. This is the usual rule for a schema bump in a local-only static app.
- Replace vs. merge: `public/schema/project-0.2.0.json` is added; `public/schema/project-0.1.0.json` stays published, unchanged, so its URL keeps working. `plugin/schema/` holds only 0.2.0 (the build empties it).
- Integration: one PR with green checks, merged alone (bundle rule), after E1 and before E3a (schema-serial).

**Design decisions** (correct them at this gate):

- **Type module.** `src/flow/projectType.js` exports `PROJECT_TYPES` (`['software', 'office']`), `DEFAULT_PROJECT_TYPE` (`software`, the new-project default only), `isProjectType(value)`, `projectTypeLabel(type)` ("Software", "Office"), `otherProjectType(type)`, `typeOf(projectOrEntry)` (the known type, else `software`, for index entries written before E2) and `convertProjectType(memoryProject, type)` (a pure copy with the new type; E3a extends it when types carry their own data). The validator, the command, the MCP argument schema, the library and the UI read it.
- **Legacy meaning stays in the hop.** The `0.1.0 → 0.2.0` hop hardcodes `'software'` as `PRE_0_2_0_PROJECT_TYPE` in `upgrades.js`, with a comment that every project before 0.2.0 was a software map. It never reads `DEFAULT_PROJECT_TYPE`, so a later default change cannot rewrite old files.
- **Type in the in-memory project.** `project.type` is carried wherever the app holds `{ id, name }` today: `PROJECT_FIELDS` (`toMemoryProject`, `toProjectFile`), `createStarterProject` in `src/testHelpers.js` (E1 moved it there), `projectLibrary.js`'s `importNew` and `duplicate` (both build `{ id, name }`), the `fileParsed` event's `project` and both branches of `acceptFile`'s replacement in `importFlow.js`, and the open project that `Header.jsx` reads. A same-type replace keeps the target's type.
- **Source of truth.** The stored file is the truth; the index entry's `type` is a cache for the list. The badge reads the index through `typeOf`. The header replace check reads the open project. A card's replace check and its "Duplicate as" label read the index entry through `typeOf`, because a card whose file cannot be opened has no other source (accepted by the user 2026-12-05). `projectStore.save` writes the file and the entry in one transaction, so the two agree.
- **Codes.** `FILE_PROJECT_TYPE_INVALID` (validator: missing, not a string, or not a known value), `CMD_PROJECT_TYPE_INVALID` (a `create_project` `type` argument that is present and not a known value) and `STORE_TYPE_MISMATCH` (replace from a file of the other type). Messages never hold the raw value; it goes in `untrusted.value`. `STORE_TYPE_MISMATCH` names both type labels, which are fixed values: "This file is an Office project, and this project is a Software project, so it can't replace it. To use this file, choose Import project on the homepage." (the message leaves the name out, accepted by the user 2026-12-05). Its guide adds that files saved before project types count as Software. **R1**
- **One problem per mistake.** `create_project.apply` returns `{ problems: [CMD_PROJECT_TYPE_INVALID] }` with no candidate for a bad `type`, so `applyCommand` never runs the validator on it. With unsaved changes, the MCP host's existing `CMD_UNSAVED_CHANGES` block runs first and is the only problem. In the app, a file with a bad type fails the import pipeline with `FILE_PROJECT_TYPE_INVALID` before any type comparison, so `STORE_TYPE_MISMATCH` never shows with it.
- **MCP argument.** `ARGUMENT_SCHEMAS.type` in `mcp/tools.js` is `{ type: 'string', enum: PROJECT_TYPES }`, optional. A server-level test sends a bad `type`; if the SDK rejects it before the host check (so the reply is not `CMD_PROJECT_TYPE_INVALID`), drop `enum` and list the values in the description instead.
- **Picker state.** The chosen type lives in `homeFlow.js`'s create state: the open event sets it to `DEFAULT_PROJECT_TYPE`, a choice event changes it, and a rejected create keeps it. `ProjectNameDialog.jsx` renders it when given a `type` prop (create only). A native `<fieldset>` with a visible `<legend>Project type</legend>` and two radios, one always selected. One line under the legend, tied with `aria-describedby`: "Fixed after creation. To switch later, duplicate the project as the other type." **R2** (the spec logged "no hint text" as an inference).
- **Badge.** Plain text "Software" or "Office", no colour-only meaning. On a card it is part of the card's text after the name, so the card reads "Checkout, Software". In the header it sits after the name; the name truncates, the badge never does.
- **Duplicate as.** E1's `library.duplicate(id)` becomes `duplicate(id, { type } = {})`. With a `type` it applies `convertProjectType` and the suffix "(office copy)" or "(software copy)"; otherwise it behaves as E1. Names follow E1's rules (no limit, not unique), so a copy of a copy reads "Checkout (office copy) (software copy)" and two copies may share a name. The copy passes `validateProjectFile` before it is saved.
- **Replace check.** A pure `checkReplaceType(targetType, file)` in `importFlow.js`, run on `fileParsed` before the confirm. `useImportFlow`'s `getCurrentProject` supplies the target's type for card and header replaces. Homepage import has no target, so the check is skipped.
- **Test projects.** One shared builder, `makeMemoryProject(overrides)` in `src/flow/commands/testHelpers.js` (software by default), replaces the hand-written `project: { id, name }` literals in unit tests, so the required field lands in one place.
- **Snapshots.** Regenerate with `npm test -- -u src/flow/schema/upgrades.test.js` (the named `test` script with Vitest's update flag), then read the diff.

## Acceptance Criteria

- [ ] AC1 Every file E2 writes (export, MCP save, store write after an accepted change) is 0.2.0 with `project.type` `software` or `office`.
- [ ] AC2 0.0.0 and 0.1.0 files open as software with every other field kept.
- [ ] AC3 A missing or unknown `project.type` is rejected with `FILE_PROJECT_TYPE_INVALID`; the raw value stays out of the message.
- [ ] AC4 The 0.2.0 JSON Schema lists `project.type`; parity maps it to `create_project.type`.
- [ ] AC5 The bump follows `docs/schema-versioning.md`; `npm run check:plugin` passes; the 0.1.0 schema is unchanged.
- [ ] AC6 `create_project` defaults to software and accepts office.
- [ ] AC7 A bad `type` argument changes nothing and reports exactly `CMD_PROJECT_TYPE_INVALID`, also through the MCP server.
- [ ] AC8 No command or MCP tool that acts on the open project changes `project.type`; `open_project`, `create_project` and replace are covered by their own criteria.
- [ ] AC9 The tool and `llms.txt` list `type`, its values, the default and that it is fixed.
- [ ] AC10 The three new codes have catalog entries and guides; D2's guide tests pass.
- [ ] AC11 The create dialog has a "Project type" group with exactly one of Software and Office selected, Software on every open; both types can be created.
- [ ] AC12 The rename dialog has no type control.
- [ ] AC13 The group is keyboard operable, its legend is visible, and the dialog passes axe.
- [ ] AC14 Cards and the header show the type; pre-E2 entries show Software.
- [ ] AC15 "Duplicate as office/software" copies with a new id, the other type and "<name> (office copy)" / "<name> (software copy)".
- [ ] AC16 On a card whose file cannot be opened, Duplicate as is offered and refused with `STORE_FILE_INVALID`, saving nothing (Q 2026-12-05).
- [ ] AC17 Homepage import keeps the file's type; replace from a file of the other type is refused with `STORE_TYPE_MISMATCH`, pointing to "Import project".
- [ ] AC18 (R1) `STORE_TYPE_MISMATCH` names both types, and its guide says pre-type files count as Software.
- [ ] AC19 (R2) The create dialog says the type is fixed and how to switch.

## Slices

### Slice 0: Re-check E1's seams after it merges

**Depends-on:** none
**Blocked on:** the E1 merge
**Files:** `plans/project-type.md`

**Behavior:**

```gherkin
Feature: Plan matches the merged code

  Scenario: Every seam this plan names resolves on main
    # Still passes if: E1 renamed a private helper this plan does not use
    Given E1 is merged into main
    When each file and export named in Slices 1 and 2 is looked up on main
    Then each one resolves, and the file lists in Slices 1 and 2 match the merged paths
```

**Steps:**

#### Step 0.1: Rebase and re-check

**Complexity**: trivial
**IMPLEMENT**: Rebase on `main`. Check, as a recorded list in this plan: `projectLibrary.js` (`duplicate`, `create`, index entry writer), `homeFlow.js`, `homepageView.js`, `ProjectNameDialog.jsx`, `ProjectCard.jsx`, `CardMenu.jsx`, `Header.jsx`, `useHomepage.js`, `useImportFlow.js` (`getCurrentProject`), `importFlow.js`, `e2e/store.js` (seeding), `rename_project`, and whether `createStarterProject` survives. Check whether N17's help frame is on `main` (if so, add Step 2.5 for the project-type help page) and whether E3a's bump landed first (if so, renumber to 0.3.0). Amend paths that changed.
**TEST**: The checklist resolves; `npm test` and `npm run test:e2e` green on the rebased branch.
**REFACTOR**: None needed beyond plan edits.
**Files**: `plans/project-type.md`
**Commit**: `docs: re-check the E2 plan against merged E1`

**Re-check result (2026-12-05, main at d2da211, E1 PR #55):** all seams resolve: `projectLibrary.js` (`create`, `duplicate`, `importNew`), `projectStore.js` (`save` writes the index entry through `adapter.put({ id, name, modifiedAt }, text)`), `homeFlow.js`, `homepageView.js` (`toCardItems`), `importFlow.js`, `useImportFlow.js` (`getCurrentProject`), `ProjectNameDialog.jsx`, `ProjectCard.jsx`, `CardMenu.jsx`, `Header.jsx`, `useHomepage.js`, `e2e/store.js` (`seedProjects`, `readStored`, `readIndex`, `waitForStored`). Amended: `src/flow/project.js` is gone; `createStarterProject` lives in `src/testHelpers.js`. `importNew` and `duplicate` build `{ id, name }` and join Step 1.2; `projectStore.js` joins Step 2.2. More test files hand-write project literals and join Step 1.1. Schema is still 0.1.0 (E3a not landed). N17's help frame is not on `main`, so no Step 2.5.

### Slice 1: Project type in the save file, the command and MCP

**Depends-on:** 0
**Files:** `src/flow/diagnostics/record.js`, `mcp/guides.test.js`, `src/flow/projectType.js`, `src/flow/projectType.test.js`, `src/flow/canvas.test.js`, `src/flow/projectStore.test.js`, `src/flow/storeStatus.test.js`, `src/testHelpers.js`, `src/testHelpers.test.js`, `src/flow/projectLibrary.js`, `src/flow/projectLibrary.test.js`, `src/flow/commands/index.js`, `src/flow/commands/index.test.js`, `src/flow/commands/testHelpers.js`, `src/flow/commands/steps.test.js`, `src/flow/commands/connections.test.js`, `src/flow/gates/index.test.js`, `src/flow/gates/dataComplete.test.js`, `src/flow/diagnostics/record.test.js`, `src/flow/projectFile.js`, `src/flow/projectFile.test.js`, `src/flow/importFlow.js`, `src/flow/importFlow.test.js`, `src/flow/importFile.test.js`, `src/flow/session.js`, `src/flow/session.test.js`, `src/flow/schema/version.js`, `src/flow/schema/version.test.js`, `src/flow/schema/upgrades.js`, `src/flow/schema/upgrades.test.js`, `src/flow/schema/validate.js`, `src/flow/schema/validate.test.js`, `src/flow/schema/fixtures/0.2.0.json`, `src/flow/schema/fixtures/0.2.0-marked.json`, `src/flow/schema/fixtures/expected/*.json`, `src/flow/schema/shape.test.js`, `src/flow/schema/parity.test.js`, `src/flow/schema/jsonSchema.test.js`, `src/flow/schema/testHelpers.js`, `src/flow/diagnostics/catalog.json`, `src/flow/diagnostics/guides/FILE_PROJECT_TYPE_INVALID.md`, `src/flow/diagnostics/guides/CMD_PROJECT_TYPE_INVALID.md`, `public/schema/project-0.2.0.json`, `public/llms.txt`, `AGENTS.md`, `vite.mcp.config.js`, `scripts/plugin-bundle-check.test.js`, `mcp/tools.js`, `mcp/tools.test.js`, `mcp/server.test.js`, `mcp/docs.test.js`, `mcp/plugin-manifest.test.js`, `e2e/export-import.spec.js`, `e2e/gate.spec.js`, `plugin/server/aie-mcp.js`, `plugin/schema/project-0.2.0.json`
**Invariants:** `npm test`, `npm run test:e2e`, `npm run check:plugin`

**Behavior:**

```gherkin
Feature: Project type in the save file and the command layer

  Scenario: create_project with no type makes a software project
    # Still passes if: the new project's id came from a different generator
    Given no project is open
    When create_project runs with the name "Checkout" and no type
    Then the open project is named "Checkout" and its type is software

  Scenario: create_project with type office makes an office project
    # Still passes if: the summary line did not mention the type
    Given no project is open
    When create_project runs with the name "Invoices" and the type office
    Then the open project's type is office

  Scenario Outline: create_project rejects a type that is not software or office
    # Still passes if: the message listed the two values in the other order
    Given no project is open
    When create_project runs with the name "X" and the type <value>
    Then the command is rejected and no project is open
    And exactly one problem is reported, CMD_PROJECT_TYPE_INVALID, naming software and office
    And the message does not contain the sent value, and the problem's untrusted value holds it

    Examples:
      | value      |
      | "hardware" |
      | ""         |
      | "Software" |
      | 3          |
      | null       |

  Scenario: The MCP tool rejects a bad type with one problem
    # Still passes if: the tool description wording changed
    Given the MCP server with no open project
    When the create_project tool is called with the name "X" and the type "hardware"
    Then the reply holds exactly one problem, CMD_PROJECT_TYPE_INVALID, and no project is open
    And the reply text does not contain "hardware" outside the untrusted value

  Scenario: Unsaved changes win over a bad type
    # Still passes if: the unsaved-changes message wording changed
    Given the MCP server with an open project that has unsaved changes
    When the create_project tool is called with the type "hardware"
    Then the reply holds exactly one problem, CMD_UNSAVED_CHANGES, and the open project is unchanged

  Scenario: No command or tool changes the type
    # Still passes if: a command changed the project name as well
    Given an open office project with two connected steps
    When every command and MCP tool that acts on the open project, other than open_project, create_project and replace, runs on it with its fixed valid arguments
    Then the project's type is still office after each one

  Scenario: An export carries the type at schema 0.2.0
    # Still passes if: exportedAt used a different time zone offset
    Given an open office project
    When the project is exported
    Then the file's schemaVersion is 0.2.0 and its project.type is office

  Scenario: A 0.2.0 file round-trips through the MCP server
    # Still passes if: the server laid steps out in a different order
    Given a saved 0.2.0 office project in the projects folder
    When open_project opens it and save_project saves it
    Then the saved file's schemaVersion is 0.2.0 and its project.type is office

  Scenario Outline: An older file opens as software
    # Still passes if: the hop also ran on a 0.2.0 file that already has a type
    Given the released <fixture> file, which has no project type
    When it is imported
    Then the project's type is software
    And its steps, connections, name and id are unchanged

    Examples:
      | fixture      |
      | 0.0.0        |
      | 0.1.0        |
      | 0.1.0-marked |

  Scenario Outline: A 0.2.0 file with a missing or unknown type is rejected
    # Still passes if: the message named project.type with different wording
    Given a 0.2.0 file whose project.type is <value>
    When it is imported
    Then the import is rejected with FILE_PROJECT_TYPE_INVALID naming project.type and the two values
    And the message does not contain the sent value, and the problem's untrusted value holds it

    Examples:
      | value      |
      | missing    |
      | "hardware" |
      | ""         |
      | "Software" |
      | null       |
      | 7          |
      | ["office"] |

  Scenario: A replace of the same type keeps the type
    # Still passes if: the confirmation wording changed
    Given an open office project
    When an office project file with a different name is imported over it and confirmed
    Then the open project's type is office

  Scenario: The published contract describes the field
    # Still passes if: llms.txt described the field in a different section order
    Given the 0.2.0 JSON Schema, the create_project tool and llms.txt
    When they are read
    Then each lists project.type or type with the values software and office
    And the tool and llms.txt say the default is software and that no tool changes it

  Scenario: The 0.1.0 schema stays as released
    # Still passes if: project-0.2.0.json gained an extra description
    Given the published schema folder after the bump
    When project-0.1.0.json is read
    Then it is unchanged from main and has no project.type
    And the plugin's schema folder holds only project-0.2.0.json
```

**Steps:**

#### Step 1.1: Type module and one test-project builder

**Complexity**: standard
**IMPLEMENT**: Add `src/flow/projectType.js` (see Design decisions). Add `makeMemoryProject(overrides)` to `src/flow/commands/testHelpers.js` and move the unit tests' hand-written `project: { id, name }` literals onto it, re-grepping `src/` and `mcp/` for any left. No behaviour change: the 0.1.0 validator ignores unknown fields (check this first with a validator test), so the builder already includes `type: 'software'`.
**TEST**: `projectType.test.js` for every export (known values, `typeOf` on missing and unknown, `convertProjectType` returns a new object and keeps steps and connections); `npm test` green with the moved literals.
**REFACTOR**: Remove duplicated per-file project builders the move makes dead.
**Files**: `src/flow/projectType.js`, `src/flow/projectType.test.js`, `src/flow/commands/testHelpers.js`, `src/flow/commands/steps.test.js`, `src/flow/commands/connections.test.js`, `src/flow/commands/index.test.js`, `src/flow/gates/index.test.js`, `src/flow/gates/dataComplete.test.js`, `src/flow/diagnostics/record.test.js`, `src/flow/importFlow.test.js`, `src/flow/importFile.test.js`, `src/flow/projectFile.test.js`, `src/flow/session.test.js`, `src/flow/canvas.test.js`, `src/flow/projectLibrary.test.js`, `src/flow/projectStore.test.js`, `src/flow/storeStatus.test.js`, `src/flow/schema/shape.test.js`, `src/flow/schema/upgrades.test.js`, `src/flow/schema/validate.test.js`, `mcp/tools.test.js`, `mcp/server.test.js`
**Commit**: `refactor: add project type values and a shared test project builder`

#### Step 1.2: Schema 0.2.0, project.type and the create_project argument

**Complexity**: complex
**IMPLEMENT**: Follow `docs/schema-versioning.md` steps 1–7. Add `type` to `PROJECT_FIELDS`; carry it in `createStarterProject` (`src/testHelpers.js`), in `importFlow.js`'s `fileParsed` project and replacement, and in `projectLibrary.js`'s `importNew` and `duplicate`. Add `0.2.0` to `version.js` as current; add the hop with `PRE_0_2_0_PROJECT_TYPE`; add fixtures `0.2.0.json` (software, the export shape) and `0.2.0-marked.json`, each with a valid `contentHash`; regenerate snapshots with `npm test -- -u src/flow/schema/upgrades.test.js` and read the diff. Add the `FILE_PROJECT_TYPE_INVALID` rule, catalog entry and guide. `create_project` accepts `type` (default `software`) and returns only `CMD_PROJECT_TYPE_INVALID` for a bad one; add its catalog entry and guide. Add `ARGUMENT_SCHEMAS.type` and the tool description. Publish `public/schema/project-0.2.0.json` with `project.type` required and an enum, and repoint every path the doc lists. Map `project.type` to `create_project.type` in parity. Update `llms.txt` (version, field, values, default, fixed) and `AGENTS.md`, the 0.1.0 references in `session.js` and its tests, and the 0.1.0 shapes in `e2e/export-import.spec.js` and `e2e/gate.spec.js`. Rebuild with `npm run build:plugin`.
**TEST**: Every Slice 1 scenario: command unit tests; MCP server tests for the bad type and the unsaved-changes order; the registry-driven AC8 test over `COMMANDS` and the MCP tool list, excluding `open_project`, `create_project` and replace, each with a fixed valid-argument fixture; upgrade snapshots for all five fixtures; validator tests for every example; same-type replace in the import reducer; shape, parity and JSON Schema tests; session round trip; a test that `public/schema/project-0.1.0.json` matches `main`; D2's guide tests; `npm run check:plugin`.
**REFACTOR**: The hop is a small named pure function next to `dropModifiedBy`. Outside the hop, no literal `'software'` or `'office'` appears outside `projectType.js`.
**Files**: `src/flow/diagnostics/record.js`, `mcp/guides.test.js`, `src/flow/projectFile.js`, `src/flow/projectFile.test.js`, `src/testHelpers.js`, `src/testHelpers.test.js`, `src/flow/projectLibrary.js`, `src/flow/projectLibrary.test.js`, `src/flow/importFlow.js`, `src/flow/importFlow.test.js`, `src/flow/importFile.test.js`, `src/flow/commands/index.js`, `src/flow/commands/index.test.js`, `src/flow/schema/version.js`, `src/flow/schema/version.test.js`, `src/flow/schema/upgrades.js`, `src/flow/schema/upgrades.test.js`, `src/flow/schema/validate.js`, `src/flow/schema/validate.test.js`, `src/flow/schema/fixtures/0.2.0.json`, `src/flow/schema/fixtures/0.2.0-marked.json`, `src/flow/schema/fixtures/expected/*.json`, `src/flow/schema/shape.test.js`, `src/flow/schema/parity.test.js`, `src/flow/schema/jsonSchema.test.js`, `src/flow/schema/testHelpers.js`, `src/flow/session.js`, `src/flow/session.test.js`, `src/flow/diagnostics/catalog.json`, `src/flow/diagnostics/guides/FILE_PROJECT_TYPE_INVALID.md`, `src/flow/diagnostics/guides/CMD_PROJECT_TYPE_INVALID.md`, `public/schema/project-0.2.0.json`, `public/llms.txt`, `AGENTS.md`, `vite.mcp.config.js`, `scripts/plugin-bundle-check.test.js`, `mcp/tools.js`, `mcp/tools.test.js`, `mcp/server.test.js`, `mcp/docs.test.js`, `mcp/plugin-manifest.test.js`, `e2e/export-import.spec.js`, `e2e/gate.spec.js`, `plugin/server/aie-mcp.js`, `plugin/schema/project-0.2.0.json`
**Covers**: AC1, AC2, AC3, AC4, AC5, AC6, AC7, AC8, AC9, AC10
**Commit**: `feat: add project.type at schema 0.2.0`

### Slice 2: Type in the app

**Depends-on:** 1
**Files:** `src/flow/projectStore.js`, `src/flow/projectStore.test.js`, `src/flow/projectLibrary.js`, `src/flow/projectLibrary.test.js`, `src/flow/homepageView.js`, `src/flow/homepageView.test.js`, `src/flow/homeFlow.js`, `src/flow/homeFlow.test.js`, `src/flow/importFlow.js`, `src/flow/importFlow.test.js`, `src/flow/diagnostics/catalog.json`, `src/flow/diagnostics/guides/STORE_TYPE_MISMATCH.md`, `src/flow/diagnostics/guides.test.js`, `src/shell/ProjectNameDialog.jsx`, `src/shell/ProjectCard.jsx`, `src/shell/CardMenu.jsx`, `src/shell/HomePage.jsx`, `src/shell/useProject.js`, `e2e/views.js`, `src/shell/Header.jsx`, `src/shell/useHomepage.js`, `src/shell/useImportFlow.js`, `src/App.jsx`, `src/index.css`, `e2e/store.js`, `e2e/homepage.spec.js`, `e2e/project-type.spec.js`, `e2e/a11y.spec.js`, `plugin/server/aie-mcp.js`
**Invariants:** `npm test`, `npm run test:e2e`, `npm run check:plugin`

**Behavior:**

```gherkin
Feature: Choosing and seeing a project type

  Scenario: The create dialog preselects Software
    # Still passes if: the radios were in the order Office, Software
    Given the homepage
    When the user opens "New project"
    Then a "Project type" group shows Software and Office with Software selected
    And the line "Fixed after creation. To switch later, duplicate the project as the other type." describes the group

  Scenario: The picker resets on every open
    # Still passes if: the typed name were also kept between opens
    Given the user selected Office and cancelled the dialog
    When the user opens "New project" again
    Then Software is selected

  Scenario: A blank name keeps the chosen type
    # Still passes if: the problem text were worded differently
    Given the "New project" dialog with Office selected
    When the user creates with a blank name
    Then the dialog stays open with FILE_PROJECT_NAME_EMPTY shown and Office still selected

  Scenario: Rename shows no type control
    # Still passes if: the rename dialog title changed
    Given a saved software project
    When the user chooses Rename on its card
    Then the dialog has a name field and no project type control

  Scenario: Choosing a type by keyboard
    # Still passes if: focus started on the name field instead of the group
    Given the "New project" dialog is open with the name "Invoices" typed
    When the user tabs to the type group, presses Arrow Down, and presses Enter
    Then the project "Invoices" is created as an office project

  Scenario: The group has a visible label
    # Still passes if: the legend used a different font weight
    Given the "New project" dialog is open
    Then the text "Project type" is visible and is the group's accessible name

  Scenario: The dialog passes the accessibility scan
    # Still passes if: the dialog's heading level changed
    Given the "New project" dialog is open
    When the axe scan runs
    Then it reports no violations

  Scenario: Creating a project without touching the picker
    # Still passes if: the radio group were rendered as a select
    Given the "New project" dialog is open with Software selected
    When the user types "Checkout" and creates
    Then the project "Checkout" opens and the header shows "Software"

  Scenario: Creating an office project shows Office in the header
    # Still passes if: the new project opened with a different focus target
    Given the "New project" dialog is open
    When the user types "Invoices", selects Office and creates
    Then the project "Invoices" opens and the header shows "Office"

  Scenario: A card shows its project's type
    # Still passes if: the card's date format changed
    Given saved projects "Checkout" (software) and "Invoices" (office)
    When the homepage lists them
    Then the card "Checkout" reads "Checkout, Software" and the card "Invoices" reads "Invoices, Office"

  Scenario: A long name never hides the header badge
    # Still passes if: the name truncated with a different ellipsis
    Given an office project with a 200-character name, open on a 320-pixel-wide screen
    Then the header shows "Office" in full

  Scenario: A project saved before E2 shows Software and saves at 0.2.0
    # Still passes if: the stored file's exportedAt changed format
    Given the store holds a 0.1.0 file and an index entry, neither with a type
    When the homepage lists it
    Then its card shows "Software"
    When the user opens it
    Then the header shows "Software" and the stored file is unchanged
    When the user deletes a step
    Then the stored file is 0.2.0 with type software and its index entry has type software

  Scenario: Duplicate a software project as office
    # Still passes if: the copy's modified date were a second later
    Given a saved software project "Checkout" with three connected steps
    When the user chooses "Duplicate as office" on its card
    Then a new card "Checkout (office copy)" shows "Office"
    And the copy has a new id and the same steps, positions and connections
    And focus moves to the new card and "Duplicated Checkout as office" is announced
    And the card "Checkout" still shows "Software"

  Scenario: An office card offers only Duplicate as software
    # Still passes if: the menu item order changed
    Given a saved office project "Invoices"
    When the user opens its card menu
    Then the menu offers "Duplicate as software" and not "Duplicate as office"

  Scenario: Duplicate an office project as software
    # Still passes if: the copy's id format changed
    Given a saved office project "Invoices" with two steps
    When the user chooses "Duplicate as software" on its card
    Then a new card "Invoices (software copy)" shows "Software" with the same two steps
    And "Duplicated Invoices as software" is announced and "Invoices" still shows "Office"

  Scenario: Duplicate a project saved before E2 as office
    # Still passes if: the copy's modified date differed
    Given a stored project "Legacy" whose file and index entry have no type
    When the user opens its card menu
    Then the menu offers "Duplicate as office" and not "Duplicate as software"
    When the user chooses it
    Then a new card "Legacy (office copy)" shows "Office" and "Legacy" still shows "Software"

  Scenario: Duplicating twice gives two copies with the same name
    # Still passes if: the copies were listed in the other order
    Given a saved software project "Checkout"
    When the user chooses "Duplicate as office" on its card twice
    Then two cards "Checkout (office copy)" show "Office", each with its own id

  Scenario: Duplicate as fails to save
    # Still passes if: the problem were listed below the list instead of above
    Given every write to the browser store fails
    When the user chooses "Duplicate as office" on the card "Checkout"
    Then no new card appears, STORE_WRITE_FAILED is listed, and no success is announced
    And focus returns to the card's actions button
    And after a reload the homepage shows only "Checkout", still Software

  Scenario: Duplicate as on a card that cannot be opened is refused
    # Still passes if: the problem were listed below the list instead of above
    Given a card whose stored file cannot be opened
    When the user chooses "Duplicate as office" on it
    Then STORE_FILE_INVALID is listed and no copy is saved
    And the card still offers "Duplicate as office"

  Scenario: Homepage import keeps the file's type
    # Still passes if: the import also kept the file's id when free
    Given an office project file
    When the user imports it with "Import project"
    Then its new card shows "Office"

  Scenario Outline: Replace from a file of the other type is refused
    # Still passes if: the guide's help anchor changed
    Given a saved <target> project "Checkout", <where>
    When the user replaces it from a <file> project file
    Then no confirmation appears and the project's steps, name and type are as before
    And STORE_TYPE_MISMATCH is listed with the message naming the file's type and the project's type and saying to choose Import project on the homepage

    Examples:
      | target   | file     | where                    |
      | software | office   | listed on the homepage   |
      | software | office   | open in the project view |
      | office   | software | listed on the homepage   |
      | office   | software | open in the project view |

  Scenario: Replace an office project from an older file is refused
    # Still passes if: the edited notice also showed
    Given a saved office project "Invoices"
    When the user replaces it from a 0.1.0 project file
    Then no confirmation appears, nothing changes, and STORE_TYPE_MISMATCH is listed

  Scenario: Replace a software project from an older file works
    # Still passes if: the confirmation wording used curly quotes
    Given a saved software project "Checkout"
    When the user replaces it from a 0.1.0 project file and confirms
    Then the map is replaced, the id is kept, and the project still shows "Software"

  Scenario: Replace from a file of the same type works as before
    # Still passes if: the confirmation wording used curly quotes
    Given a saved office project "Invoices"
    When the user replaces it from another office project file and confirms
    Then the project's map and name are replaced, its id is kept, and it still shows "Office"

  Scenario: A file with an unknown type is rejected in the app with one problem
    # Still passes if: the message wording changed
    Given a 0.2.0 file whose project.type is "hardware"
    When the user imports it with "Import project", or replaces a saved project from it
    Then exactly one problem, FILE_PROJECT_TYPE_INVALID, is listed, and STORE_TYPE_MISMATCH is not
    And nothing is stored or changed
```

**Steps:**

#### Step 2.1: Type choice in the create dialog

**Complexity**: standard
**IMPLEMENT**: `homeFlow.js`'s create state gains `type` (set to the default on open, changed by a choice event, kept on rejection). `library.create(name, type)` passes it to `create_project`. `ProjectNameDialog.jsx` renders the group and the fixed-type line when given `type`; rename passes none.
**TEST**: `homeFlow` reducer tests (open resets, choice sets, rejection keeps); library test that the type reaches the command; e2e: "The create dialog preselects Software", "The picker resets on every open", "A blank name keeps the chosen type", "Rename shows no type control", "Choosing a type by keyboard", "The group has a visible label", "The dialog passes the accessibility scan". The keyboard scenario checks the created type through E1's `waitForStored` helper in `e2e/store.js`, not the badge.
**REFACTOR**: The radios render from `PROJECT_TYPES` and `projectTypeLabel`.
**Files**: `src/flow/homeFlow.js`, `src/flow/homeFlow.test.js`, `src/flow/projectLibrary.js`, `src/flow/projectLibrary.test.js`, `src/shell/ProjectNameDialog.jsx`, `src/shell/useHomepage.js`, `e2e/homepage.spec.js`, `e2e/project-type.spec.js`, `e2e/a11y.spec.js`
**Covers**: AC11, AC12, AC13, AC19
**Commit**: `feat: choose software or office when creating a project`

#### Step 2.2: Type badge on cards and in the header

**Complexity**: standard
**IMPLEMENT**: `projectStore.save` writes `type` into the index entry (`adapter.put({ id, name, modifiedAt, type })`) on every save. `homepageView.js` adds the card's type label through `typeOf`. `ProjectCard.jsx` puts it in the card's text after the name; `Header.jsx` shows it after the open project's name, with the name truncating first. Add a pre-E2 seeding helper (0.1.0 file and an index entry without `type`) to `e2e/store.js`.
**TEST**: Library test that every save writes the type into the index entry; view tests for a missing and an unknown index type (both Software); e2e: "Creating a project without touching the picker", "Creating an office project shows Office in the header", "A card shows its project's type", "A long name never hides the header badge", "A project saved before E2 shows Software and saves at 0.2.0".
**REFACTOR**: One label path for card and header.
**Files**: `src/flow/projectStore.js`, `src/flow/projectStore.test.js`, `src/flow/projectLibrary.js`, `src/flow/projectLibrary.test.js`, `src/flow/homepageView.js`, `src/flow/homepageView.test.js`, `src/shell/ProjectCard.jsx`, `src/shell/Header.jsx`, `src/App.jsx`, `src/index.css`, `e2e/store.js`, `e2e/project-type.spec.js`
**Covers**: AC1, AC11, AC14
**Commit**: `feat: show the project type on cards and in the header`

#### Step 2.3: Duplicate as the other type

**Complexity**: standard
**IMPLEMENT**: E1's `library.duplicate(id)` takes `{ type }`; with it, the copy goes through `convertProjectType` and the type suffix, is validated, then saved. The source type comes from the opened stored file. `ProjectCard.jsx` adds the one item for the other type on every card; on a file that cannot be opened it is refused with `STORE_FILE_INVALID` (Q 2026-12-05). `homeFlow.js` focuses the new card and announces "Duplicated <name> as <type>".
**TEST**: Library tests (copy equals source apart from id, name, type and `modifiedAt`; source unchanged; copy of a copy; pre-E2 source; copy passes the validator; failed write leaves no copy); e2e: the seven duplicate scenarios.
**REFACTOR**: No second copy path: plain Duplicate and Duplicate as share one function; the suffixes are constants.
**Files**: `src/flow/projectLibrary.js`, `src/flow/projectLibrary.test.js`, `src/flow/homeFlow.js`, `src/flow/homeFlow.test.js`, `src/shell/CardMenu.jsx`, `src/shell/useHomepage.js`, `e2e/project-type.spec.js`
**Covers**: AC15, AC16
**Commit**: `feat: duplicate a project as the other type`

#### Step 2.4: Refuse a replace from a file of the other type

**Complexity**: standard
**IMPLEMENT**: Add `STORE_TYPE_MISMATCH` (message as in Design decisions) and its guide ("No tool repairs this." marker; import the file as a new project; files saved before project types count as Software). Add `checkReplaceType` to `importFlow.js`, run on `fileParsed` before the confirm. `useImportFlow` passes the target's type from the opened file for card and header replaces. Rebuild with `npm run build:plugin`.
**TEST**: Reducer tests (other type refused with no pending confirm; same type reaches the confirm; an upgraded 0.1.0 file counts as software in both directions; a target with no type reads as software, as a project saved before project types does); a catalog test that all three E2 codes have entries and guides, and that the `STORE_TYPE_MISMATCH` guide says files saved before project types count as Software; e2e: the remaining replace and import scenarios, asserting the confirm dialog never appears.
**REFACTOR**: The check is one pure function; header and card reach it through the shared `useImportFlow`.
**Files**: `src/flow/importFlow.js`, `src/flow/importFlow.test.js`, `src/flow/diagnostics/catalog.json`, `src/flow/diagnostics/guides/STORE_TYPE_MISMATCH.md`, `src/flow/diagnostics/guides.test.js`, `src/shell/useImportFlow.js`, `plugin/server/aie-mcp.js`, `e2e/project-type.spec.js`
**Covers**: AC3, AC10, AC17, AC18
**Commit**: `feat: refuse replacing a project with a file of the other type`

## Parallelization

```mermaid
graph TD
  S0[Slice 0 Re-check] --> S1[Slice 1 Save file and command]
  S1 --> S2[Slice 2 Type in the app]
```

| Wave | Slices (parallel) |
| ---- | ----------------- |
| 1    | 0                 |
| 2    | 1                 |
| 3    | 2                 |

## Complexity Classification

| Rating     | Criteria                                                                         | Review depth                                        |
| ---------- | -------------------------------------------------------------------------------- | --------------------------------------------------- |
| `trivial`  | Single-file rename, config change, typo fix, documentation-only                  | Skip inline review; covered by final `/code-review` |
| `standard` | New function, test, module, or behavioral change within existing patterns        | Spec-compliance + relevant quality agents           |
| `complex`  | Architectural change, security-sensitive, cross-cutting concern, new abstraction | Full agent suite including opus-tier agents         |

## Pre-PR Quality Gate

- [ ] `npm test` passes
- [ ] `npm run test:e2e` passes, including the D1 gates
- [ ] `npm run lint` and `npm run format:check` pass
- [ ] `npm run check:plugin` passes
- [ ] `npm run test:coverage` at the current bar
- [ ] `/code-review` passes
- [ ] Reviewer sign-off on every change under `src/flow/schema/fixtures/expected/`
- [x] `docs/specs/project-type.md` updated with AC18 and AC19
- [x] `CHANGELOG.md` entry

## Risks & Open Questions

- **R rules, accepted by the user 2026-11-22:** R1 (AC18), the refusal message names both types and the guide says pre-type files count as Software. R2 (AC19), one line in the create dialog: "Fixed after creation. To switch later, duplicate the project as the other type." (the spec had logged "no hint text" as an inference).
- Slice 1 does not need E1 and could ship first. Recommend no: E1 also edits `commands/index.js`, `llms.txt`, parity and the bundle (`rename_project`), so building after it avoids a rebase of the schema bump.
- Step 1.2 is wide by necessity: the shape, parity and JSON Schema tests fail unless the field, schema, validator, command argument and fixtures change together. Step 1.1 moves the test literals first so 1.2's diff is the real change.
- If the MCP SDK checks the `enum` before the host, Step 1.2 drops it (see Design decisions); AC7 stays as written.
- E3a is schema-serial with E2. If E3a's bump lands first, Step 0.1 renumbers this bump.
- If N17's help frame is on `main` at Step 0.1, a Step 2.5 adds the project-type help page; otherwise N17 adds it (row 10).
- Duplicate as lives only on cards (card scope). A user in the project view reaches it through the homepage; the fixed-type line in the dialog says how.

## Plan Review Summary

Plan tier: complex (3 waves, a complex step, a schema bump). Reviewers: Acceptance, Design, UX, Strategic, Parallelization.

- **Resolved blocker**: Slice 1 - `project.type` was not carried through the in-memory project (starter, import reducer, replacement, header), so exports and replaces would drop it (design). Now named in Design decisions and Step 1.2, with a same-type replace scenario.
- **Resolved blocker**: Slice 1 - unit fixtures that hand-write `project: { id, name }` were missing from Step 1.2 and would fail the required rule (design). Step 1.1 moves them onto one builder; e2e 0.1.0 shapes added to Step 1.2.
- **Resolved blocker**: Slice 2 - no scenario created a Software project in the UI, and "required" could not be checked (acceptance). Added the default-create scenario; AC11 now says exactly one option is always selected.
- Warnings applied: Step 1.1 no longer leaves a create-then-drop state (strategic, acceptance); badge assertions moved to Step 2.2 and steps name their scenarios (strategic, acceptance); one-way rollback stated (strategic); type source is the opened file, the index is a cache, one `typeOf` fallback (design, strategic); the hop hardcodes the pre-0.2.0 meaning (design); `duplicate(id, { type })` with `convertProjectType` instead of a second method (design); MCP-level bad-type and unsaved-changes order (design, acceptance); picker state in `homeFlow` (design); AC8 test is registry-driven (acceptance); schemaVersion asserted on MCP save and pre-E2 re-save (acceptance); untrusted value and wider examples (acceptance); both replace directions, the 0.1.0 allowed case and the bad-type single problem (acceptance); 0.1.0 schema unchanged (acceptance); split multi-assertion scenarios and fixed falsifiers (acceptance); Slice 0 checklist and blocked note (acceptance, strategic); refusal message names both types (UX, AC18); fixed-type line (UX, AC19); card text includes the badge and the header badge never truncates (UX); copy-of-copy and same-name copies stated (UX, acceptance).
- Not applied: Duplicate as in the header menu (UX warning; the card fixes the surface to the card menu).
- Parallelization: approve; strictly linear waves, no collisions.
- Second pass: Acceptance and Design approve with no blockers. Applied: the guide-text check for AC18, the keyboard scenario uses E1's `waitForStored`, Step 1.1 first checks that the 0.1.0 validator ignores unknown fields. Build note: Step 0.1 confirms E1's open-from-store path and `getCurrentProject` can carry `type`.

## Build Progress

### Slices (grouped by wave)

#### Wave 1

- [x] Slice 0: Re-check E1's seams after it merges
  - [x] Step 0.1: Rebase and re-check

#### Wave 2

- [x] Slice 1: Project type in the save file, the command and MCP
  - [x] Step 1.1: Type module and one test-project builder
  - [x] Step 1.2: Schema 0.2.0, project.type and the create_project argument

#### Wave 3

- [x] Slice 2: Type in the app
  - [x] Step 2.1: Type choice in the create dialog
  - [x] Step 2.2: Type badge on cards and in the header
  - [x] Step 2.3: Duplicate as the other type
  - [x] Step 2.4: Refuse a replace from a file of the other type
