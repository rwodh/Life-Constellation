/* Tests the committed artefact video/vendor/life-engine.js, not the source. */
import { expect, test } from "vitest";
import bundleSrc from "../../../video/vendor/life-engine.js?raw";
import ownerSrc from "../../../video/cast.js?raw";
import type { CastInput, Core } from "../src/index.js";
import { v0Src } from "./helpers/casts.js";
import { loadV0 } from "./helpers/load-script.js";

test("the committed bundle evaluates in Node and matches v0's timeline for the owner cast", () => {
  const ns = {} as {
    LIFE?: CastInput;
    LifeCore?: { create(cast: CastInput): Core };
    LifeRender?: unknown;
  };
  expect(() => {
    new Function("window", ownerSrc)(ns);
    new Function("window", bundleSrc)(ns);
  }).not.toThrow();
  expect(ns.LifeCore).toBeDefined();
  expect(ns.LifeRender).toBeDefined();

  const core = ns.LifeCore!.create(ns.LIFE!);
  expect(core.duration).toBe(132.5);
  const v0 = loadV0(v0Src).LifeCore.create(structuredClone(ns.LIFE!));
  expect(core.events()).toStrictEqual(v0.events());
});
