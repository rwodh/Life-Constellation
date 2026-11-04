/* Shared browser-test setup: the engine's fonts, the real text measure, and frame capture. */
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/400-italic.css";
import { FONTS, createCore, type CastInput, type TextMeasure } from "@lc/engine";
import { FONT_SPECS, createRenderer } from "@lc/engine/render";
import { commands } from "vitest/browser";

export async function fontsReady(): Promise<void> {
  for (const spec of FONT_SPECS) await document.fonts.load(spec);
  await document.fonts.ready;
}

function canvas(w = 1080, h = 1920): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/** What the renderer measures with: canvas measureText in FONTS.name. */
export function realMeasure(): TextMeasure {
  const ctx = canvas(1, 1).getContext("2d")!;
  ctx.font = FONTS.name;
  return (s) => ctx.measureText(s).width;
}

/** Renders the cast at `t` into test/__artifacts__/<name>.png. */
export async function saveFrame(cast: CastInput, t: number, name: string): Promise<void> {
  const core = createCore(cast);
  const c = canvas();
  const r = createRenderer(c.getContext("2d")!, core, { createSurface: (w, h) => canvas(w, h) });
  r.draw(t);
  const b64 = c.toDataURL("image/png").split(",")[1]!;
  await commands.writeFile(`test/__artifacts__/${name}.png`, b64, "base64");
}
