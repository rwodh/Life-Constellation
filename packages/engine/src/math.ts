/* Easing and seeded random, verbatim from v0 life.js. */

export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;
export const smooth = (u: number): number => {
  u = clamp(u, 0, 1);
  return u * u * (3 - 2 * u);
};
export const easeIn = (u: number): number => {
  u = clamp(u, 0, 1);
  return u * u * u;
};
export const easeOut = (u: number): number => {
  u = clamp(u, 0, 1);
  return 1 - Math.pow(1 - u, 3);
};
export const easeInOut = (u: number): number => {
  u = clamp(u, 0, 1);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
};

export function mulberry32(a: number): () => number {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
