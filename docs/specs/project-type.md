<!-- spec-version: 14.2.0 -->

# Spec: E2 Project type

Source: issue #28 (the source of truth for the item), row 9 of `plans/mvp-order.md`, the E2 card in `plans/mvp-cards.md` (its defaults are accepted by the user), the product plan `docs/product/ai-enabler-plan.md` (E2 and the data model), `docs/schema-versioning.md`, and E1's spec `docs/specs/homepage.md` (approved, not built), whose create dialog and cards E2 extends. Stakeholder decisions are marked **Q**; the card's accepted decisions are marked **C**.

**Status:** gate passed 2026-11-22. The user accepted the three open decisions (D-1 to D-3) as recommended. Plan review added AC18 and AC19, accepted by the user 2026-11-22 with the plan.

**Prototype:** declined. The picker is a small addition to E1's approved create dialog.

## Intent Description

Today every project is a software value stream, though the product serves office value streams too. The product plan keeps one data model for both, with a domain profile that later switches extras on (DORA, takt, FTE, systems per box).

This change adds the project type, `software` or `office`, chosen once when the project is created. It is a save-file field (`project.type`), so the schema moves to 0.2.0, and a file from 0.0.0 or 0.1.0 opens as a software project. The user picks the type in E1's create dialog, with Software preselected. An AI tool picks it with an optional `type` argument on `create_project`, which defaults to `software` so current clients keep working.

The type cannot change later (issue #28 default). To get the other type, the user duplicates the project as the other type from its card. Each card and the project header show the type. The type adds no profile extras yet, and the office-to-software link is Phase 3.

## Architecture Specification

**Scope**

- In: `project.type` in the save file, schema 0.2.0 with its fixtures, upgrade hop and JSON Schema; the `type` argument on `create_project` and its MCP tool; `llms.txt`; the type picker in E1's create dialog; the type badge on each card and in the project header; "Duplicate as office" or "Duplicate as software" on each card; three catalog codes with guides; refusing a replace from a file of the other type; the plugin rebuild.
- Out: profile extras (DORA, takt and pitch, FTE capacity, systems per box, the software box library, GitHub bindings), the office-to-software link (Phase 3), any command that changes the type, a type filter or sort on the homepage, usage events.

**Components** (named for responsibility; `/plan` chooses files)

1. **Type values.** One pure module in `src/flow/` holds the values `software` and `office`, their labels "Software" and "Office", and the default `software`. Every other component reads them from it.
2. **Save file.** `project.type` joins `PROJECT_FIELDS` in `projectFile.js`, so the in-memory project, the export and the stored file carry it.
3. **Schema 0.2.0.** `version.js` adds `0.2.0` and makes it current. A hop `0.1.0 → 0.2.0` in `upgrades.js` sets `project.type` to `software`, and keeps every other field. New fixtures `0.2.0.json` and `0.2.0-marked.json`, their expected snapshots, and regenerated snapshots for 0.0.0 and 0.1.0. `public/schema/project-0.2.0.json` is added alongside `project-0.1.0.json`, which stays published unchanged at its URL; every hard-coded schema path `docs/schema-versioning.md` step 5 lists points at 0.2.0.
4. **Validator.** A project rule in `validate.js` rejects a `project.type` that is missing or not one of the two values, with a new `FILE_` code (name chosen in `/plan`). **Q D-1**
5. **Command.** `create_project` accepts `type`, optional, default `software`. A `type` that is not one of the two values rejects the command with a new `CMD_` code, and the call reports one problem for the one mistake.
6. **MCP and docs.** The `create_project` tool lists `type`; its description and `public/llms.txt` give the field, its two values, the default, and that no tool changes it. `llms.txt` and `AGENTS.md` name schema 0.2.0. `npm run build:plugin` regenerates `plugin/`. The skills' "Supported schema major: 0" stays.
7. **Create dialog** (E1). A required radio group "Project type" with Software and Office, Software selected when the dialog opens. Create passes the choice to `create_project`. The rename dialog has no picker.
8. **Badge.** Each card and the project header show the type label. The store's index entry gains `type`, so the list needs no file reads; an index entry without `type` shows Software.
9. **Duplicate as the other type.** A store operation (E1), not a command: it copies the project like E1's Duplicate, with a new id, the other type and the name "<name> (office copy)" or "<name> (software copy)". **Q D-3**
10. **Replace type check.** Replace from file (card and header) refuses a file whose type differs from the project's, with a new code whose message says to use "Import project" on the homepage. **Q D-2**
11. **Catalog and guides.** The three codes join `catalog.json` with a guide each, in D2's format.

**Constraints**

- Follow `.claude/CLAUDE.md`: functional ES modules, logic in `src/flow/` with colocated Vitest tests, thin React.
- No runtime dependency.
- Released fixtures `0.0.0.json`, `0.1.0.json` and `0.1.0-marked.json` do not change. Changes under `fixtures/expected/` need reviewer sign-off.
- Problem messages never hold a project name or a raw `type` value; those go in `untrusted`.
- E2 is schema-serial with E3a: one schema bump in flight at a time. PRs that touch `src/flow` or `mcp/` merge one at a time (bundle rule).

**Dependencies**

- Merged: N13, E13 PR1–PR3, D1.
- Needed before build: E1 (dialog, cards, store, header), and through E1, R4 and D2 (guide format and its tests).
- Help: if N17's frame merges before E2, E2 adds a project-type help page; if not, N17 adds it (row 10).

## Acceptance Criteria

Citations: **I** = issue #28, **C** = E2 card or row 9, **P** = product plan, **V** = `docs/schema-versioning.md`, **S** = E1 spec, **Q** = stakeholder decision, **inference** = Ambiguity Log.

**Save file and schema**

1. Every file E2 writes (an export, an MCP save, and a store write after an accepted change) has `schemaVersion` `0.2.0` and a `project.type` of `software` or `office`. Pass: unit test on `toProjectFile`; shape test against `0.2.0.json`. (C; P data model "type (software, office)")
2. A 0.0.0 or 0.1.0 file opens as a software project and keeps every other field. Pass: upgrade snapshots for every released fixture. (C **accepted**)
3. A file whose `project.type` is missing or is not `software` or `office` is rejected with the new `FILE_` code, which names the field and the two values. Pass: validator unit tests for missing, unknown and non-string. (C "unknown project type (validator)"; Q D-1)
4. `public/schema/project-0.2.0.json` lists `project.type` with the two values, the parity test maps `project.type` to `create_project.type`, and `jsonSchema.test.js` passes. Pass: `npm test`. (C; V step 5)
5. The release follows `docs/schema-versioning.md`: fixtures, hop, snapshots, schema paths, `llms.txt`, plugin rebuild. Pass: `upgrades.test.js`, `npm run check:plugin`. (V)

**Command and MCP**

6. `create_project` with no `type` makes a software project. With `type` `office` it makes an office project. Pass: command unit tests. (C default)
7. `create_project` with any other `type` changes nothing and reports exactly one problem, the new `CMD_` code. Pass: command unit test. (C "invalid type argument (command)"; inference for "exactly one")
8. No command or MCP tool that acts on the open project changes `project.type`. `open_project`, `create_project` and replace load or start a different project and are covered by their own criteria. Pass: unit test over the command registry and MCP tool list, each tool with a fixed set of valid arguments. (I; C; Q 2026-12-05)
9. The `create_project` tool and `llms.txt` list `type`, its values, the default `software`, and that it cannot change. Pass: `mcp/tools.test.js`, `mcp/docs.test.js`. (C)
10. The three new codes are in `catalog.json` with a guide each, and D2's guide tests pass. Pass: D2's `guides.test.js`. (C)

**Create dialog**

11. E1's create dialog has a required "Project type" radio group with Software and Office, Software selected each time the dialog opens. Create passes the choice to `create_project`, and the new project has that type. Pass: e2e for both types. (C **accepted**)
12. The rename dialog shows no type control. Pass: e2e. (I "can't change type"; inference)
13. The radio group is keyboard operable, has a visible group label, and the dialog passes the axe scan. Pass: e2e. (S AC28)

**Badge**

14. Each card and the project header show "Software" or "Office". A stored project from before E2 shows "Software". Pass: e2e; unit test on the index entry. (C; inference)

**Duplicate as the other type**

15. A software project's card menu has "Duplicate as office"; an office project's has "Duplicate as software". It saves a copy with a new id, the other type, the same steps, positions and connections, and the name "<name> (office copy)" or "<name> (software copy)". Focus and announcement follow E1's Duplicate (S AC16). The original does not change. Pass: unit test; e2e, including focus. (I; C; Q D-3)
16. A card whose file cannot be opened still offers it, as E1 offers every action (the list reads only the index). Choosing it is refused with `STORE_FILE_INVALID` and saves nothing, like plain Duplicate. Pass: unit test; e2e. (S; Q 2026-12-05, supersedes "does not offer it")

**Import and replace**

17. Homepage import keeps the file's type. Replace from file, on a card or in the header, with a file of the other type changes nothing and reports the new replace code, whose message says to use "Import project" on the homepage. A file of the same type replaces as E1 AC18 and AC29 say. Pass: unit test on the import reducer; e2e for the card and the header. (inference; Q D-2)

**Added at plan review (accepted 2026-11-22)**

18. The `STORE_TYPE_MISMATCH` message names both types, the file's and the project's, and says to choose Import project on the homepage. Its guide says that files saved before project types count as Software. Pass: unit test on the message; e2e reads it; guide test. (Q 2026-11-22)
19. The create dialog shows one line under the "Project type" group, tied to it: "Fixed after creation. To switch later, duplicate the project as the other type." Pass: e2e. (Q 2026-11-22; supersedes the "no hint text" inference)

## Glossary

| Term                           | Definition                                                               | Status       | Source                        |
| ------------------------------ | ------------------------------------------------------------------------ | ------------ | ----------------------------- |
| Project type                   | `project.type`, `software` or `office`, set at creation and fixed        | `verified`   | Issue #28; E2 card (accepted) |
| Domain profile                 | The extras a type switches on; none in E2                                | `verified`   | Product plan; E2 card         |
| Type badge                     | The type label on a card and in the project header                       | `unverified` | E2 card                       |
| Duplicate as office / software | A store operation that copies a project with the other type and a new id | `unverified` | Issue #28; E2 card            |

## Ambiguity Log

| Decision                                                   | Classification               | Resolved By | Rationale / Answer                                                                                                                                                                 |
| ---------------------------------------------------------- | ---------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Type for files without one (older versions)                | `requires-stakeholder-input` | human       | Accepted (C): the hop sets `software`.                                                                                                                                             |
| `type` on `create_project`                                 | `requires-stakeholder-input` | human       | Accepted (C): optional, default `software`.                                                                                                                                        |
| Picker default                                             | `requires-stakeholder-input` | human       | Accepted (C): Software preselected.                                                                                                                                                |
| Can the type change                                        | `requires-stakeholder-input` | human       | Accepted (I, C): no; duplicate as the other type.                                                                                                                                  |
| Profile extras now                                         | `requires-stakeholder-input` | human       | Accepted (C): none.                                                                                                                                                                |
| Cross-project link                                         | `requires-stakeholder-input` | human       | Accepted: Phase 3.                                                                                                                                                                 |
| **D-1** A 0.2.0 file with no `project.type`                | `requires-stakeholder-input` | human       | Accepted 2026-11-22: invalid, reported by the same `FILE_` code as an unknown type. Rejected: treat it as software (field optional at 0.2.0).                                      |
| **D-2** Replace from file with a file of the other type    | `requires-stakeholder-input` | human       | Accepted 2026-11-22: refuse, with a problem that says to use "Import project" on the homepage. Rejected: take the file's type; keep the project's type.                            |
| **D-3** Name of a duplicate as the other type              | `requires-stakeholder-input` | human       | Accepted 2026-11-22: "<name> (office copy)" or "<name> (software copy)". Rejected: "<name> (copy)".                                                                                |
| Labels "Software" and "Office"; group label "Project type" | `inferable`                  | inference   | The issue and card use these words. The "no hint text" part is superseded by AC19.                                                                                                 |
| Type in the store index; missing means Software            | `inferable`                  | inference   | E1's list reads only the index, so the badge needs the type there. An old entry follows the "no type means software" rule.                                                         |
| Duplicate as is a store operation, not an MCP tool         | `inferable`                  | inference   | E1 classes Duplicate as a store operation. An AI can create an office project with `create_project`.                                                                               |
| Third code for the replace refusal                         | `inferable`                  | inference   | D-2 needs a problem to show; every app failure has a catalog code and guide (E1).                                                                                                  |
| One problem for a bad `type` argument                      | `inferable`                  | inference   | E13 reports each mistake once; the validator code would repeat the command's.                                                                                                      |
| Rename dialog has no picker                                | `inferable`                  | inference   | The type is fixed.                                                                                                                                                                 |
| Skills unchanged                                           | `inferable`                  | inference   | A minor bump keeps major 0, so "Supported schema major: 0" stays (C "Skills declare schema major 0").                                                                              |
| Help page                                                  | `inferable`                  | inference   | Row 10: E2's help page lands in whichever of E2 and N17 merges second.                                                                                                             |
| CRUD: project type                                         | `inferable`                  | inference   | Create (AC6, AC11), read (AC14, AC9), update: none by design (AC8, AC12), delete: with the project (E1).                                                                           |
| Auth, authorization                                        | `inferable`                  | inference   | Static site, no accounts.                                                                                                                                                          |
| Audit and logging                                          | `inferable`                  | inference   | D1's sink records both new codes; raw values stay in `untrusted`.                                                                                                                  |
| Error handling                                             | `inferable`                  | inference   | Bad or missing file value (AC3), bad argument (AC7), replace mismatch (AC17).                                                                                                      |
| Plan-review rules (AC18, AC19); Duplicate as on cards only | `requires-stakeholder-input` | human       | Accepted 2026-11-22 with the plan: the refusal names both types with the pre-type note; the dialog shows the fixed-type line; Duplicate as stays in the card menu, not the header. |

## Consistency Gate

- [x] Intent is unambiguous
- [x] Every behavior/goal maps to an acceptance criterion
- [x] Architecture constrains without over-engineering
- [x] Terminology consistent across artifacts
- [x] No contradictions between artifacts
- [x] Every gap/ambiguity finding is logged — inferable with rationale or resolved by human
