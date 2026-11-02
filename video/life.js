/* Life Constellation engine.
 * LifeCore   — pure maths (clock, paths, ending timeline, event list). Runs in the browser and in Node.
 * LifeRender — draws one frame on a canvas for a given time. No timers, no rAF, no unseeded random.
 */
(function (G) {
  "use strict";

  const W = 1080, H = 1920;
  const NOW_Y = Math.round(H * 0.52);
  const PXY = 80; // pixels per year
  const VIEW_PAST = (H - NOW_Y) / PXY + 0.5; // years of trail visible below the now line
  const ENTER_DUR = 1.0, LEAVE_DUR = 0.9, BEND_DUR = 0.4; // years
  const RISE_S = 1.5; // seconds for a spark to reach its star
  // Ending timeline, seconds after the clock stops.
  const FLARE_S = 1.5, TRAIL_FADE_S = 2.2, DRIFT_FROM = 0.5, DRIFT_S = 2.5;
  const CONST_START = 3.2, SEG_S = 0.65, TEXT_IN_S = 1.6, HOLD_S = 5.5, FADE_S = 1.2;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const smooth = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const easeIn = (u) => { u = clamp(u, 0, 1); return u * u * u; };
  const easeOut = (u) => { u = clamp(u, 0, 1); return 1 - Math.pow(1 - u, 3); };
  const easeInOut = (u) => { u = clamp(u, 0, 1); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------------------------------------------------------------- core */

  function create(L) {
    const END = L.endAge;
    const CLOCK = L.clockSeconds || 116;
    const PRE = L.preBirthSeconds || 2;
    const mode = (L.ending && L.ending.mode) || "star";

    const people = L.people.map((src, i) => {
      const q = Object.assign({}, src);
      q.index = i;
      q.kind = q.cross ? "cross" : q.family ? "family" : "join";
      q.phase = i * 1.7 + 0.4;
      q.moves = (q.moves || []).map(([at, to, dur]) => ({ at, to, dur: dur || 1.4 }));
      if (q.me && mode === "star") { q.dies = END; q.selfStar = true; }
      q.sA = q.kind === "family" ? -Infinity : q.kind === "cross" ? q.cross[0] : q.joins;
      q.eA = q.kind === "cross" ? q.cross[1]
        : q.leaves != null ? q.leaves + LEAVE_DUR
        : q.dies != null ? q.dies
        : q.climb ? Infinity : END;
      q.alive = q.kind !== "cross" && q.leaves == null && q.dies == null;
      return q;
    });
    const byId = Object.fromEntries(people.map((q) => [q.id, q]));
    const me = people.find((q) => q.me);

    function xBase(q, a) {
      let x = q.x, prev = q.x;
      for (const m of q.moves) { x += (m.to - prev) * smooth((a - m.at) / m.dur); prev = m.to; }
      return x;
    }

    function xAt(q, a) {
      if (q.kind === "cross") {
        const xs = q.dir === "rtl" ? W + 70 : -70, xe = q.dir === "rtl" ? -70 : W + 70;
        return lerp(xs, xe, (a - q.cross[0]) / (q.cross[1] - q.cross[0]));
      }
      let x = xBase(q, a);
      let wob = 1;
      if (q.joins != null) {
        const sx = q.enter === "left" ? -90 : q.enter === "right" ? W + 90 : xAt(byId[q.enter], q.joins);
        const u = easeOut((a - q.joins) / ENTER_DUR);
        x = sx + (x - sx) * u;
        wob = u;
      }
      if (q.leaves != null && a > q.leaves) {
        const edge = q.exit === "right" ? W + 90 : -90;
        x += (edge - x) * easeIn((a - q.leaves) / LEAVE_DUR);
      }
      if (q.dies != null && !q.selfStar) x += (q.bend || -1) * 70 * easeIn((a - (q.dies - BEND_DUR)) / BEND_DUR);
      return x + wob * 5 * Math.sin((a * 2 * Math.PI) / 3.1 + q.phase);
    }

    /* The clock: seconds-per-year density, slow at birth, at events and at the end. */
    const keys = [];
    for (const q of people) {
      if (q.joins != null && q.joins > 0) keys.push([q.joins + 0.3, 1, 0.45]);
      if (q.leaves != null) keys.push([q.leaves + 0.3, 1, 0.45]);
      if (q.dies != null && q.dies < END) keys.push([q.dies, 1.4, 0.5]);
      if (q.cross) keys.push([(q.cross[0] + q.cross[1]) / 2, 1, (q.cross[1] - q.cross[0]) / 2]);
    }
    function density(a) {
      let s = 0;
      for (const [k, amp, wd] of keys) s += amp * Math.exp(-Math.pow((a - k) / wd, 2));
      return 1 + Math.min(2.2, s) + 2.2 * Math.exp(-Math.pow(a / 1.2, 2)) + 4 * Math.exp(-Math.pow((a - END) / 0.6, 2));
    }
    const DA = 0.002, N = Math.ceil(END / DA);
    const cum = new Float64Array(N + 1);
    for (let i = 1; i <= N; i++) cum[i] = cum[i - 1] + density((i - 0.5) * DA) * DA;
    const k = (CLOCK - PRE) / cum[N];
    const preRate = 1 / (k * density(0)); // years per second before birth

    function tAt(a) {
      if (a <= 0) return PRE + a / preRate;
      if (a >= END) return CLOCK;
      const f = a / DA, i = Math.floor(f);
      return PRE + k * lerp(cum[i], cum[Math.min(N, i + 1)], f - i);
    }
    function invert(t) {
      if (t <= PRE) return (t - PRE) * preRate;
      const target = (t - PRE) / k;
      let lo = 0, hi = N;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] < target) lo = m; else hi = m; }
      const u = (target - cum[lo]) / Math.max(1e-9, cum[hi] - cum[lo]);
      return Math.min(END, (lo + u) * DA);
    }
    // The age table: one entry every 0.1 s of video.
    const AGE_TABLE = [];
    for (let i = 0; i <= Math.round(CLOCK * 10); i++) AGE_TABLE.push(invert(i / 10));
    function ageAt(t) {
      if (t >= CLOCK) return END;
      const f = Math.max(0, t) * 10, i = Math.floor(f);
      return lerp(AGE_TABLE[i], AGE_TABLE[Math.min(AGE_TABLE.length - 1, i + 1)], f - i);
    }

    const tEnd = CLOCK;
    const order = (L.ending && L.ending.order) || [];
    const nSeg = Math.max(0, order.length - 1);
    const tConst = tEnd + CONST_START;
    const tText = tConst + nSeg * SEG_S + 0.4;
    const tFade = tText + TEXT_IN_S + HOLD_S;
    const duration = Math.round((tFade + FADE_S) * 10) / 10;

    /* Per-person head age: everyone sits at my age, except climbers after the end. */
    function headAge(q, t) {
      const cur = ageAt(t);
      if (q.climb && t > tEnd) return cur + (t - tEnd) * 0.22;
      return cur;
    }
    // Ending drift of a living head towards its constellation spot.
    function drift(q, t) {
      if (mode !== "today" || !q.alive || !q.endPos || t <= tEnd) return [0, 0];
      const u = easeInOut((t - tEnd - DRIFT_FROM) / DRIFT_S);
      return [(q.endPos[0] - xAt(q, END)) * u, (q.endPos[1] - NOW_Y) * u];
    }
    function nodePos(q, t) {
      if (q.dies != null && !q.selfStar) return q.star;
      const [dx, dy] = drift(q, t);
      const breathe = t > tEnd && !q.me ? 3 * Math.sin(t * 1.3 + q.phase) : 0;
      return [xAt(q, END) + dx, NOW_Y + dy + breathe];
    }

    function events() {
      const ev = [{ t: tAt(0) + 0.4, what: "Me is born" }];
      for (const q of people) {
        if (q.joins != null && !q.me) ev.push({ t: tAt(q.joins + 0.6), what: `${q.name} arrives` });
        if (q.cross) ev.push({ t: tAt((q.cross[0] + q.cross[1]) / 2), what: `${q.name} crosses (${q.id})` });
        if (q.leaves != null) ev.push({ t: tAt(q.leaves + 0.25), what: `${q.name} leaves (${q.id})` });
        if (q.dies != null && !q.selfStar) {
          ev.push({ t: tAt(q.dies) + 0.7, what: `${q.name} rises` });
          ev.push({ t: tAt(q.dies) + RISE_S + 0.6, what: `${q.name} is a star` });
        }
      }
      ev.push({ t: tEnd - 1, what: "today, before the end" });
      ev.push({ t: tEnd + 0.9, what: "flare" });
      ev.push({ t: tEnd + DRIFT_FROM + DRIFT_S, what: "heads in place" });
      ev.push({ t: tConst + nSeg * SEG_S, what: "constellation drawn" });
      ev.push({ t: tText + TEXT_IN_S + 0.5, what: "title" });
      ev.push({ t: duration - 0.6, what: "fade to black" });
      return ev.map((e) => ({ t: Math.round(e.t * 10) / 10, what: e.what })).sort((a, b) => a.t - b.t);
    }

    return {
      L, W, H, NOW_Y, PXY, VIEW_PAST, END, CLOCK, PRE, mode, people, byId, me, order,
      xAt, ageAt, tAt, headAge, drift, nodePos, AGE_TABLE, density,
      tEnd, tConst, tText, tFade, duration, nSeg, events,
      consts: { RISE_S, FLARE_S, TRAIL_FADE_S, SEG_S, TEXT_IN_S, FADE_S },
    };
  }

  G.LifeCore = { create, W, H };

  /* ---------------------------------------------------------------- render */

  if (typeof document === "undefined") return;

  const FONT_NAME = '600 26px "Inter", sans-serif';
  const FONT_AXIS = '500 22px "Inter", sans-serif';
  const FONT_SERIF = '500 88px "Cormorant Garamond", Georgia, serif';
  const FONT_ITALIC = 'italic 400 46px "Cormorant Garamond", Georgia, serif';

  function hexRgb(h) {
    const n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${clamp(a, 0, 1)})`;
  const tint = (c, w) => [lerp(c[0], 255, w), lerp(c[1], 255, w), lerp(c[2], 255, w)];

  function loadFonts() {
    if (!document.fonts) return Promise.resolve();
    return Promise.all([FONT_NAME, FONT_AXIS, FONT_SERIF, FONT_ITALIC].map((f) => document.fonts.load(f).catch(() => null)))
      .then(() => document.fonts.ready);
  }

  function createRenderer(canvas, core) {
    const { L, NOW_Y, PXY, VIEW_PAST, END, people, tEnd } = core;
    const ctx = canvas.getContext("2d");
    const layer = document.createElement("canvas");
    layer.width = W; layer.height = H;
    const lctx = layer.getContext("2d");
    for (const q of people) q.rgb = hexRgb(q.color);

    /* Background: navy gradient + purple nebula clouds, painted once. */
    const bg = document.createElement("canvas");
    bg.width = W; bg.height = H;
    (function paint(b) {
      const g = b.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#03061a"); g.addColorStop(0.55, "#07123a"); g.addColorStop(1, "#0b1838");
      b.fillStyle = g; b.fillRect(0, 0, W, H);
      const r = mulberry32((L.seed || 7) ^ 0x51ed);
      const hues = [[120, 70, 210], [170, 80, 200], [80, 60, 190], [140, 90, 230], [190, 90, 210]];
      for (let i = 0; i < 6; i++) {
        const x = r() * W, y = r() * H * 0.95, rad = 260 + r() * 420, c = hues[i % hues.length];
        const ng = b.createRadialGradient(x, y, 0, x, y, rad);
        ng.addColorStop(0, rgba(c, 0.13 + r() * 0.07));
        ng.addColorStop(0.5, rgba(c, 0.05));
        ng.addColorStop(1, rgba(c, 0));
        b.fillStyle = ng; b.fillRect(0, 0, W, H);
      }
    })(bg.getContext("2d"));

    const sr = mulberry32(L.seed || 7);
    const skyStars = Array.from({ length: 500 }, () => ({
      x: sr() * W, y: sr() * H, r: 0.4 + Math.pow(sr(), 3) * 1.7,
      a: 0.25 + sr() * 0.6, sp: 0.4 + sr() * 1.8, ph: sr() * 6.283,
    }));

    let widths = {};
    function textW(s) { if (!(s in widths)) { ctx.font = FONT_NAME; widths[s] = ctx.measureText(s).width; } return widths[s]; }

    function drawSky(t) {
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      ctx.drawImage(bg, 0, 0);
      ctx.fillStyle = "#fff";
      for (const s of skyStars) {
        ctx.globalAlpha = s.a * (0.75 + 0.25 * Math.sin(t * s.sp + s.ph));
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawAxis(cur, alpha) {
      if (alpha <= 0) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      const AX = 78;
      ctx.strokeStyle = "rgba(200,210,255,0.22)"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(AX, 170); ctx.lineTo(AX, H); ctx.stroke();
      // now line
      ctx.setLineDash([6, 10]);
      ctx.strokeStyle = "rgba(220,225,255,0.16)";
      ctx.beginPath(); ctx.moveTo(AX + 14, NOW_Y); ctx.lineTo(W - 20, NOW_Y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = FONT_AXIS; ctx.textAlign = "right"; ctx.textBaseline = "middle";
      const lo = Math.max(0, Math.floor(cur - VIEW_PAST)), hi = Math.ceil(cur + (NOW_Y - 170) / PXY);
      for (let a = lo; a <= hi; a++) {
        const y = NOW_Y + (cur - a) * PXY;
        if (y < 175 || y > H) continue;
        const fade = 1 - smooth((y - H * 0.75) / (H * 0.25));
        const major = a % 5 === 0;
        ctx.strokeStyle = `rgba(200,210,255,${(major ? 0.5 : 0.22) * fade})`;
        ctx.beginPath(); ctx.moveTo(AX, y); ctx.lineTo(AX + (major ? 14 : 7), y); ctx.stroke();
        if (major && Math.abs(y - NOW_Y) > 34) {
          ctx.fillStyle = `rgba(200,210,255,${0.6 * fade})`;
          ctx.fillText(String(a), AX - 12, y);
        }
      }
      ctx.fillStyle = "rgba(200,210,255,0.6)"; ctx.textAlign = "left";
      ctx.font = '500 30px "Inter", sans-serif';
      ctx.fillText("age", 36, 120);
      if (cur >= 0) {
        ctx.shadowColor = "rgba(2,4,20,0.95)"; ctx.shadowBlur = 12;
        ctx.fillStyle = "#FFD84A"; ctx.textAlign = "right";
        ctx.font = '700 36px "Inter", sans-serif';
        ctx.fillText(String(Math.floor(cur)), AX - 10, NOW_Y);
        ctx.beginPath(); ctx.moveTo(AX + 2, NOW_Y); ctx.lineTo(AX + 14, NOW_Y - 7); ctx.lineTo(AX + 14, NOW_Y + 7); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }

    function tracePath(c, pts) {
      c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    }
    // Three passes: wide faint glow, medium glow, bright 3 px core. style(alpha, coreTint) gives the stroke style.
    function glowStroke(c, pts, style) {
      if (pts.length < 2) return;
      c.lineJoin = "round"; c.lineCap = "round";
      tracePath(c, pts);
      c.strokeStyle = style(0.07, 0); c.lineWidth = 26; c.stroke();
      c.strokeStyle = style(0.2, 0.1); c.lineWidth = 10; c.stroke();
      c.strokeStyle = style(0.95, 0.35); c.lineWidth = 3; c.stroke();
    }

    function personAlpha(q, t) {
      if (q.kind !== "cross") return 1;
      const tf = core.tAt(q.cross[1]) + 1.2;
      return 0.62 * (1 - smooth((t - tf) / 2.5));
    }

    function points(q, t, cur, a0, a1, disp) {
      const pts = [];
      const span = a1 - a0, n = Math.max(2, Math.ceil(span / 0.025));
      for (let i = 0; i <= n; i++) {
        const a = a0 + (span * i) / n;
        let x = core.xAt(q, a), y = NOW_Y + (cur - a) * PXY;
        if (disp) { const w = Math.pow(smooth((a - (END - 1.5)) / 1.5), 1.5); x += disp[0] * w; y += disp[1] * w; }
        pts.push([x, y]);
      }
      return pts;
    }

    function drawLines(t, cur) {
      lctx.globalCompositeOperation = "source-over";
      lctx.clearRect(0, 0, W, H);
      lctx.globalCompositeOperation = "lighter";
      const endT = t - tEnd;
      const trailA = endT > 0 ? 1 - smooth(endT / core.consts.TRAIL_FADE_S) : 1;
      for (const q of people) {
        const h = core.headAge(q, t);
        const a0 = Math.max(q.sA, cur - VIEW_PAST), a1 = Math.min(q.eA, h);
        if (!(a1 > a0)) continue;
        let alpha = personAlpha(q, t);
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
          const p0 = pts[0], p1 = pts[pts.length - 1];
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
      g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)");
      lctx.fillStyle = g;
      lctx.fillRect(0, 0, W, H);
      ctx.drawImage(layer, 0, 0);
    }

    function glowDot(x, y, r, rgb, a) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(rgb, a)); g.addColorStop(1, rgba(rgb, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
    }

    function fourStar(x, y, R, rgb, a) {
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

    function sparkPos(q, u) {
      const p0 = [q.deathX, NOW_Y], s = q.star;
      const c = [p0[0] + (s[0] - p0[0]) * 0.15, s[1] + (p0[1] - s[1]) * 0.35];
      const e = easeInOut(u), m = 1 - e;
      return [m * m * p0[0] + 2 * m * e * c[0] + e * e * s[0], m * m * p0[1] + 2 * m * e * c[1] + e * e * s[1]];
    }

    // Sparks, ring flashes and the memorial stars. Returns the label obstacles of the stars.
    function drawStars(t) {
      const out = [];
      for (const q of people) {
        if (q.dies == null || q.selfStar) continue;
        if (q.deathX == null) q.deathX = core.xAt(q, q.dies);
        const tD = core.tAt(q.dies), tArr = tD + RISE_S;
        if (t < tD) continue;
        const u = (t - tD) / RISE_S;
        if (u < 1) {
          for (let i = 16; i >= 1; i--) {
            const uk = u - i * 0.035;
            if (uk <= 0) continue;
            const p = sparkPos(q, uk), f = 1 - i / 17;
            ctx.fillStyle = rgba(tint(q.rgb, 0.4), 0.8 * f);
            ctx.beginPath(); ctx.arc(p[0], p[1], 2.6 * f + 0.6, 0, 6.283); ctx.fill();
          }
          const p = sparkPos(q, u);
          glowDot(p[0], p[1], 26, q.rgb, 0.55);
          glowDot(p[0], p[1], 7, [255, 255, 255], 1);
        }
        const [sx, sy] = q.star;
        const e = (t - tArr) / 0.9;
        if (e >= 0 && e < 1) {
          ctx.strokeStyle = rgba(tint(q.rgb, 0.5), 1 - e);
          ctx.lineWidth = 2.5 * (1 - e) + 0.5;
          ctx.beginPath(); ctx.arc(sx, sy, 8 + 90 * easeOut(e), 0, 6.283); ctx.stroke();
          glowDot(sx, sy, 70, q.rgb, 0.6 * (1 - e));
        }
        if (t >= tArr - 0.05) {
          const s = smooth((t - tArr + 0.05) / 0.4);
          fourStar(sx, sy, 15 * s * (1 + 0.07 * Math.sin(t * 2.3 + q.phase)), q.rgb, s);
          out.push({ key: "star:" + q.id, text: q.name, rgb: q.rgb, cx: sx, cy: sy + 36, alpha: s, side: "below", prio: -1, fixed: true });
        }
      }
      return out;
    }

    function drawMe(t, cur) {
      const q = core.me;
      if (!q || t < tEnd) return;
      const [x, y] = core.nodePos(q, t);
      const f = t - tEnd;
      const b = f < 0.7 ? easeOut(f / 0.7) : 1 - 0.55 * smooth((f - 0.7) / 1.3);
      const g = ctx.createRadialGradient(x, y, 0, x, y, 160 + 280 * b);
      g.addColorStop(0, `rgba(255,226,150,${0.15 + 0.5 * b})`);
      g.addColorStop(0.35, `rgba(255,196,110,${0.1 + 0.18 * b})`);
      g.addColorStop(1, "rgba(255,180,90,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 160 + 280 * b, 0, 6.283); ctx.fill();
      const s = smooth(f / 0.9);
      if (core.mode === "star") { fourStar(x, y, 36 * s + 8, q.rgb, 1); return; }
      // "today": the brightest light, a warm orb with long thin glints.
      for (const [dx, dy, len] of [[1, 0, 110], [0, 1, 110], [0.7, 0.7, 40], [0.7, -0.7, 40]]) {
        const L2 = len * s;
        const lg = ctx.createLinearGradient(x - dx * L2, y - dy * L2, x + dx * L2, y + dy * L2);
        lg.addColorStop(0, "rgba(255,236,190,0)"); lg.addColorStop(0.5, "rgba(255,246,220,0.85)"); lg.addColorStop(1, "rgba(255,236,190,0)");
        ctx.strokeStyle = lg; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x - dx * L2, y - dy * L2); ctx.lineTo(x + dx * L2, y + dy * L2); ctx.stroke();
      }
      glowDot(x, y, 46, q.rgb, 0.8);
      glowDot(x, y, 14 + 4 * s, [255, 255, 255], 1);
    }

    function headInfo(q, t, cur) {
      const h = core.headAge(q, t);
      if (h < q.sA || h > q.eA) return null;
      if (q.dies != null && h >= q.dies) return null;
      const [dx, dy] = core.drift(q, t);
      const breathe = t > tEnd && q.alive && !q.me ? 3 * Math.sin(t * 1.3 + q.phase) : 0;
      const x = core.xAt(q, h) + dx, y = NOW_Y + (cur - h) * PXY + dy + breathe;
      if (x < -40 || x > W + 40) return null;
      return { x, y };
    }

    function drawHeads(t, cur) {
      for (const q of people) {
        if (q.me && t >= tEnd) continue; // drawn by drawMe
        const hp = headInfo(q, t, cur);
        if (!hp) continue;
        const a = q.kind === "cross" ? personAlpha(q, t) / 0.62 * 0.8 : 1;
        glowDot(hp.x, hp.y, 28, q.rgb, 0.4 * a);
        glowDot(hp.x, hp.y, 12, [255, 255, 255], 0.7 * a);
        ctx.fillStyle = `rgba(255,255,255,${a})`;
        ctx.beginPath(); ctx.arc(hp.x, hp.y, q.kind === "cross" ? 4.5 : 6, 0, 6.283); ctx.fill();
        // Little flash where someone is born from another line.
        if (q.joins != null && q.enter !== "left" && q.enter !== "right") {
          const e = (t - core.tAt(q.joins)) / 0.9;
          if (e >= 0 && e < 1) {
            ctx.strokeStyle = rgba(tint(q.rgb, 0.5), 0.8 * (1 - e)); ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(hp.x, hp.y, 8 + 50 * easeOut(e), 0, 6.283); ctx.stroke();
          }
        }
      }
    }

    function drawConstellation(t) {
      if (t < core.tConst) return;
      const nodes = core.order.map((id) => core.nodePos(core.byId[id], t));
      for (let i = 0; i < nodes.length - 1; i++) {
        const p = easeInOut((t - core.tConst - i * core.consts.SEG_S) / core.consts.SEG_S);
        if (p <= 0) break;
        const [ax, ay] = nodes[i], [bx, by] = nodes[i + 1];
        const len = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / len, uy = (by - ay) / len;
        const sx = ax + ux * 16, sy = ay + uy * 16;
        const ex = lerp(sx, bx - ux * 16, p), ey = lerp(sy, by - uy * 16, p);
        ctx.lineCap = "round";
        ctx.strokeStyle = "rgba(255,236,200,0.12)"; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.strokeStyle = "rgba(255,240,215,0.6)"; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
      }
    }

    /* Labels: names above heads (below for crossers), never on top of each other. */
    function labelsAt(t) {
      const cur = core.ageAt(t);
      const out = [];
      for (const q of people) {
        let hp;
        if (q.me && t >= tEnd) { const p = core.nodePos(q, t); hp = { x: p[0], y: p[1] - 22 * smooth((t - tEnd) / 0.9) }; }
        else hp = headInfo(q, t, cur);
        if (!hp) continue;
        let a = q.kind === "cross" ? personAlpha(q, t) / 0.62 * 0.85 : 1;
        a *= smooth((hp.x + 30) / 110) * smooth((W + 30 - hp.x) / 110);
        if (a <= 0.01) continue;
        const below = q.kind === "cross";
        out.push({ key: q.id, text: q.name, rgb: q.rgb, cx: hp.x, cy: hp.y + (below ? 36 : -32), alpha: a,
          side: below ? "below" : "above", prio: q.me ? 0 : q.kind === "family" ? 1 : q.kind === "join" ? (q.leaves != null ? 3 : 2) : 4 });
      }
      for (const q of people) {
        if (q.dies == null || q.selfStar) continue;
        const tArr = core.tAt(q.dies) + RISE_S;
        if (t >= tArr - 0.05) out.push({ key: "star:" + q.id, text: q.name, rgb: q.rgb, cx: q.star[0], cy: q.star[1] + 36,
          alpha: smooth((t - tArr + 0.05) / 0.4), side: "below", prio: -1, fixed: true });
      }
      return out;
    }
    const LH = 32;
    function layout(labels) {
      const placed = [], off = {};
      const sorted = labels.slice().sort((a, b) => a.prio - b.prio || a.cx - b.cx);
      const box = (l, dx, dy) => { const w = textW(l.text) + 14; return { l: l.cx + dx - w / 2, r: l.cx + dx + w / 2, t: l.cy + dy - 16, b: l.cy + dy + 16, cx: l.cx + dx, w }; };
      const clampDx = (l, dx) => { const w = textW(l.text) + 14; return clamp(l.cx + dx, 100 + w / 2, W - 14 - w / 2) - l.cx; };
      for (const l of sorted) {
        let dx = l.fixed ? 0 : clampDx(l, 0), dy = 0, slides = 0;
        for (let it = 0; it < 14 && !l.fixed; it++) {
          const me = box(l, dx, dy);
          const hit = placed.find((p) => me.l < p.r + 4 && me.r > p.l - 4 && me.t < p.b && me.b > p.t);
          if (!hit) break;
          const ov = Math.min(me.r, hit.r) - Math.max(me.l, hit.l) + 4;
          if (ov < 0.55 * Math.min(me.w, hit.w) && slides < 2) {
            dx = clampDx(l, dx + (me.cx >= hit.cx ? 1 : -1) * (ov + 4)); slides++;
          } else {
            dy += l.side === "below" ? LH : -LH; dx = clampDx(l, 0); slides = 0;
          }
        }
        placed.push(box(l, dx, dy));
        off[l.key] = [dx, dy];
      }
      return off;
    }
    function drawLabels(t) {
      const now = labelsAt(t);
      // Average the layout over nearby moments so a name glides instead of jumping.
      const acc = {};
      for (let k = -3; k <= 3; k++) {
        const w = 4 - Math.abs(k);
        const off = layout(k === 0 ? now : labelsAt(t + k * 0.1));
        for (const key in off) {
          const a = acc[key] || (acc[key] = [0, 0, 0]);
          a[0] += off[key][0] * w; a[1] += off[key][1] * w; a[2] += w;
        }
      }
      ctx.save();
      ctx.font = FONT_NAME; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(2,4,20,0.95)"; ctx.shadowBlur = 10;
      for (const l of now) {
        const a = acc[l.key];
        const dx = a ? a[0] / a[2] : 0, dy = a ? a[1] / a[2] : 0;
        ctx.fillStyle = rgba(tint(l.rgb, 0.35), l.alpha);
        ctx.fillText(l.text, l.cx + dx, l.cy + dy);
      }
      ctx.restore();
    }

    function drawText(t) {
      if (t < core.tText) return;
      const u = smooth((t - core.tText) / core.consts.TEXT_IN_S);
      const y0 = H * 0.75 + 12 * (1 - u);
      ctx.save();
      ctx.globalAlpha = u;
      ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      ctx.shadowColor = "rgba(2,4,20,0.9)"; ctx.shadowBlur = 18;
      ctx.fillStyle = "#F6EEDC"; ctx.font = FONT_SERIF;
      ctx.fillText(L.ending.title, W / 2, y0);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(246,238,220,0.55)"; ctx.lineWidth = 1;
      const rw = 120 * u + 60;
      ctx.beginPath(); ctx.moveTo(W / 2 - rw, y0 + 48); ctx.lineTo(W / 2 + rw, y0 + 48); ctx.stroke();
      ctx.shadowBlur = 14; ctx.fillStyle = "rgba(240,230,210,0.92)"; ctx.font = FONT_ITALIC;
      L.ending.lines.forEach((s, i) => ctx.fillText(s, W / 2, y0 + 120 + i * 60));
      ctx.restore();
    }

    let lastT = 0;
    function draw(t) {
      lastT = t;
      const cur = core.ageAt(t);
      drawSky(t);
      drawLines(t, cur);
      drawStars(t);
      drawConstellation(t);
      drawHeads(t, cur);
      drawAxis(cur, t > tEnd ? 1 - smooth((t - tEnd) / 2) : 1); // on top, so a head entering from the left never hides my age
      drawMe(t, cur);
      drawLabels(t);
      drawText(t);
      const f = smooth((t - core.tFade) / core.consts.FADE_S);
      if (f > 0) { ctx.fillStyle = `rgba(0,0,0,${f})`; ctx.fillRect(0, 0, W, H); }
    }

    return { draw, redraw: () => { widths = {}; draw(lastT); } };
  }

  G.LifeRender = { create: createRenderer, loadFonts };
})(typeof window !== "undefined" ? window : globalThis);
