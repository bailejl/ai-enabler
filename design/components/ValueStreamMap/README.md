# ValueStreamMap

The full value stream map that AI Enabler generates: a traditional lean map adapted for software delivery, from idea to released. This is the **Map view**: a read-only, print- and export-ready view of a project. **Edit mode** (ValueStreamMapEdit) draws the same steps and symbols with editing tools added; its guide lists the three kinds of content and when each reaches the editor.

The Map view is not the report. The E8 improvement report is a separate document (current vs future state, kaizen plan, before/after numbers) that will include the Map view as one figure.

## Layout, top to bottom

What matters most comes first, then the key findings, then the map that explains them.

1. **Title and subtitle**: what is mapped, the team context, and that values are typical with low–high ranges.
2. **Headline strip** _(recommended)_: four headline tiles (Lead time, Flow efficiency, First pass yield, Change fail rate), then a compact row (Process time, Total queue, Deployment frequency, Change lead time, Recovery time, Rework rate). Flow tiles may show status; delivery tiles never do.
3. **Key findings** _(recommended)_: three highlight cards: Constraint today, Breaks first under AI, Top kaizen, each marked with its map symbol.
4. **Phase bands** (`brand-tint` fill, `brand` text): the unit of work changes across the stream (feature → stories → PR → feature).
5. **Systems row** (`surface-subtle` boxes): Jira, GitHub, ServiceNow and similar tools, with information-flow arrows down to the steps they feed.
6. **Supplier and customer** factory icons at each end.
7. **Process row**: a step box (title, actor type, role · unit) above a data box (PT, WT, %C&A, Batch, Trigger, with ranges in brackets).
8. **Between steps**: inventory triangles with WIP counts, push arrows with batch cadence, pull arrows, split/join markers, and Deployed/Released end markers.
9. **Rework loops and bypass paths** under the process row.
10. **Lead-time ladder**: wait time on the top rungs and process time on the bottom, with a summary box at the end.
11. **Panels**: Summary, Constraint ladder and AI forecast, Kaizen bursts, Legend.

## Symbol → token mapping

| Symbol                        | Style                                                                                                            |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Human process                 | `surface-raised` fill, 1.5px `border-strong`                                                                     |
| Human + AI                    | `ai-tint` fill, 2.5px `accent-text` stroke. Teal always means AI.                                                |
| Automated                     | `step-automated` fill                                                                                            |
| Gate / approval               | Diamond in `ink` inside the box                                                                                  |
| Constraint today              | `danger-tint` fill, 3px `danger` stroke. Only one per map.                                                       |
| Breaks first under AI         | 2.5px dashed `warning` stroke                                                                                    |
| Inventory (WIP)               | Neutral triangle (`ink` outline) with an "I". Count in `ink-muted`.                                              |
| Push / batch handoff          | Thick dashed `border-strong` arrow, with cadence and size in bold `ink`                                          |
| Electronic / manual info flow | Dotted / solid thin `border-strong` arrows                                                                       |
| Rework loop                   | Dashed `border-strong` with % of items                                                                           |
| Bypass path                   | Dashed `danger` with a `danger` label                                                                            |
| Kaizen burst                  | `brand` starburst, number in `on-brand`. Improvements are actions, not alarms, so they use blue rather than red. |
| Data boxes, panels            | `surface-subtle` fill, hairline `border` rules                                                                   |

## Rules

- Inter throughout with tabular figures. Step titles are 13px bold, data 11.5px, and labels 11px in `ink-muted`.
- Colour carries meaning only: teal for AI, amber for "breaks under AI", red for constraint and bypass, blue for kaizen and phases. Everything else is neutral.
- Every coloured symbol also differs in shape or line style (dash, weight, burst), so the map reads in greyscale print.
- Show at actual size with horizontal scroll by default; "Fit width" is for an overview.
- Relationship to NodeCard: NodeCard is the same step at a compact size in the editor (PT, WT, %C&A only). Step types, states, queues and kaizen bursts are drawn identically in both.
- AI opportunities are kaizen bursts whose note starts "AI:". Teal is only for steps that already use AI.
- The consumer provides the steps, metrics, flows and panel text. The colours and symbols come from this system.

## Printing and Export PDF

`components/bundle.css` has print rules: landscape page, the header reduced to the logo and project name, and the Showing switch, controls, minimap, edit buttons, footer and anything marked `aie-print-hide` removed. Tiles, findings and steps never split across pages. The PDF states which values it shows ("typical values") because the labels stay.
