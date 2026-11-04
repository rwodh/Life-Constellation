/* Generates src/metrics/inter-600-26.json in Chromium. Run: pnpm --filter @lc/layout gen:metrics */
import "@fontsource/inter/600.css";
import { FONTS } from "@lc/engine";
import { expect, test } from "vitest";
import { commands } from "vitest/browser";

const KERNED = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ ";

const CODE_POINTS = [
  ...Array.from({ length: 0x250 - 0x20 }, (_, i) => 0x20 + i),
  0x2013,
  0x2014,
  ...Array.from({ length: 0x201e - 0x2018 }, (_, i) => 0x2018 + i),
  0x2026,
];

test("write the advance-width table", async () => {
  await document.fonts.load(FONTS.name);
  await document.fonts.ready;
  const ctx = document.createElement("canvas").getContext("2d")!;
  ctx.font = FONTS.name;
  const advances = CODE_POINTS.map(
    (c) => [c, ctx.measureText(String.fromCodePoint(c)).width] as const,
  );
  const sorted = advances.map(([, w]) => w).sort((a, b) => a - b);
  // Kerning: what a Latin letter pair adds to the sum of its two advances. Zero pairs are left out.
  const width = (s: string) => ctx.measureText(s).width;
  const pairs: [string, number][] = [];
  for (const a of KERNED) {
    for (const b of KERNED) {
      const kern = Math.round((width(a + b) - width(a) - width(b)) * 100) / 100;
      if (kern !== 0) pairs.push([a + b, kern]);
    }
  }
  const chromium = /Chrome\/([\d.]+)/.exec(navigator.userAgent)?.[1] ?? "unknown";
  const out = {
    font: FONTS.name,
    chromium,
    fallback: sorted[Math.floor(sorted.length / 2)],
    advances,
    pairs,
  };
  await commands.writeFile("src/metrics/inter-600-26.json", JSON.stringify(out) + "\n");
  expect(advances.length).toBeGreaterThan(500);
});
