/* The pure core: clock, paths, ending timeline and event list (v0 LifeCore.create). */
import { hexRgb } from "./color.js";
import {
  BEND_DUR,
  CONST_START,
  DRIFT_FROM,
  DRIFT_S,
  ENTER_DUR,
  FADE_S,
  FLARE_S,
  H,
  HOLD_S,
  LEAVE_DUR,
  NOW_Y,
  PXY,
  RISE_S,
  SEG_S,
  TEXT_IN_S,
  TRAIL_FADE_S,
  VIEW_PAST,
  W,
} from "./constants.js";
import { easeIn, easeInOut, easeOut, lerp, smooth } from "./math.js";
import type {
  CastInput,
  EndingMode,
  Hex,
  LoosePerson,
  PersonId,
  RGB,
  Side,
  Vec2,
} from "./types.js";
import { CastError, validateCast } from "./validate.js";

export type PersonKind = "family" | "join" | "cross";
export interface ResolvedMove {
  readonly at: number;
  readonly to: number;
  readonly dur: number;
}
export interface ResolvedPerson {
  readonly index: number;
  readonly id: PersonId;
  readonly name: string;
  readonly color: Hex;
  readonly rgb: RGB; // hexRgb(color); v0 set this in the renderer
  readonly me: boolean;
  readonly kind: PersonKind;
  readonly phase: number; // index * 1.7 + 0.4
  readonly x: number | undefined;
  readonly moves: readonly ResolvedMove[];
  readonly joins: number | undefined;
  readonly enter: Side | PersonId | undefined;
  readonly cross: readonly [number, number] | undefined;
  readonly dir: "ltr" | "rtl" | undefined;
  readonly leaves: number | undefined;
  readonly exit: Side | undefined;
  readonly dies: number | undefined; // = END for `me` in star mode
  readonly selfStar: boolean;
  readonly bend: -1 | 1 | undefined; // `|| -1` applied at use, as v0
  readonly star: Vec2 | undefined;
  readonly deathX: number | undefined; // xAt(q, dies) for star people (not selfStar); v0 computed it lazily in drawStars
  readonly endPos: Vec2 | undefined;
  readonly climb: boolean;
  readonly sA: number;
  readonly eA: number;
  readonly alive: boolean;
}
export interface TimelineEvent {
  readonly t: number;
  readonly what: string;
}
export interface Core {
  readonly cast: CastInput; // v0 `L`
  readonly W: number;
  readonly H: number;
  readonly NOW_Y: number;
  readonly PXY: number;
  readonly VIEW_PAST: number;
  readonly END: number;
  readonly CLOCK: number;
  readonly PRE: number;
  readonly mode: EndingMode;
  readonly people: readonly ResolvedPerson[];
  readonly byId: Readonly<Record<PersonId, ResolvedPerson>>;
  readonly me: ResolvedPerson | undefined;
  readonly order: readonly PersonId[];
  readonly AGE_TABLE: readonly number[];
  readonly tEnd: number;
  readonly tConst: number;
  readonly tText: number;
  readonly tFade: number;
  readonly duration: number;
  readonly nSeg: number;
  readonly consts: Readonly<{
    RISE_S: number;
    FLARE_S: number;
    TRAIL_FADE_S: number;
    SEG_S: number;
    TEXT_IN_S: number;
    FADE_S: number;
  }>;
  xAt(q: ResolvedPerson, age: number): number;
  ageAt(t: number): number;
  tAt(age: number): number;
  density(age: number): number;
  headAge(q: ResolvedPerson, t: number): number;
  drift(q: ResolvedPerson, t: number): Vec2;
  nodePos(q: ResolvedPerson, t: number): Vec2;
  events(): TimelineEvent[];
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/** Recursive copy of the plain data in a cast: arrays and plain objects are copied; any other value
 * (numbers, strings, booleans, undefined, or a stray function or class instance) is kept as-is.
 * Not structuredClone: the core compiles without the DOM lib (ADR-0009). Keys are defined, not
 * assigned, so a key named "__proto__" stays an ordinary property. */
function cloneCast<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v: unknown) => cloneCast(v)) as T;
  if (value !== null && typeof value === "object") {
    const proto: unknown = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) return value;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      Object.defineProperty(out, k, {
        value: cloneCast(v),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    return out as T;
  }
  return value;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

/** Seconds from the clock stopping to the end of the film, for a constellation of nSeg segments (same terms as createCore). */
export function endingSeconds(nSeg: number): number {
  return CONST_START + nSeg * SEG_S + 0.4 + TEXT_IN_S + HOLD_S + FADE_S;
}

/** Throws CastError if validateCast(cast) returns any issue with severity "error". Never mutates `cast`.
 * Returns a frozen object that owns a deep-frozen copy of the cast (`core.cast`), so later changes
 * to the caller's object can't reach it (ADR-0009). */
export function createCore(cast: CastInput): Core {
  const issues = validateCast(cast);
  if (issues.some((i) => i.severity === "error")) throw new CastError(issues);

  const L = deepFreeze(cloneCast(cast));
  const END = L.endAge;
  const CLOCK = L.clockSeconds || 116;
  const PRE = L.preBirthSeconds || 2;
  const mode: EndingMode = (L.ending && L.ending.mode) || "star";

  const people: Mutable<ResolvedPerson>[] = L.people.map((src, i) => {
    const s = src as LoosePerson;
    const kind: PersonKind = s.cross ? "cross" : s.family ? "family" : "join";
    const phase = i * 1.7 + 0.4;
    const moves = (s.moves || []).map(([at, to, dur]) => ({ at, to, dur: dur || 1.4 }));
    let dies = s.dies;
    let selfStar = false;
    if (s.me && mode === "star") {
      dies = END;
      selfStar = true;
    }
    const sA = kind === "family" ? -Infinity : kind === "cross" ? s.cross![0] : s.joins!;
    const eA =
      kind === "cross"
        ? s.cross![1]
        : s.leaves != null
          ? s.leaves + LEAVE_DUR
          : dies != null
            ? dies
            : s.climb
              ? Infinity
              : END;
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
      deathX: undefined,
      endPos: s.endPos,
      climb: s.climb === true,
      sA,
      eA,
      alive,
    };
  });
  // Null prototype: ids such as "constructor" or "__proto__" are ordinary keys (ADR-0009).
  const byId: Record<PersonId, ResolvedPerson> = Object.create(null);
  for (const q of people) byId[q.id] = q;
  const me = people.find((q) => q.me);

  function xBase(q: ResolvedPerson, a: number): number {
    let x = q.x!,
      prev = q.x!;
    for (const m of q.moves) {
      x += (m.to - prev) * smooth((a - m.at) / m.dur);
      prev = m.to;
    }
    return x;
  }

  function xAt(q: ResolvedPerson, a: number): number {
    if (q.kind === "cross") {
      const xs = q.dir === "rtl" ? W + 70 : -70,
        xe = q.dir === "rtl" ? -70 : W + 70;
      return lerp(xs, xe, (a - q.cross![0]) / (q.cross![1] - q.cross![0]));
    }
    let x = xBase(q, a);
    let wob = 1;
    if (q.joins != null) {
      const sx =
        q.enter === "left" ? -90 : q.enter === "right" ? W + 90 : xAt(byId[q.enter!]!, q.joins);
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
    return x + wob * 5 * Math.sin((a * 2 * Math.PI) / 3.1 + q.phase);
  }

  for (const q of people) if (q.dies != null && !q.selfStar) q.deathX = xAt(q, q.dies);

  /* The clock: seconds-per-year density, slow at birth, at events and at the end. */
  const keys: [number, number, number][] = [];
  for (const q of people) {
    if (q.joins != null && q.joins > 0) keys.push([q.joins + 0.3, 1, 0.45]);
    if (q.leaves != null) keys.push([q.leaves + 0.3, 1, 0.45]);
    if (q.dies != null && q.dies < END) keys.push([q.dies, 1.4, 0.5]);
    if (q.cross) keys.push([(q.cross[0] + q.cross[1]) / 2, 1, (q.cross[1] - q.cross[0]) / 2]);
  }
  function density(a: number): number {
    let s = 0;
    for (const [k, amp, wd] of keys) s += amp * Math.exp(-Math.pow((a - k) / wd, 2));
    return (
      1 +
      Math.min(2.2, s) +
      2.2 * Math.exp(-Math.pow(a / 1.2, 2)) +
      4 * Math.exp(-Math.pow((a - END) / 0.6, 2))
    );
  }
  const DA = 0.002,
    N = Math.ceil(END / DA);
  const cum = new Float64Array(N + 1);
  for (let i = 1; i <= N; i++) cum[i] = cum[i - 1]! + density((i - 0.5) * DA) * DA;
  const k = (CLOCK - PRE) / cum[N]!;
  const preRate = 1 / (k * density(0)); // years per second before birth

  function tAt(a: number): number {
    if (a <= 0) return PRE + a / preRate;
    if (a >= END) return CLOCK;
    const f = a / DA,
      i = Math.floor(f);
    return PRE + k * lerp(cum[i]!, cum[Math.min(N, i + 1)]!, f - i);
  }
  function invert(t: number): number {
    if (t <= PRE) return (t - PRE) * preRate;
    const target = (t - PRE) / k;
    let lo = 0,
      hi = N;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (cum[m]! < target) lo = m;
      else hi = m;
    }
    const u = (target - cum[lo]!) / Math.max(1e-9, cum[hi]! - cum[lo]!);
    return Math.min(END, (lo + u) * DA);
  }
  // The age table: one entry every 0.1 s of video.
  const AGE_TABLE: number[] = [];
  for (let i = 0; i <= Math.round(CLOCK * 10); i++) AGE_TABLE.push(invert(i / 10));
  function ageAt(t: number): number {
    if (t >= CLOCK) return END;
    const f = Math.max(0, t) * 10,
      i = Math.floor(f);
    return lerp(AGE_TABLE[i]!, AGE_TABLE[Math.min(AGE_TABLE.length - 1, i + 1)]!, f - i);
  }

  const tEnd = CLOCK;
  const order = [...((L.ending && L.ending.order) || [])];
  const nSeg = Math.max(0, order.length - 1);
  const tConst = tEnd + CONST_START;
  const tText = tConst + nSeg * SEG_S + 0.4;
  const tFade = tText + TEXT_IN_S + HOLD_S;
  const duration = Math.round((tFade + FADE_S) * 10) / 10;

  /* Per-person head age: everyone sits at my age, except climbers after the end. */
  function headAge(q: ResolvedPerson, t: number): number {
    const cur = ageAt(t);
    if (q.climb && t > tEnd) return cur + (t - tEnd) * 0.22;
    return cur;
  }
  // Ending drift of a living head towards its constellation spot.
  function drift(q: ResolvedPerson, t: number): Vec2 {
    if (mode !== "today" || !q.alive || !q.endPos || t <= tEnd) return [0, 0];
    const u = easeInOut((t - tEnd - DRIFT_FROM) / DRIFT_S);
    return [(q.endPos[0] - xAt(q, END)) * u, (q.endPos[1] - NOW_Y) * u];
  }
  function nodePos(q: ResolvedPerson, t: number): Vec2 {
    if (q.dies != null && !q.selfStar) return q.star!;
    const [dx, dy] = drift(q, t);
    const breathe = t > tEnd && !q.me ? 3 * Math.sin(t * 1.3 + q.phase) : 0;
    return [xAt(q, END) + dx, NOW_Y + dy + breathe];
  }

  function events(): TimelineEvent[] {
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
    return ev
      .map((e) => ({ t: Math.round(e.t * 10) / 10, what: e.what }))
      .sort((a, b) => a.t - b.t);
  }

  // Freeze what the core created. cross, star and endPos come from the core's own frozen copy of the cast.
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
    consts: Object.freeze({ RISE_S, FLARE_S, TRAIL_FADE_S, SEG_S, TEXT_IN_S, FADE_S }),
  });
}
