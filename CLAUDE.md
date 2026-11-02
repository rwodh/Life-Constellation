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
Every frame is a pure function of `t`. Banned in engine and layout source (enforced by ESLint):
`Math.random`, `Date.now`, `performance.now`, `Date`, timers, `requestAnimationFrame`, DOM globals.
Use the seeded `mulberry32` only.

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
