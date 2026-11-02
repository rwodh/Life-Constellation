/* Shared browser-test setup: self-hosted fonts, canvases, frame sampling and comparison. */
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/400-italic.css";
import { mulberry32 } from "../../src/math.js";
import type { Core } from "../../src/index.js";
import { FONT_SPECS, type Surface } from "../../src/render.js";

/** Await every renderer font, then the whole set. Call before creating any renderer. */
export async function fontsReady(): Promise<void> {
  for (const spec of FONT_SPECS) await document.fonts.load(spec);
  await document.fonts.ready;
}

export function canvas(w = 1080, h = 1920): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/** What v0 did for its layers: a document canvas. */
export const docSurface = (w: number, h: number): Surface => canvas(w, h);

export const pixels = (c: HTMLCanvasElement) =>
  c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;

/** The sampled times of Handoff 1.1. */
export function sampleTimes(core: Core): number[] {
  const { tEnd, tConst, tText, tFade, duration } = core;
  const times = [
    ...core.events().map((e) => e.t),
    0,
    0.5,
    1,
    2,
    10,
    30,
    60,
    90,
    tEnd - 1,
    tEnd - 0.05,
    tEnd,
    tEnd + 0.05,
    tEnd + 1,
    tEnd + 2.5,
    tConst + 1,
    tText + 1,
    tFade + 0.6,
    duration,
  ];
  const r = mulberry32(1);
  for (let i = 0; i < 40; i++) times.push(r() * duration);
  return times;
}

export interface FrameDiff {
  readonly differing: number;
  readonly first?: { x: number; y: number; a: number[]; b: number[] };
  readonly maxDelta: number;
}
export function diff(a: Uint8ClampedArray, b: Uint8ClampedArray, width = 1080): FrameDiff {
  let differing = 0,
    maxDelta = 0;
  let first: FrameDiff["first"];
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      differing++;
      maxDelta = Math.max(maxDelta, Math.abs(a[i]! - b[i]!));
      if (!first) {
        const p = (i - (i % 4)) / 4;
        const o = p * 4;
        first = {
          x: p % width,
          y: Math.floor(p / width),
          a: Array.from(a.subarray(o, o + 4)),
          b: Array.from(b.subarray(o, o + 4)),
        };
      }
    }
  }
  return { differing, first, maxDelta };
}

export async function sha256(data: Uint8ClampedArray): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", data as Uint8ClampedArray<ArrayBuffer>);
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}
