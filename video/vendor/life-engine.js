/* GENERATED from packages/engine (scripts/build-iife.mjs). Do not edit. Run: pnpm --filter @lc/video sync-engine */
"use strict";
(() => {
  // src/constants.ts
  var W = 1080;
  var H = 1920;
  var NOW_Y = Math.round(H * 0.52);
  var PXY = 80;
  var VIEW_PAST = (H - NOW_Y) / PXY + 0.5;
  var ENTER_DUR = 1;
  var LEAVE_DUR = 0.9;
  var BEND_DUR = 0.4;
  var RISE_S = 1.5;
  var FLARE_S = 1.5;
  var TRAIL_FADE_S = 2.2;
  var DRIFT_FROM = 0.5;
  var DRIFT_S = 2.5;
  var CONST_START = 3.2;
  var SEG_S = 0.65;
  var TEXT_IN_S = 1.6;
  var HOLD_S = 5.5;
  var FADE_S = 1.2;
  var FONTS = {
    name: '600 26px "Inter", sans-serif',
    axis: '500 22px "Inter", sans-serif',
    serif: '500 88px "Cormorant Garamond", Georgia, serif',
    italic: 'italic 400 46px "Cormorant Garamond", Georgia, serif',
    ageWord: '500 30px "Inter", sans-serif',
    ageNow: '700 36px "Inter", sans-serif'
  };

  // src/math.ts
  var clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  var lerp = (a, b, u) => a + (b - a) * u;
  var smooth = (u) => {
    u = clamp(u, 0, 1);
    return u * u * (3 - 2 * u);
  };
  var easeIn = (u) => {
    u = clamp(u, 0, 1);
    return u * u * u;
  };
  var easeOut = (u) => {
    u = clamp(u, 0, 1);
    return 1 - Math.pow(1 - u, 3);
  };
  var easeInOut = (u) => {
    u = clamp(u, 0, 1);
    return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  };
  function mulberry32(a) {
    return function() {
      a |= 0;
      a = a + 1831565813 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // src/color.ts
  function hexRgb(h) {
    const n = parseInt(h.slice(1), 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  var rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${clamp(a, 0, 1)})`;
  var tint = (c, w) => [
    lerp(c[0], 255, w),
    lerp(c[1], 255, w),
    lerp(c[2], 255, w)
  ];

  // src/validate.ts
  var CastError = class extends Error {
    issues;
    constructor(issues) {
      const errors = issues.filter((i) => i.severity === "error");
      super(
        `Invalid cast: ${errors.length} error(s). ` + errors.map((i) => `${i.path}: ${i.message}`).join("; ")
      );
      this.name = "CastError";
      this.issues = issues;
    }
  };
  var HEX = /^#[0-9a-fA-F]{6}$/;
  var isNum = (v) => typeof v === "number" && Number.isFinite(v);
  function validateCast(cast) {
    const issues = [];
    const add = (severity, code, path, message) => issues.push({ severity, code, path, message });
    const num = (v, path) => {
      if (v !== void 0 && !isNum(v)) add("error", "bad-number", path, "must be a finite number");
    };
    const top = cast;
    for (const key of ["seed", "clockSeconds", "preBirthSeconds"]) num(top[key], key);
    if (top.endAge === void 0) add("error", "missing-field", "endAge", "endAge is required");
    else num(top.endAge, "endAge");
    if (isNum(cast.endAge) && !(cast.endAge > 0))
      add("error", "bad-range", "endAge", "endAge must be > 0");
    const clock = cast.clockSeconds || 116;
    const pre = cast.preBirthSeconds || 2;
    if (isNum(clock) && isNum(pre) && !(clock > pre))
      add("error", "bad-range", "clockSeconds", "clockSeconds must be greater than preBirthSeconds");
    const ending = cast.ending;
    const mode = ending && ending.mode || "star";
    if (!ending || typeof ending.title !== "string")
      add("error", "missing-field", "ending.title", "ending.title must be a string");
    if (!ending || !Array.isArray(ending.lines) || !ending.lines.every((s) => typeof s === "string"))
      add("error", "missing-field", "ending.lines", "ending.lines must be an array of strings");
    if (!Array.isArray(cast.people)) {
      add("error", "missing-field", "people", "people must be an array");
      return issues;
    }
    const people = cast.people;
    const seen = /* @__PURE__ */ new Set();
    for (const [i, p] of people.entries()) {
      const id = p.id;
      if (typeof id !== "string" || id === "")
        add("error", "duplicate-id", `people[${i}].id`, "id must be a non-empty string");
      else if (seen.has(id)) add("error", "duplicate-id", `people[${i}].id`, `duplicate id "${id}"`);
      else seen.add(id);
    }
    const ids = new Set(people.map((p) => p.id));
    const meCount = people.filter((p) => p.me === true).length;
    if (meCount !== 1)
      add("error", "me-count", "people", `exactly one person needs me: true (found ${meCount})`);
    for (const [i, p] of people.entries()) {
      const at = `people[${i}]`;
      const isFamily = p.family === true;
      const isJoin = p.joins !== void 0;
      const isCross = p.cross !== void 0;
      const presence = Number(isFamily) + Number(isJoin) + Number(isCross);
      if (presence !== 1)
        add("error", "presence", at, "needs exactly one of family: true, joins, cross");
      if (typeof p.color !== "string" || !HEX.test(p.color))
        add("error", "bad-color", `${at}.color`, "color must be #RRGGBB");
      num(p.x, `${at}.x`);
      num(p.joins, `${at}.joins`);
      num(p.leaves, `${at}.leaves`);
      num(p.dies, `${at}.dies`);
      if (p.cross !== void 0) {
        num(p.cross[0], `${at}.cross[0]`);
        num(p.cross[1], `${at}.cross[1]`);
      }
      for (const [j, m] of (p.moves || []).entries()) {
        num(m[0], `${at}.moves[${j}][0]`);
        num(m[1], `${at}.moves[${j}][1]`);
        num(m[2], `${at}.moves[${j}][2]`);
      }
      if (p.star !== void 0) {
        num(p.star[0], `${at}.star[0]`);
        num(p.star[1], `${at}.star[1]`);
      }
      if (p.endPos !== void 0) {
        num(p.endPos[0], `${at}.endPos[0]`);
        num(p.endPos[1], `${at}.endPos[1]`);
      }
      if ((isFamily || isJoin) && p.x === void 0)
        add("error", "missing-field", `${at}.x`, "family and joining people need x");
      if (isJoin && p.enter === void 0)
        add("error", "missing-field", `${at}.enter`, "joining people need enter");
      if (isCross && p.dir === void 0)
        add("error", "missing-field", `${at}.dir`, "crossing people need dir");
      if (p.leaves !== void 0 && p.exit === void 0)
        add("error", "missing-field", `${at}.exit`, "leaving people need exit");
      const selfStar = p.me === true && mode === "star";
      if (p.dies !== void 0 && p.star === void 0 && !selfStar)
        add("error", "missing-field", `${at}.star`, "people who become stars need star");
      if (p.enter !== void 0 && p.enter !== "left" && p.enter !== "right") {
        if (p.enter === p.id) add("error", "self-ref", `${at}.enter`, "enter cannot be the person");
        else if (!ids.has(p.enter))
          add("error", "unknown-ref", `${at}.enter`, `unknown person "${p.enter}"`);
      }
      if (p.leaves !== void 0 && p.dies !== void 0)
        add("error", "exit-conflict", at, "a person cannot both leave and become a star");
      else if (isCross && (p.leaves !== void 0 || p.dies !== void 0))
        add("error", "exit-conflict", at, "crossing people cannot leave or become stars");
      if (isCross && isNum(p.cross?.[0]) && isNum(p.cross?.[1]) && !(p.cross[0] < p.cross[1]))
        add("error", "bad-range", `${at}.cross`, "cross[0] must be < cross[1]");
      if (p.bend !== void 0 && p.bend !== -1 && p.bend !== 1)
        add("error", "bad-range", `${at}.bend`, "bend must be -1 or 1");
      if (p.endPos !== void 0 && mode === "star")
        add("warning", "unused-field", `${at}.endPos`, "endPos is only used by the today ending");
      if (p.climb !== void 0 && mode === "today")
        add("warning", "unused-field", `${at}.climb`, "climb is only used by the star ending");
      if (selfStar && p.dies !== void 0)
        add("warning", "unused-field", `${at}.dies`, "me becomes a star at endAge in star mode");
      let prev = -Infinity;
      for (const [j, m] of (p.moves || []).entries()) {
        if (m[0] < prev)
          add("warning", "unsorted-moves", `${at}.moves[${j}]`, "move ages should not decrease");
        if (m[2] !== void 0 && !(m[2] > 0))
          add("warning", "unsorted-moves", `${at}.moves[${j}]`, "a given dur should be > 0");
        prev = m[0];
      }
    }
    const order = ending && ending.order;
    if (order) {
      for (const [k, id] of order.entries()) {
        if (!ids.has(id)) add("error", "unknown-ref", `ending.order[${k}]`, `unknown person "${id}"`);
      }
    }
    return issues;
  }

  // src/core.ts
  function cloneCast(value) {
    if (Array.isArray(value)) return value.map((v) => cloneCast(v));
    if (value !== null && typeof value === "object") {
      const proto = Object.getPrototypeOf(value);
      if (proto !== Object.prototype && proto !== null) return value;
      const out = {};
      for (const [k, v] of Object.entries(value)) {
        Object.defineProperty(out, k, {
          value: cloneCast(v),
          enumerable: true,
          writable: true,
          configurable: true
        });
      }
      return out;
    }
    return value;
  }
  function deepFreeze(value) {
    if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
      Object.freeze(value);
      for (const v of Object.values(value)) deepFreeze(v);
    }
    return value;
  }
  function createCore(cast) {
    const issues = validateCast(cast);
    if (issues.some((i) => i.severity === "error")) throw new CastError(issues);
    const L = deepFreeze(cloneCast(cast));
    const END = L.endAge;
    const CLOCK = L.clockSeconds || 116;
    const PRE = L.preBirthSeconds || 2;
    const mode = L.ending && L.ending.mode || "star";
    const people = L.people.map((src, i) => {
      const s = src;
      const kind = s.cross ? "cross" : s.family ? "family" : "join";
      const phase = i * 1.7 + 0.4;
      const moves = (s.moves || []).map(([at, to, dur]) => ({ at, to, dur: dur || 1.4 }));
      let dies = s.dies;
      let selfStar = false;
      if (s.me && mode === "star") {
        dies = END;
        selfStar = true;
      }
      const sA = kind === "family" ? -Infinity : kind === "cross" ? s.cross[0] : s.joins;
      const eA = kind === "cross" ? s.cross[1] : s.leaves != null ? s.leaves + LEAVE_DUR : dies != null ? dies : s.climb ? Infinity : END;
      const alive = kind !== "cross" && s.leaves == null && dies == null;
      return {
        index: i,
        id: src.id,
        name: src.name,
        color: src.color,
        rgb: hexRgb(src.color),
        me: s.me === true,
        kind,
        phase,
        x: s.x,
        moves,
        joins: s.joins,
        enter: s.enter,
        cross: s.cross,
        dir: s.dir,
        leaves: s.leaves,
        exit: s.exit,
        dies,
        selfStar,
        bend: s.bend,
        star: s.star,
        deathX: void 0,
        endPos: s.endPos,
        climb: s.climb === true,
        sA,
        eA,
        alive
      };
    });
    const byId = /* @__PURE__ */ Object.create(null);
    for (const q of people) byId[q.id] = q;
    const me = people.find((q) => q.me);
    function xBase(q, a) {
      let x = q.x, prev = q.x;
      for (const m of q.moves) {
        x += (m.to - prev) * smooth((a - m.at) / m.dur);
        prev = m.to;
      }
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
      if (q.dies != null && !q.selfStar)
        x += (q.bend || -1) * 70 * easeIn((a - (q.dies - BEND_DUR)) / BEND_DUR);
      return x + wob * 5 * Math.sin(a * 2 * Math.PI / 3.1 + q.phase);
    }
    for (const q of people) if (q.dies != null && !q.selfStar) q.deathX = xAt(q, q.dies);
    const keys = [];
    for (const q of people) {
      if (q.joins != null && q.joins > 0) keys.push([q.joins + 0.3, 1, 0.45]);
      if (q.leaves != null) keys.push([q.leaves + 0.3, 1, 0.45]);
      if (q.dies != null && q.dies < END) keys.push([q.dies, 1.4, 0.5]);
      if (q.cross) keys.push([(q.cross[0] + q.cross[1]) / 2, 1, (q.cross[1] - q.cross[0]) / 2]);
    }
    function density(a) {
      let s = 0;
      for (const [k2, amp, wd] of keys) s += amp * Math.exp(-Math.pow((a - k2) / wd, 2));
      return 1 + Math.min(2.2, s) + 2.2 * Math.exp(-Math.pow(a / 1.2, 2)) + 4 * Math.exp(-Math.pow((a - END) / 0.6, 2));
    }
    const DA = 2e-3, N = Math.ceil(END / DA);
    const cum = new Float64Array(N + 1);
    for (let i = 1; i <= N; i++) cum[i] = cum[i - 1] + density((i - 0.5) * DA) * DA;
    const k = (CLOCK - PRE) / cum[N];
    const preRate = 1 / (k * density(0));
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
      while (hi - lo > 1) {
        const m = lo + hi >> 1;
        if (cum[m] < target) lo = m;
        else hi = m;
      }
      const u = (target - cum[lo]) / Math.max(1e-9, cum[hi] - cum[lo]);
      return Math.min(END, (lo + u) * DA);
    }
    const AGE_TABLE = [];
    for (let i = 0; i <= Math.round(CLOCK * 10); i++) AGE_TABLE.push(invert(i / 10));
    function ageAt(t) {
      if (t >= CLOCK) return END;
      const f = Math.max(0, t) * 10, i = Math.floor(f);
      return lerp(AGE_TABLE[i], AGE_TABLE[Math.min(AGE_TABLE.length - 1, i + 1)], f - i);
    }
    const tEnd = CLOCK;
    const order = [...L.ending && L.ending.order || []];
    const nSeg = Math.max(0, order.length - 1);
    const tConst = tEnd + CONST_START;
    const tText = tConst + nSeg * SEG_S + 0.4;
    const tFade = tText + TEXT_IN_S + HOLD_S;
    const duration = Math.round((tFade + FADE_S) * 10) / 10;
    function headAge(q, t) {
      const cur = ageAt(t);
      if (q.climb && t > tEnd) return cur + (t - tEnd) * 0.22;
      return cur;
    }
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
        if (q.cross)
          ev.push({ t: tAt((q.cross[0] + q.cross[1]) / 2), what: `${q.name} crosses (${q.id})` });
        if (q.leaves != null)
          ev.push({ t: tAt(q.leaves + 0.25), what: `${q.name} leaves (${q.id})` });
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
    for (const q of people) {
      for (const m of q.moves) Object.freeze(m);
      Object.freeze(q.moves);
      Object.freeze(q.rgb);
      Object.freeze(q);
    }
    Object.freeze(people);
    Object.freeze(byId);
    Object.freeze(order);
    Object.freeze(AGE_TABLE);
    return Object.freeze({
      cast: L,
      W,
      H,
      NOW_Y,
      PXY,
      VIEW_PAST,
      END,
      CLOCK,
      PRE,
      mode,
      people,
      byId,
      me,
      order,
      xAt,
      ageAt,
      tAt,
      headAge,
      drift,
      nodePos,
      AGE_TABLE,
      density,
      tEnd,
      tConst,
      tText,
      tFade,
      duration,
      nSeg,
      events,
      consts: Object.freeze({ RISE_S, FLARE_S, TRAIL_FADE_S, SEG_S, TEXT_IN_S, FADE_S })
    });
  }

  // src/scene.ts
  function personAlpha(core, q, t) {
    if (q.kind !== "cross") return 1;
    const tf = core.tAt(q.cross[1]) + 1.2;
    return 0.62 * (1 - smooth((t - tf) / 2.5));
  }
  function headPos(core, q, t, cur) {
    const { NOW_Y: NOW_Y2, PXY: PXY2, W: W2, tEnd } = core;
    const h = core.headAge(q, t);
    if (h < q.sA || h > q.eA) return null;
    if (q.dies != null && h >= q.dies) return null;
    const [dx, dy] = core.drift(q, t);
    const breathe = t > tEnd && q.alive && !q.me ? 3 * Math.sin(t * 1.3 + q.phase) : 0;
    const x = core.xAt(q, h) + dx, y = NOW_Y2 + (cur - h) * PXY2 + dy + breathe;
    if (x < -40 || x > W2 + 40) return null;
    return { x, y };
  }

  // src/labels.ts
  var LABEL_LINE_HEIGHT = 32;
  function labelsAt(core, t) {
    const { tEnd, people } = core;
    const cur = core.ageAt(t);
    const out = [];
    for (const q of people) {
      let hp;
      if (q.me && t >= tEnd) {
        const p = core.nodePos(q, t);
        hp = { x: p[0], y: p[1] - 22 * smooth((t - tEnd) / 0.9) };
      } else hp = headPos(core, q, t, cur);
      if (!hp) continue;
      let a = q.kind === "cross" ? personAlpha(core, q, t) / 0.62 * 0.85 : 1;
      a *= smooth((hp.x + 30) / 110) * smooth((W + 30 - hp.x) / 110);
      if (a <= 0.01) continue;
      const below = q.kind === "cross";
      out.push({
        key: q.id,
        text: q.name,
        rgb: q.rgb,
        cx: hp.x,
        cy: hp.y + (below ? 36 : -32),
        alpha: a,
        side: below ? "below" : "above",
        prio: q.me ? 0 : q.kind === "family" ? 1 : q.kind === "join" ? q.leaves != null ? 3 : 2 : 4
      });
    }
    for (const q of people) {
      if (q.dies == null || q.selfStar) continue;
      const tArr = core.tAt(q.dies) + RISE_S;
      if (t >= tArr - 0.05)
        out.push({
          key: "star:" + q.id,
          text: q.name,
          rgb: q.rgb,
          cx: q.star[0],
          cy: q.star[1] + 36,
          alpha: smooth((t - tArr + 0.05) / 0.4),
          side: "below",
          prio: -1,
          fixed: true
        });
    }
    return out;
  }
  function labelBounds(l, measure) {
    const w = measure(l.text) + 14;
    return [100 + w / 2, W - 14 - w / 2];
  }
  function clampLabelDx(l, dx, measure) {
    const [lo, hi] = labelBounds(l, measure);
    return clamp(l.cx + dx, lo, hi) - l.cx;
  }
  function layoutLabels(labels, measure) {
    const LH = LABEL_LINE_HEIGHT;
    const placed = [], off = /* @__PURE__ */ Object.create(null);
    const sorted = labels.slice().sort((a, b) => a.prio - b.prio || a.cx - b.cx);
    const box = (l, dx, dy) => {
      const w = measure(l.text) + 14;
      return {
        key: l.key,
        l: l.cx + dx - w / 2,
        r: l.cx + dx + w / 2,
        t: l.cy + dy - 16,
        b: l.cy + dy + 16,
        cx: l.cx + dx,
        w
      };
    };
    const clampDx = (l, dx) => clampLabelDx(l, dx, measure);
    for (const l of sorted) {
      let dx = l.fixed ? 0 : clampDx(l, 0), dy = 0, slides = 0;
      for (let it = 0; it < 14 && !l.fixed; it++) {
        const me = box(l, dx, dy);
        const hit = placed.find((p) => me.l < p.r + 4 && me.r > p.l - 4 && me.t < p.b && me.b > p.t);
        if (!hit) break;
        const ov = Math.min(me.r, hit.r) - Math.max(me.l, hit.l) + 4;
        if (ov < 0.55 * Math.min(me.w, hit.w) && slides < 2) {
          dx = clampDx(l, dx + (me.cx >= hit.cx ? 1 : -1) * (ov + 4));
          slides++;
        } else {
          dy += l.side === "below" ? LH : -LH;
          dx = clampDx(l, 0);
          slides = 0;
        }
      }
      placed.push(box(l, dx, dy));
      off[l.key] = [dx, dy];
    }
    return { offsets: off, boxes: placed };
  }
  function smoothLabelOffsets(core, t, measure) {
    const now = labelsAt(core, t);
    const acc = /* @__PURE__ */ new Map();
    for (let k = -3; k <= 3; k++) {
      const w = 4 - Math.abs(k);
      const off = layoutLabels(k === 0 ? now : labelsAt(core, t + k * 0.1), measure).offsets;
      for (const key in off) {
        let a = acc.get(key);
        if (!a) acc.set(key, a = [0, 0, 0]);
        a[0] += off[key][0] * w;
        a[1] += off[key][1] * w;
        a[2] += w;
      }
    }
    const offsets = /* @__PURE__ */ Object.create(null);
    for (const l of now) {
      const a = acc.get(l.key);
      let dx = a ? a[0] / a[2] : 0;
      if (!l.fixed) {
        const [lo, hi] = labelBounds(l, measure);
        if (l.cx + dx < lo || l.cx + dx > hi) dx = clampLabelDx(l, dx, measure);
      }
      offsets[l.key] = [dx, a ? a[1] / a[2] : 0];
    }
    return { labels: now, offsets };
  }

  // src/render.ts
  var FONT_SPECS = Object.freeze([
    FONTS.name,
    FONTS.axis,
    FONTS.serif,
    FONTS.italic,
    FONTS.ageWord,
    FONTS.ageNow
  ]);
  function loadFonts(fonts, specs = FONT_SPECS) {
    if (!fonts) return Promise.resolve();
    return Promise.all(specs.map((f) => fonts.load(f).catch(() => null))).then(() => fonts.status === "loaded" ? void 0 : fonts.ready).then(() => void 0);
  }
  var context2d = (s) => s.getContext("2d");
  function createRenderer(context, core, options) {
    const { NOW_Y: NOW_Y2, PXY: PXY2, VIEW_PAST: VIEW_PAST2, END, people, tEnd } = core;
    const L = core.cast;
    const ctx = context;
    const layer = options.createSurface(W, H);
    const lctx = context2d(layer);
    const bg = options.createSurface(W, H);
    (function paint(b) {
      const g = b.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#03061a");
      g.addColorStop(0.55, "#07123a");
      g.addColorStop(1, "#0b1838");
      b.fillStyle = g;
      b.fillRect(0, 0, W, H);
      const r = mulberry32((L.seed || 7) ^ 20973);
      const hues = [
        [120, 70, 210],
        [170, 80, 200],
        [80, 60, 190],
        [140, 90, 230],
        [190, 90, 210]
      ];
      for (let i = 0; i < 6; i++) {
        const x = r() * W, y = r() * H * 0.95, rad = 260 + r() * 420, c = hues[i % hues.length];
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
      ph: sr() * 6.283
    }));
    const widths = /* @__PURE__ */ new Map();
    const textW = (s) => {
      let w = widths.get(s);
      if (w === void 0) {
        ctx.font = FONTS.name;
        w = ctx.measureText(s).width;
        widths.set(s, w);
      }
      return w;
    };
    function drawSky(t) {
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
    function drawAxis(cur, alpha) {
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
      ctx.setLineDash([6, 10]);
      ctx.strokeStyle = "rgba(220,225,255,0.16)";
      ctx.beginPath();
      ctx.moveTo(AX + 14, NOW_Y2);
      ctx.lineTo(W - 20, NOW_Y2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = FONTS.axis;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      const lo = Math.max(0, Math.floor(cur - VIEW_PAST2)), hi = Math.ceil(cur + (NOW_Y2 - 170) / PXY2);
      for (let a = lo; a <= hi; a++) {
        const y = NOW_Y2 + (cur - a) * PXY2;
        if (y < 175 || y > H) continue;
        const fade = 1 - smooth((y - H * 0.75) / (H * 0.25));
        const major = a % 5 === 0;
        ctx.strokeStyle = `rgba(200,210,255,${(major ? 0.5 : 0.22) * fade})`;
        ctx.beginPath();
        ctx.moveTo(AX, y);
        ctx.lineTo(AX + (major ? 14 : 7), y);
        ctx.stroke();
        if (major && Math.abs(y - NOW_Y2) > 34) {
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
        ctx.fillText(String(Math.floor(cur)), AX - 10, NOW_Y2);
        ctx.beginPath();
        ctx.moveTo(AX + 2, NOW_Y2);
        ctx.lineTo(AX + 14, NOW_Y2 - 7);
        ctx.lineTo(AX + 14, NOW_Y2 + 7);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    function tracePath(c, pts) {
      c.beginPath();
      c.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    }
    function glowStroke(c, pts, style) {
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
    function points(q, t, cur, a0, a1, disp) {
      const pts = [];
      const span = a1 - a0, n = Math.max(2, Math.ceil(span / 0.025));
      for (let i = 0; i <= n; i++) {
        const a = a0 + span * i / n;
        let x = core.xAt(q, a), y = NOW_Y2 + (cur - a) * PXY2;
        if (disp) {
          const w = Math.pow(smooth((a - (END - 1.5)) / 1.5), 1.5);
          x += disp[0] * w;
          y += disp[1] * w;
        }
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
        const a0 = Math.max(q.sA, cur - VIEW_PAST2), a1 = Math.min(q.eA, h);
        if (!(a1 > a0)) continue;
        const alpha = personAlpha(core, q, t);
        if (alpha <= 2e-3) continue;
        const disp = core.drift(q, t);
        const hasDisp = disp[0] !== 0 || disp[1] !== 0;
        const keepsTail = endT > 0 && q.alive && !q.climb;
        const mainA = q.climb ? alpha : alpha * trailA;
        if (mainA > 2e-3) {
          const pts = points(q, t, cur, a0, a1, hasDisp ? disp : null);
          glowStroke(lctx, pts, (a, w) => rgba(tint(q.rgb, w), a * mainA));
        }
        if (keepsTail) {
          const ta0 = Math.max(a0, END - 1.5);
          const pts = points(q, t, cur, ta0, a1, disp);
          const p0 = pts[0], p1 = pts[pts.length - 1];
          const k = 1 - trailA;
          glowStroke(lctx, pts, (a, w) => {
            const g2 = lctx.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
            g2.addColorStop(0, rgba(tint(q.rgb, w), 0));
            g2.addColorStop(1, rgba(tint(q.rgb, w), a * k * alpha));
            return g2;
          });
        }
      }
      lctx.globalCompositeOperation = "destination-in";
      const g = lctx.createLinearGradient(0, H * 0.75, 0, H);
      g.addColorStop(0, "rgba(0,0,0,1)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      lctx.fillStyle = g;
      lctx.fillRect(0, 0, W, H);
      ctx.drawImage(layer, 0, 0);
    }
    function glowDot(x, y, r, rgb, a) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(rgb, a));
      g.addColorStop(1, rgba(rgb, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 6.283);
      ctx.fill();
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
      const p0 = [q.deathX, NOW_Y2], s = q.star;
      const c = [p0[0] + (s[0] - p0[0]) * 0.15, s[1] + (p0[1] - s[1]) * 0.35];
      const e = easeInOut(u), m = 1 - e;
      return [
        m * m * p0[0] + 2 * m * e * c[0] + e * e * s[0],
        m * m * p0[1] + 2 * m * e * c[1] + e * e * s[1]
      ];
    }
    function drawStars(t) {
      for (const q of people) {
        if (q.dies == null || q.selfStar) continue;
        const tD = core.tAt(q.dies), tArr = tD + RISE_S;
        if (t < tD) continue;
        const u = (t - tD) / RISE_S;
        if (u < 1) {
          for (let i = 16; i >= 1; i--) {
            const uk = u - i * 0.035;
            if (uk <= 0) continue;
            const p2 = sparkPos(q, uk), f = 1 - i / 17;
            ctx.fillStyle = rgba(tint(q.rgb, 0.4), 0.8 * f);
            ctx.beginPath();
            ctx.arc(p2[0], p2[1], 2.6 * f + 0.6, 0, 6.283);
            ctx.fill();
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
    function drawMe(t) {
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
      for (const [dx, dy, len] of [
        [1, 0, 110],
        [0, 1, 110],
        [0.7, 0.7, 40],
        [0.7, -0.7, 40]
      ]) {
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
    function drawHeads(t, cur) {
      for (const q of people) {
        if (q.me && t >= tEnd) continue;
        const hp = headPos(core, q, t, cur);
        if (!hp) continue;
        const a = q.kind === "cross" ? personAlpha(core, q, t) / 0.62 * 0.8 : 1;
        glowDot(hp.x, hp.y, 28, q.rgb, 0.4 * a);
        glowDot(hp.x, hp.y, 12, [255, 255, 255], 0.7 * a);
        ctx.fillStyle = `rgba(255,255,255,${a})`;
        ctx.beginPath();
        ctx.arc(hp.x, hp.y, q.kind === "cross" ? 4.5 : 6, 0, 6.283);
        ctx.fill();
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
    function drawConstellation(t) {
      if (t < core.tConst) return;
      ctx.save();
      const nodes = core.order.map((id) => core.nodePos(core.byId[id], t));
      for (let i = 0; i < nodes.length - 1; i++) {
        const p = easeInOut((t - core.tConst - i * core.consts.SEG_S) / core.consts.SEG_S);
        if (p <= 0) break;
        const [ax, ay] = nodes[i], [bx, by] = nodes[i + 1];
        const len = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / len, uy = (by - ay) / len;
        const sx = ax + ux * 16, sy = ay + uy * 16;
        const ex = lerp(sx, bx - ux * 16, p), ey = lerp(sy, by - uy * 16, p);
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
    function drawLabels(t) {
      const { labels, offsets } = smoothLabelOffsets(core, t, textW);
      ctx.save();
      ctx.font = FONTS.name;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(2,4,20,0.95)";
      ctx.shadowBlur = 10;
      for (const l of labels) {
        const [dx, dy] = offsets[l.key];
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
    function draw(t) {
      lastT = t;
      const cur = core.ageAt(t);
      drawSky(t);
      drawLines(t, cur);
      drawStars(t);
      drawConstellation(t);
      drawHeads(t, cur);
      drawAxis(cur, t > tEnd ? 1 - smooth((t - tEnd) / 2) : 1);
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
      }
    };
  }

  // src/compat.ts
  var documentSurface = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  var LifeCore = Object.freeze({ create: createCore, W, H });
  var LifeRender = Object.freeze({
    create: (canvas, core) => createRenderer(canvas.getContext("2d"), core, { createSurface: documentSurface }),
    loadFonts: () => typeof document === "undefined" ? Promise.resolve() : loadFonts(document.fonts)
  });
  function install(target) {
    Object.assign(target, { LifeCore, LifeRender });
  }

  // src/compat-entry.ts
  install(typeof window !== "undefined" ? window : globalThis);
})();
