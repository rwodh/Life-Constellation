# Life Constellation — v0 video

The HyperFrames project for the owner's renders. `cast.js` holds the people and `life.js` is the engine; every frame is a pure function of time. The engine moves to `packages/engine` in Phase 1.

![Ending](../docs/frames/ending.jpg)

## Run the v0 video

From this folder (`video/`):

```bash
node tools/events.cjs          # age table, event times, syncs the duration
npm run check                  # HyperFrames lint + runtime checks
npm run dev                    # preview in the HyperFrames studio
npx hyperframes@0.9.2 render --fps 30 --quality delivery -o renders/life-constellation.mp4
```

On Windows, render to a short output path if you hit `ENAMETOOLONG`.
