/* A text measure for Node: the committed Inter 600 26 px advance table (ADR-0011 §2). Browsers use canvas measureText. */
import type { TextMeasure } from "@lc/engine";
import metrics from "./metrics/inter-600-26.json" with { type: "json" };

export type { TextMeasure };

const ADVANCES = new Map(metrics.advances as [number, number][]);

/** Sum of per-code-point advances from the committed table, for Node tests and tooling only. */
export const approxMeasure: TextMeasure = (s) => {
  let w = 0;
  for (const ch of s) w += ADVANCES.get(ch.codePointAt(0)!) ?? metrics.fallback;
  return w;
};
