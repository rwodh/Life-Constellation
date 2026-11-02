/* Module worker: render the owner's cast on an OffscreenCanvas with fonts loaded through FontFace. */
import cormorant400i from "@fontsource/cormorant-garamond/files/cormorant-garamond-latin-400-italic.woff2?url";
import cormorant500 from "@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-normal.woff2?url";
import inter500 from "@fontsource/inter/files/inter-latin-500-normal.woff2?url";
import inter600 from "@fontsource/inter/files/inter-latin-600-normal.woff2?url";
import inter700 from "@fontsource/inter/files/inter-latin-700-normal.woff2?url";
import ownerSrc from "../../../../video/cast.js?raw";
import { createCore, H, W } from "../../src/index.js";
import { createRenderer, loadFonts } from "../../src/render.js";
import { loadCastScript } from "../helpers/load-script.js";

// Type-checked under the DOM lib (see README): only `fonts` and `postMessage` are needed from the worker scope.
const scope = self as unknown as {
  fonts: FontFaceSet;
  postMessage(m: unknown, t?: Transferable[]): void;
};

export interface WorkerResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly frames?: { t: number; pixels: ArrayBuffer; changedFromSky: number }[];
}

async function run(): Promise<WorkerResult> {
  const faces = [
    new FontFace("Inter", `url(${inter500})`, { weight: "500" }),
    new FontFace("Inter", `url(${inter600})`, { weight: "600" }),
    new FontFace("Inter", `url(${inter700})`, { weight: "700" }),
    new FontFace("Cormorant Garamond", `url(${cormorant500})`, { weight: "500" }),
    new FontFace("Cormorant Garamond", `url(${cormorant400i})`, { weight: "400", style: "italic" }),
  ];
  for (const f of faces) scope.fonts.add(await f.load());
  await loadFonts(scope.fonts);

  const core = createCore(loadCastScript(ownerSrc));
  const surface = new OffscreenCanvas(W, H);
  const ctx = surface.getContext("2d")!;
  const r = createRenderer(ctx, core, { createSurface: (w, h) => new OffscreenCanvas(w, h) });

  r.draw(0);
  const sky = ctx.getImageData(0, 0, W, H).data;
  const frames: NonNullable<WorkerResult["frames"]> = [];
  for (const t of [2.4, 126.3]) {
    r.draw(t);
    const px = ctx.getImageData(0, 0, W, H).data;
    let changed = 0;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i] !== sky[i] || px[i + 1] !== sky[i + 1] || px[i + 2] !== sky[i + 2]) changed++;
    }
    frames.push({ t, pixels: px.buffer, changedFromSky: changed });
  }
  return { ok: true, frames };
}

run().then(
  (res) =>
    scope.postMessage(
      res,
      res.frames?.map((f) => f.pixels),
    ),
  (e: unknown) => scope.postMessage({ ok: false, error: String(e) }),
);
