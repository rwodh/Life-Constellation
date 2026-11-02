# Life Constellation

A life told as lines of light: every person is a glowing line climbing a starry sky that follows your age. People join, cross, leave, and the ones who are gone become stars. At the end, everyone joins into a constellation.

![Ending](docs/frames/ending.jpg)

## Repo layout

```
apps/        web app (Phase 4)
packages/    engine (Phase 1), layout (Phase 2), model (Phase 2), export (Phase 3)
video/       the HyperFrames project for the owner's renders (v0)
docs/        brief, collaboration workflow, decision log, handoffs
```

## Getting started

1. Node 24: `nvm use` (reads `.nvmrc`).
2. pnpm 10: `corepack enable`, or `npm i -g pnpm@10`.
3. `pnpm install`
4. `pnpm check` (lint, format check, typecheck, tests)

## Make the v0 video

```bash
cd video
node tools/events.cjs
npm run check
npm run dev
npx hyperframes@0.9.2 render --fps 30 --quality delivery -o renders/life-constellation.mp4
```

See [video/README.md](video/README.md) for details.

## Docs

- [docs/PROJECT_BRIEF.md](docs/PROJECT_BRIEF.md): scope, architecture, roadmap
- [docs/COLLABORATION.md](docs/COLLABORATION.md): how planning, implementation and review flow
- [docs/DECISIONS.md](docs/DECISIONS.md): the decision log (ADRs)
