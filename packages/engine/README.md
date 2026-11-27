# @lc/engine

The Life Constellation engine in TypeScript: a mechanical port of v0 `video/life.js` (ADR-0006), whose
frames are pixel-identical to v0. Every frame is a pure function of `t`.

## Module map

| Module | What it does | DOM |
|---|---|---|
| `constants.ts` | Screen size, scale, timings, font strings (`FONTS`) | none |
| `math.ts` | `clamp`, `lerp`, easings, seeded `mulberry32` | none |
| `color.ts` | `hexRgb`, `rgba`, `tint` | none |
| `types.ts` | `CastInput` and friends | none |
| `validate.ts` | `validateCast`, `CastError` | none |
| `core.ts` | `createCore`: clock, paths, ending timeline, events (v0 `LifeCore.create`) | none |
| `scene.ts` | `personAlpha`, `headPos` | none |
| `labels.ts` | `labelsAt`, `layoutLabels`, `smoothLabelOffsets` (injected `TextMeasure`) | none |
| `render.ts` | `createRenderer`, `FONT_SPECS`, `loadFonts` | canvas only, no globals |
| `compat.ts` | v0 `LifeCore` / `LifeRender` globals for `video/`; `compat-entry.ts` is the IIFE bundle entry | `document` only when called |

`tsconfig.core.json` type-checks everything except `render.ts` without the DOM lib. That is the
compile-time proof that the core has no DOM.

## Public API

```ts
import { createCore, validateCast, labelsAt, smoothLabelOffsets } from "@lc/engine";
import { createRenderer, loadFonts, FONT_SPECS } from "@lc/engine/render";

const core = createCore(cast); // throws CastError on invalid input; frozen; never mutates `cast`
await loadFonts(document.fonts); // or self.fonts in a worker
const renderer = createRenderer(canvas.getContext("2d")!, core, {
  createSurface: (w, h) => new OffscreenCanvas(w, h), // or a document canvas
});
renderer.draw(12.5);
```

`@lc/engine` also exports every constant in `constants.ts` (`W`, `H`, `NOW_Y`, `PXY`, `ENTER_DUR`,
`LEAVE_DUR`, `BEND_DUR`, the ending timings, `FONTS`) and `endingSeconds(nSeg)`: the seconds from the clock
stopping to the end of the film for an `order` of `nSeg` segments, so `core.duration` is
`clockSeconds + endingSeconds(nSeg)` rounded to 0.1 s. `@lc/model` uses it to fit the clock to a target length.

## Tests

| Command | Project | What |
|---|---|---|
| `pnpm --filter @lc/engine test` | node | Port vs frozen v0 (`Object.is` on every number), purity, labels, validation, coverage |
| `pnpm --filter @lc/engine test:browser` | browser (Playwright Chromium) | Decoded RGBA identity vs v0, statelessness, worker smoke test |
| `pnpm --filter @lc/engine perf` | perf (local only) | Port draw time vs v0 |

First run: `pnpm --filter @lc/engine exec playwright install chromium`.

The worker file is type-checked under the DOM lib (`tsconfig.json`), with one narrow cast for `self.fonts`
and `postMessage`. A WebWorker-lib config can't include `render.ts`, because `Surface` names
`HTMLCanvasElement`.

## Determinism rules

No `Math.random`, `Date.now`, `performance.now`, `Date`, timers, `requestAnimationFrame` or DOM globals in
`src/` (enforced by ESLint). Use the seeded `mulberry32`. `test/reference/life.v0.js` is frozen: never edit it.

## v0 quirks still preserved

- **Q1** `moves` `dur` defaults to 1.4 (in the code), not 0.8 (as the `cast.js` comment says).
- **Q2** `||` defaults treat 0 as unset.
- **Q3** The event text is always "Me is born", whatever `me`'s name is.
- **Q4** The label layout runs 7× per frame, and `enter: <id>` recomputes the parent's `xAt` on every call (Phase 4 perf candidates).
- **Q5** `hexRgb` only understands `#RRGGBB` (now enforced by `validateCast`).

## Fixed in Handoff 1.3

- **Q6** `drawConstellation` set `ctx.lineCap = "round"` outside `save`/`restore`, so after any frame at
  `t ≥ tConst` later frames stroked their open ring arcs with round caps and a frame depended on what was
  drawn before it. It is now wrapped in `save`/`restore`. Visible effect, only for `t > tConst`: the title
  rule's ends and the "today" glints are drawn with butt caps (a few end pixels, plus ±1–2 anti-aliasing
  along the gradient glints).
- **Q7** The text-width cache was a plain object checked with `in`, so a name like `constructor` hit
  `Object.prototype`. Caches and accumulators are now `Map`s and public records have a null prototype.
- **Input aliasing.** `createCore` now deep-copies and deep-freezes the cast; `core.cast` is that copy.

## Fixed in Handoff 2.4

- **Smoothed labels leaving their bounds.** `smoothLabelOffsets` averages 7 layouts (±0.3 s). Each tap's dx is
  relative to that tap's `cx`, so a fast crosser's averaged name could leave the bounds `layoutLabels` keeps,
  `[100 + w/2, W − 14 − w/2]`, and touch the age or run off screen. After averaging, a non-fixed label outside
  those bounds is clamped with `clampLabelDx` (v0's `clampDx`, now shared with `layoutLabels`). A label
  inside them keeps its dx exactly: re-clamping every label (`cx + dx − cx`) changes dx by rounding, and that
  alone moved glyphs a sub-pixel step (43 px in one owner frame). Visible effect: crossers' and leavers' names
  near the screen edges, for a few frames each. The oracle applies the same change to v0's source text at load
  time (`withLabelClamp`); `test/browser/label-clamp.intentional-diff.test.ts` bounds the pixel change.

## State rules (ADR-0009)

1. No context state crosses a frame boundary: any drawing state that isn't set before every use is changed
   inside `save`/`restore`. Tests: `render.state` (context properties unchanged by `draw`) and `render.stateless`.
2. The core owns its input: a plain-data deep copy, deep-frozen. Test: `core.isolation`.
3. No prototype-sensitive lookups: `Map` for caches and accumulators, `Object.create(null)` for records,
   `Object.hasOwn` for membership. Tests: `prototype-keys`, `render.prototype-keys`.

`loadFonts` follows ADR-0008: the font set is injected, it loads all 6 `FONT_SPECS` by default (v0 loaded
4; `compat` loads all 6 since Handoff 1.3), it skips `fonts.ready` once the set reports `"loaded"` (it never
settles in Chromium workers), and it resolves to `void`. None of this changes pixels.

`pnpm build` also writes `dist/life-engine.iife.js` (`scripts/build-iife.mjs`), which `video/` vendors.
