# Prototype handoff: canvas-data-box

## Goal

Feel out E3a (schema v1) and E3b (canvas and data box) before specs. The prototype set out to answer three questions:

- Which fields go on the step box, and which on the data box?
- Should editing be inline or in a side panel?
- How dense is a 10-step map at 1280px and at 320px?

Late additions: the five DORA software delivery metrics, as entered project-level tiles, and an InfoTip on every metric name.

Answers:

- **Step box:** name, plus type · owner role · unit. Type, role and unit show only at full detail (zoom of 100% or more).
- **Data box:** PT, WT and %C&A, plus Batch and Trigger at full detail.
- **Panel only:** everything else (owner, team, AI model, AI tool, software, event, schedule, items per run, WIP).
- **Editing:** a side panel only. Inline editing was tried and dropped so there is one place to edit.
- **Density:** a 10-step map is not readable at fit view at either width. Fit zoom is about 0.35 at 1280px and about 0.1 at 320px. The real build needs an overview level (see Open questions).

## Behavior

1. The map opens with a 3-step seed and a metrics bar under the canvas.
2. **Add step** adds a step after the selected step, or after the rightmost one, and connects it with a push arrow.
3. To connect two steps, drag from one handle to another. An arrow that would make a loop is refused, with the notice "That arrow would make a loop".
4. To disconnect, select an arrow and press **Disconnect**.
5. To delete a step, press Delete or Backspace, or use **Delete step** in the panel. The panel button asks to confirm; the keys do not.
6. Selecting a step opens the step edit panel. Every field saves as you type, except durations, which save on blur or Enter. Escape or Close returns focus to the step.
7. **PT and WT** each take any mix of units: `90m`, `48h`, `1w 2d`, `1.5d`.
   - Working time: 1h = 60m, 1d = 8h, 1w = 5d, 1mo = 4w.
   - The echo line shows the exact value and the working hours, for example "**1w 1d** · 48 working hours".
   - On blur, the field is rewritten exactly, largest unit first.
   - A bare number, an unknown unit or a negative value shows an error and keeps the previous value.
   - LT = PT + WT is computed and never typed.
8. **Trigger** is push, pull, event or schedule.
   - Push and pull ask for a batch size.
   - Event asks for the event and a batch size.
   - Schedule asks for the schedule, Runs on and Items per run. A note says half the interval would be added to wait time (N7). The prototype does not count it.
9. The **metrics bar** can be hidden. When hidden, a one-line summary stays, and the choice is remembered.
   - The **Flow** group is computed on the critical path, which is the longest lead-time path: total lead time, process time, flow efficiency, first pass yield, and total queue.
   - Flow efficiency, first pass yield and total queue are rated.
   - The **Delivery** group holds the five DORA metrics, entered and never rated.
10. A pencil on a Delivery tile opens the Delivery panel, scrolled to that metric. Each metric has these fields:
    - value, plus "per day/week/month" for deployment frequency
    - entered by (person or AI skill) and a name
    - confidence (low, medium or high)
    - baseline value and an "as of" date
11. The **InfoTip** (ⓘ) after each metric name opens on hover, keyboard focus, or a click or tap.
    - Flow tips show the meaning, the formula and the target bands, with the current band in bold.
    - Delivery tips show the meaning, where the value comes from and the formula.
12. Other controls:
    - **Tidy layout:** lays the map out in columns by longest hop.
    - **Load 10-step sample:** replaces the map with the sample.
    - **Clear:** empties the map.
    - The legend is collapsible.
    - Zoom, fit and lock controls are custom.

## Flow

- **Canvas:** the toolbar on top, the canvas, and the metrics bar below.
- **Panels:** selecting a step docks the step panel on the right. Clicking a Delivery pencil docks the Delivery panel instead. Selecting a step while the Delivery panel is open replaces it.
- **Narrow screens:** under 640px, each panel covers the whole screen, and the metrics bar starts hidden and scrolls (at most 45% of the screen height).
- **Detail:** step detail follows zoom. At 100% or more, steps are full; below that they are compact, with only the title and PT, WT and %C&A.

## UI

Built from `design/components/bundle.css`, using `aie-` classes and tokens only, Inter, and Lucide icons at a 1.75 stroke. Components used:

- NodeCard for steps, styled by performer
- StepEditPanel
- MetricsBar with MetricTile and SoftwareMetricTile
- InfoTip
- the canvas controls from ValueStreamMapEdit

The queue triangle sits on the connector in front of the step: WIP above it, the batch below it. Where arrows join, they share one triangle.

![3-step seed at 1280px](canvas-data-box/1280-seed.png)
The seed map at full detail, with the legend open and both metric groups shown.

![Step edit panel at 1280px](canvas-data-box/1280-step-panel.png)
A Human + AI step selected: the docked panel with name, type, owner, team, AI model and AI tool.

![Delivery panel at 1280px](canvas-data-box/1280-delivery-panel.png)
The Delivery panel, opened from the Change lead time pencil.

![InfoTip on flow efficiency](canvas-data-box/1280-infotip.png)
The flow efficiency InfoTip: lead, formula and target bands, with the current band (Watch) in bold.

![10-step sample at 1280px](canvas-data-box/1280-sample-10.png)
The 10-step sample, fitted to the screen, in compact detail with a branch. Unreadable at this zoom.

![3-step seed at 320px](canvas-data-box/320-seed.png)
At 320px: the toolbar wraps, the legend is closed and the metrics bar is collapsed.

![Step panel at 320px](canvas-data-box/320-step-panel.png)
At 320px, the step panel covers the whole screen.

## UX and a11y notes

- ui-ux-designer: (reviewed the code and design READMEs, not the running app)
  - **Destructive actions:** Clear, Load sample and the Delete key destroy work with no confirm or undo. Confirm them, or rely on undo (E5).
  - **Connecting steps:** at 320px and by keyboard, users cannot connect steps. The handles are 10px and appear only on hover. Use a 24px hit area, and add a "Comes after" picker to the step panel.
  - **Selection opens the editor:** any click or drag-start opens the panel. Open it on click, Enter or an Edit button instead. Switch to an overlay below about 900px, not 640px.
  - **Panel focus:** focus does not move into the step panel, and at 320px the panel is not a dialog. Use `role="dialog"` with `aria-modal` and a focus trap on narrow screens, and move focus in on wide screens.
  - **Density:** a 10-step map is unreadable at fit. Add an overview level, wrap Tidy into rows, and add "fit to selection".
  - **Compact steps:** they lose their type text, so only colour tells performers apart. Add a type glyph or label at every zoom.
  - **Queue placement:** a start step has no triangle, but its WIP is still counted. Batch appears in both the data box and on the connector. Highlight the step's incoming queue when the step is selected.
  - **Saving durations:** "Saved as you type" is not true for durations; Escape while typing drops the value. Commit each valid parse.
  - **Critical path:** it is computed but never highlighted on the canvas. Missing PT, WT and %C&A make the metrics look better than the data supports. Show "partial" or "%C&A on 7 of 9 path steps".
  - **Schedule wait (N7):** it is not counted, and it affects the biggest waits.
  - **Delivery panel:** about 40 fields in one scroll. Show only the clicked metric. The pencil and info buttons sit close together on touch.
  - **320px layout:** the toolbar wraps to 3 rows. Use an overflow menu, and `100dvh`.
  - **Legend:** it covers a lot of canvas. Use a toggle and keep text at 11px or larger.
  - **Add step:** it can overlap an existing successor, is not panned into view, and can give duplicate default names.
  - **Keep:** the duration echo, exact formatting, InfoTip behaviour, and the split between rated Flow and unrated Delivery metrics.
- a11y-review: (static review of the diff)
  - **Arrows (2.1.1):** they can't be focused, so Disconnect can't be reached by keyboard.
  - **Connecting (2.1.1, 1.4.11):** steps can only be connected by dragging, and the handles are invisible until hover.
  - **Legend (2.4.3):** focus is lost when it opens or closes, because the toggle is unmounted. Its Close button misuses `aria-expanded`.
  - **Delete step (2.4.3):** focus is lost after it.
  - **Add step (2.4.3):** it opens the panel, but focus stays on the toolbar.
  - **Status messages (4.1.3):** adding a step, deleting one, loading the sample and clearing the map aren't announced.
  - **Narrow panel (2.4.3, 4.1.2):** under 640px the full-screen panel isn't a dialog, so Tab reaches the canvas behind it.
  - **Confidence bars (4.1.2):** `aria-label` on a span with no role isn't announced.
  - **Metrics toggle (4.1.2):** its label flips between show and hide. Use a constant label with `aria-expanded` and `aria-controls`.
  - **Toolbar (4.1.2):** `role="toolbar"` has no arrow-key navigation.
  - **Headings (1.3.1, 2.4.6):** section titles are `<p>`, not headings, and there's no main landmark.
  - **InfoTip:** only the lead is described, and the current band is marked by bold only. Add "(current)" text.
  - **Contrast:** check the 9px legend data swatch, the SVG edge labels and the handle and focus colours.
  - **Abbreviations:** `abbr title` is the only expansion of PT, WT and %C&A. Use visually hidden text.
- exploratory-testing: 19 probes, no console errors and no critical defects. The numbers were right for the seed and the 10-step sample, and input handling was right for `48h`, `1w 2d`, `1.5d`, `1D 3H` and `2 h`. Findings:
  - **Medium:** blank PT or WT counts as 0. Flow efficiency jumps to 36.6%, and new blank steps show lead time "0m".
  - **Medium:** deleting a middle step with the Delete key splits the flow silently, without the confirm the panel asks for.
  - **Low:** an invalid duration keeps the old value while the field still shows the bad text.
  - **Low:** deployment frequency rejects decimals, such as 2.5 / week.
  - **Low:** durations have no upper bound; `999999w` is accepted.

## Decisions

- **Panel-only editing:** one place to edit, and the data box stays read-only. Rejected: inline click-to-edit, tried in the first iteration and dropped by the user.
- **One mixed-unit field each for PT and WT:** it matches StepEditPanel and normalises on blur. Rejected: five fields for mo, w, d, h and m, tried and replaced when the prototype was restyled from the design system.
- **Working time, 1d = 8h, 1w = 5d, 1mo = 4w:** this follows design/README and mvp-order Decision 1. A hint under each duration field states the rule, because "48h → 1w 1d" read as a bug. Rejected: 1mo = 4.35w (the average month), tried and reverted to follow the design system.
- **Exact durations everywhere:** every unit, largest first, never rounded. Rejected: a rounded-down largest unit, which showed 2w for a 2w 1d 2h 30m path.
- **Critical path drives the Flow tiles:** the longest lead-time path through the DAG.
  - Total lead time and process time are summed along it.
  - Flow efficiency = process time ÷ lead time on that path.
  - First pass yield multiplies %C&A along that path.
  - Total queue sums WIP across the whole map.
- **No arrow loops:** arrows that would make a loop are refused. Rework loops come in E6.
- **Connector style follows the target step's trigger:** push draws the push arrow, pull the thin flow arrow. Arrows have no type of their own.
- **WIP is a step field ("Items waiting in front"):** it is drawn on the incoming connector's triangle.
- **DORA metrics are entered and never rated:** value, unit, source, confidence and baseline, held as project-level state. Per SoftwareMetricTile.
- **DORA durations use clock time:** change lead time and recovery time count 1d = 24h, not working time, because DORA measures elapsed time. The prototype still uses working time, so specs must change it.
- **Detail follows zoom:** full detail at 100% or more, compact below. It is set when a move ends, because a useStore zoom subscription caused a ResizeObserver loop during fit.
- **Design system changes:**
  - **InfoTip:** rename the section "How it's worked out" to **"Formula"**, which reads better (user). The design system should change.
  - **Legend in edit mode:** allow it, opened from a toolbar toggle, closed by default, with the choice remembered. ValueStreamMapEdit currently allows it in Map view only; the design system should change. The prototype shows it on the canvas, open by default at 1280px.
  - **Delivery editing:** done in a side panel. SoftwareMetricTile says edits open in place, so the design system should change (user asked).
  - **Compact Delivery tiles:** they show the edit pencil, though the design hides it on compact tiles. The design system should change.
  - **Small screens:** under 640px the panel covers the whole screen. The design has no small-screen panel, so a design system addition is needed.
  - **Pull arrow:** the design has no pull symbol, so the thin flow arrow is used. A design system addition is needed.
  - **Critical path:** it has no visual treatment. The prototype shows the path only in the lead time InfoTip ("Critical path now"), which is an extra section the design doesn't have. A design system addition is needed.
  - **Toolbar:** there's no toolbar component; it's built from `aie-btn`. A design system addition is needed.
  - **Unit of work:** it uses a native datalist and the presets aren't grouped. The design allows this for a first build, so the spec can keep it.
  - **No LT row per step:** NodeCard shows WT, and LT is in the panel and the tiles. This follows the design.
  - **Target bands in InfoTip:** copied from `src/flow/metrics.js` THRESHOLDS, which isn't exported. The spec should export the table, as the design requires.

## Data shape

These shapes were mocked in UI state only; the save-file schema was not touched. Durations are integer working minutes, or null when blank.

```js
// Step (node data)
{
  id, name,
  type: 'human' | 'human-ai' | 'ai' | 'automated' | 'gate',
  owner, team,                  // human, human-ai, gate
  aiModel, aiTool,              // human-ai, ai
  software,                     // automated
  pt, wt,                       // minutes | null; LT = pt + wt, computed
  ca,                           // 0–100 | null
  unit,                         // unit of work, from presets or free text
  trigger: 'push' | 'pull' | 'event' | 'schedule',
  batch,                        // push, pull, event
  event,                        // event
  schedule: 'Daily' | 'Weekly' | 'Monthly' | 'Custom', runsOn, itemsPerRun, // schedule
  wip,                          // items waiting in front | null
}
// Link: { source, target }, a DAG with no loops

// Project-level delivery metrics, one entry per DORA metric:
// deployFreq, changeLeadTime, recoveryTime, changeFailRate, reworkRate
{
  value,                        // number | minutes | percent | null ("Not entered")
  per: 'day' | 'week' | 'month',// deployFreq only
  source: 'person' | 'ai', by,  // the name or skill shown in "Entered by …"
  confidence: 1 | 2 | 3,
  baseline: { value, per?, asOf } | null,
}
```

## Open questions

- **Density:** how should a 10+ step map stay readable? Options are an overview level below about 50%, Tidy wrapping into rows, or fit to selection.
- **Selecting vs editing:** should selecting a step open the editor, or should editing need an explicit action? This matters for dragging, and for touch at 320px.
- **Keyboard and touch connecting:** a "Comes after" field in the panel, larger handles, or both?
- **Missing data:** how should the metrics treat blank PT, WT or %C&A? Show "—" or "partial", or count them as 0 as now?
- **Start steps:** where do WIP and batch go for a step with no incoming arrow?
- **Schedule wait (N7):** should it be added to the data box WT and the totals, and how should it be marked?
- **Delivery panel:** should it show only the clicked metric, or all five?
- **Decimal values:** should DORA percents and deployment frequency accept decimals?
- **Undo:** do destructive actions (Clear, Load sample, Delete key) confirm, or rely on undo (E5)?
- **Save-file schema:** the fields for steps and the five delivery metrics need a schema minor bump. Per AC23, each also needs a command, an MCP tool and an `llms.txt` entry.

## Reference

- Branch: `proto/canvas-data-box`
- Final commit: df8e047b462db823690dedc0913911d14de00237
- Prototype code is reference only; rebuild through /dev-team:specs, do not merge.
- This file is the source; the issue is a copy.
