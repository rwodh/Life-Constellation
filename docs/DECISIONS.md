# Decision log

ADR style: context, decision, consequences. Status: **Accepted, 2026-11-02**, unless noted (ADR-0010 and ADR-0011: 2026-11-03).
This file is the source for every "per ADR-000N" reference in the brief and the handoffs.

| ADR | Decision |
|---|---|
| [0001](#adr-0001-architecture-brief-4-confirmed-with-amendments) | Architecture in brief §4 confirmed, with 8 amendments (A7 measured in 1.1) |
| [0002](#adr-0002-monorepo-tool-pnpm-workspaces-no-turborepo-yet) | pnpm workspaces; no Turborepo yet |
| [0003](#adr-0003-web-framework-vite--react--typescript-spa) | Vite + React + TypeScript SPA (not Next.js) |
| [0004](#adr-0004-muxer-mediabunny) | Mediabunny (mp4-muxer is deprecated) |
| [0005](#adr-0005-mvp-ending-modes-up-to-today-only) | MVP ships "Up to today" only; "Whole life" deferred |
| [0006](#adr-0006-engine-port-contract) | Engine port contract: pixel equivalence, DOM-free renderer; Phase 1 = 1.1–1.3 (done); renders proven by PNG sequence |
| [0007](#adr-0007-tooling-baseline) | Node 24, pnpm 10, strict TS, ESLint + Prettier with determinism rules, Vitest |
| [0008](#adr-0008-font-loading-contract) | Font loading: per-font `load()` is the signal; skip `fonts.ready` once `status` is `"loaded"` |
| [0009](#adr-0009-renderer-statelessness-and-input-isolation) | No context state leaks between frames; the core owns a frozen copy of its cast; no prototype-sensitive lookups |
| [0010](#adr-0010-story-data-model-settles-adr-0001-a3) | Story data model: facts in the graph, display choices as view hints; `{ year, month? }` dates; `schemaVersion` |
| [0011](#adr-0011-auto-layout-and-the-layout-validator) | Validator first (calibrated on the hand layout), then deterministic auto-layout; injected text measure |

---

## ADR-0001 Architecture (brief §4): confirmed, with amendments

**Context.** §4 proposes `apps/web` + `packages/{engine,layout,export}` + `video/`, one deterministic engine
shared by the preview, the export and the HyperFrames render, client-side WebCodecs export with a measured
fallback, and a graph data model.

**Decision.** Confirmed. One pure engine, local-first data, and client-side export are the right shape for a
private, zero-server MVP. Amendments:

- **A1. The renderer is DOM-free too, not only the core.** Export runs in a Worker on an `OffscreenCanvas`, where
  `document` does not exist. The renderer takes a 2D context plus an injected surface factory, and fonts are
  loaded by the host (`document.fonts` or `self.fonts`). v0 calls `document.createElement` for its two layers;
  the port must not.
- **A2. Label layout becomes a pure, exported function with an injected text measure.** The Phase 2 validator
  must run *the engine's own* label layout, not a copy. v0 buries it inside the renderer closure (`labelsAt`,
  `layout`, the 7-tap smoothing in `drawLabels`). Phase 2 decides how Node gets real glyph widths (an advance
  table generated from the font file, or running the validator in a browser).
- **A3. An explicit compile pipeline:** Story graph → Timeline (ages relative to the owner) → `CastInput`
  (with layout) → frames. The engine only ever sees `CastInput`. The graph types, validation and the compile
  step live in `packages/model`, created in Phase 2 when layout needs its input type. Gaps in the §4 data model
  to settle in the Phase 2 data-model ADR:
  - the editor offers "grandparent", but `Relationship.kind` has no such value;
  - death is a fact about a `Person` (`deathYear`); `endKind: "passed"` on a `Relationship` is a second source of truth for it;
  - ages are fractional (the owner's `endAge` is 23.95), so dates need `{ year, month? }`, not `Year`;
  - "crosses" is a display choice for a short relationship, not a fact about it: store it as a view hint keyed by relationship id;
  - stored drafts need a `schemaVersion` for IndexedDB migrations.
- **A4. Frame-timing contract.** Export frame `i` is drawn at `t = i / fps`, computed from the integer `i`
  (never `t += 1 / fps`). Frame count is `Math.round(core.duration * fps)`.
- **A5. Self-host fonts in `apps/web`** (Inter, Cormorant Garamond, Noto fallbacks). The Google Fonts CDN
  sends every visitor's IP address to Google, which contradicts "nothing leaves your device", and a worker has
  to load fonts through `FontFace` anyway. `video/` may keep its CDN link.
- **A6. Audio and workers.** Web Audio (`AudioContext`, `OfflineAudioContext`) is not available in workers.
  Either decode and mix in the worker with WebCodecs `AudioDecoder` (Mediabunny helps), or mix on the main
  thread and transfer PCM. The Phase 3 spike decides.
- **A7. Preview performance lever.** v0 runs the label layout 7 times per frame and samples every line every
  0.025 years with three glow passes. Phase 1 records a baseline. If a mid-range phone can't hold ≥ 55 fps at
  1080×1920, Phase 4 renders the preview at a lower internal resolution. The preview may differ from the export
  in pixels; the export may never differ from itself.
  - **Measured in Handoff 1.1** (owner cast; Ryzen 5 7535HS laptop, Windows 11, headless Chromium 156; each
    draw followed by a 1-px `getImageData`): v0 mean 47.9 ms / p95 82.5 ms; port mean 46.1 ms / p95 59.3 ms.
    60 fps needs 16.7 ms, so full-resolution 60 fps preview is ~3× over budget **on a laptop**: the lever is
    required, not optional. The number is pessimistic (headless, forced readback every frame); Phase 4 measures
    headed Chrome with `requestAnimationFrame` and no readback before choosing the preview scale.
  - **Export-time consequence (Phase 3).** Drawing alone is ~46 ms × 3,975 frames ≈ 3 minutes for the 132.5 s
    owner video on this laptop, before encoding. Phones will be several times slower. The Phase 3 spike must
    measure export time per minute of video on the device matrix, and the duration options (30 / 60 / 90 /
    ~130 s) should be judged against it. Phase 4 perf candidates: compute the label layout once per 0.1 s grid
    point instead of 7× per frame, memoise the parent `xAt` for `enter: <id>`, adaptive line sampling.
- **A8. What "the same frames" means.** Same browser + same `t` → same pixels. Across browsers, positions and
  timings are identical but rasterisation and fonts differ slightly, so a Safari preview and a Chrome export
  are not pixel-identical. Tests compare within one browser build.

**Consequences.** Handoff 1.1 implemented A1 and A2. Phase 2 opens with the data-model ADR (A3; settled by ADR-0010). A4–A7 go into
the Phase 3 and 4 handoffs.

## ADR-0002 Monorepo tool: pnpm workspaces, no Turborepo yet

**Context.** Brief §6 asks "pnpm workspaces vs Turborepo". They are not alternatives: Turborepo is a task
runner and cache that sits on top of a pnpm workspace.

**Decision.** pnpm workspaces only. `pnpm -r` already runs scripts in dependency order, and with 3–5 small
packages a full build takes seconds.

**Consequences.** CI runs every task on every PR. Revisit when CI wall time passes ~10 minutes or local builds
pass ~1 minute. Adding Turborepo later is additive (a `turbo.json` over the same workspace); nothing has to move.

## ADR-0003 Web framework: Vite + React + TypeScript SPA

**Context.** The MVP has no server: drafts live in IndexedDB, and rendering and encoding happen in the browser.
The app needs a Worker with `OffscreenCanvas`, WASM bundling (the optional AAC encoder), a fast static landing
page with Open Graph tags, and static hosting.

**Decision.** Vite + React + TypeScript, built to static files. The landing page's `<head>` (title, description,
OG image) is static HTML in `index.html`; add prerendering only if a later page needs it.

**Why not Next.js.** Its strengths (SSR, server components, server actions, image optimisation, API routes) go
unused in a local-first MVP, and static export switches most of them off. Workers and WASM need more
configuration there than in Vite. Vite also shares its config with Vitest.

**Consequences.** No per-page SSR. If the Phase 7 public gallery needs per-page SEO, add prerendering or a small
server route then. The engine, layout, model and export packages are framework-agnostic, so a later move is
contained to `apps/web`. The router and state library are chosen in the Phase 4 handoff.

## ADR-0004 Muxer: Mediabunny

**Context.** Brief §4 lists Mediabunny or mp4-muxer.

**Decision.** Mediabunny. mp4-muxer is deprecated and superseded by Mediabunny (same author) and will get no
further fixes. Mediabunny is tree-shakable, works in workers, and also brings demuxers and WebCodecs helpers
that Phase 5 needs for user audio. Licence: MPL-2.0.

**Consequences.**
- MPL-2.0 is file-level copyleft: using it unmodified is fine. If we patch its files, those files stay MPL.
  List it on a third-party licences page (Phase 6).
- **Codec licensing flag.** `@mediabunny/aac-encoder` (a WASM build of FFmpeg's AAC encoder) covers browsers
  without native AAC encoding. AAC is patent-encumbered: with the browser's native encoder the vendor carries
  that; shipping our own encoder moves the exposure to us, and FFmpeg adds LGPL obligations. Prefer native
  encoders; get advice before launch if the fallback ships.
- **Music licensing is unaffected by the muxer.** Any bundled track still needs a licence that covers
  redistribution inside end-user exported videos (brief §6.1).
- Phase 3 test note: one project reported Playwright's headless-shell Chromium crashing in
  `VideoEncoder.encode`, and no AAC encoding in Linux Chromium. Export tests in CI should use full Chromium and
  be video-only on Linux.
- The fallback (MediaRecorder vs a server render queue) is still the Phase 3 decision record.

## ADR-0005 MVP ending modes: "Up to today" only

**Context.** The engine supports two endings. "today" stops at the owner's current age with no invented deaths.
"star" (the brief's "Whole life") makes the owner the last star and usually needs invented future events: a
partner who dies, a child who keeps climbing, a clock that runs to ~85.

**Decision.** The MVP ships "Up to today" only. The editor has no mode picker. `Story.endMode` stays the union
`"today" | "whole-life"` so adding it later needs no migration. The engine keeps star mode and keeps testing it
(the owner's skill and its default cast use it).

**Why.**
1. Honesty and sensitivity: a public product shouldn't put "invent your living relatives' deaths" one click away.
2. Scope: it roughly doubles Phase 2, the hardest engineering (climbers, the self-star, star positions for
   future deaths, an 85-year clock).
3. "Up to today" is the true story, and it is what the hero video shows.

**Consequences.**
- Phase 2 "done when" changes to: the owner's cast **and a second synthetic today-mode cast** (generic roles,
  no deaths of living people) lay out with 0 validator issues. Star-mode auto-layout becomes a post-launch item.
- If "Whole life" returns: a separate opt-in step, an "imagined" marker in the video, and no auto-generated
  deaths. Every future event is typed by the user.

## ADR-0006 Engine port contract

**Context.** Phase 1 ports `life.js` to TypeScript. "Byte-identical" needs a precise, testable meaning, and the
port has to be safe to review.

**Decision.**
1. **Mechanical port.** The same arithmetic in the same order, the same canvas calls in the same order, and
   constants copied verbatim (`6.283` stays `6.283`; `Math.pow` stays `Math.pow`; `||` defaults stay `||`). No
   visual change or bug fix rides along: those get their own PR with an intentional golden update.
2. **Module split.** `core` (pure; compiled without the DOM lib), `scene` + `labels` (pure; injected text
   measure), `render` (canvas only; injected surface factory; runs on `OffscreenCanvas` in a worker), and
   `compat` (v0's `LifeCore`/`LifeRender` globals for `video/`, Handoff 1.2).
3. **Equivalence means decoded RGBA identity** against a frozen copy of v0 `life.js`, both drawn in the same
   browser build in the same test run. For HyperFrames: snapshot PNGs are pixel-identical after decoding (not
   file bytes) on the same machine with HyperFrames 0.9.2, and the full MP4s match under `ffmpeg -f framemd5`
   (file bytes differ through container metadata). This replaces "byte-identical" in the Phase 1 done criterion.
4. **`video/` uses a generated, committed IIFE bundle** (`video/vendor/life-engine.js`), so the HyperFrames
   project stays self-contained (the HyperFrames desktop app and the skill open the folder directly). CI fails
   if the bundle is stale.

**Consequences.** v0 quirks are preserved and listed in `packages/engine/README.md`.

**Amendment (2026-11-02, after the 1.1 review).** Phase 1 is three PRs, merged in this order:
1. **1.1** port + tests (merged, PR #2).
2. **1.2** switch `video/` to the bundle and prove HyperFrames equivalence against v0. This is the last
   comparison against unmodified v0, so it must land **before** any intentional pixel change.
3. **1.3** the first intentional pixel change: the Q6 context-state leak (ADR-0009). From 1.3 on, the
   equivalence oracle is v0 with `ctx.lineCap = "butt"` set before every draw: 0 differing
   bytes for every frame with `t ≤ tConst`, and for `t > tConst` differences only within 3 px of the title rule's
   end points (any delta) and within 3 px of the "today" glint segments (channel delta ≤ 2, from changed
   anti-aliasing on gradient strokes) (their caps are now butt instead of round). Every frame that differs
   from the 1.2 baseline must have `t > tConst`. `test/reference/life.v0.js` itself stays frozen; the oracle
   change lives in the test harness.

Phase 1 is done when 1.3 is merged. **Done: PRs #2, #4 and #5, merged 2026-11-03.**

**Amendment 2 (2026-11-03, after the 1.2 and 1.3 reviews): how a HyperFrames render is proven unchanged.**
This replaces the HyperFrames half of §3 (the in-browser equivalence tests are unchanged).
- **MP4 files are not compared.** H.264 encoding isn't repeatable here: two renders of identical frames decode
  to different frames, so `ffmpeg -f framemd5` only tests the encoder.
- **The proof is a PNG-sequence render:** `npx hyperframes@0.9.2 render --fps 30 --workers <n> --format png-sequence`
  before and after, compared with `video/tools/compare-frames.mjs pngs` (decoded RGBA, every frame). Use the same
  `--workers` value on both sides. Since 1.3 the engine is stateless, so worker chunking can't change a frame.
- **Snapshots are a quick check only**, always taken with `--browser-gpu`.
- **The GPU mode must match.** If the GPU probe times out, HyperFrames silently falls back to software rendering
  and every pixel differs from a hardware run. Every proof records the GPU mode from both runs' logs (for
  example "hardware D3D11"); a mismatch invalidates the comparison.
- **A baseline is only as clean as the code that made it.** Pre-1.3 bundles leaked Q6 state between snapshots
  taken on one page. If a difference appears against a baseline made before 1.3, re-take that baseline frame in
  a fresh run before classifying it. (That is how 1.3's seven early-snapshot differences were resolved.)
- **"Stop and report"** in a handoff means: don't change code, tests or acceptance criteria to make a
  comparison pass. Gathering diagnostic evidence before reporting is expected.
- **A render whose log shows a font-loading warning is invalid.** If a HyperFrames log contains "fonts still
  loading …" (often with a transient-failure retry), that chunk was drawn with fallback fonts. Discard the run and
  re-run it on an idle machine; never classify its differences. (Found in the Handoff 2.4 proof, where one worker
  drew frames 2983–3975 with fallback fonts while tests were running.)
- **The reference from now on is the latest merged PNG sequence** (today: the 1.3 output, v0 + the Q6 fix).
  The in-browser oracle against frozen v0 (amendment item 3) stays as the engine's regression test.

## ADR-0007 Tooling baseline

**Decision.**
- Node 24 LTS (`.nvmrc`), pnpm 10 (`packageManager` field), TypeScript `strict` + `noUncheckedIndexedAccess`.
- ESLint (flat config) + typescript-eslint + Prettier. ESLint over Biome because `no-restricted-properties`
  expresses the determinism ban directly (`Math.random`, `Date.now`, `performance.now`), so the review
  checklist becomes a lint rule.
- **Determinism lint** for `packages/engine/src/**`, `packages/model/src/**` (added 2026-11-03) and
  `packages/layout/src/**`: no `Math.random`,
  `Date.now`, `performance.now`, `Date`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `document`,
  `window`, `navigator` (only `packages/engine/src/compat.ts` may touch `window`/`document`).
- Vitest: a Node project for pure code, and browser mode (stable since Vitest 4) with Playwright Chromium for
  canvas tests.
- Supply chain: frozen lockfile in CI, GitHub Actions pinned by commit SHA, pnpm's dependency build-script
  allowlist, and `minimumReleaseAge` if the installed pnpm supports it.
- `.gitattributes` forces LF line endings: the owner works on Windows, and CI compares generated files byte for byte.

## ADR-0008 Font loading contract

**Context.** v0's `loadFonts` waited for `document.fonts.load(spec)` for each font and then for
`document.fonts.ready`. In Handoff 1.1, `self.fonts.ready` never settled inside a Chromium 156 worker: after
15 s `status` was `"loaded"` and `ready` was still pending, so the worker hung. Text measurement (and so label
layout) depends on the real fonts being loaded before the first measured frame.

**Decision.**
1. `loadFonts(fonts)` resolves after every `FONT_SPECS` entry's `fonts.load(spec)` has settled, then awaits
   `fonts.ready` **only if** `fonts.status !== "loaded"`. (Accepted as implemented in 1.1.) On the main thread
   this is equivalent to v0: when `status` is `"loaded"`, `ready` would have resolved immediately anyway.
2. The per-font `load()` promises are the source of truth, never `ready` alone.
3. `loadFonts` keeps v0's behaviour of not throwing when a font fails to load (the preview should still show
   something). **Export must not rely on that:** before encoding the first frame, the Phase 3 export worker
   checks `fonts.check(spec)` for every `FONT_SPECS` entry and fails with a visible error if any is false.
   An export must never silently fall back to a system font.
4. Renderers call `redraw()` (which clears the text-width cache) after `loadFonts` resolves, as v0 did.

**Consequences.** The worker test is the regression test for (1). If a future Chromium fixes `ready` in workers,
nothing changes. If `status` ever stays `"loading"` forever in a worker, `loadFonts` would hang again: the
Phase 3 export adds a timeout around it that reports which spec failed `fonts.check`.

## ADR-0009 Renderer statelessness and input isolation

**Context.** "Every frame is a pure function of `t`" had three holes, found in the 1.1 review:
- **Q6, context-state leak.** v0's `drawConstellation` sets `ctx.lineCap = "round"` outside `save`/`restore`.
  Any frame drawn after a frame with `t > tConst` strokes its ring arcs, the "today" glints and the title rule
  with round caps, so a frame depends on what was drawn before it. A sequential render hides this; scrubbing
  the preview, seeking, and any parallel or chunked export expose it.
- **Input aliasing.** `createCore` keeps references into the caller's cast (`cross`, `star`, `endPos`, and
  `core.cast` itself, which the renderer reads for `seed`, `title` and `lines`). An editor that mutates its draft
  after building a core would silently change that core's frames.
- **Q7, prototype-sensitive keys.** String-keyed plain-object lookups (`widths` text cache checked with `in`,
  the label smoothing accumulator, id lookups) misbehave for keys such as `constructor`, `toString` or
  `__proto__`: the width becomes `NaN` and the label is not drawn, or the cache's prototype is replaced. Names
  are user-typed text from Phase 4 on.

**Decision.**
1. **No context state crosses a frame boundary.** Any function that changes drawing state that isn't set before
   every use (`lineCap`, `lineJoin`, `miterLimit`, line dash, `globalAlpha`, `globalCompositeOperation`, shadow,
   `filter`, `imageSmoothingEnabled`, text alignment/baseline/direction) wraps the change in `save`/`restore`.
   A test asserts that these properties are unchanged by `draw(t)` at every sampled time, and the
   ascending-vs-shuffled and `a/b/a` statelessness tests are required gates, never `test.fails`.
2. **The core owns its input.** `createCore` deep-copies the cast (plain-data copy; no `structuredClone`, which
   is not in the core's DOM-free lib) and deep-freezes the copy. `core.cast` is that frozen copy.
3. **No prototype-sensitive lookups** in engine source: `Map` for caches and accumulators, null-prototype
   objects (`Object.create(null)`) for records exposed through the public API, and `Object.hasOwn` for
   membership checks.

**Consequences.** Fixed in Handoff 1.3, after 1.2 (see ADR-0006 amendment). Only frames with `t > tConst`
change, and only in the ring/glint/title-rule strokes. The owner's existing MP4 is unaffected if HyperFrames
draws frames in order; Handoff 1.2 checks this by rendering v0 twice and comparing. The `layout` and `export`
packages follow the same three rules.


## ADR-0010 Story data model (settles ADR-0001 A3)

**Context.** Brief §4 sketched `Person`, `Relationship` and `Story`. ADR-0001 A3 listed five gaps. The model has
to serve two views: the constellation now (Phase 2–4) and a family tree later (Phase 8). It must also be safe to
keep in IndexedDB for months and to read back after the format changes.

**Decision.**

1. **Pipeline.** `Story` (what the user said) → `compileTimeline(story, { asOf, palette })` (`@lc/model`) →
   `Timeline` (ages relative to the owner, no positions) → `layoutTimeline(timeline, { measure })`
   (`@lc/layout`) → `CastInput` (`@lc/engine`) → frames. Each stage is a pure function. The engine never sees
   the graph, and the model never sees pixels.
2. **Facts vs view hints.** The graph holds only facts: who exists, when they were born and died, how they
   relate, and when a relationship started and ended. How the constellation *shows* someone (as a crosser,
   hidden, entering from a side, a colour override) is a **view hint**, stored separately per view, so the
   family tree never inherits a display choice.
3. **Types** (version 1):
   ```ts
   type PersonId = string;            // opaque; the app generates UUIDs
   type RelationshipId = string;
   interface PartialDate { year: number; month?: number }   // month 1–12; no day
   interface Person { id: PersonId; name: string; born?: PartialDate; died?: PartialDate }
   type RelationshipKind =
     | "parent"        // a is a parent of b (directed). The editor's "child" preset is a parent edge from owner to child.
     | "grandparent"   // a is a grandparent of b (directed). A shortcut the family tree can later refine into two parent edges.
     | "sibling" | "partner" | "friend" | "first-love" | "coworker" | "other";   // symmetric
   interface Relationship {
     id: RelationshipId; a: PersonId; b: PersonId; kind: RelationshipKind;
     since?: PartialDate; until?: PartialDate; untilKind?: "left" | "drifted";
   }
   interface PersonHint {
     personId: PersonId;
     show?: "auto" | "cross" | "hidden";   // default "auto"
     side?: "left" | "right";              // where they enter/leave or cross from
     enterFrom?: PersonId;                 // whose line they branch from (overrides the default parent)
     color?: string;                       // #RRGGBB override of the palette colour
   }
   interface Story {
     schemaVersion: 1;
     ownerId: PersonId;
     people: Person[];                     // array order = the editor's order
     relationships: Relationship[];
     endMode: "today" | "whole-life";      // "whole-life" is rejected by compile in the MVP (ADR-0005)
     durationS: number;                    // target total length: 30, 60, 90 or 130 in the editor
     palette: string;                      // palette id; colours resolved by the caller
     title: string;
     lines: string[];                      // 0–2 lines
     constellation: { hints: PersonHint[] };
   }
   ```
4. **The five A3 gaps:**
   - **Grandparent** is its own directed kind. The editor needs it without asking which parent's side; the
     family tree can ask later and replace it with two `parent` edges.
   - **Death is a `Person` fact** (`died`). Relationships only end by `left` or `drifted`. There is no
     `endKind: "passed"`: a death is never stored twice.
   - **Dates are `{ year, month? }`.** A missing month means mid-year. A date's position is
     `year + (month − 0.5) / 12`, or `year + 0.5` without a month; an age is the difference between two
     positions. ("today" is passed in as `asOf`, so the owner's `endAge` for born Nov 2002, today Nov 2026, is 24.0.)
   - **Crossing is a view hint** (`show: "cross"`), not a relationship kind.
   - **`schemaVersion`** is on every stored story. `parseStory(raw: unknown)` checks the structure of untrusted
     data (IndexedDB, imported files) and migrates older versions step by step; version 1 has no migrations yet.
5. **One relationship per pair of people.** A friend who becomes a partner is recorded as the relationship that
   matters most; the history of a relationship's kind is out of scope.
6. **Who is in the constellation:** the owner, plus everyone with a relationship to the owner whose hint isn't
   `hidden`. People connected only through others (a parent's friend) aren't shown in the MVP.
7. **"Today" is an input.** `compileTimeline` takes `asOf` from the caller; nothing in model, layout or engine
   reads the clock (ADR-0007 determinism lint covers `packages/model/src` too).
8. **No runtime dependencies.** Validation is hand-written (structural `parseStory` + semantic `validateStory`),
   following the ADR-0009 rules (`Map`/`Set`, `Object.hasOwn`, null-prototype records).

9. **Short family stays and pre-birth relationships** (Handoff 2.5). A sibling or child who joins and dies in
   under a year is still compiled without an issue; family cannot be shown as a crosser. A non-crossing person
   whose relationship with the owner ended before the owner was born is omitted with an `ended-before-owner`
   warning. A death before the owner's birth keeps precedence and reports `died-before-owner`.

**Consequences.** The editor's "what happens" choice maps to facts plus hints: *family* and *joins* come from
dates, *leaves* from `until`, *becomes a star* from `died`, *crosses* from the hint. People who died before the
owner was born aren't shown yet (compile reports it). A future relationship-history feature needs a schema
version bump. Music fields arrive with Phase 5 as version 2.

## ADR-0011 Auto-layout and the layout validator

**Context.** The hand layout (`x`, `moves`, `star`, `endPos`, `bend`, `order`, sides) took three rounds of
snapshots to get right. Phase 2 must produce it automatically and judge it numerically with the engine's own
geometry and label layout (ADR-0001 A2).

**Decision.**
1. **Validator first, then auto-layout** (Handoffs 2.2 and 2.3). The validator takes any `CastInput`, including
   the owner's hand layout, which is the calibration reference: it was approved by eye, so the validator must
   report **0 errors** on it, and every check must also catch a deliberately broken layout (mutation tests).
2. **Text measurement.** Layout and validator take an injected `TextMeasure`, like the engine's labels. The
   canonical measure is canvas `measureText` with the real fonts (the editor, a worker, and the browser test
   project). For Node tests and tooling, `@lc/layout` ships a committed advance-width table for `FONTS.name`,
   generated in Chromium, with a tested error bound against the real measure.
3. **Validator.** It samples every 0.1 s from 0 to `duration` plus every event time, using the engine's
   `smoothLabelOffsets` (what is actually drawn), `headPos`, `xAt` and `nodePos`. It merges consecutive samples
   of the same problem into one issue with a time and age range, for editor messages like "Mom and Dad's names
   overlap around age 18". **Errors** must be 0 to pass; **warnings** are reported. Phase 2's "0 validator
   issues" means 0 errors. Crossings while a line enters or leaves are warnings (the owner's hand layout has
   them: a first love walking out across other lines reads well); crossings at any other time are errors.
4. **Auto-layout** (today mode only, ADR-0005), deterministic, no randomness:
   - Sweep the events in age order, keeping the active non-crossing lines in left-to-right slots. The owner is
     central. Parents flank the owner, grandparents sit outside their side, siblings and the partner sit next
     to the owner, children sit next to their parent, and friends go toward the edges. Someone who will leave
     is outermost on the side they exit. Ties break by the story's people order.
   - Spread the slots evenly around x = 565, inside 130–1000 px, with spacing capped at 170 px. When the slots
     change, emit `moves`: 0.5 years before an arrival (making room) and 0.4 years after a leave or death
     (closing the gap), lasting 1.2 years.
   - Edge joiners enter from their slot's side. People born from a line enter from it. Leavers exit on their
     slot's side. Bends point toward the nearer edge. Crossers alternate direction and are staggered by
     ≥ 0.2 years (the only age change layout may make: at most 0.4 years, and only for crossers).
   - The constellation: the owner's node stays at the bottom (its column at `endAge`, y = 998). The other nodes
     (living, non-crossing people and stars) sit on an elliptical loop through y 220–950: nodes whose column
     (at the end, or at death for stars) is left of the owner's go up the left side, the rest up the right
     side, inner columns lower. This keeps drift paths and constellation edges from crossing. `order` follows
     the loop. (Exact angles in Handoff 2.3.)
   - After placing, run the validator and repair (widen spacing, swap adjacent friend slots, retime moves) for a
     bounded number of passes. Report what changed.
5. **Quality bar.** On the owner's cast and a synthetic today-mode story: 0 errors; for each warning code, no
   more warnings than the owner's hand layout has; plus a metrics table (minimum line gap, number of moves,
   total move distance, label step-outs, transit crossings) and side-by-side hand/auto frames for the owner to
   judge "looks as good".

**Consequences.** The editor gets numeric warnings for free (Phase 4 shows validator issues). Star-mode
auto-layout stays post-launch. The thresholds are recorded in `packages/layout/README.md`; changing one needs
the calibration and mutation tests to still pass.

**Amendment (2026-11-27, after the 2.2 and 2.3 reviews).**
- **`label-overlap`** is an error from 1 s (`labelOverlapSeconds`). That is **the owner's decision**, made after
  seeing the hand layout's frames. An overlap from 0.2 s up to 1 s is a **warning** (`labelOverlapWarnSeconds`).
  Passing names overlap briefly because of label smoothing, which slides them apart gradually. The hand
  layout's baseline is 0 errors; 6 `crossing-in-transit` and 7 `label-overlap` warnings.
- **`age-covered` ignores heads in transit**, because the axis is drawn on top of them. This is an approved
  deviation from Handoff 2.2.
- **Auto-layout:**
  - `X_MAX` is 990.
  - Living heads are untangled by 2-opt; inner-lowest still holds for stars.
  - Arrivals merge only with arrivals, and departures only with departures.
  - Starting slots go inside out: rank 1, parents, grandparents, rank 4.
- **Smoothed labels are re-clamped** to the label bounds (Handoff 2.4).

---

## Still open (owner decisions, not blocking until Phase 6)

- **Name and domain.** Packages use the neutral scope `@lc/*`, so a rename touches no code.
- **Business model.**
- **Repo visibility.** Recommended: private until launch. `video/cast.js` holds the owner's birth month and
  year (`seed: 20021102`) and a real family death.
