import { afterEach, describe, expect, test, vi } from "vitest";
import { createCore, type Core } from "../src/index.js";
import { referenceCasts } from "./helpers/casts.js";

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

/** A compact fingerprint of the core's functions over a grid. */
function grid(core: Core, reverse = false): number[] {
  const out: number[] = [];
  const n = Math.round((core.duration + 4) / 0.05);
  const idx = Array.from({ length: n + 1 }, (_, i) => (reverse ? n - i : i));
  for (const i of idx) {
    const t = -2 + i * 0.05;
    out.push(core.ageAt(t));
    for (const q of core.people) {
      out.push(core.headAge(q, t), ...core.drift(q, t), ...core.nodePos(q, t));
      out.push(core.xAt(q, core.ageAt(t)));
    }
  }
  return out;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("core purity", () => {
  for (const { name, cast } of referenceCasts()) {
    test(`${name}: deep-frozen input, no clocks or randomness, order independent`, () => {
      const pristine = structuredClone(cast);
      const frozen = deepFreeze(structuredClone(cast));

      const random = vi.spyOn(Math, "random");
      const now = vi.spyOn(Date, "now");
      const perf = vi.spyOn(performance, "now");
      const core = createCore(frozen);
      const forward = grid(core);
      const calls = random.mock.calls.length + now.mock.calls.length + perf.mock.calls.length;
      vi.restoreAllMocks();

      expect(calls).toBe(0);
      expect(frozen).toStrictEqual(pristine);
      expect(Object.isFrozen(core)).toBe(true);
      expect(Object.isFrozen(core.people[0])).toBe(true);

      const again = grid(createCore(structuredClone(cast)));
      expect(again.length).toBe(forward.length);
      expect(again.every((v, i) => Object.is(v, forward[i]))).toBe(true);

      const backward = grid(core, true);
      const n = core.people.length * 6 + 1;
      // Reversing the evaluation order must give the same value for every grid point.
      const rows = forward.length / n;
      for (let r = 0; r < rows; r++) {
        const f = forward.slice(r * n, r * n + n);
        const b = backward.slice((rows - 1 - r) * n, (rows - r) * n);
        expect(b.every((v, i) => Object.is(v, f[i]))).toBe(true);
      }
    });
  }
});
