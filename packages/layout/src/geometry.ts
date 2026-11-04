/* Plain 2D geometry for the validator. */

export interface Rect {
  readonly l: number;
  readonly r: number;
  readonly t: number;
  readonly b: number;
}
export type Point = readonly [x: number, y: number];

/** The w × h rectangle centred on (cx, cy). */
export function centredRect(cx: number, cy: number, w: number, h: number): Rect {
  return { l: cx - w / 2, r: cx + w / 2, t: cy - h / 2, b: cy + h / 2 };
}

/** True when the rectangles intersect by more than `margin` px in both x and y. */
export function rectsOverlap(a: Rect, b: Rect, margin = 0): boolean {
  return (
    Math.min(a.r, b.r) - Math.max(a.l, b.l) > margin &&
    Math.min(a.b, b.b) - Math.max(a.t, b.t) > margin
  );
}

export function rectHitsCircle(rect: Rect, cx: number, cy: number, radius: number): boolean {
  const dx = cx - Math.max(rect.l, Math.min(cx, rect.r));
  const dy = cy - Math.max(rect.t, Math.min(cy, rect.b));
  return dx * dx + dy * dy < radius * radius;
}

const cross = (o: Point, a: Point, b: Point) =>
  (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/** Whether segments p1–p2 and q1–q2 cross or touch. */
export function segmentsIntersect(p1: Point, p2: Point, q1: Point, q2: Point): boolean {
  const d1 = cross(q1, q2, p1),
    d2 = cross(q1, q2, p2),
    d3 = cross(p1, p2, q1),
    d4 = cross(p1, p2, q2);
  if (d1 * d2 < 0 && d3 * d4 < 0) return true;
  const within = (a: Point, b: Point, c: Point) =>
    c[0] >= Math.min(a[0], b[0]) &&
    c[0] <= Math.max(a[0], b[0]) &&
    c[1] >= Math.min(a[1], b[1]) &&
    c[1] <= Math.max(a[1], b[1]);
  return (
    (d1 === 0 && within(q1, q2, p1)) ||
    (d2 === 0 && within(q1, q2, p2)) ||
    (d3 === 0 && within(p1, p2, q1)) ||
    (d4 === 0 && within(p1, p2, q2))
  );
}

export function pointSegmentDistance(p: Point, a: Point, b: Point): number {
  const vx = b[0] - a[0],
    vy = b[1] - a[1];
  const len2 = vx * vx + vy * vy;
  const u = len2 === 0 ? 0 : ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / len2;
  const k = Math.max(0, Math.min(1, u));
  return Math.hypot(p[0] - (a[0] + k * vx), p[1] - (a[1] + k * vy));
}
