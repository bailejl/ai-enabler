---
id: header-cuts-the-project-name-to-a-few-letters-on-narrow
created: 2026-12-12T00:00:00Z
status: resolved
confidence: confirmed
---

# Header cuts the project name to a few letters on narrow screens (#59)

## Problem

- **Actual behavior**: At 320px the open project's name in the header is cut to a few characters plus an ellipsis; the full name is only in a hover title, unreachable by keyboard, touch and narrow-screen users.
- **Expected behavior**: On narrow screens the whole project name is visible in the header.
- **Reproduction**: `npx playwright test e2e/project-type.spec.js -g "typical name" --workers=1` — at 320px the name's box is 113px wide while "Customer onboarding" needs 158px (scrollWidth 158 > clientWidth 113).

## Root Cause Analysis

The header lays out mark, brand, divider, project name and type label on one flex row. The project name is styled to stay on one line, shrink first (down to a 4ch minimum) and cut with an ellipsis. Below 800px the actions move to their own row, but the name still shares the first row with the brand and type label, leaving it about a third of a 320px viewport. Nothing lets it wrap, so any name longer than the leftover space is cut.

## TDD Fix Plan

1. **RED**: Write an e2e test that, at 320px, a typical project name ("Customer onboarding") is in the viewport and not cut (scrollWidth <= clientWidth).
   **GREEN**: Below 800px, let the name wrap (no nowrap/ellipsis, long words break) on a row of its own with the type label, under the mark and brand.

**REFACTOR**: Update the comments in the header CSS and adjust existing narrow-screen tests that assumed a truncated stub.

## Acceptance Criteria

- [ ] Root cause is addressed (not just symptom)
- [ ] All new tests pass
- [ ] Existing tests still pass
- [ ] No regressions introduced

## Resolution

Below 800px the header now takes three rows: mark and brand, then the project name and type label, then the actions. The divider becomes the break before the name's row, and the name wraps (long words break) instead of cutting with an ellipsis. The type label aligns to the name's first line. Wider screens are unchanged. Four reflow tests now scroll the header into view first: opening a project focuses the map heading, and the taller header puts it below the fold at 320x640.

Files: src/index.css, e2e/project-type.spec.js, e2e/a11y.spec.js, e2e/works-with.spec.js.
