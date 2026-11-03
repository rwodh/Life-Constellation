import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

// SHA-256 of test/reference/life.v0.js as merged in PR #2 (fd4fdcf), which was byte-identical to v0
// video/life.js. video/life.js was deleted in Handoff 1.2, so the frozen copy is pinned by hash instead.
const V0_SHA256 = "515c89a67604f43a5b4e0880b4abb64fbff72b8b3eb7cb04457befc6847fadc3";

test("test/reference/life.v0.js is the frozen v0 engine", () => {
  const frozen = readFileSync(fileURLToPath(new URL("./reference/life.v0.js", import.meta.url)));
  expect(createHash("sha256").update(frozen).digest("hex")).toBe(V0_SHA256);
});
