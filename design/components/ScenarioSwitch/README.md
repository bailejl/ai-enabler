# ScenarioSwitch

Chooses which of the three entered values (**Low**, **Typical**, **High**) every _computed_ number uses. Typical is the default.

## The rule

- **Entered values show all three, always.** Data boxes and the step editor show `Typical (Low–High)`, e.g. `2d 3h 30m (1d–1w 2d)`. A value not entered shows `—` in `ink-muted`.
- **Computed values follow the switch:** lead time, process and wait totals, flow efficiency, first pass yield, the lead-time ladder, the metrics summary and the key findings.
- **Always labelled.** Group titles say "typical values"; the metrics bar starts with "Showing typical values". When Low or High is on, the bar is tinted `brand-tint` and reads "Showing low values (best case)" or "Showing high values (worst case)".
- **Headline tiles** in the Map view show the selected value, then a range line: "Low 3w 2h · High 3mo 3w 2d".
- **Delivery metrics** (SoftwareMetricTile) are single entered values and ignore the switch.
- Low and High totals are the sum of every step's low or high: true best and worst cases, which rarely happen together. When E11 ships, the switch gains **Forecast** with P50 / P85 / P95 from Monte Carlo, the realistic range.

## Placement

- Edit mode: in the canvas toolbar, after undo/redo. Map view: in the title row, before Export PDF. One switch per screen; the choice is remembered per project in this browser, never saved to the file.
- A segmented control with `aria-label="Values shown"`; the metrics summary is not a live region.

_Recommended:_ needs no schema change (it reads the low/typical/high slots E3a reserved, N16).
Classes: `aie-showing` (wraps `aie-seg`), `aie-metrics__bar--alt`, `aie-mtile__range`, `.unset`.
