/* Q7 / ADR-0009 in the renderer: each prototype-key name is drawn once at a finite position, and a frame
 * doesn't change when the caller mutates the cast afterwards. */
import { beforeAll, expect, test } from "vitest";
import { createCore } from "../../src/index.js";
import { createRenderer } from "../../src/render.js";
import { referenceCasts } from "../helpers/casts.js";
import { PROTOTYPE_KEYS, prototypeKeysCast } from "../fixtures/prototype-keys.js";
import { canvas, docSurface, fontsReady, pixels, sha256 } from "./setup.js";

beforeAll(fontsReady);

test("each prototype-key name is drawn once at a finite x, y", () => {
  const core = createCore(prototypeKeysCast);
  const ctx = canvas().getContext("2d")!;
  const r = createRenderer(ctx, core, { createSurface: docSurface });
  const calls: { text: string; x: number; y: number }[] = [];
  const fillText = ctx.fillText.bind(ctx);
  ctx.fillText = (text: string, x: number, y: number, maxWidth?: number) => {
    calls.push({ text, x, y });
    if (maxWidth === undefined) fillText(text, x, y);
    else fillText(text, x, y, maxWidth);
  };
  r.draw(core.tEnd - 5);
  for (const key of PROTOTYPE_KEYS) {
    const drawn = calls.filter((c) => c.text === key);
    expect(drawn, key).toHaveLength(1);
    expect(Number.isFinite(drawn[0]!.x) && Number.isFinite(drawn[0]!.y), key).toBe(true);
  }
});

test("a frame is unchanged after the caller mutates ending.title", async () => {
  const cast = structuredClone(referenceCasts().find((c) => c.name === "owner")!.cast);
  const core = createCore(cast);
  const c = canvas();
  const r = createRenderer(c.getContext("2d")!, core, { createSurface: docSurface });
  const t = core.tText + 1;
  r.draw(t);
  const before = await sha256(pixels(c));
  (cast.ending as { title: string }).title = "Something else";
  r.draw(t);
  expect(await sha256(pixels(c))).toBe(before);
});
