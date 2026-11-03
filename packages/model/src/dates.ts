/* Partial dates (ADR-0010 §4): a missing month means mid-year. */
import type { PartialDate } from "./types.js";

/** A date's position in fractional years: `year + (month − 0.5) / 12`, or `year + 0.5` without a month. */
export function position(d: PartialDate): number {
  return d.month === undefined ? d.year + 0.5 : d.year + (d.month - 0.5) / 12;
}

/** Years from `born` to `d`. */
export function age(d: PartialDate, born: PartialDate): number {
  return position(d) - position(born);
}
