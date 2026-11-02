/* The two reference casts and the frozen v0 engine source. */
import ownerSrc from "../../../../video/cast.js?raw";
import v0Src from "../reference/life.v0.js?raw";
import starSrc from "../fixtures/default-star.cast.js?raw";
import type { CastInput } from "../../src/index.js";
import { loadCastScript } from "./load-script.js";

export { v0Src };

export interface NamedCast {
  readonly name: "owner" | "default-star";
  readonly cast: CastInput;
}

/** Fresh copies on every call, so no test can leak changes into another. */
export function referenceCasts(): NamedCast[] {
  return [
    { name: "owner", cast: loadCastScript(ownerSrc) },
    { name: "default-star", cast: loadCastScript(starSrc) },
  ];
}
