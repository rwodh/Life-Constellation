import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)));

test("test/reference/life.v0.js is byte-identical to video/life.js", () => {
  const frozen = read("./reference/life.v0.js");
  const live = read("../../../video/life.js");
  expect(frozen.length).toBeGreaterThan(0);
  expect(frozen.equals(live)).toBe(true);
});
