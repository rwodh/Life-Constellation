# Life Constellation — v0 video

The HyperFrames project for the owner's renders. `cast.js` holds the people. The engine source is
`packages/engine`; this folder loads it as a generated bundle, `vendor/life-engine.js`. Every frame is a
pure function of time.

![Ending](../docs/frames/ending.jpg)

## The engine bundle

`vendor/life-engine.js` is generated: **never edit it**. After any change in `packages/engine`, run

```bash
pnpm --filter @lc/video sync-engine   # builds @lc/engine and copies the bundle here
```

CI fails if the committed bundle is stale.

## Run the video

From this folder (`video/`):

```bash
node tools/events.cjs          # age table, event times, syncs the duration
npm run check                  # HyperFrames lint + runtime checks
npm run dev                    # preview in the HyperFrames studio
npx hyperframes@0.9.2 render --fps 30 --quality delivery --workers 4 -o C:/lc/render.mp4
```

On Windows, render to a short output path: HyperFrames hits `ENAMETOOLONG` in deep folders.

## Proving a render is unchanged

H.264 encoding is not repeatable: two renders of identical frames give different decoded MP4 frames. So
compare uncompressed frames, with the same GPU mode on both sides:

```bash
npx hyperframes@0.9.2 render --fps 30 --workers 4 --format png-sequence -o C:/lc/seq-a   # before and after
node tools/compare-frames.mjs pngs C:/lc/seq-a C:/lc/seq-b                                # decoded RGBA, all frames
npx hyperframes@0.9.2 snapshot --at <times> --no-end --browser-gpu -o C:/lc/snaps-a        # quick check, same times
node tools/compare-frames.mjs pngs C:/lc/snaps-a C:/lc/snaps-b
```

A PNG-sequence render takes about 15 minutes and 4 GB. Pass `--browser-gpu` to snapshots: if the GPU probe
times out, HyperFrames silently falls back to software rendering, and every pixel then differs from a
hardware run. `compare-frames framemd5` still works on MP4s, but it only tells you about the encoder. Add
`--report-only` to print the table without failing.
