/* Side-by-side frames of the owner's hand and auto layouts, plus a contact sheet (Handoff 2.3).
 * Run: pnpm --filter @lc/layout compare:owner. Local only: the frames show the owner's own cast. */
import { createCore, type CastInput } from "@lc/engine";
import { createRenderer } from "@lc/engine/render";
import { beforeAll, expect, test } from "vitest";
import { commands } from "vitest/browser";
import { layoutTimeline } from "../../src/index.js";
import { fontsReady, realMeasure } from "../browser/setup.js";
import { ownerCast } from "../helpers/casts.js";
import { timelineFromCast } from "../helpers/timeline-from-cast.js";

beforeAll(fontsReady);

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function frame(cast: CastInput): (t: number) => HTMLCanvasElement {
  const core = createCore(cast);
  const c = canvas(1080, 1920);
  const r = createRenderer(c.getContext("2d")!, core, { createSurface: canvas });
  return (t) => {
    r.draw(t);
    return c;
  };
}

const save = (c: HTMLCanvasElement, name: string) =>
  commands.writeFile(
    `test/__artifacts__/${name}.png`,
    c.toDataURL("image/png").split(",")[1]!,
    "base64",
  );

test("hand vs auto, side by side", async () => {
  const hand = ownerCast();
  const auto = layoutTimeline(timelineFromCast(hand), { measure: realMeasure() }).cast;
  const core = createCore(hand);
  const times = [
    ...new Set([...core.events().map((e) => e.t), core.tEnd + 3, core.tConst + 2, core.tText + 2]),
  ].sort((a, b) => a - b);
  const drawHand = frame(hand);
  const drawAuto = frame(auto);
  const scale = 1 / 6;
  const cols = 4;
  const cellW = 2 * 1080 * scale + 12;
  const cellH = 1920 * scale + 28;
  const sheet = canvas(cols * cellW, Math.ceil(times.length / cols) * cellH);
  const s = sheet.getContext("2d")!;
  s.fillStyle = "#000";
  s.fillRect(0, 0, sheet.width, sheet.height);
  s.font = "600 14px Inter, sans-serif";
  for (const [i, t] of times.entries()) {
    const pair = canvas(2160 + 20, 1920);
    const p = pair.getContext("2d")!;
    p.drawImage(drawHand(t), 0, 0);
    p.drawImage(drawAuto(t), 1100, 0);
    await save(pair, `compare-${String(i).padStart(2, "0")}-t${t.toFixed(1)}`);
    const x = (i % cols) * cellW,
      y = Math.floor(i / cols) * cellH;
    s.drawImage(pair, x, y + 20, pair.width * scale, pair.height * scale);
    s.fillStyle = "#ddd";
    s.fillText(`t ${t.toFixed(1)} s   hand | auto`, x + 4, y + 15);
  }
  await save(sheet, "contact-sheet");
  expect(times.length).toBeGreaterThan(5);
});
