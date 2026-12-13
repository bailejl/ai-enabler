# ValueStreamMapEdit

**Edit mode**: the canvas where users build the map. It is the same map as the **Map view** (ValueStreamMap), drawn with the same steps and symbols, plus editing tools. The MetricsBar sits under it and can be hidden.

## One map, three kinds of content

**1. Map content: what users draw.** The same in both modes. Each item appears in edit mode when its plan item ships.

| Content                                                  | Map view | Edit mode | Arrives in edit with                            |
| -------------------------------------------------------- | -------- | --------- | ----------------------------------------------- |
| Steps (box + data box), step types and states            | ✓        | ✓         | Now (E3b)                                       |
| Inventory triangle with WIP between steps                | ✓        | ✓         | Now (spec change from the queue badge)          |
| Push arrow with batch and cadence                        | ✓        | ✓         | N7                                              |
| Rework loops with rate                                   | ✓        | ✓         | E6                                              |
| Deployed and Released end markers                        | ✓        | ✓         | N4                                              |
| Split and join markers, phase bands for the unit of work | ✓        | ✓         | N15                                             |
| Bypass path                                              | ✓        | ✓         | N5                                              |
| Kaizen bursts                                            | ✓        | ✓         | N11                                             |
| Systems row and information flows                        | ✓        | ✓         | _Recommended:_ not yet in the plan; add with E4 |

**2. Computed analysis: what the app works out** from what was entered. It never fetches or measures anything.

| Content                                                     | Map view                | Edit mode                  | Needs                        |
| ----------------------------------------------------------- | ----------------------- | -------------------------- | ---------------------------- |
| Flow metrics (MetricTile)                                   | Headline strip, compact | MetricsBar, can hide       | Now                          |
| Delivery metrics (SoftwareMetricTile), entered              | Headline strip, compact | MetricsBar, can hide       | _Recommended:_ schema fields |
| Key findings: constraint, breaks first under AI, top kaizen | Highlights row          | Side panel _(recommended)_ | N18, E15, N11                |
| Lead-time ladder and summary                                | Under the map           | Side panel _(recommended)_ | E11                          |
| Constraint ladder and AI forecast                           | Panel                   | Side panel _(recommended)_ | N18, E15                     |

**3. Presentation: what a reader needs without the app.** Map view only; in edit mode the header, help and tooltips do these jobs.

| Content                                           | Map view | Edit mode                     |
| ------------------------------------------------- | -------- | ----------------------------- |
| Title and subtitle (what, for whom, how measured) | ✓        | Header shows the project name |
| Legend                                            | ✓        | Help pages and tooltips       |
| Panel layout and print sizing                     | ✓        | —                             |

Everything that is only for editing (dot grid, handles, selection, drag line, controls, minimap) is drawn in `brand` or neutral greys and never appears in an export. Everything that means something about the stream looks identical in both modes.

## Level of detail follows zoom

- **Below 100%:** compact steps (title, then PT, WT, %C&A; the actor line hides) and compact connectors (flow arrow, triangle, WIP). Batch labels and step meta hide.
- **100% and above:** full steps (title, actor · role · unit, PT, WT, %C&A, Batch, Trigger, with ranges) and full connectors (push arrows with batch and cadence).
- The same rule applies in view mode, so a step never changes look just because the mode changed.

## Editing tools

- **Controls** (bottom-left): zoom in, zoom out, fit view, lock (`aria-pressed`). **Minimap** (bottom-right): steps as bars, constraint `danger`, Human + AI `accent`, viewport in `brand`.
- **Handles:** hidden until hover, or while dragging a connection; 10px `brand` rings on the box's left and right edges.
- **Selection:** a step gets a 2px `brand` outline with a `brand-tint` halo; a selected connector turns `brand`. A connection being dragged is dashed `brand`.
- **Empty map:** the hint pill at the top, `role="status"`, with the app's wording.

## Accessibility

- Each connector's accessible name says its queue and batch ("40 items waiting, batch weekly ~40").
- Abbreviations in data boxes expand in accessible text (process time, wait time, percent complete and accurate).
- Edges and arrowheads meet 3:1 on the canvas; text meets 4.5:1 in both themes.

Classes: `aie-canvas`, `aie-canvas__controls`, `aie-minimap`, `aie-canvas__hint`, `aie-handle`, `aie-edge--drag`; steps `aie-step` (+ `--ai`, `--auto`, `--gate`, `--constraint`, `--breaks`, `--selected`, `--compact`); connectors `aie-link-vsm` (+ `--hot`, `--selected`, `--compact`).
