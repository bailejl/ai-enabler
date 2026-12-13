# NodeCard

A process step on the value stream map. It is the same object in edit mode (ValueStreamMapEdit) and view/export mode (ValueStreamMap). Shared classes: `aie-step` in `components/bundle.css`.

**Detail follows zoom, not mode:** below 100% the step is compact (PT, WT, %C&A); at 100% and above it adds actor · role · unit, Batch, Trigger and ranges.

## Anatomy

- **Step box** (64px tall, 200px wide, `radius-md` top corners): title (13px / 700), then actor type · role (12px, `ink-muted`).
- **Data box** attached below (`surface-subtle`, `radius-md` bottom corners, hairline `border` rules): three rows, **PT** (process time), **WT** (wait time) and **%C&A**, with tabular figures. The full map adds Batch, Trigger and ranges.
- Per step, show wait time rather than lead time. Lead time is the total, shown in the MetricTile bar and the map's lead-time ladder.

## Step types (box style)

| Type       | Style                                                                                                                                           |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Human      | `surface-raised`, 1.5px `border-strong`                                                                                                         |
| Human + AI | `ai-tint`, 2.5px `accent-text`. Teal only ever means a step uses AI.                                                                            |
| AI         | `accent` fill, 2.5px `accent-text`, `brand-deep` text. Darker than Human + AI so the two differ in lightness, not just hue. _(Recommended, E4)_ |
| Automated  | `step-automated`                                                                                                                                |
| Gate       | Human style plus an `ink` diamond top-left                                                                                                      |

## States

| State                  | Style                                                        |
| ---------------------- | ------------------------------------------------------------ |
| Constraint             | `danger-tint`, 3px `danger`. Only one per map.               |
| Breaks first under AI  | 2.5px dashed `warning`                                       |
| Selected (editor only) | 2px `brand` outline + 4px `brand-tint` halo. Never exported. |

## Queues

Queues sit **between** steps, not on them: an inventory triangle (neutral, `ink` outline) above the connector, with "WIP n" below it in `ink-muted`. The constraint's incoming queue turns `danger` (tint fill, red outline and count). This replaces the retired QueueBadge.

Batch size and cadence sit under the connector in bold `ink` ("~40 / week"), as on the map's push arrows. Cards carry no corner badges.

## AI opportunities

An AI opportunity is a **kaizen burst** (`brand` starburst, number in `on-brand`) on the step's top-right corner, with a short note starting "**AI:**" that names the change and the expected gain ("AI: automated acceptance stage, −20 h wait"). Opportunities are blue because they are planned improvements; teal is reserved for steps that already use AI.

## Connectors

1.5px `border-strong` lines with a small arrowhead. The full map adds push, pull, information-flow, rework and bypass styles.

The consumer provides the step data, type, state, queue and any kaizen.
