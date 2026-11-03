/* The Handoff 1.3 two-part oracle (corrections 1 and 2; ADR-0006 amendment item 3). Compared with v0 drawn
 * with ctx.lineCap = "butt" before every draw:
 * - t ≤ tConst: 0 differing bytes;
 * - t > tConst: a pixel may differ only under one of two allowances (geometry from the renderer's formulas):
 *   A. title rule: within 3 px (Chebyshev) of either end point, any delta, at most 8 px per frame;
 *   B. "today" glints: within 3 px (Euclidean) of one of the four glint segments, channel delta ≤ 2,
 *      at most 300 px per frame (butt caps change the anti-aliasing along these gradient strokes).
 * Anything else fails. */
import { H, W, type Core } from "../../src/index.js";
import { smooth } from "../../src/math.js";

export const RADIUS = 3;
export const TITLE_CAP = 8;
export const GLINT_CAP = 300;
export const GLINT_MAX_DELTA = 2;

type Pt = readonly [number, number];
type Seg = readonly [x0: number, y0: number, x1: number, y1: number];

/** The geometry of the strokes that may differ at time t (empty for t ≤ tConst). */
export function allowances(core: Core, t: number): { title: Pt[]; glints: Seg[] } {
  const title: Pt[] = [],
    glints: Seg[] = [];
  if (!(t > core.tConst)) return { title, glints };
  if (t >= core.tText) {
    const u = smooth((t - core.tText) / core.consts.TEXT_IN_S);
    const y0 = H * 0.75 + 12 * (1 - u);
    const rw = 120 * u + 60;
    title.push([W / 2 - rw, y0 + 48], [W / 2 + rw, y0 + 48]);
  }
  if (core.mode === "today" && core.me && t >= core.tEnd) {
    const [x, y] = core.nodePos(core.me, t);
    const s = smooth((t - core.tEnd) / 0.9);
    for (const [dx, dy, len] of [
      [1, 0, 110],
      [0, 1, 110],
      [0.7, 0.7, 40],
      [0.7, -0.7, 40],
    ] as const) {
      const L2 = len * s;
      glints.push([x - dx * L2, y - dy * L2, x + dx * L2, y + dy * L2]);
    }
  }
  return { title, glints };
}

const chebyshev = ([px, py]: Pt, x: number, y: number) =>
  Math.max(Math.abs(x - px), Math.abs(y - py));

function segmentDistance([x0, y0, x1, y1]: Seg, x: number, y: number): number {
  const vx = x1 - x0,
    vy = y1 - y0;
  const len2 = vx * vx + vy * vy;
  const u = len2 ? Math.max(0, Math.min(1, ((x - x0) * vx + (y - y0) * vy) / len2)) : 0;
  return Math.hypot(x - (x0 + u * vx), y - (y0 + u * vy));
}

interface Group {
  n: number;
  maxDelta: number;
  box: string | undefined;
}

export interface OracleResult {
  readonly t: number;
  readonly differingPx: number;
  readonly title: Group;
  readonly glints: Group;
  readonly outside: Group & { first?: readonly [number, number] };
  /** Why the frame fails, or undefined when it passes. */
  readonly failure: string | undefined;
}

/** Classifies every differing pixel of frame t and decides whether the frame passes the oracle. */
export function checkOracle(
  core: Core,
  t: number,
  a: Uint8ClampedArray,
  b: Uint8ClampedArray,
): OracleResult {
  const { title, glints } = allowances(core, t);
  const groups = { title: collector(), glints: collector(), outside: collector() };
  let differingPx = 0;
  let first: [number, number] | undefined;
  for (let i = 0; i < a.length; i += 4) {
    let d = 0;
    for (let c = 0; c < 4; c++) d = Math.max(d, Math.abs(a[i + c]! - b[i + c]!));
    if (!d) continue;
    differingPx++;
    const p = i / 4,
      x = p % W,
      y = Math.floor(p / W);
    // Pixel (x, y) covers [x, x + 1) × [y, y + 1); measure from its centre.
    const cx = x + 0.5,
      cy = y + 0.5;
    if (title.some((pt) => chebyshev(pt, cx, cy) <= RADIUS)) groups.title.add(x, y, d);
    else if (d <= GLINT_MAX_DELTA && glints.some((s) => segmentDistance(s, cx, cy) <= RADIUS))
      groups.glints.add(x, y, d);
    else {
      groups.outside.add(x, y, d);
      first ??= [x, y];
    }
  }
  const T = groups.title.done(),
    G = groups.glints.done(),
    O = groups.outside.done();
  let failure: string | undefined;
  if (differingPx && !(t > core.tConst)) failure = "differs at t ≤ tConst";
  else if (O.n) failure = `${O.n} px outside the allowances`;
  else if (T.n > TITLE_CAP) failure = `${T.n} title px > ${TITLE_CAP}`;
  else if (G.n > GLINT_CAP) failure = `${G.n} glint px > ${GLINT_CAP}`;
  return { t, differingPx, title: T, glints: G, outside: { ...O, first }, failure };
}

function collector() {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -1,
    y1 = -1,
    n = 0,
    maxDelta = 0;
  return {
    add(x: number, y: number, d: number) {
      n++;
      maxDelta = Math.max(maxDelta, d);
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    },
    done: (): Group => ({ n, maxDelta, box: n ? `x ${x0}-${x1}, y ${y0}-${y1}` : undefined }),
  };
}

export function formatRow(r: OracleResult): string {
  const g = (label: string, x: Group) =>
    x.n ? `${label} ${x.n} px, max delta ${x.maxDelta} (${x.box})` : `${label} 0`;
  return (
    `t=${r.t.toFixed(3)}  ${g("A title", r.title)}  ${g("B glints", r.glints)}` +
    (r.outside.n ? `  ${g("OUTSIDE", r.outside)}, first ${r.outside.first!.join(",")}` : "") +
    (r.failure ? `  FAIL: ${r.failure}` : "")
  );
}
