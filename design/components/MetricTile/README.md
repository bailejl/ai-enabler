# MetricTile

A flow metric **computed from the map**: label, value, short hint and, for rated metrics, a status.

- **Anatomy, top to bottom:** `overline` label (`ink-muted`, uppercase), `metric-lg` value with tabular figures, a **status row**, then the `body-sm` hint. The status row is always there (empty for unrated metrics), so values, pills and hints line up across a row of tiles.
- **Compact tiles reserve two lines for the label**, aligned to the bottom, so a wrapped label never pushes its value out of line.
- **Steps is not a tile.** The step count is context, not a measure of the stream, so it moves into the group title: "Flow · computed from 6 steps".
- **Sizes:** standard (24px value) in the edit-mode metrics bar; **compact** (18px value, hint hidden) in the map view and narrow bars; **headline** (28px) for the map view's lead strip. _Recommended._
- **Neutral tiles stay neutral.** Tiles sit on `surface`, separated by hairlines. Never fill a tile with a status colour or add a coloured top border.
- **Status** only for metrics with thresholds (Flow efficiency, First pass yield, Total queue, per ui-shell AC21): value colour plus a pill reading **On target / Watch / Needs attention**, so colour is never the only cue.
- **Exact, never rounded.** Durations show every unit, largest first (`2w 2d 4h`, `1mo 3w 3h`); this is an engineering tool and precision wins over brevity.
- **Which values:** computed numbers use the ScenarioSwitch's choice (Typical by default) and the group title says so ("Flow · typical values"). Headline tiles add a range line (`aie-mtile__range`).
- Values are always computed; they are never typed in. Entered metrics use SoftwareMetricTile.
- Classes: `aie-mtile` (+ `--danger|warning|success`, `--compact`, `--headline`), `aie-mtile__label`, `__value`, `__status`, `__pill`, `__hint`; groups `aie-metrics`, `aie-mgroup`.
