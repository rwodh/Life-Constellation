/* @lc/engine public entry. DOM-free: the renderer lives in "@lc/engine/render". */
export * from "./constants.js";
export type * from "./types.js";
export {
  createCore,
  endingSeconds,
  type Core,
  type PersonKind,
  type ResolvedMove,
  type ResolvedPerson,
  type TimelineEvent,
} from "./core.js";
export {
  validateCast,
  CastError,
  type CastIssue,
  type CastIssueCode,
  type Severity,
} from "./validate.js";
export { personAlpha, headPos, type HeadPos } from "./scene.js";
export {
  labelsAt,
  layoutLabels,
  smoothLabelOffsets,
  clampLabelDx,
  labelBounds,
  LABEL_LINE_HEIGHT,
  type Label,
  type LabelBox,
  type LabelLayout,
  type TextMeasure,
} from "./labels.js";
