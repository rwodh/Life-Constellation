/* Pure scene helpers that v0 kept inside the renderer closure. */
import type { Core, ResolvedPerson } from "./core.js";
import { smooth } from "./math.js";

export interface HeadPos {
  readonly x: number;
  readonly y: number;
}

/** v0 personAlpha: crossers are dimmer and fade out a few seconds after they leave. */
export function personAlpha(core: Core, q: ResolvedPerson, t: number): number {
  if (q.kind !== "cross") return 1;
  const tf = core.tAt(q.cross![1]) + 1.2;
  return 0.62 * (1 - smooth((t - tf) / 2.5));
}

/** v0 headInfo: where a person's head is at time t, or null when it is gone or off screen. */
export function headPos(core: Core, q: ResolvedPerson, t: number, cur: number): HeadPos | null {
  const { NOW_Y, PXY, W, tEnd } = core;
  const h = core.headAge(q, t);
  if (h < q.sA || h > q.eA) return null;
  if (q.dies != null && h >= q.dies) return null;
  const [dx, dy] = core.drift(q, t);
  const breathe = t > tEnd && q.alive && !q.me ? 3 * Math.sin(t * 1.3 + q.phase) : 0;
  const x = core.xAt(q, h) + dx,
    y = NOW_Y + (cur - h) * PXY + dy + breathe;
  if (x < -40 || x > W + 40) return null;
  return { x, y };
}
