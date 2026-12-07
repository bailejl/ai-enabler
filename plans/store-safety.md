# Plan: Project store safety (#54, #56, #57)

**Created**: 2026-12-05
**Branch**: fix/store-safety
**Status**: implemented
**Gherkin persistence**: plan-file-only
**Spec**: `docs/specs/homepage.md`, `docs/specs/project-type.md`
**Examination**: not-applicable
Reason: the standing rule is that `/code-review` and CI gate the PR.

## Goal

Stop one tab from silently undoing another tab's delete, rename or save (#54), make "Replace from file" replace the card the file was chosen for (#56), and stop a tab left open from before a deploy from writing projects without fields it does not know (#57). Each bug already has a failing test (triage record `.dev-team-reports/triage/store-safety-54-56-57.md`); the steps that cover AC1, AC2, AC4, AC7 and AC8 turn them green.

Approach stances:

- Scope: the three issues only. No live sync of map edits between tabs; a tab that falls behind is told and stops saving, it is not merged.
- `src/flow/` holds the decisions (conditional-write rules, notice text); `src/shell/` holds IndexedDB, `BroadcastChannel` and React wiring.
- This changes an accepted E1 decision ("two tabs: last write wins, help says so", homepage AC27). The spec is updated to match.

## Acceptance Criteria

- [x] AC1 (#54): a save from a tab whose last-seen revision of a project differs from the stored one is refused with `STORE_CHANGED_ELSEWHERE` and stores nothing
- [x] AC2 (#54): a save of a project deleted in another tab is refused with `STORE_DELETED_ELSEWHERE` and does not bring it back
- [x] AC3 (#54): the revision check and the write run in one IndexedDB transaction; the memory adapter and the shared store contract (`storeContract.js`) cover the same rules
- [x] AC4 (#54): rename reads, changes and writes in one queued store step; a save from another tab between the read and the write makes the rename fail with `STORE_CHANGED_ELSEWHERE`
- [x] AC5 (#54): after any write or delete, other tabs are told over `BroadcastChannel`; the homepage reloads its list, and a project view whose project changed or was deleted shows a lasting notice and stops saving
- [x] AC6 (#54): the help line "With one project open in two tabs, the last change wins." is replaced by "With one project open in two tabs, a tab that falls behind asks you to reload before it saves again.", with `e2e/help-pages.spec.js` asserting it (the help-frame work moved the line to `src/shell/help/ProjectsPage.jsx`)
- [x] AC7 (#56): a card's "Replace from file" uses the card chosen for that file; a later card pick whose file is still being chosen or was cancelled does not change it
- [x] AC8 (#57): `STORE_LAYOUT.version` is 2, so opening the app closes the database in tabs from older builds and their saves fail
- [x] AC9 (#57): a unit test maps each save-file schema version to a database version and fails when `CURRENT_SCHEMA_VERSION` has no entry, so the next schema change forces a database bump
- [x] AC10 (#57): when this build's connection is closed by a newer version, it shows a lasting "This tab is out of date. Reload the page to keep saving." notice, and saves report `STORE_TAB_OUTDATED`. While a save of the open project has failed, "Not saved in this browser. Export to keep your work." follows it in the same notice (homepage AC32). A connection the browser closes itself (site data cleared) is not "out of date": its calls report `STORE_UNAVAILABLE`
- [x] AC11: each new catalog code has a repair guide (the D2 guide gate)

## Slices

### Slice 1: Replace from file keeps its card (#56)

**Depends-on:** none
**Files:** `src/shell/useHomepage.js`, `e2e/homepage.spec.js`

```gherkin
Scenario: A second card pick does not take over a file that is still loading
  # Still passes if: the second card's picker is used later for its own file
  Given cards "Checkout" and "Invoices" and a file still loading for "Checkout"
  When "Replace from file" is picked on "Invoices" and its picker is closed
  Then the confirmation asks "Replace Checkout with Payments?"
  And confirming replaces "Checkout" and leaves "Invoices" unchanged
```

**Steps:**

#### Step 1.1: Bind the replace target when the file is chosen

**Complexity**: standard
**IMPLEMENT**: `replaceFromFile(file)` copies the menu's chosen target into the target the import flow reads, at the moment the file is handed over; later menu picks change only the menu's target. The import reducer and the E1 replace tests stay as they are.
**TEST**: the red e2e "a file still loading replaces the card it was chosen for, not one picked after it" passes; E1 replace tests stay green.
**Files**: `src/shell/useHomepage.js`, `e2e/homepage.spec.js`
**Covers**: AC7
**Commit**: `fix: replace the card a file was chosen for (#56)`

### Slice 2: Older tabs stop writing (#57)

**Depends-on:** none
**Files:** `src/flow/storeLayout.js`, `src/flow/storeLayout.test.js`, `src/shell/indexedDbAdapter.js`, `src/flow/projectStore.js`, `src/flow/storeStatus.js`, `src/shell/StoreProvider.jsx`, catalog and guide for `STORE_TAB_OUTDATED`, `e2e/store.spec.js`

```gherkin
Scenario: A tab from an older build cannot save after this build opens
  # Still passes if: the old tab's own message is the generic "Not saved"
  Given a tab holding the database at version 1
  When this build opens the app in another tab
  Then the old tab's next save is refused

Scenario: The database version follows the save-file schema version
  # Still passes if: two schema versions share one database version
  Given the current save-file schema version
  When the schema-to-database map is checked
  Then it has an entry equal to the database version

Scenario: This build tells the user when a newer build takes over
  # Still passes if: the notice wording differs from the plan
  Given the app is open
  When another tab opens the database at a higher version
  Then a lasting notice says the tab is out of date
  And the next save reports STORE_TAB_OUTDATED
```

**Steps:**

#### Step 2.1: Database version 2, tied to the schema version

**Complexity**: standard
**IMPLEMENT**: `STORE_LAYOUT.version` 2; a `DATABASE_VERSION_FOR_SCHEMA` map in `storeLayout.js`.
**TEST**: red e2e "a tab left open from before project types cannot save over a typed project" passes; unit test fails when `CURRENT_SCHEMA_VERSION` has no map entry or the entry differs from `STORE_LAYOUT.version`.
**Files**: `src/flow/storeLayout.js`, `src/flow/storeLayout.test.js`, `e2e/store.spec.js`
**Covers**: AC8, AC9
**Commit**: `fix: close older tabs' database on deploy (#57)`

#### Step 2.2: Out-of-date tab notice

**Complexity**: standard
**IMPLEMENT**: on `versionchange` the adapter marks itself closed; later calls reject with a tagged error the store maps to `STORE_TAB_OUTDATED`; the store status shows the lasting notice. Catalog entry and repair guide.
**TEST**: unit test on the store mapping; e2e opens version 3 from a second page and sees the notice.
**Files**: `src/shell/indexedDbAdapter.js`, `src/shell/storeAdapter.js` (passes `onOutdated` through), `src/flow/projectStore.js`, `src/flow/projectStore.test.js`, `src/flow/storeStatus.js`, `src/shell/StoreProvider.jsx`, `src/flow/diagnostics/catalog.json`, `src/flow/diagnostics/guides/STORE_TAB_OUTDATED.md`, `e2e/store.spec.js`
**Covers**: AC10, AC11
**Commit**: `feat: tell an out-of-date tab to reload`

### Slice 3: Conditional writes (#54 core)

**Depends-on:** none
**Files:** `src/flow/projectStore.js`, `src/flow/memoryStoreAdapter.js`, `src/flow/storeContract.js`, `src/shell/indexedDbAdapter.js`, `src/flow/projectLibrary.js`, catalog and guides, tests

```gherkin
Scenario: A stale tab's save does not undo a rename
  # Still passes if: the refused save's problem lists the old name
  Given tab B opened "Checkout" and tab A renamed it "Payments"
  When tab B saves
  Then the save is refused with STORE_CHANGED_ELSEWHERE
  And the stored name is "Payments"

Scenario: A stale tab's save does not bring back a deleted project
  # Still passes if: the problem names no project
  Given tab B opened "Checkout" and tab A deleted it
  When tab B saves
  Then the save is refused with STORE_DELETED_ELSEWHERE
  And no project is stored

Scenario: A save between a rename's read and write fails the rename
  # Still passes if: the editor tab's save is the one stored
  Given tab A's rename has read "Checkout"
  When tab B saves before the rename writes
  Then the rename fails with STORE_CHANGED_ELSEWHERE
  And tab B's save is kept

Scenario: Both adapters check and write in one step
  # Still passes if: the adapter also returns the new modifiedAt
  Given a stored project at revision 3
  When a put expects revision 2
  Then the adapter reports a conflict and the stored text is unchanged
```

**Steps:**

#### Step 3.1: Revision and conditional put in both adapters

**Complexity**: complex
**IMPLEMENT**: the index entry gains `revision` (integer, +1 per write; missing counts as 0). `modifiedAt` stays for display; it is not the check, since two tabs can write in the same millisecond. `put(entry, text, { expectedRevision })` (`null` = must not exist, omitted = unconditional) reads the entry and writes in one transaction, resolving `{ revision }` or `{ conflict: 'changed' | 'missing' }`. The shared contract covers it.
**TEST**: `storeContract.js` cases, run by the memory adapter unit tests and the IndexedDB contract e2e.
**Files**: `src/flow/memoryStoreAdapter.js`, `src/flow/storeContract.js`, `src/shell/indexedDbAdapter.js`, `src/flow/memoryStoreAdapter.test.js`
**Covers**: AC3
**Commit**: `feat: conditional writes in the store adapters`

#### Step 3.2: The store refuses stale saves

**Complexity**: complex
**IMPLEMENT**: each store remembers the revision it last saw per id (from read and its own writes; a list does not count, so a homepage list never vouches for a save). `save` passes it; unseen ids expect "must not exist". Conflicts map to `STORE_CHANGED_ELSEWHERE` / `STORE_DELETED_ELSEWHERE` (catalog and guides). Replace from file and delete skip the revision check; replace still refuses a deleted project.
**TEST**: red tests "does not bring back a project deleted in another tab" and "does not undo a rename made in another tab" pass; store unit tests for each code.
**Files**: `src/flow/projectStore.js`, `src/flow/projectStore.test.js`, `src/flow/projectLibrary.js`, `src/flow/projectLibrary.test.js`, `src/flow/diagnostics/catalog.json`, `src/flow/diagnostics/guides/STORE_CHANGED_ELSEWHERE.md`, `src/flow/diagnostics/guides/STORE_DELETED_ELSEWHERE.md`
**Covers**: AC1, AC2, AC11
**Commit**: `fix: refuse a save that would undo another tab (#54)`

#### Step 3.3: Rename as one queued step

**Complexity**: standard
**IMPLEMENT**: `store.update(id, change)` reads, changes and writes conditionally in one queue turn; `library.rename` uses it. Duplicate writes a new id with "must not exist" and is unchanged.
**TEST**: red test "does not overwrite a save another tab made between a rename read and its write" passes.
**Files**: `src/flow/projectStore.js`, `src/flow/projectLibrary.js`, `src/flow/projectLibrary.test.js`
**Covers**: AC4
**Commit**: `fix: rename in one store step (#54)`

### Slice 4: Tell the other tabs (#54 UX)

**Depends-on:** Slice 3
**Files:** `src/shell/storeChannel.js` (new), `src/shell/StoreProvider.jsx`, `src/shell/useHomepage.js`, `src/shell/useStoreTabs.js` (new), `src/shell/StoreNotice.jsx`, `src/flow/storeStatus.js`, `src/flow/storeBroadcast.js` (new), `src/shell/help/ProjectsPage.jsx`, `e2e/help-pages.spec.js`, `e2e/two-tabs.spec.js` (new), `docs/specs/homepage.md`, `docs/specs/help-frame.md`

```gherkin
Scenario: The homepage follows another tab's changes
  # Still passes if: the list reloads twice
  Given the homepage is open in tab A
  When tab B renames "Checkout" to "Payments"
  Then tab A lists "Payments" without a reload

Scenario: An open project changed elsewhere stops saving and says so
  # Still passes if: the notice also shows a Reload button
  Given "Checkout" is open in tab B
  When tab A deletes "Checkout"
  Then tab B shows that the project was deleted in another tab
  And tab B's next edit is not saved and Export still works

Scenario: The help menu describes two open tabs
  # Still passes if: the line is in a different position in the list
  Given the help menu is open
  Then it says a tab that falls behind asks you to reload before it saves again
```

**Steps:**

#### Step 4.1: Broadcast writes and refresh the homepage

**Complexity**: complex
**IMPLEMENT**: after each write or delete the store's shell wrapper posts `{ id, deleted }` on `BroadcastChannel('ai-enabler-store')` (a receiving tab asks its own store whether the project it read is still current, so the message carries no revision); the homepage reloads its list on any message. No channel: conditional writes still refuse.
**TEST**: `e2e/two-tabs.spec.js` (two pages, one context).
**Files**: `src/shell/storeChannel.js`, `src/shell/StoreProvider.jsx`, `src/shell/useHomepage.js`, `e2e/two-tabs.spec.js`
**Covers**: AC5
**Commit**: `feat: other tabs follow store changes (#54)`

#### Step 4.2: Project view notice, help line and spec

**Complexity**: complex
**IMPLEMENT**: a project view whose project changed or was deleted elsewhere shows a lasting notice and stops saving; edits stay on the map and Export works. Replace the help line; update homepage AC27 and the decision table.
**TEST**: `e2e/two-tabs.spec.js` notice cases; `e2e/help-pages.spec.js` help line.
**Files**: `src/shell/StoreNotice.jsx`, `src/flow/storeStatus.js`, `src/flow/storeBroadcast.js`, `src/shell/help/ProjectsPage.jsx`, `e2e/help-pages.spec.js`, `e2e/two-tabs.spec.js`, `docs/specs/homepage.md`, `src/shell/help/TroubleshootingPage.jsx` (reads the notice text from `storeStatus.js`); the e2e helpers for rename, delete and deleting a step move to `e2e/home.js` and `e2e/canvas.js` so `two-tabs.spec.js` shares them
**Covers**: AC5, AC6
**Commit**: `feat: say when an open project changed in another tab (#54)`

## Parallelization

| Wave | Slices |
| ---- | ------ |
| 1    | 1      |
| 2    | 2      |
| 3    | 3      |
| 4    | 4      |

Slices 2 and 3 both touch `indexedDbAdapter.js` and `projectStore.js`, so they run in sequence; Slice 4 needs Slice 3.

## Complexity Classification

Steps 3.1, 3.2, 4.1 and 4.2 are `complex`; the rest are `standard`.

## Pre-PR Quality Gate

- [ ] Unit tests: `npm run test:gate`
- [ ] E2E tests: `npm run test:e2e:gate`
- [ ] Linters: `npm run lint` and `npm run lint:deep`
- [ ] Format: `npm run format:check`
- [ ] Bundle current after `npm run build:plugin`: `npm run check:plugin`
- [ ] `/code-review` passes
- [ ] `graphify update .`

## User-visible behaviour changes

- A project open in two tabs no longer follows "last change wins": the tab that falls behind shows a notice and stops saving until reloaded. The help line changes.
- The homepage list refreshes by itself when another tab writes.
- After this deploy, a tab opened before it can no longer save (it shows its existing "Not saved" message). From this build on, such a tab says "This tab is out of date. Reload the page to keep saving."
- A homepage rename can now fail with "changed in another tab" if the project was saved elsewhere at that moment.

## E1 e2e tests that change

- `e2e/help-pages.spec.js`: the help-line assertion (new wording).
- No E1 "Replace from file" test changes: the fix binds the target inside the homepage hook, not in how the test drives the picker.
- Tests that seed index entries keep working: a missing `revision` counts as 0.

## Risks & Open Questions

- An IndexedDB transaction commits when its task waits on non-IDB work; the conditional put makes only IDB requests inside it (serialize and hash happen first). The contract e2e covers it.
- Version 2 and the e2e seed helper: `e2e/store.js` creates stores on a fresh database, which each test has.
- Three new catalog codes are permanent.
- The database version bump is one way: once a browser opens version 2, a rollback to a version-1 build cannot open the database and falls back to memory storage (STORE_UNAVAILABLE) until the next deploy. No data is lost. Deploys are roll-forward only; `docs/schema-versioning.md` records the rule for later bumps.
- Delete then re-create under the same id (Import keeps a free id): a removed project leaves a tombstone index entry, so its revision is never reused and a tab that saw the deleted project cannot save over the new one; Import saves as a new project whatever revision this tab saw. Found in code review.

Decisions, all approved by the user on 2026-12-05 as recommended (3 extended on 2026-12-06):

1. Replace "last change wins" with refuse-and-notify? Recommended: yes.
2. Stale project view: notice and stop saving (edits kept, Export works), or auto-reload? Recommended: notice, no auto-reload.
3. Delete and Replace from file over a project changed in another tab: allowed or refused? Recommended: allowed, as explicit user actions; Replace still refused on a deleted project. Added 2026-12-06 by the user: the header Import inside an open project overwrites in the same way (it saves with `SAVE_MODE.replace`), and is still refused on a deleted project.
4. #57: bump the database version now and tie later schema bumps to it with a test? Recommended: yes.
5. New help line. Recommended: "With one project open in two tabs, a tab that falls behind asks you to reload before it saves again."

## Build Progress

- [x] Slice 1: Replace from file keeps its card (#56)
  - [x] Step 1.1: Bind the replace target when the file is chosen
- [x] Slice 2: Older tabs stop writing (#57)
  - [x] Step 2.1: Database version 2, tied to the schema version
  - [x] Step 2.2: Out-of-date tab notice
- [x] Slice 3: Conditional writes (#54 core)
  - [x] Step 3.1: Revision and conditional put in both adapters
  - [x] Step 3.2: The store refuses stale saves
  - [x] Step 3.3: Rename as one queued step
- [x] Slice 4: Tell the other tabs (#54 UX)
  - [x] Step 4.1: Broadcast writes and refresh the homepage
  - [x] Step 4.2: Project view notice, help line and spec
