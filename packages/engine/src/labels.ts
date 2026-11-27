/* Name labels: above heads (below for crossers), never on top of each other. Pure; v0 code. */
import { RISE_S, W } from "./constants.js";
import type { Core } from "./core.js";
import { clamp, smooth } from "./math.js";
import { headPos, personAlpha, type HeadPos } from "./scene.js";
import type { RGB, Vec2 } from "./types.js";

/** Advance width in px of `text` in FONTS.name ('600 26px "Inter", sans-serif'). */
export type TextMeasure = (text: string) => number;
export interface Label {
  readonly key: string;
  readonly text: string;
  readonly rgb: RGB;
  readonly cx: number;
  readonly cy: number;
  readonly alpha: number;
  readonly side: "above" | "below";
  readonly prio: number;
  readonly fixed?: true;
}
export interface LabelBox {
  readonly key: string;
  readonly l: number;
  readonly r: number;
  readonly t: number;
  readonly b: number;
  readonly cx: number;
  readonly w: number;
}
export interface LabelLayout {
  readonly offsets: Readonly<Record<string, Vec2>>;
  readonly boxes: readonly LabelBox[];
}
export const LABEL_LINE_HEIGHT = 32;

/** v0 labelsAt: every visible name at time t, before layout. */
export function labelsAt(core: Core, t: number): Label[] {
  const { tEnd, people } = core;
  const cur = core.ageAt(t);
  const out: Label[] = [];
  for (const q of people) {
    let hp: HeadPos | null;
    if (q.me && t >= tEnd) {
      const p = core.nodePos(q, t);
      hp = { x: p[0], y: p[1] - 22 * smooth((t - tEnd) / 0.9) };
    } else hp = headPos(core, q, t, cur);
    if (!hp) continue;
    let a = q.kind === "cross" ? (personAlpha(core, q, t) / 0.62) * 0.85 : 1;
    a *= smooth((hp.x + 30) / 110) * smooth((W + 30 - hp.x) / 110);
    if (a <= 0.01) continue;
    const below = q.kind === "cross";
    out.push({
      key: q.id,
      text: q.name,
      rgb: q.rgb,
      cx: hp.x,
      cy: hp.y + (below ? 36 : -32),
      alpha: a,
      side: below ? "below" : "above",
      prio: q.me ? 0 : q.kind === "family" ? 1 : q.kind === "join" ? (q.leaves != null ? 3 : 2) : 4,
    });
  }
  for (const q of people) {
    if (q.dies == null || q.selfStar) continue;
    const tArr = core.tAt(q.dies) + RISE_S;
    if (t >= tArr - 0.05)
      out.push({
        key: "star:" + q.id,
        text: q.name,
        rgb: q.rgb,
        cx: q.star![0],
        cy: q.star![1] + 36,
        alpha: smooth((t - tArr + 0.05) / 0.4),
        side: "below",
        prio: -1,
        fixed: true,
      });
  }
  return out;
}

/** The range a label's centre x is kept in: [100 + w/2, W − 14 − w/2], w = measure(text) + 14. */
export function labelBounds(l: Label, measure: TextMeasure): readonly [lo: number, hi: number] {
  const w = measure(l.text) + 14;
  return [100 + w / 2, W - 14 - w / 2];
}

/** v0 clampDx: the dx that keeps a label's centre inside labelBounds. */
export function clampLabelDx(l: Label, dx: number, measure: TextMeasure): number {
  const [lo, hi] = labelBounds(l, measure);
  return clamp(l.cx + dx, lo, hi) - l.cx;
}

/** v0 layout: slide a name sideways on a small overlap, move it a line out on a big one. */
export function layoutLabels(labels: readonly Label[], measure: TextMeasure): LabelLayout {
  const LH = LABEL_LINE_HEIGHT;
  const placed: LabelBox[] = [],
    off: Record<string, Vec2> = Object.create(null);
  const sorted = labels.slice().sort((a, b) => a.prio - b.prio || a.cx - b.cx);
  const box = (l: Label, dx: number, dy: number): LabelBox => {
    const w = measure(l.text) + 14;
    return {
      key: l.key,
      l: l.cx + dx - w / 2,
      r: l.cx + dx + w / 2,
      t: l.cy + dy - 16,
      b: l.cy + dy + 16,
      cx: l.cx + dx,
      w,
    };
  };
  const clampDx = (l: Label, dx: number) => clampLabelDx(l, dx, measure);
  for (const l of sorted) {
    let dx = l.fixed ? 0 : clampDx(l, 0),
      dy = 0,
      slides = 0;
    for (let it = 0; it < 14 && !l.fixed; it++) {
      const me = box(l, dx, dy);
      const hit = placed.find((p) => me.l < p.r + 4 && me.r > p.l - 4 && me.t < p.b && me.b > p.t);
      if (!hit) break;
      const ov = Math.min(me.r, hit.r) - Math.max(me.l, hit.l) + 4;
      if (ov < 0.55 * Math.min(me.w, hit.w) && slides < 2) {
        dx = clampDx(l, dx + (me.cx >= hit.cx ? 1 : -1) * (ov + 4));
        slides++;
      } else {
        dy += l.side === "below" ? LH : -LH;
        dx = clampDx(l, 0);
        slides = 0;
      }
    }
    placed.push(box(l, dx, dy));
    off[l.key] = [dx, dy];
  }
  return { offsets: off, boxes: placed };
}

/** v0 drawLabels maths: 7-tap weighted average (k = -3..3, weight 4-|k|) of layoutLabels(labelsAt(t + k*0.1)),
 * then (Handoff 2.4, not v0) the averaged dx of every non-fixed label clamped again: each tap's dx is relative
 * to that tap's cx, so for a fast crosser the average could leave the bounds layoutLabels keeps. A label inside
 * its bounds keeps its dx exactly: clampLabelDx's cx + dx − cx changes dx by rounding, which can move a glyph a
 * sub-pixel step. */
export function smoothLabelOffsets(
  core: Core,
  t: number,
  measure: TextMeasure,
): { readonly labels: Label[]; readonly offsets: Readonly<Record<string, Vec2>> } {
  const now = labelsAt(core, t);
  // Average the layout over nearby moments so a name glides instead of jumping.
  const acc = new Map<string, [number, number, number]>();
  for (let k = -3; k <= 3; k++) {
    const w = 4 - Math.abs(k);
    const off = layoutLabels(k === 0 ? now : labelsAt(core, t + k * 0.1), measure).offsets;
    for (const key in off) {
      let a = acc.get(key);
      if (!a) acc.set(key, (a = [0, 0, 0]));
      a[0] += off[key]![0] * w;
      a[1] += off[key]![1] * w;
      a[2] += w;
    }
  }
  const offsets: Record<string, Vec2> = Object.create(null);
  for (const l of now) {
    const a = acc.get(l.key);
    let dx = a ? a[0] / a[2] : 0;
    if (!l.fixed) {
      const [lo, hi] = labelBounds(l, measure);
      if (l.cx + dx < lo || l.cx + dx > hi) dx = clampLabelDx(l, dx, measure);
    }
    offsets[l.key] = [dx, a ? a[1] / a[2] : 0];
  }
  return { labels: now, offsets };
}
