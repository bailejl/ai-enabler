# SoftwareMetricTile

DORA's five software delivery metrics, as **entered values**. AI Enabler is passive: a person, or an AI skill working through the plugin, types these in. The app stores and shows them; it never measures or judges them.

## The five metrics (DORA definitions)

| Group       | Metric                          | Meaning                                                                     | AI Enabler note                                                                                                            |
| ----------- | ------------------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Throughput  | Deployment frequency            | Deployments per period, or time between them                                | Entered                                                                                                                    |
| Throughput  | Change lead time                | Commit to running in production                                             | AIE measures **merge to trunk → production deploy**; filled from the map's Deployed marker when present (N4), else entered |
| Throughput  | Failed deployment recovery time | Time to recover from a deployment that needs immediate intervention         | Entered                                                                                                                    |
| Instability | Change fail rate                | Share of deployments that need immediate intervention (rollback, hotfix)    | Entered                                                                                                                    |
| Instability | Deployment rework rate          | Share of deployments that are unplanned and caused by a production incident | Entered; the map's bypass path (N5) is a useful cross-check                                                                |

## No ratings

DORA dropped its elite/high/medium/low tiers in 2025 and warns against setting these metrics as goals; the plan's principle 8 says the same. So these tiles **never** get status colours or pills. Instead each tile can show the team's **own baseline** ("Baseline 1 / 2 weeks · Jun 2026") so change over time is visible (E10 versions).

## Anatomy

- Label, value with unit, then a **source line**: who entered it ("Entered by Joe", "Entered by aie-review", "From the map", later "Measured") and a three-bar **confidence** marker (N8). Then the baseline line.
- An edit (pencil) button opens the tile in place: value, unit, source and confidence fields, Save and Cancel. Saving runs a command, so the change is undoable and the save file records `modifiedBy`.
- A metric with no value shows "Not entered" in `ink-muted`, never zero.
- Same sizes as MetricTile: standard, compact, headline.
- In the read-only Map view, wrap tiles in `aie-metrics--readonly` to hide the edit button.
- Classes: `aie-mtile`, `aie-mtile__source`, `aie-conf`, `aie-mtile__base`, `aie-mtile__edit`, `aie-mtile--editing`, `aie-mtile__form`, `aie-mtile--empty`.

_Recommended, new._ Needs save-file fields for the five metrics with value, unit, source, confidence and baseline (a schema minor bump, with commands, MCP tools and `llms.txt` entries per the AC23 parity rule).
