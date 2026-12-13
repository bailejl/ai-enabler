# StepEditPanel

The side panel for editing the selected step in **Edit mode**. It replaces the "Edit box" panel. An interactive version is on the AI Enabler screens canvas ("Project · Edit step").

## Layout

- Docks on the right of the canvas, 380px wide, full height under the header; the canvas narrows rather than being covered. Opens on selecting a step; Escape or the close button returns focus to the step.
- **Name is the only required field** (`(required)` in its label, `aria-required`). Every other field can stay empty; the map shows `—` for it. **Typical is required only once a value is given:** a field left fully empty is fine; entering Low or High makes Typical required ("Add a typical value to use low and high."). The same rule applies to %C&A.
- Header: "Edit step · n of m" and the step name. Footer: "Saved as you type" (every change saves at once and is undoable, E5) and a quiet danger **Delete step** that always confirms.
- Sections: **Step** (name, type, who does the work) · **Time · working hours** · **Quality and flow** · **Where these numbers came from** _(recommended, N8)_.

## Step type decides who does the work _(recommended, E4)_

| Type       | Fields                              | Step style on the map                                                                                        |
| ---------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Human      | Owner role, Team                    | `surface-raised`, `border-strong`                                                                            |
| Human + AI | Owner role, Team, AI model, AI tool | `ai-tint` fill, `accent-text` border                                                                         |
| AI         | AI model, AI tool                   | `accent` fill, `accent-text` border, `brand-deep` text (darker than Human + AI, so they differ in lightness) |
| Automated  | Software                            | `step-automated` fill                                                                                        |
| Gate       | Gate owner role, Team               | Human style + diamond                                                                                        |

The AI tool is the plugin, skill or agent doing the work. AI fields sit in a tinted subgroup so they read as one unit. Switching type keeps values in hidden fields until the next save, so switching back loses nothing.

## Trigger decides batching

| Trigger  | Fields                                                                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Push     | Batch size                                                                                                                                        |
| Pull     | Batch size, WIP limit _(recommended)_                                                                                                             |
| Event    | Event (what starts the step, e.g. "PR merged to trunk"), Batch size                                                                               |
| Schedule | Schedule (Daily, Weekly, Monthly, Custom), Runs on, **Items per run**. Half the interval is added to wait time (N7), and the panel says how much. |

Cadence exists only for Schedule; the old separate "Batch cadence" field is gone.

## Unit of work

An editable combobox (`aie-combo`): type any unit, or pick a preset. Presets are grouped: **Planning** (Idea, Epic, Feature, Story, Task), **Delivery** (Change (PR), Commit, Build, Release, Deployment), **Operations** (Incident, Request). Typing filters the list; a new name offers "Use “…” as a new unit". Units already used in this project appear first. Native `<input list>` + `<datalist>` is an acceptable first build.

## Durations

- **Input:** one field per value accepts any mix of units: `1d 3h 30m`, `48h`, `1.5d`, `90m`, `1mo 2w`. Units: mo, w, d, h, m. Working time: 1h = 60m, 1d = 8h, 1w = 5d, 1mo = 4w. Stored as integer minutes (the repo's unit decision).
- **As you type:** a line under the range shows the typical value normalized and in hours: "Typical **1w 1d** · 48 working hours".
- **On leaving a field:** the entry is rewritten exactly, largest units first (`48h` → `1w 1d`, `90m` → `1h 30m`, `1d 3h 30m` stays). Nothing is ever rounded.
- **Errors** (`aie-echo--error`, `role="alert"`): a number with no unit ("Add a unit, such as 4h or 2d."), an unknown unit, Low above Typical, High below Typical, Low or High without a Typical.
- **Lead time** shows all three in `aie-trio`: labels (Low, Typical, High) on one row, values on the row below, Typical slightly larger.
- **Everywhere else too:** cards, tiles, the ladder and the Map view show the exact value with every unit. There is no rounding anywhere (this replaces ui-shell AC22's two-largest-units rule).
- **Ranges** _(recommended, N16)_: Low / Typical / High; Typical is emphasised. Lead time (PT + WT, typical) is computed and read-only.

Classes: `aie-panel` (+ parts), `aie-trio`, `aie-combo` (+ `__toggle`, `__list`, `__group`), `aie-seg` (+ `--sm`), `aie-range`, `aie-suffix`, `aie-echo` (+ `--error`), `aie-subgroup`, `aie-note`, `aie-computed`, `aie-row2`, `aie-btn--danger-quiet`; AI step `aie-step--aionly`.
