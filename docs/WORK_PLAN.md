# Life Constellation: work plan before and after leaving Claude Code

*Written 2026-11-27 by the planner (Claude Chat); status updated 2026-11-28. Sorted by how much each task needs Claude Code. Do the first group first.*

**Status (2026-11-28):** #1 and #2 are done and approved (PR 9, PR 10); they're waiting for the owner's contact-sheet sign-off and merge. Merging both meets Phase 2's done criterion. Next in Claude Code: #7 (Handoff 2.5), then #3 (Handoff 3.1).

**What changes on the Free plan** (claude.com/pricing, checked 2026-11-27):
- Free has no Claude Code, no Projects, and fewer models.
- Free still has chat, file creation and running code, memory, Artifacts, Docs, and connected apps.
- So this Project's instructions and synced repo won't be available on Free. The repo has to carry everything: commit this
  plan and every handoff into `docs/`.
- Pro limits usage every 5 hours and every week. Use Sonnet wherever it's enough, and save Opus for the hard tasks.

**Models**
- **Opus 5.5:** pixel-exact engine changes, layout and validator calibration, export/WebCodecs/audio, performance work.
- **Sonnet 5.5:** small rule changes in pure packages, React UI, IndexedDB, deploy config, docs.
- **Haiku 5.5:** chores (`.gitignore`, formatting, renames).
- **Fable 5.2:** on Pro it spends usage credits. Only use it if Opus gets stuck twice on the same problem.

---

## 1. Must need Claude Code (do these now, in this order)
These need a shell, browser tests, pixel diffs, HyperFrames renders or CI iteration. A paste-and-run loop in chat would take days per task.

| # | Task | Model | Notes |
|---|---|---|---|
| 1 | ✅ PR 9 corrections: remove `desktop.ini`; add the `label-overlap` warning tier (0.2–1 s) and recalibrate; pin the 5 known synthetic errors; ADR-0011 amendment | Opus 5.5 | Then the owner signs off on the contact sheet and merges. |
| 2 | ✅ Handoff 2.4 (PR 10): re-clamp smoothed labels (engine pixel change, intentional-diff test, PNG-sequence proof, synthetic family to 0 errors) | Opus 5.5 | Starts after PR 9 merges. **Closes Phase 2's done criterion.** |
| 3 | Handoff 3.1: export spike harness (worker, OffscreenCanvas, WebCodecs H.264, Mediabunny, AAC detection, a timing page that prints results to copy) | Opus 5.5 | Building it needs Claude Code; running it on each device is manual (group 3). |
| 4 | Handoff 4.1: `apps/web` scaffold (Vite + React + TS), live preview player (rAF, scrubber, lower internal resolution per ADR-0001 A7), measured fps | Opus 5.5 | The skeleton every later UI task builds on. |
| 5 | Engine preview performance: label layout once per 0.1 s grid point instead of 7× per frame (pixel-sensitive) | Opus 5.5 | Only if 4.1 measures < 55 fps. Needs browser equivalence tests. |
| 6 | Handoff 4.2: export worker wired to the engine, "Download MP4" with progress, `fonts.check` gate (ADR-0008), fallback chosen in Phase 3 | Opus 5.5 | Depends on the Phase 3 decision record. |

## 2. Faster with Claude Code (possible without it, but slow)
Small, testable changes in pure TypeScript. Without Claude Code: chat writes the files, the owner runs `pnpm check`, commits and pastes the output back.

| # | Task | Model |
|---|---|---|
| 7 | Handoff 2.5: short family stays; relationships that ended before birth (model rules + one layout test) | Sonnet 5.5 (can run in parallel with 2.4) |
| 8 | Handoff 4.3: editor (You, People list, palettes, text, duration), IndexedDB drafts with `schemaVersion`, validator warnings shown in the editor | Sonnet 5.5 |
| 9 | Phase 5 audio: decode, mix, fade and offset user/library audio into the export (ADR-0001 A6) | Opus 5.5 (riskiest item in this group) |
| 10 | Non-Latin names: Noto fallbacks, regenerate width tables in Chromium, RTL | Sonnet 5.5 |
| 11 | Phase 6 deploy: static hosting config, CI deploy, OG image, privacy-safe analytics, bug reporting | Sonnet 5.5 |

## 3. Can be done without Claude Code
Chat (Free) plus the owner's own hands.

| # | Task | Who |
|---|---|---|
| 12 | Phase 3 device measurements: open the 3.1 harness in Chrome, Edge, Firefox, Safari (macOS and iOS) and one mid-range Android phone; paste the numbers | Owner, then chat writes the decision record |
| 13 | Landing page content and static `index.html` head (title, description, OG tags) | Chat writes it, owner commits |
| 14 | Privacy page and third-party licences page (Mediabunny MPL-2.0, fonts) | Chat |
| 15 | Small fixes and README/doc updates in already-merged packages | Chat + owner runs `pnpm check` |

## 4. Doesn't need Claude Code at all
| # | Task | Model on Free |
|---|---|---|
| 16 | Owner sign-off on the PR 9 contact sheet | Owner (now) |
| 17 | Planning, ADRs, handoffs and PR reviews | Chat |
| 18 | Music licensing research: tracks whose licence allows redistribution inside users' exported videos (brief §6.1) | Chat with web search |
| 19 | Palette design and contrast checks against the navy sky (4–6 palettes) | Chat (code execution can compute contrast) |
| 20 | Name, domain, business model, repo visibility (DECISIONS "Still open") | Owner |
| 21 | UX copy for the editor and its warnings | Chat |

---

## Do before the plan ends
1. Run group 1 in order; run #7 alongside #2.
2. Have Claude Code commit this file as `docs/WORK_PLAN.md`, plus handoffs 2.4 and 2.5 into `docs/handoffs/`, so they survive without the Project.
3. Ask the planner for handoffs 3.1, 4.1 and 4.2 early, so Claude Code is never waiting on a handoff.
4. Copy the Project instructions into `docs/COLLABORATION.md` §A if they differ (they currently match apart from the "only reviewer" line).
