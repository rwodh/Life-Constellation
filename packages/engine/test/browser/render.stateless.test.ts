/* Same t → same pixels, whatever was drawn before (ADR-0009). Required gates since Handoff 1.3, which
 * fixed Q6 (drawConstellation leaked ctx.lineCap = "round" into later frames). */
import { beforeAll, describe, expect, test } from "vitest";
import { createCore } from "../../src/index.js";
import { createRenderer } from "../../src/render.js";
import { referenceCasts } from "../helpers/casts.js";
import { canvas, docSurface, fontsReady, pixels, sampleTimes, sha256, shuffled } from "./setup.js";

beforeAll(fontsReady);

describe("statelessness", () => {
  for (const { name, cast } of referenceCasts()) {
    const core = createCore(cast);
    const fresh = () => {
      const c = canvas();
      return { c, r: createRenderer(c.getContext("2d")!, core, { createSurface: docSurface }) };
    };

    test(`${name}: ascending vs shuffled order on a fresh renderer give identical frames`, async () => {
      const times = [...new Set(sampleTimes(core))].sort((a, b) => a - b);
      const first = fresh();
      const ascending = new Map<number, string>();
      for (const t of times) {
        first.r.draw(t);
        ascending.set(t, await sha256(pixels(first.c)));
      }
      const second = fresh();
      let same = 0;
      for (const t of shuffled(times)) {
        second.r.draw(t);
        if ((await sha256(pixels(second.c))) === ascending.get(t)) same++;
      }
      console.log(`[render.stateless] ${name}: ${times.length} times, ${same} identical hashes`);
      expect(same).toBe(times.length);
    });

    test(`${name}: draw(a); draw(b); draw(a) gives the same first and third frame`, async () => {
      const { c, r } = fresh();
      // a: a star's ring flash (an open arc, where Q6 showed); b: after the constellation.
      const a = core.events().find((e) => e.what.endsWith("is a star"))!.t,
        b = core.tText + 1;
      r.draw(a);
      const h1 = await sha256(pixels(c));
      r.draw(b);
      const h2 = await sha256(pixels(c));
      r.draw(a);
      const h3 = await sha256(pixels(c));
      expect(h2).not.toBe(h1);
      expect(h3).toBe(h1);
    });
  }
});
