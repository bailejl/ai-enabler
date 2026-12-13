# ProblemsPanel

The shared list of coded problems from imports, saves and map checks.

- A card (`surface-raised`, hairline border) with a `danger` alert icon and a count heading ("3 problems").
- Each row: the message, then "Fix: …" in `ink-muted`, and on the right the catalog code in monospace with a Help link (`aria-label="Help for <code>"`).
- The list scrolls past 240px and is focusable so the keyboard can scroll it. Dismiss appears only when the problems aren't what the page is about.
- Not a live region: the Announcer speaks the problems; the panel keeps them visible.
- Classes: `aie-problems`, `aie-problems__heading`, `aie-problems__list`, `aie-problems__fix`, `aie-problems__code`, `aie-problems__more`.
