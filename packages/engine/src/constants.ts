/* Engine constants, copied verbatim from v0 life.js. */

export const W = 1080,
  H = 1920;
export const NOW_Y = Math.round(H * 0.52);
export const PXY = 80; // pixels per year
export const VIEW_PAST = (H - NOW_Y) / PXY + 0.5; // years of trail visible below the now line
export const ENTER_DUR = 1.0,
  LEAVE_DUR = 0.9,
  BEND_DUR = 0.4; // years
export const RISE_S = 1.5; // seconds for a spark to reach its star
// Ending timeline, seconds after the clock stops.
export const FLARE_S = 1.5,
  TRAIL_FADE_S = 2.2,
  DRIFT_FROM = 0.5,
  DRIFT_S = 2.5;
export const CONST_START = 3.2,
  SEG_S = 0.65,
  TEXT_IN_S = 1.6,
  HOLD_S = 5.5,
  FADE_S = 1.2;

/** Every canvas font string the renderer uses. */
export const FONTS = {
  name: '600 26px "Inter", sans-serif',
  axis: '500 22px "Inter", sans-serif',
  serif: '500 88px "Cormorant Garamond", Georgia, serif',
  italic: 'italic 400 46px "Cormorant Garamond", Georgia, serif',
  ageWord: '500 30px "Inter", sans-serif',
  ageNow: '700 36px "Inter", sans-serif',
} as const;
