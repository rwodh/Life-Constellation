/* Colour helpers, verbatim from v0 life.js. Pure string and number work. */
import { clamp, lerp } from "./math.js";
import type { RGB } from "./types.js";

/** Only understands #RRGGBB (v0 quirk Q5; validateCast enforces it). */
export function hexRgb(h: string): RGB {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgba = (c: RGB, a: number): string =>
  `rgba(${c[0]},${c[1]},${c[2]},${clamp(a, 0, 1)})`;
export const tint = (c: RGB, w: number): RGB => [
  lerp(c[0], 255, w),
  lerp(c[1], 255, w),
  lerp(c[2], 255, w),
];
