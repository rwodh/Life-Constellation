# Decision log

ADR style: context, decision, consequences. Status: **Accepted, 2026-11-02**, unless noted.
This file is the source for every "per ADR-000N" reference in the brief and the handoffs.

| ADR | Decision |
|---|---|
| [0001](#adr-0001-architecture-brief-4-confirmed-with-amendments) | Architecture in brief §4 confirmed, with 8 amendments |
| [0002](#adr-0002-monorepo-tool-pnpm-workspaces-no-turborepo-yet) | pnpm workspaces; no Turborepo yet |
| [0003](#adr-0003-web-framework-vite--react--typescript-spa) | Vite + React + TypeScript SPA (not Next.js) |
| [0004](#adr-0004-muxer-mediabunny) | Mediabunny (mp4-muxer is deprecated) |
| [0005](#adr-0005-mvp-ending-modes-up-to-today-only) | MVP ships "Up to today" only; "Whole life" deferred |
| [0006](#adr-0006-engine-port-contract) | Engine port contract: mechanical port, pixel equivalence, DOM-free renderer |
| [0007](#adr-0007-tooling-baseline) | Node 24, pnpm 10, strict TS, ESLint + Prettier with determinism rules, Vitest |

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
- **A8. What "the same frames" means.** Same browser + same `t` → same pixels. Across browsers, positions and
  timings are identical but rasterisation and fonts differ slightly, so a Safari preview and a Chrome export
  are not pixel-identical. Tests compare within one browser build.

**Consequences.** Handoff 1.1 implements A1 and A2. Phase 2 opens with the data-model ADR (A3). A4–A6 go into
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

**Consequences.** Phase 1 is two PRs: 1.1 (port + tests, `video/` untouched) and 1.2 (switch `video/` to the
bundle and prove HyperFrames equivalence). v0 quirks are preserved and listed in Handoff 1.1.

## ADR-0007 Tooling baseline

**Decision.**
- Node 24 LTS (`.nvmrc`), pnpm 10 (`packageManager` field), TypeScript `strict` + `noUncheckedIndexedAccess`.
- ESLint (flat config) + typescript-eslint + Prettier. ESLint over Biome because `no-restricted-properties`
  expresses the determinism ban directly (`Math.random`, `Date.now`, `performance.now`), so the review
  checklist becomes a lint rule.
- **Determinism lint** for `packages/engine/src/**` and `packages/layout/src/**`: no `Math.random`,
  `Date.now`, `performance.now`, `Date`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `document`,
  `window`, `navigator` (only `packages/engine/src/compat.ts` may touch `window`/`document`).
- Vitest: a Node project for pure code, and browser mode (stable since Vitest 4) with Playwright Chromium for
  canvas tests.
- Supply chain: frozen lockfile in CI, GitHub Actions pinned by commit SHA, pnpm's dependency build-script
  allowlist, and `minimumReleaseAge` if the installed pnpm supports it.
- `.gitattributes` forces LF line endings: the owner works on Windows, and CI compares generated files byte for byte.

---

## Still open (owner decisions, not blocking until Phase 6)

- **Name and domain.** Packages use the neutral scope `@lc/*`, so a rename touches no code.
- **Business model.**
- **Repo visibility.** Recommended: private until launch. `video/cast.js` holds the owner's birth month and
  year (`seed: 20021102`) and a real family death.
