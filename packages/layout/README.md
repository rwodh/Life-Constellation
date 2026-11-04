# @lc/layout

Judges and (from Handoff 2.3) produces layouts (ADR-0011). `validateLayout(cast, { measure })` checks any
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
| `label-overlap` | error | two counted label rectangles intersect by > 2 px in both x and y, for at least `labelOverlapSeconds` |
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
| `labelOverlapSeconds` = 1 s added | The owner's decision (Handoff 2.2). Names that pass each other overlap for up to 0.9 s on the hand layout, because the engine's label smoothing slides them apart gradually, and a layout can't prevent that. The frames show those overlaps are real but brief, and the owner accepted them. A lasting overlap is still an error (M8). |
| `age-covered` ignores heads in transit | The renderer draws the axis on top of the lines, so a head entering, leaving or crossing passes behind the age, which stays readable. Eight first-run errors were this. A line parked on the age is still an error. |

Decisions on the open questions:
- `label-covers-head` includes the owner's large node after `tEnd`.
- `label-overlap` is the only check with a time minimum. No other check flickers on the reference casts.

## Tests

| Command | Project | What |
|---|---|---|
| `pnpm --filter @lc/layout test` | node | Mutations, merging, determinism, stats, `approxMeasure` calibration |
| `pnpm --filter @lc/layout test:browser` | browser | Real-measure calibration, measurement bound, performance |
| `pnpm --filter @lc/layout gen:metrics` | metrics (local only) | Regenerates the advance table |

Frames and reports from the browser tests go to `test/__artifacts__/`, which is git-ignored.
