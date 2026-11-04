/* A text measure for Node: the committed Inter 600 26 px advance table (ADR-0011 §2). Browsers use canvas measureText. */
import type { TextMeasure } from "@lc/engine";
import metrics from "./metrics/inter-600-26.json" with { type: "json" };

export type { TextMeasure };

const ADVANCES = new Map(metrics.advances as [number, number][]);
const KERNING = new Map(metrics.pairs as [string, number][]);

/** Sum of per-code-point advances plus Latin pair kerning from the committed tables, for Node tests and tooling only. */
export const approxMeasure: TextMeasure = (s) => {
  let w = 0,
    prev = "";
  for (const ch of s) {
    w += (ADVANCES.get(ch.codePointAt(0)!) ?? metrics.fallback) + (KERNING.get(prev + ch) ?? 0);
    prev = ch;
  }
  return w;
};
