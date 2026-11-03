/* The canvas renderer (v0 LifeRender). Touches no globals: the host injects the context, the
 * surface factory for the two offscreen layers, and the FontFaceSet. */
import { rgba, tint } from "./color.js";
import { FONTS, H, RISE_S, W } from "./constants.js";
import type { Core, ResolvedPerson } from "./core.js";
import { smoothLabelOffsets, type TextMeasure } from "./labels.js";
import { easeInOut, easeOut, lerp, mulberry32, smooth } from "./math.js";
import { headPos, personAlpha } from "./scene.js";
import type { RGB } from "./types.js";

export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Surface = HTMLCanvasElement | OffscreenCanvas;
export interface RendererOptions {
  /** Makes the W×H background and line layers. Main thread: a document canvas (what v0 did). Worker: OffscreenCanvas. */
  createSurface(width: number, height: number): Surface;
}
export interface Renderer {
  /** Draws the frame at t seconds. Same t → same pixels, whatever was drawn before. */
  draw(t: number): void;
  /** Clears the text-width cache and redraws the last t (v0 `redraw`). Call after fonts load. */
  redraw(): void;
}

/** Every canvas font string the renderer uses (6), for hosts to preload. */
export const FONT_SPECS: readonly string[] = Object.freeze([
  FONTS.name,
  FONTS.axis,
  FONTS.serif,
  FONTS.italic,
  FONTS.ageWord,
  FONTS.ageNow,
]);

/** Font loading per ADR-0008. Differs from v0 `loadFonts` in four ways: the FontFaceSet is injected
 * (document.fonts or self.fonts; resolves immediately if undefined); it loads `specs` (default: all 6
 * FONT_SPECS, v0 loaded 4); once every spec has settled and the set reports "loaded" it doesn't wait for
 * `fonts.ready`, which never settles in Chromium workers; and it resolves to void. None of these change pixels. */
export function loadFonts(
  fonts: FontFaceSet | undefined,
  specs: readonly string[] = FONT_SPECS,
): Promise<void> {
  if (!fonts) return Promise.resolve();
  return Promise.all(specs.map((f) => fonts.load(f).catch(() => null)))
    .then(() => (fonts.status === "loaded" ? undefined : fonts.ready))
    .then(() => undefined);
}

type Pt = [number, number];
// Both context types share the drawing API used here; TypeScript can't resolve calls on the union
// because both declare overloads (drawImage, createImageData, ...), so the renderer works on one view.
type C2D = CanvasRenderingContext2D;
const context2d = (s: Surface): C2D =>
  (s as unknown as { getContext(id: "2d"): C2D | null }).getContext("2d")!;

export function createRenderer(context: Ctx2D, core: Core, options: RendererOptions): Renderer {
  const { NOW_Y, PXY, VIEW_PAST, END, people, tEnd } = core;
  const L = core.cast;
  const ctx = context as C2D;
  const layer = options.createSurface(W, H);
  const lctx = context2d(layer);

  /* Background: navy gradient + purple nebula clouds, painted once. */
  const bg = options.createSurface(W, H);
  (function paint(b: C2D) {
    const g = b.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#03061a");
    g.addColorStop(0.55, "#07123a");
    g.addColorStop(1, "#0b1838");
    b.fillStyle = g;
    b.fillRect(0, 0, W, H);
    const r = mulberry32((L.seed || 7) ^ 0x51ed);
    const hues: RGB[] = [
      [120, 70, 210],
      [170, 80, 200],
      [80, 60, 190],
      [140, 90, 230],
      [190, 90, 210],
    ];
    for (let i = 0; i < 6; i++) {
      const x = r() * W,
        y = r() * H * 0.95,
        rad = 260 + r() * 420,
        c = hues[i % hues.length]!;
      const ng = b.createRadialGradient(x, y, 0, x, y, rad);
      ng.addColorStop(0, rgba(c, 0.13 + r() * 0.07));
      ng.addColorStop(0.5, rgba(c, 0.05));
      ng.addColorStop(1, rgba(c, 0));
      b.fillStyle = ng;
      b.fillRect(0, 0, W, H);
    }
  })(context2d(bg));

  const sr = mulberry32(L.seed || 7);
  const skyStars = Array.from({ length: 500 }, () => ({
    x: sr() * W,
    y: sr() * H,
    r: 0.4 + Math.pow(sr(), 3) * 1.7,
    a: 0.25 + sr() * 0.6,
    sp: 0.4 + sr() * 1.8,
    ph: sr() * 6.283,
  }));

  // Text-width cache: measured on the main context, cleared by redraw. A Map, so names such as
  // "constructor" or "__proto__" are ordinary keys (ADR-0009).
  const widths = new Map<string, number>();
  const textW: TextMeasure = (s) => {
    let w = widths.get(s);
    if (w === undefined) {
      ctx.font = FONTS.name;
      w = ctx.measureText(s).width;
      widths.set(s, w);
    }
    return w;
  };

  function drawSky(t: number) {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.drawImage(bg, 0, 0);
    ctx.fillStyle = "#fff";
    for (const s of skyStars) {
      ctx.globalAlpha = s.a * (0.75 + 0.25 * Math.sin(t * s.sp + s.ph));
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, 6.283);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawAxis(cur: number, alpha: number) {
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    const AX = 78;
    ctx.strokeStyle = "rgba(200,210,255,0.22)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(AX, 170);
    ctx.lineTo(AX, H);
    ctx.stroke();
    // now line
    ctx.setLineDash([6, 10]);
    ctx.strokeStyle = "rgba(220,225,255,0.16)";
    ctx.beginPath();
    ctx.moveTo(AX + 14, NOW_Y);
    ctx.lineTo(W - 20, NOW_Y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = FONTS.axis;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    const lo = Math.max(0, Math.floor(cur - VIEW_PAST)),
      hi = Math.ceil(cur + (NOW_Y - 170) / PXY);
    for (let a = lo; a <= hi; a++) {
      const y = NOW_Y + (cur - a) * PXY;
      if (y < 175 || y > H) continue;
      const fade = 1 - smooth((y - H * 0.75) / (H * 0.25));
      const major = a % 5 === 0;
      ctx.strokeStyle = `rgba(200,210,255,${(major ? 0.5 : 0.22) * fade})`;
      ctx.beginPath();
      ctx.moveTo(AX, y);
      ctx.lineTo(AX + (major ? 14 : 7), y);
      ctx.stroke();
      if (major && Math.abs(y - NOW_Y) > 34) {
        ctx.fillStyle = `rgba(200,210,255,${0.6 * fade})`;
        ctx.fillText(String(a), AX - 12, y);
      }
    }
    ctx.fillStyle = "rgba(200,210,255,0.6)";
    ctx.textAlign = "left";
    ctx.font = FONTS.ageWord;
    ctx.fillText("age", 36, 120);
    if (cur >= 0) {
      ctx.shadowColor = "rgba(2,4,20,0.95)";
      ctx.shadowBlur = 12;
      ctx.fillStyle = "#FFD84A";
      ctx.textAlign = "right";
      ctx.font = FONTS.ageNow;
      ctx.fillText(String(Math.floor(cur)), AX - 10, NOW_Y);
      ctx.beginPath();
      ctx.moveTo(AX + 2, NOW_Y);
      ctx.lineTo(AX + 14, NOW_Y - 7);
      ctx.lineTo(AX + 14, NOW_Y + 7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function tracePath(c: C2D, pts: Pt[]) {
    c.beginPath();
    c.moveTo(pts[0]![0], pts[0]![1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i]![0], pts[i]![1]);
  }
  // Three passes: wide faint glow, medium glow, bright 3 px core. style(alpha, coreTint) gives the stroke style.
  function glowStroke(c: C2D, pts: Pt[], style: (a: number, w: number) => string | CanvasGradient) {
    if (pts.length < 2) return;
    c.lineJoin = "round";
    c.lineCap = "round";
    tracePath(c, pts);
    c.strokeStyle = style(0.07, 0);
    c.lineWidth = 26;
    c.stroke();
    c.strokeStyle = style(0.2, 0.1);
    c.lineWidth = 10;
    c.stroke();
    c.strokeStyle = style(0.95, 0.35);
    c.lineWidth = 3;
    c.stroke();
  }

  function points(
    q: ResolvedPerson,
    t: number,
    cur: number,
    a0: number,
    a1: number,
    disp: readonly [number, number] | null,
  ): Pt[] {
    const pts: Pt[] = [];
    const span = a1 - a0,
      n = Math.max(2, Math.ceil(span / 0.025));
    for (let i = 0; i <= n; i++) {
      const a = a0 + (span * i) / n;
      let x = core.xAt(q, a),
        y = NOW_Y + (cur - a) * PXY;
      if (disp) {
        const w = Math.pow(smooth((a - (END - 1.5)) / 1.5), 1.5);
        x += disp[0] * w;
        y += disp[1] * w;
      }
      pts.push([x, y]);
    }
    return pts;
  }

  function drawLines(t: number, cur: number) {
    lctx.globalCompositeOperation = "source-over";
    lctx.clearRect(0, 0, W, H);
    lctx.globalCompositeOperation = "lighter";
    const endT = t - tEnd;
    const trailA = endT > 0 ? 1 - smooth(endT / core.consts.TRAIL_FADE_S) : 1;
    for (const q of people) {
      const h = core.headAge(q, t);
      const a0 = Math.max(q.sA, cur - VIEW_PAST),
        a1 = Math.min(q.eA, h);
      if (!(a1 > a0)) continue;
      const alpha = personAlpha(core, q, t);
      if (alpha <= 0.002) continue;
      const disp = core.drift(q, t);
      const hasDisp = disp[0] !== 0 || disp[1] !== 0;
      const keepsTail = endT > 0 && q.alive && !q.climb;
      const mainA = q.climb ? alpha : alpha * trailA;
      if (mainA > 0.002) {
        const pts = points(q, t, cur, a0, a1, hasDisp ? disp : null);
        glowStroke(lctx, pts, (a, w) => rgba(tint(q.rgb, w), a * mainA));
      }
      if (keepsTail) {
        const ta0 = Math.max(a0, END - 1.5);
        const pts = points(q, t, cur, ta0, a1, disp);
        const p0 = pts[0]!,
          p1 = pts[pts.length - 1]!;
        const k = 1 - trailA;
        glowStroke(lctx, pts, (a, w) => {
          const g = lctx.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
          g.addColorStop(0, rgba(tint(q.rgb, w), 0));
          g.addColorStop(1, rgba(tint(q.rgb, w), a * k * alpha));
          return g;
        });
      }
    }
    // Fade the lines out across the bottom quarter of the screen.
    lctx.globalCompositeOperation = "destination-in";
    const g = lctx.createLinearGradient(0, H * 0.75, 0, H);
    g.addColorStop(0, "rgba(0,0,0,1)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    lctx.fillStyle = g;
    lctx.fillRect(0, 0, W, H);
    ctx.drawImage(layer, 0, 0);
  }

  function glowDot(x: number, y: number, r: number, rgb: RGB, a: number) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(rgb, a));
    g.addColorStop(1, rgba(rgb, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 6.283);
    ctx.fill();
  }

  function fourStar(x: number, y: number, R: number, rgb: RGB, a: number) {
    glowDot(x, y, R * 3.2, rgb, 0.35 * a);
    ctx.fillStyle = rgba(tint(rgb, 0.75), a);
    ctx.beginPath();
    ctx.moveTo(x, y - R);
    ctx.quadraticCurveTo(x, y, x + R, y);
    ctx.quadraticCurveTo(x, y, x, y + R);
    ctx.quadraticCurveTo(x, y, x - R, y);
    ctx.quadraticCurveTo(x, y, x, y - R);
    ctx.fill();
    glowDot(x, y, R * 0.45, [255, 255, 255], a);
  }

  function sparkPos(q: ResolvedPerson, u: number): Pt {
    const p0: Pt = [q.deathX!, NOW_Y],
      s = q.star!;
    const c = [p0[0] + (s[0] - p0[0]) * 0.15, s[1] + (p0[1] - s[1]) * 0.35] as const;
    const e = easeInOut(u),
      m = 1 - e;
    return [
      m * m * p0[0] + 2 * m * e * c[0] + e * e * s[0],
      m * m * p0[1] + 2 * m * e * c[1] + e * e * s[1],
    ];
  }

  // Sparks, ring flashes and the memorial stars.
  function drawStars(t: number) {
    for (const q of people) {
      if (q.dies == null || q.selfStar) continue;
      const tD = core.tAt(q.dies),
        tArr = tD + RISE_S;
      if (t < tD) continue;
      const u = (t - tD) / RISE_S;
      if (u < 1) {
        for (let i = 16; i >= 1; i--) {
          const uk = u - i * 0.035;
          if (uk <= 0) continue;
          const p = sparkPos(q, uk),
            f = 1 - i / 17;
          ctx.fillStyle = rgba(tint(q.rgb, 0.4), 0.8 * f);
          ctx.beginPath();
          ctx.arc(p[0], p[1], 2.6 * f + 0.6, 0, 6.283);
          ctx.fill();
        }
        const p = sparkPos(q, u);
        glowDot(p[0], p[1], 26, q.rgb, 0.55);
        glowDot(p[0], p[1], 7, [255, 255, 255], 1);
      }
      const [sx, sy] = q.star!;
      const e = (t - tArr) / 0.9;
      if (e >= 0 && e < 1) {
        ctx.strokeStyle = rgba(tint(q.rgb, 0.5), 1 - e);
        ctx.lineWidth = 2.5 * (1 - e) + 0.5;
        ctx.beginPath();
        ctx.arc(sx, sy, 8 + 90 * easeOut(e), 0, 6.283);
        ctx.stroke();
        glowDot(sx, sy, 70, q.rgb, 0.6 * (1 - e));
      }
      if (t >= tArr - 0.05) {
        const s = smooth((t - tArr + 0.05) / 0.4);
        fourStar(sx, sy, 15 * s * (1 + 0.07 * Math.sin(t * 2.3 + q.phase)), q.rgb, s);
      }
    }
  }

  function drawMe(t: number) {
    const q = core.me;
    if (!q || t < tEnd) return;
    const [x, y] = core.nodePos(q, t);
    const f = t - tEnd;
    const b = f < 0.7 ? easeOut(f / 0.7) : 1 - 0.55 * smooth((f - 0.7) / 1.3);
    const g = ctx.createRadialGradient(x, y, 0, x, y, 160 + 280 * b);
    g.addColorStop(0, `rgba(255,226,150,${0.15 + 0.5 * b})`);
    g.addColorStop(0.35, `rgba(255,196,110,${0.1 + 0.18 * b})`);
    g.addColorStop(1, "rgba(255,180,90,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 160 + 280 * b, 0, 6.283);
    ctx.fill();
    const s = smooth(f / 0.9);
    if (core.mode === "star") {
      fourStar(x, y, 36 * s + 8, q.rgb, 1);
      return;
    }
    // "today": the brightest light, a warm orb with long thin glints.
    for (const [dx, dy, len] of [
      [1, 0, 110],
      [0, 1, 110],
      [0.7, 0.7, 40],
      [0.7, -0.7, 40],
    ] as const) {
      const L2 = len * s;
      const lg = ctx.createLinearGradient(x - dx * L2, y - dy * L2, x + dx * L2, y + dy * L2);
      lg.addColorStop(0, "rgba(255,236,190,0)");
      lg.addColorStop(0.5, "rgba(255,246,220,0.85)");
      lg.addColorStop(1, "rgba(255,236,190,0)");
      ctx.strokeStyle = lg;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - dx * L2, y - dy * L2);
      ctx.lineTo(x + dx * L2, y + dy * L2);
      ctx.stroke();
    }
    glowDot(x, y, 46, q.rgb, 0.8);
    glowDot(x, y, 14 + 4 * s, [255, 255, 255], 1);
  }

  function drawHeads(t: number, cur: number) {
    for (const q of people) {
      if (q.me && t >= tEnd) continue; // drawn by drawMe
      const hp = headPos(core, q, t, cur);
      if (!hp) continue;
      const a = q.kind === "cross" ? (personAlpha(core, q, t) / 0.62) * 0.8 : 1;
      glowDot(hp.x, hp.y, 28, q.rgb, 0.4 * a);
      glowDot(hp.x, hp.y, 12, [255, 255, 255], 0.7 * a);
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, q.kind === "cross" ? 4.5 : 6, 0, 6.283);
      ctx.fill();
      // Little flash where someone is born from another line.
      if (q.joins != null && q.enter !== "left" && q.enter !== "right") {
        const e = (t - core.tAt(q.joins)) / 0.9;
        if (e >= 0 && e < 1) {
          ctx.strokeStyle = rgba(tint(q.rgb, 0.5), 0.8 * (1 - e));
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(hp.x, hp.y, 8 + 50 * easeOut(e), 0, 6.283);
          ctx.stroke();
        }
      }
    }
  }

  function drawConstellation(t: number) {
    if (t < core.tConst) return;
    // Q6 fix (ADR-0009): the round caps stay inside this function.
    ctx.save();
    const nodes = core.order.map((id) => core.nodePos(core.byId[id]!, t));
    for (let i = 0; i < nodes.length - 1; i++) {
      const p = easeInOut((t - core.tConst - i * core.consts.SEG_S) / core.consts.SEG_S);
      if (p <= 0) break;
      const [ax, ay] = nodes[i]!,
        [bx, by] = nodes[i + 1]!;
      const len = Math.hypot(bx - ax, by - ay) || 1,
        ux = (bx - ax) / len,
        uy = (by - ay) / len;
      const sx = ax + ux * 16,
        sy = ay + uy * 16;
      const ex = lerp(sx, bx - ux * 16, p),
        ey = lerp(sy, by - uy * 16, p);
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(255,236,200,0.12)";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,240,215,0.6)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawLabels(t: number) {
    const { labels, offsets } = smoothLabelOffsets(core, t, textW);
    ctx.save();
    ctx.font = FONTS.name;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(2,4,20,0.95)";
    ctx.shadowBlur = 10;
    for (const l of labels) {
      const [dx, dy] = offsets[l.key]!;
      ctx.fillStyle = rgba(tint(l.rgb, 0.35), l.alpha);
      ctx.fillText(l.text, l.cx + dx, l.cy + dy);
    }
    ctx.restore();
  }

  function drawText(t: number) {
    if (t < core.tText) return;
    const u = smooth((t - core.tText) / core.consts.TEXT_IN_S);
    const y0 = H * 0.75 + 12 * (1 - u);
    ctx.save();
    ctx.globalAlpha = u;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.shadowColor = "rgba(2,4,20,0.9)";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#F6EEDC";
    ctx.font = FONTS.serif;
    ctx.fillText(L.ending.title, W / 2, y0);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(246,238,220,0.55)";
    ctx.lineWidth = 1;
    const rw = 120 * u + 60;
    ctx.beginPath();
    ctx.moveTo(W / 2 - rw, y0 + 48);
    ctx.lineTo(W / 2 + rw, y0 + 48);
    ctx.stroke();
    ctx.shadowBlur = 14;
    ctx.fillStyle = "rgba(240,230,210,0.92)";
    ctx.font = FONTS.italic;
    L.ending.lines.forEach((s, i) => ctx.fillText(s, W / 2, y0 + 120 + i * 60));
    ctx.restore();
  }

  let lastT = 0;
  function draw(t: number) {
    lastT = t;
    const cur = core.ageAt(t);
    drawSky(t);
    drawLines(t, cur);
    drawStars(t);
    drawConstellation(t);
    drawHeads(t, cur);
    drawAxis(cur, t > tEnd ? 1 - smooth((t - tEnd) / 2) : 1); // on top, so a head entering from the left never hides my age
    drawMe(t);
    drawLabels(t);
    drawText(t);
    const f = smooth((t - core.tFade) / core.consts.FADE_S);
    if (f > 0) {
      ctx.fillStyle = `rgba(0,0,0,${f})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  return {
    draw,
    redraw: () => {
      widths.clear();
      draw(lastT);
    },
  };
}
