/* Evaluates v0 browser-global scripts (cast.js, life.js) in an isolated namespace. */
import type { CastInput, RGB, Vec2 } from "../../src/index.js";

/** Runs a cast.js-style script (`window.LIFE = {...}`) and returns its cast. */
export function loadCastScript(src: string): CastInput {
  const shim: { LIFE?: CastInput } = {};
  new Function("window", src)(shim);
  if (!shim.LIFE) throw new Error("script did not set window.LIFE");
  return shim.LIFE;
}

/** The parts of a v0 core person the tests read. v0 copies every cast field onto it. */
export interface V0Person {
  readonly [field: string]: unknown;
  readonly index: number;
  readonly id: string;
  readonly kind: string;
  readonly phase: number;
  readonly moves: readonly { at: number; to: number; dur: number }[];
  readonly sA: number;
  readonly eA: number;
  readonly alive: boolean;
  readonly selfStar?: boolean;
  readonly dies?: number;
  readonly rgb?: RGB;
}
export interface V0Core {
  readonly W: number;
  readonly H: number;
  readonly NOW_Y: number;
  readonly PXY: number;
  readonly VIEW_PAST: number;
  readonly END: number;
  readonly CLOCK: number;
  readonly PRE: number;
  readonly mode: string;
  readonly people: V0Person[];
  readonly byId: Record<string, V0Person>;
  readonly order: string[];
  readonly AGE_TABLE: number[];
  readonly tEnd: number;
  readonly tConst: number;
  readonly tText: number;
  readonly tFade: number;
  readonly duration: number;
  readonly nSeg: number;
  readonly consts: Record<string, number>;
  xAt(q: V0Person, a: number): number;
  ageAt(t: number): number;
  tAt(a: number): number;
  density(a: number): number;
  headAge(q: V0Person, t: number): number;
  drift(q: V0Person, t: number): Vec2;
  nodePos(q: V0Person, t: number): Vec2;
  events(): { t: number; what: string }[];
}
export interface V0Renderer {
  draw(t: number): void;
  redraw(): void;
}
export interface V0 {
  LifeCore: { create(cast: CastInput): V0Core };
  LifeRender?: {
    create(canvas: HTMLCanvasElement, core: V0Core): V0Renderer;
    loadFonts(): Promise<unknown>;
  };
}

/** Evaluates v0 life.js with a fresh namespace per call. Pass `doc` to get the renderer too. */
export function loadV0(src: string, doc?: Document): V0 {
  const ns = {} as V0;
  new Function("window", "document", src)(ns, doc);
  return ns;
}

/** v0's drawLabels line that turns the averaged offsets into dx and dy. */
const V0_LABEL_OFFSETS = "const dx = a ? a[0] / a[2] : 0, dy = a ? a[1] / a[2] : 0;";

/** The Handoff 2.4 change, applied to v0's source text at load time (life.v0.js itself stays frozen):
 * after averaging, a non-fixed label outside its bounds is clamped again with v0's own clampDx formula. */
export function withLabelClamp(src: string): string {
  const at = src.indexOf(V0_LABEL_OFFSETS);
  if (at < 0 || src.indexOf(V0_LABEL_OFFSETS, at + 1) >= 0)
    throw new Error("v0 drawLabels offsets line not found exactly once");
  const clamped =
    "let dx = a ? a[0] / a[2] : 0; const dy = a ? a[1] / a[2] : 0;" +
    " if (!l.fixed) { const w = textW(l.text) + 14, lo = 100 + w / 2, hi = W - 14 - w / 2;" +
    " if (l.cx + dx < lo || l.cx + dx > hi) dx = clamp(l.cx + dx, lo, hi) - l.cx; }";
  return src.slice(0, at) + clamped + src.slice(at + V0_LABEL_OFFSETS.length);
}

/** The oracle (ADR-0006 amendment): frozen v0 with ctx.lineCap = "butt" set before every draw (Handoff 1.3)
 * and smoothed labels re-clamped (Handoff 2.4, `labelClamp`, on by default). */
export function v0Oracle(
  src: string,
  cast: CastInput,
  canvas: HTMLCanvasElement,
  doc: Document,
  { labelClamp = true }: { labelClamp?: boolean } = {},
): V0Renderer {
  const v0 = loadV0(labelClamp ? withLabelClamp(src) : src, doc);
  const r = v0.LifeRender!.create(canvas, v0.LifeCore.create(structuredClone(cast)));
  const ctx = canvas.getContext("2d")!;
  return {
    draw(t) {
      ctx.lineCap = "butt";
      r.draw(t);
    },
    redraw: () => r.redraw(),
  };
}
