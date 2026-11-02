# Life Constellation — Project Brief

*For Claude Chat (planning and review) and Claude Code (implementation). Last updated 2026-11-02 (decisions: docs/DECISIONS.md).*

## 1. What exists today (v0, working)

A personal 132.5 s vertical video (1080×1920, 30 fps, no audio) that tells a life as lines of light:
- Every person is a glowing line climbing a starry sky. The camera follows the owner's age.
- People join, cross briefly, leave (bend off the edge), or die. Those who die rise and become stars.
- At the end the stars, and in "today" mode the living heads too, join into a constellation. Then the title appears and the video fades to black.

Since Handoff 0.1 these files live in video/.

| File | What it is |
|---|---|
| `life.js` (620 lines) | The engine. `LifeCore` is pure maths: clock, paths, the ending timeline and the event list. `LifeRender` draws one canvas frame for any time `t`. It uses no timers and no unseeded random, so every frame is a pure function of `t`. |
| `cast.js` | The data: people, colours, ages, type of event, hand-placed columns (`x`, `moves`), star and `endPos` positions, and the ending mode. |
| `index.html` | A HyperFrames composition: one `<canvas>`, an `hf-seek` listener and an empty GSAP timeline for the length. |
| `tools/events.cjs` | A Node script. It prints the age table and event times, writes `events.json`, and syncs `data-duration`. |
| `renders/life-constellation.mp4` | The final render. |
| `~/.claude/skills/life-constellation/` | A Claude Code skill that reproduces the whole workflow ("make a life constellation"). It includes a default 85-year cast. |

Key engine facts:
- 80 px = 1 year, and the now line is at y = 998.
- A density function maps 116 s of video to the ages from just before birth up to `endAge`: slow at birth, at events and at the end.
- Lines are drawn in three glow passes and fade over the bottom 25% of the screen.
- Names avoid each other by sliding sideways or stepping a line out, averaged over ±0.3 s so they glide.
- Two ending modes:
  - **star**: the owner becomes the last star and a child keeps climbing.
  - **today**: no invented deaths. The clock stops at the owner's current age, and the living drift into the constellation.

**The main limitation:** the layout (columns, moves, star positions) is placed **by hand** in `cast.js`, then checked by eye with snapshots. A public product needs this done automatically.

## 2. Vision

Turn the personal video into a **public web app**. A visitor sees the original video, gets the prompt *"Wanna make your life constellation video?"*, builds their own in an editor, previews it live, adds music, and downloads an MP4. Later, the same data powers a **family tree** feature.

## 3. Product spec (MVP)

**Landing**
- The owner's video, autoplay and muted, as the hero.
- A CTA: "Make your life constellation".

**Editor**
1. **You**: name, birth year (and month, optional), and the ending mode:
   - "Up to today": the default, and the real option.
   - "Whole life": a story ending, which needs an explicit opt-in because it invents the future. Not in the MVP (ADR-0005).
2. **People list**: add, edit, delete and reorder. For each person:
   - name
   - relationship (a preset with an icon: grandparent, parent, sibling, partner, child, friend, first love, coworker, other)
   - what happens: family, joins, crosses, leaves or becomes a star
   - years (from / to)
   - colour, chosen from a palette
   - optional "born from" (a sibling or child branches from a parent's line)
3. **Palettes**: 4–6 curated palettes (for example Aurora, Ember, Pastel and Ocean), all contrast-checked against the navy sky. Choosing one auto-assigns colours, and each person can override theirs.
4. **Text**: title and two lines (defaults: "Life is a journey" and the two italic lines), plus the name language and font.
5. **Duration**: 30, 60, 90 or about 130 s. The clock already supports any `clockSeconds`.

**Preview**
- A live canvas preview with a play button and a scrubber, running the same engine in the browser.
- Layout warnings in the editor, for example "2 names overlap at age 18".

**Music**
- A small built-in library of licensed tracks, or the user's own file, or none (for Instagram's own library).
- Volume, fade-out at the end, and an optional start offset.

**Export**
- A "Download MP4" button with progress, at 1080×1920, 30 fps, with audio if chosen.

**Privacy (MVP)**
- No account. Everything stays on the user's device: drafts in IndexedDB, rendered locally.
- Clear copy explaining that nothing is uploaded.

## 4. Proposed architecture (to confirm in planning)

```
apps/web          Vite + React + TypeScript (ADR-0003): landing, editor, preview, export UI
packages/engine   life.js ported to TS: core (pure) + renderer (canvas), no DOM in core
packages/layout   NEW: auto-layout (columns, moves, stars, endPos) + validator (overlaps, crossings)
packages/model    LATER (Phase 2): Story graph types, validation, compile → CastInput (ADR-0001 A3)
packages/export   WebCodecs video encode + audio mux → MP4, in a Web Worker with OffscreenCanvas
video/            the current HyperFrames project (kept for the owner's renders and as reference)
```

**One engine, three consumers:**
- the browser preview, driven by `requestAnimationFrame`
- the browser export, frame by frame
- the HyperFrames render

Determinism is already guaranteed, so all three produce the same frames.

**Export, MVP recommendation: client-side.** The worker renders each frame to an OffscreenCanvas, encodes it with WebCodecs `VideoEncoder` (H.264), encodes the audio with `AudioEncoder`, and muxes the result to MP4 with a muxer library (Mediabunny, ADR-0004).
- Pros: no server cost, private by design, scales for free.
- **Risk:** Safari/iOS WebCodecs and audio-encoding support, and phone speed. A Phase 3 spike must measure these and pick a fallback: either `MediaRecorder` on `canvas.captureStream()` in real time, or a server render queue (headless Chrome + HyperFrames + ffmpeg) later.

**Auto-layout (the core new engineering).**
- Sweep the events in age order and keep an ordered list of active lines.
- On each arrival, choose a slot by relationship:
  - a child goes next to its parent
  - a partner or sibling goes next to "me"
  - friends go towards the edges
  - a person who will leave goes on the side they exit
- Space the active slots evenly between 130 and 1000 px, and emit `moves` that start about 0.5 years before each event and last 1–1.5 years.
- Crossers take no slot.
- Stars and `endPos` go around the constellation loop in angular order, so no lines cross.
- The validator runs the engine's label layout numerically at every event time and reports overlaps, edge clipping and crossings. This replaces checking by eye and becomes unit tests.

**Data model.** Build it as a graph now so the family tree reuses it later:

```ts
Person       { id, name, birthYear?, deathYear?, color, avatar? }
Relationship { id, from: PersonId, to: PersonId,
               kind: "parent" | "sibling" | "partner" | "child" | "friend" | "first-love" | "coworker" | "other",
               start?: Year, end?: Year, endKind?: "left" | "passed" | "drifted" }
Story        { ownerId, endMode: "today" | "whole-life", palette, durationS, title, lines, music? }
```

A constellation is one **view** of the owner's relationships over time, compiled into today's `cast.js` shape. A family tree is a second view of the same graph.

**Hosting.**
- Static or edge hosting (Vercel or Netlify) for the MVP.
- Accounts, a public gallery and share links come later, for example Supabase (auth, Postgres, storage).

## 5. Roadmap

| Phase | Goal | Done when |
|---|---|---|
| **0. Repo** | git and GitHub. Move the HyperFrames project into `video/`. Add these docs. | Pushed, and the CI lint runs. |
| **1. Engine** | Port `life.js` to `packages/engine` (TypeScript). Add determinism tests (the same `t` gives the same pixels). Make `cast` a typed input. | The video/ render is pixel-identical (decoded RGBA) to v0 at the sampled times, and ffmpeg framemd5 matches for the full render (ADR-0006). After Handoff 1.3 the reference is v0 with the Q6 fix (ADR-0006 amendment, ADR-0009). |
| **2. Layout** | `packages/layout`: auto-layout and the validator. | The owner's cast and a second synthetic today-mode cast lay out automatically with 0 validator issues, and look as good as the hand layout (ADR-0005). |
| **3. Export spike** | WebCodecs and muxer in a worker. Measure Chrome, Edge, Firefox and Safari (desktop and iOS), plus one mid-range Android phone. | A decision record, with the fallback chosen. |
| **4. Web MVP** | Landing, editor, palettes, live preview, IndexedDB drafts, MP4 download. | A new visitor makes and downloads a video in under 5 minutes. |
| **5. Music** | Licensed library, upload, mixing and fades in the export. | Exported MP4s have correct audio and length on all target browsers. |
| **6. Launch** | Deploy, privacy page, analytics (no PII), Open Graph share image, bug reporting. | Public URL live. |
| **7. Accounts and gallery** (optional) | Save to the cloud, share links, a public gallery behind moderation. | — |
| **8. Family tree** | A new view on the same graph: generations layout, add parent/child/partner, the same sky aesthetic, image and video export. | — |

## 6. Risks and open decisions

1. **Music licensing.** Users can't legally add commercial songs. The built-in tracks need a licence that explicitly allows **redistribution inside end-user exported videos**, which many stock licences don't cover. Instagram's in-app library songs can't be downloaded or embedded. Options: licensed tracks, CC0 tracks, commissioned tracks, user upload (with a terms notice), or "no music".
2. **Safari/iOS export.** See the Phase 3 spike.
3. **Auto-layout quality.** Crowded years, like the owner's at 18 to 19 with 9 people on screen, are the hard test cases.
4. **Sensitive content.** These are real names of real people, including deaths. Default to local-only, never invent deaths unless "whole life" is chosen, and never make anything public by default.
5. **Fonts for other scripts.** Devanagari, Arabic and CJK names need Noto fallbacks and RTL handling.
6. **Open decisions for planning:** Decided 2026-11-02 (docs/DECISIONS.md): Vite (ADR-0003), pnpm workspaces (ADR-0002), Mediabunny (ADR-0004), MVP without "whole life" (ADR-0005). Still open: the name and domain, the business model.
