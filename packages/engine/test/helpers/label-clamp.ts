/* Handoff 2.4: which labels the post-average re-clamp moves, and by how much. */
import metricsSrc from "../../../layout/src/metrics/inter-600-26.json?raw";
import {
  labelsAt,
  layoutLabels,
  smoothLabelOffsets,
  type Core,
  type TextMeasure,
} from "../../src/index.js";

export interface Reclamp {
  readonly key: string;
  readonly text: string;
  readonly cx: number;
  readonly cy: number;
  readonly dy: number;
  readonly before: number; // the v0 average
  readonly after: number; // re-clamped
  readonly w: number; // measure(text) + 14, the layout box width
}

/** Every non-fixed label at t whose dx the re-clamp changes. */
export function reclampChanges(core: Core, t: number, measure: TextMeasure): Reclamp[] {
  const now = labelsAt(core, t);
  const acc = new Map<string, number[]>();
  for (let k = -3; k <= 3; k++) {
    const w = 4 - Math.abs(k);
    const off = layoutLabels(k === 0 ? now : labelsAt(core, t + k * 0.1), measure).offsets;
    for (const key in off) {
      const a = acc.get(key) ?? [0, 0];
      a[0]! += off[key]![0] * w;
      a[1]! += w;
      acc.set(key, a);
    }
  }
  const { offsets } = smoothLabelOffsets(core, t, measure);
  const out: Reclamp[] = [];
  for (const l of now) {
    if (l.fixed) continue;
    const [sum, weight] = acc.get(l.key)!;
    const before = sum! / weight!;
    const [after, dy] = offsets[l.key]!;
    if (after !== before)
      out.push({
        key: l.key,
        text: l.text,
        cx: l.cx,
        cy: l.cy,
        dy,
        before,
        after,
        w: measure(l.text) + 14,
      });
  }
  return out;
}

/** Node's text measure: the advance and kerning table @lc/layout generates in Chromium (within 0.01 px there). */
export function tableMeasure(): TextMeasure {
  const m = JSON.parse(metricsSrc) as {
    fallback: number;
    advances: [number, number][];
    pairs: [string, number][];
  };
  const advances = new Map(m.advances);
  const kerning = new Map(m.pairs);
  return (s) => {
    let w = 0,
      prev = "";
    for (const ch of s) {
      w += (advances.get(ch.codePointAt(0)!) ?? m.fallback) + (kerning.get(prev + ch) ?? 0);
      prev = ch;
    }
    return w;
  };
}
