# InfoTip

An info button after a metric's label that opens a short explanation: what the metric means, how it's worked out and, for rated metrics, its targets. It's a **toggletip**, not a hover label: it opens on hover, keyboard focus **or a click or tap**, so it works on touch screens.

- **Button:** Lucide `info` at 14px inside a **24 × 24px target** (WCAG 2.5.8), `ink-muted`, turning `brand` on a `brand-tint` circle when hovered or open. Named "About <metric>", with `aria-expanded` and `aria-controls`.
- **Panel:** `surface-raised`, 1px `border`, `radius-md`, `shadow-md`, 280px wide (never wider than the window less 16px), 13/18 Inter.
- **Content, top to bottom:** title, a one-line **lead** (what it means), then sections with an overline label: **How it's worked out**, then **Targets** for rated metrics (the three bands, with the current one in bold), or **Where it comes from** for entered metrics such as DORA. Plain text only: no links or controls. Longer explanations go on the metric's help page.
- **Placement:** above the icon, centred, flipping below when there's no room. `position: fixed` and 8px from the window edges, so a scrolling metrics bar can't cut it off.
- **Opening and closing:** opens after the pointer rests for 150ms, or at once on focus or a click. Closes on Esc, a click elsewhere, focus leaving, or the pointer leaving both the button and the panel (after 120ms). Only one is open at a time.
- **Screen readers:** only the lead is the button's description (`aria-describedby`), so tabbing past it stays short. The panel comes right after the button in reading order, so the rest can be read on request. Don't use `role="tooltip"` for the whole panel.
- **Words:** one glossary entry per metric, shared with help pages, N8's definitions panel and `llms.txt`. Targets read the thresholds table, never copied text.
- **Never on entered values as a rating.** Entered metrics explain their source; the panel never says whether a value is good.
- Classes: `aie-infotip`, `__btn`, `__panel`, `__title`, `__lead`, `__section`, `__label`, `__formula`, `__bands`, `__band` (+ `is-success|is-warning|is-danger`), `.is-current`.
