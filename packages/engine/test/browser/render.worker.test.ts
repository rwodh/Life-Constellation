/* The renderer runs in a module worker on OffscreenCanvas. */
import { beforeAll, expect, test } from "vitest";
import { createCore, H, W } from "../../src/index.js";
import { createRenderer } from "../../src/render.js";
import { referenceCasts } from "../helpers/casts.js";
import type { WorkerResult } from "./render.worker.js";
import RenderWorker from "./render.worker.ts?worker";
import { canvas, diff, docSurface, fontsReady, pixels } from "./setup.js";

beforeAll(fontsReady);

test("worker smoke test: fonts via FontFace, OffscreenCanvas surfaces", async () => {
  const worker = new RenderWorker();
  const res = await new Promise<WorkerResult>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<WorkerResult>) => resolve(e.data);
    worker.onerror = (e) => reject(new Error(e.message));
  });
  worker.terminate();
  expect(res.error).toBeUndefined();
  expect(res.ok).toBe(true);

  const late = res.frames!.find((f) => f.t === 126.3)!;
  expect(late.changedFromSky / (W * H)).toBeGreaterThan(0.01);

  // Report, don't assert: how far the worker frame is from the main-thread frame.
  const core = createCore(referenceCasts().find((c) => c.name === "owner")!.cast);
  const c = canvas();
  const r = createRenderer(c.getContext("2d")!, core, { createSurface: docSurface });
  for (const f of res.frames!) {
    r.draw(f.t);
    const d = diff(pixels(c), new Uint8ClampedArray(f.pixels));
    console.log(
      `[render.worker] t=${f.t}: ${f.changedFromSky} px differ from the t=0 sky; ` +
        `vs main thread: ${d.differing} bytes differ (${((d.differing / (W * H * 4)) * 100).toFixed(3)} %), max delta ${d.maxDelta}`,
    );
  }
});
