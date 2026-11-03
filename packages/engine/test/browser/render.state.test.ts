/* ADR-0009 rule 1: no context state crosses a frame boundary.
 * fillStyle, strokeStyle, lineWidth and font are left out on purpose: the renderer sets them before every
 * use, so their value after a frame never reaches the next one. */
import { beforeAll, describe, expect, test } from "vitest";
import { createCore } from "../../src/index.js";
import { createRenderer } from "../../src/render.js";
import { referenceCasts } from "../helpers/casts.js";
import { canvas, docSurface, fontsReady, sampleTimes } from "./setup.js";

beforeAll(fontsReady);

function snapshotState(ctx: CanvasRenderingContext2D) {
  return {
    lineCap: ctx.lineCap,
    lineJoin: ctx.lineJoin,
    miterLimit: ctx.miterLimit,
    lineDash: ctx.getLineDash().join(","),
    lineDashOffset: ctx.lineDashOffset,
    globalAlpha: ctx.globalAlpha,
    globalCompositeOperation: ctx.globalCompositeOperation,
    shadowBlur: ctx.shadowBlur,
    shadowColor: ctx.shadowColor,
    shadowOffsetX: ctx.shadowOffsetX,
    shadowOffsetY: ctx.shadowOffsetY,
    filter: ctx.filter,
    imageSmoothingEnabled: ctx.imageSmoothingEnabled,
    textAlign: ctx.textAlign,
    textBaseline: ctx.textBaseline,
    direction: ctx.direction,
  };
}

describe("context state is unchanged by draw(t)", () => {
  for (const { name, cast } of referenceCasts()) {
    test(name, () => {
      const core = createCore(cast);
      const ctx = canvas().getContext("2d")!;
      const r = createRenderer(ctx, core, { createSurface: docSurface });
      const changes: string[] = [];
      for (const t of sampleTimes(core)) {
        const before = snapshotState(ctx);
        r.draw(t);
        const after = snapshotState(ctx);
        for (const k of Object.keys(before) as (keyof typeof before)[]) {
          if (before[k] !== after[k]) changes.push(`t=${t}: ${k} ${before[k]} → ${after[k]}`);
        }
      }
      expect(changes).toEqual([]);
    });
  }
});
