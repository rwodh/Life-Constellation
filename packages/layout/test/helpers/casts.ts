/* The two reference casts, loaded at test time and never copied. */
import ownerSrc from "../../../../video/cast.js?raw";
import starSrc from "../../../engine/test/fixtures/default-star.cast.js?raw";
import type { CastInput } from "@lc/engine";

/** Runs a cast.js-style script (`window.LIFE = {...}`) and returns its cast. */
function loadCastScript(src: string): CastInput {
  const shim: { LIFE?: CastInput } = {};
  new Function("window", src)(shim);
  if (!shim.LIFE) throw new Error("script did not set window.LIFE");
  return shim.LIFE;
}

/** Fresh copies on every call, so no test can leak changes into another. */
export const ownerCast = (): CastInput => loadCastScript(ownerSrc);
export const defaultStarCast = (): CastInput => loadCastScript(starSrc);
