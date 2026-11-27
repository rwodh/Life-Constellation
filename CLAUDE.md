# Life Constellation

## Read first
- `docs/PROJECT_BRIEF.md`: scope, architecture, roadmap.
- `docs/COLLABORATION.md`: one handoff = one branch = one PR. Reply with the Implementation Report template.
- `docs/DECISIONS.md`: accepted decisions (ADRs). Handoffs live in `docs/handoffs/`.

## Layout
```
apps/        web app (Phase 4)
packages/    engine (Phase 1), layout (Phase 2), model (Phase 2), export (Phase 3)
video/       the HyperFrames project for the owner's renders (v0)
docs/        brief, collaboration workflow, decision log, handoffs
```
Work inside `video/` follows `video/CLAUDE.md` (HyperFrames rules).

## Determinism
Every frame is a pure function of `t`. Banned in engine, model and layout source (enforced by ESLint):
`Math.random`, `Date.now`, `performance.now`, `Date`, timers, `requestAnimationFrame`, DOM globals.
Use the seeded `mulberry32` only.

## Engine (`packages/engine`)
- `core` (pure, no DOM lib), `scene` + `labels` (pure, injected text measure), `render` (canvas only,
  injected surfaces and fonts), `validate`, `types`. Public entry `@lc/engine`; renderer `@lc/engine/render`.
- The mechanical-port rule is lifted (Handoff 1.3). An intentional pixel change still goes in its own PR,
  with an oracle change and an intentional-diff test like `test/browser/render.intentional-diff.test.ts`.
- ADR-0009, rule 1: context state changed by a draw step is wrapped in `save`/`restore`; no state crosses frames.
- ADR-0009, rule 2: `createCore` owns a deep-frozen copy of its cast; never read the caller's object later.
- ADR-0009, rule 3: no prototype-sensitive lookups: `Map` for caches, `Object.create(null)` records, `Object.hasOwn`.
- `test/reference/life.v0.js` is frozen: never edit it.
- Never edit `video/vendor/life-engine.js`: change `packages/engine`, then `pnpm --filter @lc/video sync-engine` (CI fails on a stale bundle).
- Tests: `pnpm --filter @lc/engine test` (node + coverage), `test:browser` (pixel equivalence), `perf`.

## Model (`packages/model`)
- Pipeline (ADR-0010): `parseStory` (untrusted data) → `validateStory` → `compileTimeline(story, { asOf, palette })` → `Timeline`.
- The graph holds facts (people, dates, relationships); display choices (cross, hidden, side, colour, `enterFrom`) are view hints.
- "Today" is the `asOf` input: nothing in model, layout or engine reads the clock. Dates are `{ year, month? }`.
- No runtime dependencies besides `@lc/engine`; ADR-0009 rules 2–3 apply (fresh frozen output, `Map`/`Set`, `Object.hasOwn`).
- Tests: `pnpm --filter @lc/model test` (node + coverage). The synthetic reference story is `test/fixtures/synthetic-family.ts`.

## Layout (`packages/layout`)
- `validateLayout(cast, { measure })` came first (ADR-0011) and is calibrated on the owner's hand layout.
- Errors must be 0; warnings are reported. Crossings while a line enters or leaves are warnings.
- The text measure is injected: canvas `measureText` wherever a canvas exists; `approxMeasure` only in Node.
- A threshold change needs the frame PNG and a reason, and the mutation tests must still pass.
- `layoutTimeline(timeline, { measure })` returns `{ cast, report, decisions }`; `decisions` says what each repair pass did.

## Privacy
- No real user data in fixtures or examples. Use generic roles (Mom, Friend, ...).
- Never invent deaths for real living people.
- `video/cast.js` is the owner's own data: don't copy it into new places.

## Commands
```bash
pnpm install
pnpm check                      # lint + format:check + typecheck + test
pnpm lint
pnpm format
pnpm --filter @lc/video events  # re-run after editing video/cast.js (CI checks for drift)
```

## Conventions
- TypeScript strict, ESM.
- Cross-platform scripts: write Node scripts, not `cp` / `rm -rf` (the owner uses Windows).
- LF line endings (`.gitattributes`).
- Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, ...).
