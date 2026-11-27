# @lc/layout

Judges and produces layouts (ADR-0011). `validateLayout(cast, { measure })` checks any
`CastInput` numerically with the engine's own geometry and label layout, and reports what a person used to find by
looking at snapshots: overlapping or clipped names, crossing lines, a hidden age, a tangled constellation.

```ts
import { validateLayout, approxMeasure } from "@lc/layout";

const report = validateLayout(cast, { measure }); // throws the engine's CastError on an invalid cast
report.errors; // must be 0 to pass; warnings are reported
report.issues; // { severity, code, people, tFrom?, tTo?, ageFrom?, ageTo?, message }, sorted by time
report.stats; // minLineGapPx, labelStepOuts, transitCrossings, moves, moveDistancePx, minNodeGapPx
```

The function is pure and needs no DOM. The measure is injected: canvas `measureText` in `FONTS.name` wherever a
canvas exists. `approxMeasure` is a committed table of advances and Latin pair kerning for Node only, tested to
stay within `max(2 px, 3 %)` of the real measure in Chromium on Windows and Linux (CI). Plain advances alone
exceed that on Linux. Regenerate it with `pnpm --filter @lc/layout gen:metrics`.

## Sampling

- **Time checks**: every `sampleStep` (0.1 s) from 0 to `duration`, plus every `core.events()` time, using
  `smoothLabelOffsets`, which is what is drawn. A label counts from alpha 0.3.
- **Age checks**: every 0.02 years from −1 to `END`, over each line's existence. A family line starts at −1.
- **Transit windows**: `[joins, joins + 1.0]`, `[leaves, leaves + 0.9]`, `[dies − 0.4, dies]`. A crosser is always
  in transit.
- Consecutive samples of one problem merge into one issue (gap ≤ 1.5 steps).

## Checks

| Code | Sev. | Rule |
|---|---|---|
| `label-overlap` | error / warning | two counted label rectangles intersect by > 2 px in both x and y: an error for ≥ `labelOverlapSeconds` (1 s), a warning for ≥ `labelOverlapWarnSeconds` (0.2 s) |
| `label-clipped` | error | a counted label leaves x ∈ [2, W − 2] or y ∈ [2, H − 2] |
| `label-covers-head` | warning | a counted label meets a radius-8 circle around another head, or radius 20 around the owner's node after `tEnd` |
| `age-covered` | error | while the axis alpha > 0.3 and the age ≥ 0: a head outside transit (radius 12) or a counted label meets the age box |
| `line-crossing` | error | two non-crossers swap x order, both outside transit |
| `crossing-in-transit` | warning | the same, inside a window; never a joiner and the line it enters from, during its join |
| `lines-too-close` | warning | two non-crossers closer than 60 px for ≥ 0.3 years, outside transit |
| `edge-column` | warning | a non-crosser outside transit with x < 110 or x > 1000 for ≥ 0.2 years |
| `node-too-close` | error | two constellation nodes closer than 70 px at `tFade` |
| `node-out-of-bounds` | error | a node other than the owner's outside x 110–970 or y 200–960 |
| `constellation-crossing` | error | two non-adjacent segments of `order` intersect |
| `drift-crossing` | error | today mode: two straight drift paths intersect |
| `title-overlap` | error | a node or its label reaches below y 1340 at `tFade` |
| `order-incomplete` | error | `order` doesn't start and end with the owner, misses a node or repeats one, or holds a crosser or leaver |
| `missing-endpos` | error | today mode: a living non-crosser other than the owner has no `endPos` |

## Thresholds and calibration

The owner's hand layout was approved by eye, so it is the calibration reference, and every check must also catch a
deliberately broken cast (`test/validate.test.ts`, M1–M11). All numbers are in `DEFAULT_THRESHOLDS`. Every value
is the handoff's initial value, except for the two calibration results below.

| Change | Why |
|---|---|
| `labelOverlapWarnSeconds` = 0.2 s added | PR 9 review. An overlap from 0.2 s up to 1 s is reported as a warning, so passing names stay visible in the report. Anything shorter is a one-sample flicker. |
| `labelOverlapSeconds` = 1 s added | The owner's decision (Handoff 2.2). Names that pass each other overlap for up to 0.9 s on the hand layout, because the engine's label smoothing slides them apart gradually, and a layout can't prevent that. The frames show those overlaps are real but brief, and the owner accepted them. A lasting overlap is still an error (M8). |
| `age-covered` ignores heads in transit | The renderer draws the axis on top of the lines, so a head entering, leaving or crossing passes behind the age, which stays readable. Eight first-run errors were this. A line parked on the age is still an error. |

Decisions on the open questions:
- `label-covers-head` includes the owner's large node after `tEnd`.
- `label-overlap` is the only check with a time minimum. No other check flickers on the reference casts.

## Auto-layout

`layoutTimeline(timeline, { measure })` places every line, move, star and constellation node (today mode only)
and returns `{ cast, report, decisions }`. The cast is plain and deep-frozen; `report` is `validateLayout(cast)`;
`decisions` lists what the algorithm and each repair pass did. It is pure: the same input gives a deep-equal result.

1. **Crossers** take no slot. Direction: the side hint (`left` → `ltr`), else alternating in start order. A crosser
   starting < 0.2 years after the previous one moves later by up to 0.4 years; no other age ever changes.
2. **Rank**: partner, sibling, child 1; parent 2; grandparent 3; friend, first love, coworker, other 4.
3. **Starting slots**, the owner in the middle. Inside out on each side: rank 1 (first on the right), parents
   (first on the left), grandparents (first on the left), rank 4 on the side with fewer lines. Side hints win.
4. **Sweep** of joins, leaves and deaths in age order (ties: story order). A join from a line goes next to that
   line, on the side facing the owner; rank 1 goes next to the owner; rank 4 goes outermost. A leaver exits on
   its slot's side; a death bends toward the nearer edge (`X_MID`). Arrivals within 0.3 years of each other
   are one slot change, and so are departures.
5. **Columns**: `s = min(SPACING_MAX, (X_MAX − X_MIN)/(n − 1))`, centred on `X_MID`. Changed columns get a move
   0.5 years before an arrival or 0.4 years after a departure, lasting 1.2 years. Two slot changes that start at
   the same age become one move.
6. **Constellation**: an ellipse (rx 330, ry 389, cy 609, cx = the owner's column clamped to 440–640). Nodes left
   of the owner go up the left arc, the rest up the right, inner anchors lowest. Then any two living heads on one
   arc whose drift paths cross swap places. `order` follows the places around the loop.
7. **Repair**, up to `maxRepairPasses` (8) on the earliest error: names overlapping during the clock → spacing
   +20 px (to 220), then swap two adjacent rank-4 people; lines crossing → that slot change starts 0.3 years
   earlier; the age covered → `X_MIN` +20 px (to 170); a crowded constellation → both arcs up half a step,
   then the fuller arc's outermost node moves across. Anything else stops. The best pass is kept (fewest errors,
   then fewest warnings).

Constants are in `LAYOUT_CONSTANTS`. Two differ from the handoff:
- `X_MAX` is 990, not 1000. A line at 1000 px wobbles 5 px past the validator's 1000 px edge (`edge-column`),
  which the hand layout never does.
- The drift untangling in step 6 is new. "Inner anchors lowest" alone sends an inner head to the arc's widest
  point and across an outer head's path (`drift-crossing`, an error) on both reference casts.

Hand vs auto on the owner's cast (real measure):

| LayoutStats | hand | auto |
|---|---|---|
| errors / warnings | 0 / 13 (6 `crossing-in-transit`, 7 `label-overlap`) | 0 / 0 |
| minLineGapPx | 92.97 | 101.93 |
| labelStepOuts | 462 | 400 |
| transitCrossings | 6 | 0 |
| moves | 38 | 35 |
| moveDistancePx | 1770 | 2774.64 |
| minNodeGapPx | 202.43 | 193.72 |

`pnpm --filter @lc/layout compare:owner` draws both side by side at every event and writes a contact sheet to
`test/__artifacts__/` (local only: the frames show the owner's cast).

## Tests

| Command | Project | What |
|---|---|---|
| `pnpm --filter @lc/layout test` | node | Mutations, merging, determinism, stats, `approxMeasure` calibration |
| `pnpm --filter @lc/layout test:browser` | browser | Real-measure calibration, measurement bound, performance |
| `pnpm --filter @lc/layout gen:metrics` | metrics (local only) | Regenerates the advance table |
| `pnpm --filter @lc/layout compare:owner` | visual (local only) | Hand vs auto frames and contact sheet |

Frames and reports from the browser tests go to `test/__artifacts__/`, which is git-ignored.
