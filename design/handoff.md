# Handoff to the repo

**Status (2026-12-13):** PRs 0 and 1 are merged. PRs 2–7 are superseded by `plans/mvp-order.md`: each MVP row builds its own UI from `design/`.

The design system is the source of truth. Where it disagrees with a spec, update the spec (see the design system's **Spec changes** section). Each step below is one pull request, small enough to review and to run the full test gate.

## PR 0 · The design system in the repo (`pr0-design-system-folder.patch`)

- Adds `design/`: the brand book (`README.md`, with a "Consuming this system" section for agents), `tokens.json`, every component's guidelines and preview, the shared `aie-` styles (`components/bundle.css`), logos and favicon (`assets/Logos/`), `spec-changes.md` and this plan (`handoff.md`).
- Points agents at it: a "UI work and the design system" section in `AGENTS.md`, a "Design system" section in `.claude/CLAUDE.md` (outside the Repowise markers), and the prototype skill (read the design system at `start`, build from it while iterating, record departures in the handoff's Decisions).
- Adds `src/shell/designSystem.test.js`: every colour valid in both themes, 33 contrast pairs per theme, and **no hex colours in `src/` outside `src/shell/tokens.js`**. Adds `design/` to the README's project layout.
- Changes no app behaviour. Verified here: 4,624 unit tests pass; oxlint, ESLint, Prettier and `vite build` are clean.
- After merging, run `/design-sync` in Claude Code so the claude.ai design-system artifact is published from `design/` (read-only there from then on).

## PR 1 · Design tokens (`pr1-design-tokens.patch`, apply after PR 0)

- Rewrites `src/shell/tokens.js` to read `design/tokens.json`: every app token **aliases a design-system token**. The values stay hex, so `contrast.test.js` keeps checking real colours, now for **both light and dark** (`describe.each(THEMES)`), plus a test that every alias exists.
- `themeStyle(theme)` also sets every design-system variable (`--brand`, `--surface`, `--space-4`, `--radius-md`, `--font-sans`…), so later PRs can use `var(--brand)` and the `aie-` classes directly.
- New token `headerFocusRing` (white) and an `index.css` rule for it: the blue ring on the navy header was 1.9:1. The contrast table's `focusRing`/`headerBackground` pair becomes `headerFocusRing`/`headerBackground`.
- Verified here: 4,647 unit tests pass; oxlint, ESLint, Prettier and `vite build` are clean. Run the e2e suite (including `a11y.spec.js`) before merging; it was not run here.
- Apply both: `git apply pr0-design-system-folder.patch` then `git apply pr1-design-tokens.patch`.

| App token                                                      | Design-system token                       | Light   | Dark    |
| -------------------------------------------------------------- | ----------------------------------------- | ------- | ------- |
| headerBackground                                               | brand-deep                                | #0F2A5C | #1B3A78 |
| headerText, headerFocusRing                                    | on-brand-deep                             | #FFFFFF | #FFFFFF |
| pageBackground, menuBackground                                 | surface-subtle                            | #F5F7FA | #0F1B2E |
| menuText, tileText, cardText, queueBadgeText, queueBadgeBorder | ink                                       | #0B1B33 | #EAF0F8 |
| focusRing                                                      | focus                                     | #2453D6 | #8FAEFF |
| tileBorder, edgeStroke, arrowhead                              | border-strong                             | #7F8CA0 | #5A6B86 |
| statusOnTarget / Watch / NeedsAttention background             | success-tint / warning-tint / danger-tint |         |         |
| statusNoneBackground                                           | surface                                   | #FFFFFF | #0A1424 |
| cardBackground, queueBadgeBackground                           | surface-raised                            | #FFFFFF | #14233A |
| cardBorder                                                     | border                                    | #E1E6EE | #23324A |
| batchBadgeBackground / Text / Border                           | brand-tint / brand / brand                |         |         |
| handleDot                                                      | brand                                     | #2453D6 | #6E95FF |

Queue and batch badges get interim neutral and blue colours here; PR 5 replaces them.

## PR 2 · Inter, logo and header

- Load Inter (400/500/600/700) and set `font-family: var(--font-sans)`; tabular figures on metrics.
- Header: the on-dark wordmark (`ai-enabler-wordmark-on-dark.svg`) as the home link, 56px navy bar, Export primary and Import secondary (design system: AppHeader). Favicon: `ai-enabler-favicon.svg`.
- Spec: ui-shell AC1.

## PR 3 · Controls and dialogs

- Import `design/components/bundle.css` once in `main.jsx`.
- Replace `.button`, dialog, menu and field styles with `aie-btn`, `aie-dialog`, `aie-menu`, `aie-field` / `aie-input`, `aie-radio`, `aie-chip`, `aie-notice`, `aie-problems` (Button, Dialog, Menu, TextField, RadioGroup, Chip, Notice, ProblemsPanel). Lucide via `lucide-react` at 1.75px stroke.
- Homepage cards and empty state (ProjectCard, EmptyState); help pages (HelpPage, HelpNav, CopyCommand, Footer).

## PR 4 · Metrics bar

- Neutral tiles, status as a pill under the value, labels On target / Watch / Needs attention; Steps moves into the group title (MetricTile, MetricsBar). Exact durations, every unit (`2w 2d 4h`).
- Specs: ui-shell AC18, AC22 (exact display replaces two largest units), AC23.

## PR 5 · Step cards and edges

- Step card becomes the NodeCard step box + data box; queue moves to an inventory triangle on the edge, batch onto the push arrow (ValueStreamMapEdit). `cardBorder` becomes `border-strong` and the "subdued card border" test changes with it.
- Specs: ui-shell AC7–AC11. Do the spec update first.

## PR 6 · Step editor

- The StepEditPanel: one-field durations with exact normalisation, Low/Typical/High, step types and triggers (as their schema fields land: E4, N16, N7, N8).

## PR 7 · Dark mode

- Choose the theme from `prefers-color-scheme` (with an optional switch) and pass it to `themeStyle(theme)`. The contrast tests already cover dark.

Recommended items beyond today's plan (Map view, ScenarioSwitch, delivery metrics, key findings, systems row) each need their own spec; the design system's Spec changes section lists what each needs.
