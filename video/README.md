# Life Constellation

A life told as lines of light: every person is a glowing line climbing a starry sky that follows your age. People join, cross, leave, and the ones who are gone become stars. At the end, everyone joins into a constellation.

![Ending](docs/frames/ending.jpg)

## Status

v0 works: a 1080×1920 video rendered with [HyperFrames](https://hyperframes.heygen.com). The next step is a public web app where anyone can build, preview and download their own. See [docs/PROJECT_BRIEF.md](docs/PROJECT_BRIEF.md) for the plan and [docs/COLLABORATION.md](docs/COLLABORATION.md) for how work flows between planning and implementation.

## Run the v0 video

```bash
node tools/events.cjs          # age table, event times, syncs the duration
npm run check                  # HyperFrames lint + runtime checks
npm run dev                    # preview in the HyperFrames studio
npx hyperframes@0.9.2 render --fps 30 --quality delivery -o renders/life-constellation.mp4
```

`cast.js` holds the people and `life.js` is the engine. Every frame is a pure function of time.
On Windows, render to a short output path if you hit `ENAMETOOLONG`.
