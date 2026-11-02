/* Same t → same pixels, whatever was drawn before.
 *
 * v0 quirk Q6 (preserved by the mechanical port, ADR-0006 §1): drawConstellation sets ctx.lineCap = "round"
 * outside save/restore, so after any frame at t ≥ tConst the next frames' open arcs (the star ring flash and the
 * birth flash use arc(0, 6.283), which leaves a hair gap) are stroked with round caps. The two strict tests are
 * marked `test.fails` until the fix lands in its own PR with an intentional golden update; the third test proves
 * that the context's lineCap is the only state that leaks. */
import { beforeAll, expect, test } from "vitest";
import { createCore } from "../../src/index.js";
import { mulberry32 } from "../../src/math.js";
import { createRenderer } from "../../src/render.js";
import { referenceCasts } from "../helpers/casts.js";
import { canvas, docSurface, fontsReady, pixels, sampleTimes, sha256 } from "./setup.js";

beforeAll(fontsReady);

const core = createCore(referenceCasts().find((c) => c.name === "owner")!.cast);

function fresh() {
  const c = canvas();
  const ctx = c.getContext("2d")!;
  return { c, ctx, r: createRenderer(ctx, core, { createSurface: docSurface }) };
}

function shuffled(times: number[]): number[] {
  const out = times.slice();
  const rand = mulberry32(2);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

async function orderIndependence(resetCap: boolean) {
  const times = [...new Set(sampleTimes(core))].sort((a, b) => a - b);
  const first = fresh();
  const ascending = new Map<number, string>();
  for (const t of times) {
    if (resetCap) first.ctx.lineCap = "butt";
    first.r.draw(t);
    ascending.set(t, await sha256(pixels(first.c)));
  }
  const second = fresh();
  let same = 0;
  for (const t of shuffled(times)) {
    if (resetCap) second.ctx.lineCap = "butt";
    second.r.draw(t);
    if ((await sha256(pixels(second.c))) === ascending.get(t)) same++;
  }
  console.log(
    `[render.stateless] ${resetCap ? "with lineCap reset: " : ""}${times.length} times, ${same} identical hashes`,
  );
  expect(same).toBe(times.length);
}

test.fails("ascending vs shuffled order on a fresh renderer give identical frames (Q6)", () =>
  orderIndependence(false),
);

test.fails("draw(a); draw(b); draw(a) gives the same first and third frame (Q6)", async () => {
  const { c, r } = fresh();
  r.draw(78.6);
  const h1 = await sha256(pixels(c));
  r.draw(126.3);
  const h2 = await sha256(pixels(c));
  r.draw(78.6);
  const h3 = await sha256(pixels(c));
  expect(h2).not.toBe(h1);
  expect(h3).toBe(h1);
});

test("with ctx.lineCap reset before each draw, frames are order independent (Q6 is the only leak)", () =>
  orderIndependence(true));
