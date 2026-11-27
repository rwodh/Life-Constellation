/* @lc/layout public entry (ADR-0011). Pure; the text measure is injected. */
export {
  validateLayout,
  DEFAULT_THRESHOLDS,
  type LayoutIssue,
  type LayoutIssueCode,
  type LayoutReport,
  type LayoutStats,
  type Thresholds,
  type ValidateOptions,
} from "./validate.js";
export { approxMeasure, type TextMeasure } from "./measure.js";
export { layoutTimeline, LAYOUT_CONSTANTS, type LayoutOptions, type LayoutResult } from "./auto.js";
