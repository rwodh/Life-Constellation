/* The compat globals (what video/ uses) vs frozen v0: 0 differing bytes in the 1.1 sampled order. */
import { beforeAll, expect, test } from "vitest";
import { install, type LifeCoreGlobal, type LifeRenderGlobal } from "../../src/compat.js";
import { referenceCasts, v0Src } from "../helpers/casts.js";
import { loadV0 } from "../helpers/load-script.js";
import { canvas, diff, fontsReady, pixels, sampleTimes } from "./setup.js";

beforeAll(fontsReady);

test("compat LifeRender matches v0 (owner cast)", async () => {
  const cast = referenceCasts().find((c) => c.name === "owner")!.cast;
  const ns = {} as { LifeCore: LifeCoreGlobal; LifeRender: LifeRenderGlobal };
  install(ns);
  await expect(ns.LifeRender.loadFonts()).resolves.toBeUndefined();

  const core = ns.LifeCore.create(cast);
  const b = canvas();
  const port = ns.LifeRender.create(b, core);

  const v0 = loadV0(v0Src, document);
  const a = canvas();
  const v0r = v0.LifeRender!.create(a, v0.LifeCore.create(structuredClone(cast)));

  const failures: string[] = [];
  const times = sampleTimes(core);
  for (const t of times) {
    v0r.draw(t);
    port.draw(t);
    const d = diff(pixels(a), pixels(b));
    if (d.differing) failures.push(`t=${t}: ${d.differing} bytes differ, max delta ${d.maxDelta}`);
  }
  console.log(`[compat] ${times.length} frames compared, ${failures.length} differ`);
  expect(failures).toEqual([]);
});
