# MetricsBar

The metrics strip under the map in **edit mode**, holding Flow (computed MetricTiles) and Delivery (entered SoftwareMetricTiles).

- **Shown by default.** "Hide metrics" collapses it to a one-line summary of the key numbers, so they never fully leave the screen; "Show metrics" restores it. The choice is remembered per browser.
- The toggle is a button with `aria-expanded`; the summary is plain text, not a live region.
- Uses compact tiles so both groups fit at 1280px; below that, groups wrap to two rows.
- Group titles say where the numbers come from: **Flow · computed** and **Delivery · entered**.
- Classes: `aie-metrics`, `aie-metrics__bar`, `aie-metrics__summary`, `aie-metrics__groups`, `aie-mgroup`, `aie-mgroup__title`.

_Recommended:_ show/hide, the summary line and the Delivery group are new; ui-shell AC18's seven Flow tiles remain the Flow group's content.
