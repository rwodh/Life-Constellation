/* Local only: port draw time vs v0 (ADR-0001 A7 baseline). Run with `pnpm --filter @lc/engine perf`. */
import { beforeAll, expect, test } from "vitest";
import { createCore } from "../../src/index.js";
import { createRenderer } from "../../src/render.js";
import { referenceCasts, v0Src } from "../helpers/casts.js";
import { loadV0 } from "../helpers/load-script.js";
import { canvas, docSurface, fontsReady } from "./setup.js";

beforeAll(fontsReady);

const stats = (xs: number[]) => {
  const s = xs.slice().sort((a, b) => a - b);
  return { mean: xs.reduce((a, b) => a + b, 0) / xs.length, p95: s[Math.floor(s.length * 0.95)]! };
};

test("port mean draw time ≤ 1.10 × v0 (owner cast)", () => {
  const cast = referenceCasts().find((c) => c.name === "owner")!.cast;
  const v0 = loadV0(v0Src, document);
  const v0r = v0.LifeRender!.create(canvas(), v0.LifeCore.create(structuredClone(cast)));
  const core = createCore(cast);
  const c = canvas();
  const port = createRenderer(c.getContext("2d")!, core, { createSurface: docSurface });
  const ctxs = [c.getContext("2d")!];
  // Force each frame to finish rasterising so the timing includes the GPU/raster work.
  const settle = () => ctxs[0]!.getImageData(0, 0, 1, 1);

  for (let i = 0; i < 30; i++) {
    const t = (core.duration * i) / 30;
    v0r.draw(t);
    port.draw(t);
  }
  const tv0: number[] = [],
    tport: number[] = [];
  for (let i = 0; i < 300; i++) {
    const t = (core.duration * (i + 0.5)) / 300;
    let s = performance.now();
    v0r.draw(t);
    settle();
    tv0.push(performance.now() - s);
    s = performance.now();
    port.draw(t);
    settle();
    tport.push(performance.now() - s);
  }
  const a = stats(tv0),
    b = stats(tport);
  console.log(
    `[perf] ${navigator.userAgent}\n` +
      `[perf] v0   mean ${a.mean.toFixed(2)} ms, p95 ${a.p95.toFixed(2)} ms\n` +
      `[perf] port mean ${b.mean.toFixed(2)} ms, p95 ${b.p95.toFixed(2)} ms (ratio ${(b.mean / a.mean).toFixed(3)})\n` +
      `[perf] v0 mean above 16.7 ms (60 fps budget): ${a.mean > 16.7}`,
  );
  expect(b.mean).toBeLessThanOrEqual(1.1 * a.mean);
});
