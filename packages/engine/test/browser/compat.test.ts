/* The compat globals (what video/ uses) vs the Handoff 1.3 two-part oracle (see oracle.ts), in the 1.1
 * sampled order. */
import { beforeAll, expect, test } from "vitest";
import { install, type LifeCoreGlobal, type LifeRenderGlobal } from "../../src/compat.js";
import { referenceCasts, v0Src } from "../helpers/casts.js";
import { v0Oracle } from "../helpers/load-script.js";
import { checkOracle, formatRow } from "./oracle.js";
import { canvas, fontsReady, pixels, sampleTimes } from "./setup.js";

beforeAll(fontsReady);

test("compat LifeRender matches the v0 oracle (owner cast)", async () => {
  const cast = referenceCasts().find((c) => c.name === "owner")!.cast;
  const ns = {} as { LifeCore: LifeCoreGlobal; LifeRender: LifeRenderGlobal };
  install(ns);
  await expect(ns.LifeRender.loadFonts()).resolves.toBeUndefined();

  const core = ns.LifeCore.create(cast);
  const b = canvas();
  const port = ns.LifeRender.create(b, core);

  const a = canvas();
  const v0r = v0Oracle(v0Src, cast, a, document);

  const failures: string[] = [];
  let differing = 0;
  const times = sampleTimes(core);
  for (const t of times) {
    v0r.draw(t);
    port.draw(t);
    const r = checkOracle(core, t, pixels(a), pixels(b));
    if (!r.differingPx) continue;
    differing++;
    if (r.failure) failures.push(formatRow(r));
  }
  console.log(
    `[compat] ${times.length} frames compared, ${differing} differ within the allowances, ${failures.length} fail`,
  );
  expect(failures).toEqual([]);
});
