/* v0's LifeCore / LifeRender globals on top of @lc/engine, for video/ (Handoff 1.2). No side effects:
 * nothing touches the DOM until create() or loadFonts() is called. The only engine file allowed
 * `document` and `window` (ADR-0007). */
import { createCore, H, W, type CastInput, type Core } from "./index.js";
import { createRenderer, loadFonts, type Surface } from "./render.js";

export interface LifeCoreGlobal {
  create(cast: CastInput): Core;
  readonly W: number;
  readonly H: number;
}
export interface LifeRendererV0 {
  draw(t: number): void;
  redraw(): void;
}
export interface LifeRenderGlobal {
  /** createRenderer(canvas.getContext("2d")!, core, { createSurface: document canvas of w×h }) — exactly v0's layers. */
  create(canvas: HTMLCanvasElement, core: Core): LifeRendererV0;
  /** loadFonts(document.fonts) with all of FONT_SPECS (Handoff 1.3); resolves immediately when there is no document. */
  loadFonts(): Promise<void>;
}

const documentSurface = (w: number, h: number): Surface => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};

export const LifeCore: LifeCoreGlobal = Object.freeze({ create: createCore, W, H });
export const LifeRender: LifeRenderGlobal = Object.freeze({
  create: (canvas: HTMLCanvasElement, core: Core) =>
    createRenderer(canvas.getContext("2d")!, core, { createSurface: documentSurface }),
  loadFonts: () =>
    typeof document === "undefined" ? Promise.resolve() : loadFonts(document.fonts),
});

/** Sets target.LifeCore and target.LifeRender. Touches no DOM until create()/loadFonts() are called. */
export function install(target: object): void {
  Object.assign(target, { LifeCore, LifeRender });
}
