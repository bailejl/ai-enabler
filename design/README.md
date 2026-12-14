# AI Enabler

The design system for AI Enabler, a tool that helps business professionals find where AI creates the most value. AI Enabler is **passive**: people, and AI skills working through its plugin, enter the data; the app draws, calculates, validates and simulates, but never fetches data or makes judgements itself. It does this with value stream maps and lean practice (Toyota Production System, flow, waste and bottleneck analysis). It should feel **reputable enough to put in front of a board, and modern enough to feel like the future.**

## Principles

1. **Trust through restraint.** Blue carries credibility, so it is used with intent: the header, one primary action per view, links, selection and the main data series. Everything else is neutral.
2. **Clean means space, not decoration.** Generous whitespace (8px grid), hairline borders instead of heavy shadows, flat fills, no gradients.
3. **Colour means something.** Amber and red are kept for status: the step that breaks first under AI, today's constraint and its queue, metrics below target. Normal inventory and neutral metrics stay neutral, so warnings stand out.
4. **AI is a signal, not a theme.** Teal means a step uses AI. AI opportunities are kaizen bursts in brand blue, because they are planned improvements. Teal never becomes a background wash or a blue-to-purple gradient.
5. **Precise, executive-readable data.** Exact values, never rounded: durations show every unit (`2w 2d 4h`). Every computed number says whether it uses low, typical or high values. Tabular figures so numbers line up.

## Colour

- **Brand blue** (`brand`, #2453D6) is a confident royal blue: deeper than "startup cyan", brighter than "bank navy". Use it for primary buttons (Export), links, selection and focus.
- **Navy** (`ink`, `brand-deep`): text and the app header sit in the same blue family instead of black or charcoal.
- **Cool slate neutrals** (`surface-*`, `border*`, `ink-muted`) have a faint blue cast. The canvas is `surface-subtle` with a `canvas-dot` grid.
- **Teal** (`accent`, `accent-text`, `ai-tint`) is used only for steps that use AI and for AI suggestion panels.
- **Status** (`success`, `warning`, `danger` and their `*-tint` backgrounds) appears in pills, step outlines, inventory triangles and value text, never as full tile fills.

Rough proportions on a typical screen: ~80% neutrals, ~15% blue, ~5% teal and status.

The dark theme mirrors every token. Brand lightens to `#6E95FF` and takes dark `on-brand` text.

## Typography

- **Inter** for everything, including numbers. Headings use weight 600 and body text 400; no light weights.
- **Tabular figures** (`font-variant-numeric: tabular-nums`) on every metric, so values align in node cards, tiles and tables. No monospaced face: it reads as an engineering tool rather than a business one.
- Scale: display 48 · h1 32 · h2 24 · h3 18 · body 15 · body-sm 13 · label 12 · metric-lg 24 · metric 13 · overline 11 (uppercase labels).
- The minimum text size is 11px, used only for uppercase overlines. Metric labels in node cards are 13px.

## Shape & space

- 8px spacing grid (`space-1` … `space-16`), with 4px for fine adjustments.
- Moderate radii: 8px controls, 12px cards and nodes, pills for badges.
- Borders first. `shadow-sm` is for nodes on the canvas; `shadow-md` is only for floating layers.

## App frame

- **Header:** `brand-deep` bar with the logo and project name in `on-brand-deep`. Export is the primary (`brand`) button and Import is secondary (outlined).
- **Sidebar:** `surface-subtle`. Navigation items are 14px `ink`; the active item uses a `brand-tint` background and `brand` text.
- **Canvas:** the map in edit mode (ValueStreamMapEdit): the same steps and VSM symbols as the exported map, on `surface-subtle` with the dot grid, plus editing tools in `brand`. Detail follows zoom: compact below 100%, full at 100% and above.
- **Metric bar:** a row of MetricTiles on `surface`, separated by hairlines.

## Value stream maps

AI Enabler produces full lean value stream maps adapted for software delivery (see the ValueStreamMap component). They use standard VSM symbols (process boxes, data boxes, inventory triangles, push arrows, kaizen bursts, the lead-time ladder) drawn in this system's tokens. Teal means a step uses AI, amber dashed means it will break first under AI load, red means today's constraint or a bypass, and blue starbursts are kaizen improvements, including AI opportunities. The editor's NodeCard uses the same step anatomy and symbols at a compact size. Every meaning is also carried by shape or line style, so maps print in greyscale.

## Logo

The mark is a kaizen burst with a rising arrow: the lean symbol for a planned improvement, pointing up and forward. Files and rules are in `assets/Logos/`. Use the on-dark wordmark in the navy app header and the default wordmark on light surfaces. Never recolour the burst teal or red.

## Components and styles

- **Value stream:** ValueStreamMap (**Map view**: read-only, export-ready), ValueStreamMapEdit (**Edit mode**), NodeCard (the step in both), StepEditPanel (editing a step).
- **Metrics:** MetricTile (flow, computed), SoftwareMetricTile (DORA delivery, entered, never rated), MetricsBar (edit mode, can hide), ScenarioSwitch (low / typical / high), InfoTip (what a metric means, how it is worked out and its targets; opens on hover, focus or tap).
- **Help:** HelpPage. **Controls:** Button, TextField, RadioGroup, Select, Menu, CopyCommand, Chip. **Homepage:** ProjectCard, EmptyState. **Dialogs:** Dialog. **Feedback:** Notice, ProblemsPanel, PageMessage. **App frame:** AppHeader, HelpNav, Footer.
- Shared styles are in `components/bundle.css` as `aie-` classes built only on tokens, so the app can use them directly.
- Icons: Lucide, 1.75px stroke (see Icons).
- Items marked _Recommended_ go beyond today's specs and plan; each names what it needs.
- Where this system and the repo's specs disagree, the system wins. `spec-changes.md` lists every spec section to update; `handoff.md` gives the pull-request plan for adopting the system in the app.

## Voice

Plain, confident and outcome-oriented. "AI could cut 2 days of lead time here" beats "Leverage AI-powered synergies". Use lean terms correctly and define them in the Glossary. Avoid hype words (_revolutionary, magic, supercharge_).

## Avoid

Blue-to-purple gradients, glowing "AI" sparkles, emoji in the UI, robot imagery, more than one accent colour, status colours as full tile fills.

## Consuming this system (agents and code)

This folder is the source of truth. The design-system artifact on claude.ai is published from it with `/design-sync`; edit here, not there.

- **Read first:** this README, then the README of each component you touch (`components/<Comp>/README.md`). Each component also has a `preview.html` showing it built from the shared styles.
- **Tokens:** `tokens.json` (colours per theme, type, spacing, radius, shadow). In the app, take colours from `src/shell/tokens.js` (which reads this file) or as CSS variables (`var(--brand)`, `var(--space-4)`) set by `themeStyle()`. Never hard-code a colour; a test fails on hex values outside `design/` and `src/shell/tokens.js`.
- **Styles:** `components/bundle.css` holds every `aie-` class (buttons, fields, panels, steps, tiles). Import it once; build markup from those classes.
- **Type and icons:** Inter (400/500/600/700) with tabular figures for numbers; Lucide icons (`lucide-react`) at 1.75px stroke.
- **Logos:** `assets/Logos/` (wordmark, mark, on-dark versions, favicon) with usage rules in its README.
- **Durations:** exact, every unit, largest first (`1w 2d 3h 30m`); 1mo = 4w, 1w = 5d, 1d = 8h. Never rounded.
- **Recommended items** (marked _Recommended_) go beyond today's specs; each needs a spec before it is built.
