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

## v0 quirks preserved

- **Q1** `moves` `dur` defaults to 1.4 (in the code), not 0.8 (as the `cast.js` comment says).
- **Q2** `||` defaults treat 0 as unset.
- **Q3** The event text is always "Me is born", whatever `me`'s name is.
- **Q4** The label layout runs 7× per frame, and `enter: <id>` recomputes the parent's `xAt` on every call (Phase 4 perf candidates).
- **Q5** `hexRgb` only understands `#RRGGBB` (now enforced by `validateCast`).
- **Q6** `drawConstellation` sets `ctx.lineCap = "round"` outside `save`/`restore`. After any frame at `t ≥ tConst`, later frames stroke the open ring arcs (`arc(…, 0, 6.283)`) with round caps, so a frame depends on what was drawn before it. The strict statelessness tests are `test.fails` until the fix lands in its own PR.
- **Q7** The text-width cache is a plain object checked with `in`, so a name like `constructor` hits `Object.prototype`.

`loadFonts` follows ADR-0008: the font set is injected, it loads all 6 `FONT_SPECS` by default (v0 loaded 4;
`compat` passes v0's 4 until Handoff 1.3), it skips `fonts.ready` once the set reports `"loaded"` (it never
settles in Chromium workers), and it resolves to `void`. None of this changes pixels.

`pnpm build` also writes `dist/life-engine.iife.js` (`scripts/build-iife.mjs`), which `video/` vendors.
