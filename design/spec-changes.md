# Spec changes

Where this design system and the repo's specs disagree, **the design system wins**. These are the spec sections to update in `bailejl/ai-enabler`. Each row says what changes and why.

## docs/specs/ui-shell.md

| Section               | Today                                              | Change to                                                                                                                                                                                                            | Why                                                                                 |
| --------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| AC1 Header            | "the app mark, the name 'AI Enabler'"              | The on-dark wordmark (Assets › Logos) as a link home, then the divider and project name. Navy `brand-deep` bar (AppHeader).                                                                                          | New logo; the brand lives in the frame.                                             |
| AC22 Duration display | Two largest units (`12d 4h`)                       | **Exact, every unit, largest first** (`2w 2d 4h`, `1d 3h 30m`), everywhere: cards, tiles, ladder, Map view. 1mo = 4w, 1w = 5d, 1d = 8h.                                                                              | Engineering tool: precision over brevity. Matches the editor, which never rounds.   |
| AC7 Step card rows    | PT, LT, %C&A                                       | PT, **WT**, %C&A (NodeCard). Lead time stays a total in the metrics bar and ladder.                                                                                                                                  | Matches E3a ("WT replaces `lt`") and the VSM.                                       |
| AC8 Queue badge       | Yellow badge in the card's upper-left, hidden at 0 | An **inventory triangle** on the connector in front of the step, with "WIP n" under it (NodeCard › Queues). Neutral by default; `danger` only in front of the constraint. Accessible name stays "<n> items waiting". | Queues sit between steps in VSM. Inventory is normal, so it isn't a warning colour. |
| AC9 Batch badge       | Blue badge in the card's upper-right               | Batch size and cadence on the **push arrow** into the step ("~40 / week"), as N7 already plans. Accessible name stays "Batch size <n>".                                                                              | Standard VSM notation; frees the card corners.                                      |
| AC10 Badge colours    | Queue yellow-family, batch blue-family             | Removed. Triangle and arrow labels use `ink` / `ink-muted`; the constraint queue uses `danger` on `danger-tint` (≥4.5:1).                                                                                            | Colour carries meaning only.                                                        |
| AC11 Card borders     | "subdued"                                          | 1.5px `border-strong`, `radius-md`, `shadow-sm`; step types and states per NodeCard. Edges 1.5px `border-strong` (≥3:1 on the canvas).                                                                               | Defined tokens.                                                                     |
| AC18–AC23 Metrics bar | Tiles with tinted fills                            | Neutral tiles; status only in the value colour plus a pill reading **On target / Watch / Needs attention** (MetricTile).                                                                                             | Spec wording kept; fills removed.                                                   |
| AC18 Steps tile       | Seventh tile, "Steps · Process stages"             | Removed from the tiles; the count moves to the group title, "Flow · computed from 6 steps". Six tiles remain.                                                                                                        | A count isn't a measure of the stream and sits oddly beside rated metrics.          |

## docs/specs/homepage.md and project-type.md

| Section                                     | Change to                                                                                                  |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Buttons ("New project", "Import project")   | Button: New project is primary, Import project secondary.                                                  |
| Project dialog                              | TextField with hint and catalog error; Create is primary, Cancel secondary.                                |
| Card menu                                   | Menu: Rename, Duplicate, Replace from file, Export, separator, Delete in danger.                           |
| Delete confirm                              | ConfirmDialog with a danger button.                                                                        |
| Type picker and badge                       | RadioGroup cards (Office disabled until office projects ship); "Software" Chip on cards and in the header. |
| Store notice ("Not saved in this browser…") | Notice, bar style, under the header on every screen.                                                       |

## docs/specs/help-frame.md

| Section                 | Change to                                                      |
| ----------------------- | -------------------------------------------------------------- |
| AC14 "Works with" chips | Chip (works) in `brand-tint`; on the header, the on-deep chip. |
| AC18 Left menu          | HelpNav with the current page marked.                          |
| Copy buttons            | CopyCommand.                                                   |
| Footer version          | Footer.                                                        |

## Across the app

- **Icons:** Lucide via `lucide-react`, 1.75px stroke (Icons).
- **AI-edited marker:** where an import or project was last changed by an AI tool (`modifiedBy`), show the teal AI Chip.
- **Dark mode:** supported. Every token has a dark value; follow the system setting, with an optional switch.
- **Styles:** `components/bundle.css` holds the shared `aie-` classes for controls and the app frame, built only on tokens.

- **InfoTip:** every metric label gets an InfoTip. It replaces the prototype's `src/proto/InfoTip.jsx`: same placement and closing rules, plus tap to toggle, a 24 × 24px target, `aria-expanded`, and only the one-line lead as the button's description. The words come from one glossary entry per metric (meaning, how it's worked out, targets or source), shared with the help pages, N8's definitions panel and `llms.txt`. Targets read the thresholds table (row 15). Fits row 14 (E3b) for flow metrics and the delivery metrics row for DORA.

## New work these designs recommend

These go beyond today's specs and plan. Each needs a spec of its own.

| Item                  | What                                                                                                                                             | Needs                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Delivery metrics      | DORA's five metrics as entered fields with value, unit, source, confidence and baseline (SoftwareMetricTile). Never rated.                       | Schema minor bump; commands, MCP tools and `llms.txt` entries (AC23 parity); a help page per metric |
| Metrics bar show/hide | Hide to a one-line summary, remembered per browser (MetricsBar). Flow and Delivery groups.                                                       | UI-only setting, not in the save file                                                               |
| Map view              | A read-only, export-ready route for a project: headline strip, key findings, the map, panels, legend (ValueStreamMap).                           | A route such as `#/projects/<id>/map`; print styles; route template for N14                         |
| Key findings          | Constraint today, breaks first under AI, top kaizen as highlight cards; a side panel in edit mode.                                               | N18, E15, N11                                                                                       |
| Name only required    | The step's name is the only required field; every other field may be empty and shows `—`.                                                        | Validation and the N1 map-health checks warn about missing WT, queue or %C&A instead of blocking    |
| Value scenario        | ScenarioSwitch: computed numbers use Low, Typical or High, labelled everywhere; entered values always show all three. Later adds Forecast (E11). | UI-only, remembered per project in the browser; uses N16's slots                                    |
| Step types            | Human, Human + AI, AI, Automated, Gate, each with its own fields (StepEditPanel).                                                                | Schema fields for AI model, AI tool, software, gate owner; part of E4                               |
| Triggers              | Push, Pull, Event, Schedule; cadence only under Schedule, which adds half its interval to wait (N7).                                             | Schema `trigger` values and schedule fields                                                         |
| Duration entry        | One field per value, any mix of units, normalized on leaving the field; 1mo = 4w.                                                                | Parser in the units module; AC22 display rule unchanged                                             |
| Systems row           | Tools (Jira, GitHub, ServiceNow) and information flows above the steps.                                                                          | Schema fields; fits with E4                                                                         |
