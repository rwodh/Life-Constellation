/* The layout validator (ADR-0011 §3): judges a cast numerically with the engine's own geometry and
 * label layout. Pure: reads the cast through createCore and never changes it. */
import {
  BEND_DUR,
  ENTER_DUR,
  H,
  LEAVE_DUR,
  NOW_Y,
  W,
  createCore,
  headPos,
  smoothLabelOffsets,
  type CastInput,
  type Core,
  type PersonId,
  type ResolvedPerson,
  type TextMeasure,
} from "@lc/engine";
import {
  centredRect,
  rectHitsCircle,
  rectsOverlap,
  segmentsIntersect,
  type Point,
  type Rect,
} from "./geometry.js";

export type LayoutIssueCode =
  | "label-overlap"
  | "label-clipped"
  | "label-covers-head"
  | "age-covered"
  | "line-crossing"
  | "crossing-in-transit"
  | "lines-too-close"
  | "edge-column"
  | "node-too-close"
  | "node-out-of-bounds"
  | "constellation-crossing"
  | "drift-crossing"
  | "title-overlap"
  | "order-incomplete"
  | "missing-endpos";
export interface LayoutIssue {
  readonly severity: "error" | "warning";
  readonly code: LayoutIssueCode;
  readonly people: readonly PersonId[]; // cast order
  readonly tFrom?: number; // seconds, for time-sampled checks
  readonly tTo?: number;
  readonly ageFrom?: number; // years
  readonly ageTo?: number;
  readonly message: string; // "Mom and Dad's names overlap around age 18"
}
export interface LayoutStats {
  readonly samples: number;
  readonly minLineGapPx: number; // smallest gap between two non-crossing lines outside transit
  readonly labelStepOuts: number; // (sample, label) pairs drawn ≥ 16 px off their line
  readonly transitCrossings: number; // crossing-in-transit issues
  readonly moves: number; // total `moves` entries
  readonly moveDistancePx: number; // Σ |to − previous x| over all moves
  readonly minNodeGapPx: number; // smallest distance between constellation nodes
}
export interface LayoutReport {
  readonly issues: readonly LayoutIssue[]; // sorted by (tFrom ?? ageFrom), then code, then people
  readonly errors: number;
  readonly warnings: number;
  readonly stats: LayoutStats;
}
export interface Thresholds {
  readonly countedAlpha: number; // a label counts from this alpha
  readonly labelHeightPx: number;
  readonly labelOverlapPx: number; // label-overlap: intersection in both x and y
  readonly labelOverlapSeconds: number; // label-overlap: an error from this long
  readonly labelOverlapWarnSeconds: number; // label-overlap: a warning from this long, up to the error
  readonly labelMarginPx: number; // label-clipped: distance kept from every screen edge
  readonly headRadiusPx: number; // label-covers-head
  readonly ownerNodeRadiusPx: number; // label-covers-head, the owner's node after tEnd
  readonly ageBoxRightPx: number; // age-covered: the box is x 0…this
  readonly ageBoxHalfHeightPx: number; // age-covered: the box is NOW_Y ± this
  readonly ageHeadRadiusPx: number; // age-covered
  readonly ageAxisAlpha: number; // age-covered applies while the axis alpha is above this
  readonly lineGapPx: number; // lines-too-close
  readonly lineGapYears: number; // lines-too-close: minimum duration
  readonly edgeLeftPx: number; // edge-column
  readonly edgeRightPx: number; // edge-column
  readonly edgeYears: number; // edge-column: minimum duration
  readonly nodeGapPx: number; // node-too-close
  readonly nodeMinX: number; // node-out-of-bounds
  readonly nodeMaxX: number;
  readonly nodeMinY: number;
  readonly nodeMaxY: number;
  readonly titleTopPx: number; // title-overlap
  readonly stepOutPx: number; // stats.labelStepOuts
  readonly ageStepYears: number; // age-check sampling
}
export const DEFAULT_THRESHOLDS: Readonly<Thresholds> = Object.freeze({
  countedAlpha: 0.3,
  labelHeightPx: 26,
  labelOverlapPx: 2,
  labelOverlapSeconds: 1, // owner's decision: names passing through each other are motion
  labelOverlapWarnSeconds: 0.2, // shorter is a one-sample flicker
  labelMarginPx: 2,
  headRadiusPx: 8,
  ownerNodeRadiusPx: 20,
  ageBoxRightPx: 96,
  ageBoxHalfHeightPx: 24,
  ageHeadRadiusPx: 12,
  ageAxisAlpha: 0.3,
  lineGapPx: 60,
  lineGapYears: 0.3,
  edgeLeftPx: 110,
  edgeRightPx: 1000,
  edgeYears: 0.2,
  nodeGapPx: 70,
  nodeMinX: 110,
  nodeMaxX: 970,
  nodeMinY: 200,
  nodeMaxY: 960,
  titleTopPx: 1340,
  stepOutPx: 16,
  ageStepYears: 0.02,
});
export interface ValidateOptions {
  readonly measure: TextMeasure;
  readonly sampleStep?: number; // seconds, default 0.1
  readonly thresholds?: Partial<Thresholds>;
}

const SEVERITY: Readonly<Record<LayoutIssueCode, LayoutIssue["severity"]>> = {
  "label-overlap": "error",
  "label-clipped": "error",
  "label-covers-head": "warning",
  "age-covered": "error",
  "line-crossing": "error",
  "crossing-in-transit": "warning",
  "lines-too-close": "warning",
  "edge-column": "warning",
  "node-too-close": "error",
  "node-out-of-bounds": "error",
  "constellation-crossing": "error",
  "drift-crossing": "error",
  "title-overlap": "error",
  "order-incomplete": "error",
  "missing-endpos": "error",
};

const smoothstep = (u: number) => {
  const v = Math.min(1, Math.max(0, u));
  return v * v * (3 - 2 * v); // the engine's smooth
};

/** Open runs of one problem, merged across samples no more than 1.5 steps apart. */
interface Run {
  readonly code: LayoutIssueCode;
  readonly who: readonly number[]; // person indexes, ascending
  tFrom?: number;
  tTo?: number;
  ageFrom: number;
  ageTo: number;
}
export class Runs {
  readonly done: Run[] = [];
  private readonly open = new Map<string, Run>();

  private start(code: LayoutIssueCode, who: readonly number[], age: number, t?: number): void {
    const key = `${code}:${who.join(",")}`;
    const run = this.open.get(key);
    if (run) this.done.push(run);
    const next: Run = { code, who, ageFrom: age, ageTo: age };
    if (t !== undefined) {
      next.tFrom = t;
      next.tTo = t;
    }
    this.open.set(key, next);
  }

  /** One failing time sample. */
  atTime(
    code: LayoutIssueCode,
    who: readonly number[],
    t: number,
    age: number,
    step: number,
  ): void {
    const run = this.open.get(`${code}:${who.join(",")}`);
    if (run && t - run.tTo! <= 1.5 * step) {
      run.tTo = t;
      run.ageTo = age;
    } else this.start(code, who, age, t);
  }

  /** One failing age sample. */
  atAge(code: LayoutIssueCode, who: readonly number[], age: number, step: number): void {
    const run = this.open.get(`${code}:${who.join(",")}`);
    if (run && age - run.ageTo <= 1.5 * step) run.ageTo = age;
    else this.start(code, who, age);
  }

  /** A problem already known to last from `ageFrom` to `ageTo`. */
  span(code: LayoutIssueCode, who: readonly number[], ageFrom: number, ageTo: number): void {
    this.done.push({ code, who, ageFrom, ageTo });
  }

  finish(): Run[] {
    return [...this.done, ...this.open.values()];
  }
}

/** The ages at which a person's line is moving on or off: `[joins, joins + ENTER_DUR]` and so on. */
function transitWindows(q: ResolvedPerson): [number, number][] {
  const out: [number, number][] = [];
  if (q.joins !== undefined) out.push([q.joins, q.joins + ENTER_DUR]);
  if (q.leaves !== undefined) out.push([q.leaves, q.leaves + LEAVE_DUR]);
  if (q.dies !== undefined && !q.selfStar) out.push([q.dies - BEND_DUR, q.dies]);
  return out;
}

/** The people on the constellation: everyone in `order`, every star and (today) everyone who stays. */
function nodePeople(core: Core): ResolvedPerson[] {
  const inOrder = new Set(core.order);
  return core.people.filter((q) => {
    if (q.kind === "cross" || q.leaves !== undefined) return false;
    if (q.dies !== undefined && !q.selfStar) return true;
    return core.mode === "today" || inOrder.has(q.id);
  });
}

/** Pure. Throws the engine's CastError when validateCast reports errors. Same input → deep-equal report. */
export function validateLayout(cast: CastInput, options: ValidateOptions): LayoutReport {
  const core = createCore(cast);
  const th: Thresholds = { ...DEFAULT_THRESHOLDS, ...options.thresholds };
  const step = options.sampleStep ?? 0.1;
  const widths = new Map<string, number>();
  const measure: TextMeasure = (s) => {
    let w = widths.get(s);
    if (w === undefined) widths.set(s, (w = options.measure(s)));
    return w;
  };

  const runs = new Runs();
  const single: Run[] = [];
  const once = (code: LayoutIssueCode, who: readonly number[]) =>
    single.push({ code, who: [...who].sort((a, b) => a - b), ageFrom: NaN, ageTo: NaN });

  const people = core.people;
  const indexOf = new Map(people.map((q) => [q.id, q.index]));
  const windows = new Map(people.map((q) => [q.index, transitWindows(q)]));
  /** A crosser is always moving; anyone else only inside a transit window. */
  const moving = (q: ResolvedPerson, age: number) =>
    q.kind === "cross" || windows.get(q.index)!.some(([lo, hi]) => age >= lo && age <= hi);

  // Time checks.
  const times = [...core.events().map((e) => e.t)];
  const nSteps = Math.floor(core.duration / step + 1e-9);
  for (let i = 0; i <= nSteps; i++) times.push(i * step);
  const sampled = [...new Set(times.filter((t) => t >= 0 && t <= core.duration))].sort(
    (a, b) => a - b,
  );
  let labelStepOuts = 0;
  for (const t of sampled) {
    const age = core.ageAt(t);
    const { labels, offsets } = smoothLabelOffsets(core, t, measure);
    const counted: { who: number; rect: Rect }[] = [];
    for (const l of labels) {
      if (l.alpha < th.countedAlpha) continue;
      const [dx, dy] = offsets[l.key]!;
      const id = l.fixed ? l.key.slice("star:".length) : l.key;
      const rect = centredRect(l.cx + dx, l.cy + dy, measure(l.text), th.labelHeightPx);
      counted.push({ who: indexOf.get(id)!, rect });
      if (Math.abs(dy) >= th.stepOutPx) labelStepOuts++;
    }

    for (let a = 0; a < counted.length; a++) {
      const la = counted[a]!;
      for (let b = a + 1; b < counted.length; b++) {
        const lb = counted[b]!;
        if (rectsOverlap(la.rect, lb.rect, th.labelOverlapPx))
          runs.atTime("label-overlap", pair(la.who, lb.who), t, age, step);
      }
      const m = th.labelMarginPx;
      const { l, r, t: top, b } = la.rect;
      if (l < m || r > W - m || top < m || b > H - m)
        runs.atTime("label-clipped", [la.who], t, age, step);
    }

    const heads: { who: number; x: number; y: number; r: number; moving: boolean }[] = [];
    for (const q of people) {
      if (q.me && t >= core.tEnd) {
        const [x, y] = core.nodePos(q, t);
        heads.push({ who: q.index, x, y, r: th.ownerNodeRadiusPx, moving: false });
        continue;
      }
      const head = headPos(core, q, t, age);
      if (head) heads.push({ ...head, who: q.index, r: th.headRadiusPx, moving: moving(q, age) });
    }
    for (const l of counted) {
      for (const h of heads) {
        if (h.who !== l.who && rectHitsCircle(l.rect, h.x, h.y, h.r))
          runs.atTime("label-covers-head", pair(l.who, h.who), t, age, step);
      }
    }

    const axis = t <= core.tEnd ? 1 : 1 - smoothstep((t - core.tEnd) / 2);
    if (axis > th.ageAxisAlpha && age >= 0) {
      const box: Rect = {
        l: 0,
        r: th.ageBoxRightPx,
        t: NOW_Y - th.ageBoxHalfHeightPx,
        b: NOW_Y + th.ageBoxHalfHeightPx,
      };
      const covering = new Set<number>();
      // The axis is drawn on top of the lines, so a head passing behind the age doesn't hide it.
      for (const h of heads)
        if (!h.moving && rectHitsCircle(box, h.x, h.y, th.ageHeadRadiusPx)) covering.add(h.who);
      for (const l of counted) if (rectsOverlap(l.rect, box)) covering.add(l.who);
      for (const who of covering) runs.atTime("age-covered", [who], t, age, step);
    }
  }

  // Age checks: every line's x over the owner's life, NaN while it doesn't exist.
  const dA = th.ageStepYears;
  const nAges = Math.floor((core.END + 1) / dA + 1e-9) + 1;
  const ageAt = (i: number) => -1 + i * dA;
  const lines = people.filter((q) => q.kind !== "cross");
  const xs = new Map<number, Float64Array>();
  const inTransit = new Map<number, Uint8Array>();
  for (const q of lines) {
    const row = new Float64Array(nAges).fill(NaN);
    const transit = new Uint8Array(nAges);
    for (let i = 0; i < nAges; i++) {
      const a = ageAt(i);
      if (a < q.sA || a > q.eA) continue;
      row[i] = core.xAt(q, a);
      if (moving(q, a)) transit[i] = 1;
    }
    xs.set(q.index, row);
    inTransit.set(q.index, transit);
  }

  let minLineGapPx = Infinity;
  for (let p = 0; p < lines.length; p++) {
    const qp = lines[p]!;
    const xp = xs.get(qp.index)!;
    const mp = inTransit.get(qp.index)!;
    for (let r = p + 1; r < lines.length; r++) {
      const qr = lines[r]!;
      const xr = xs.get(qr.index)!;
      const mr = inTransit.get(qr.index)!;
      const who = pair(qp.index, qr.index);
      let closeFrom: number | undefined;
      let closeTo = 0;
      const flushClose = () => {
        if (closeFrom !== undefined && closeTo - closeFrom >= th.lineGapYears - 1e-9) {
          runs.span("lines-too-close", who, closeFrom, closeTo);
        }
        closeFrom = undefined;
      };
      let sign = 0;
      for (let i = 0; i < nAges; i++) {
        const d = xp[i]! - xr[i]!;
        if (Number.isNaN(d)) {
          sign = 0;
          flushClose();
          continue;
        }
        const a = ageAt(i);
        const transit = mp[i] === 1 || mr[i] === 1;
        const branching =
          (qp.enter === qr.id && a >= qp.joins! && a <= qp.joins! + ENTER_DUR) ||
          (qr.enter === qp.id && a >= qr.joins! && a <= qr.joins! + ENTER_DUR);
        const s = Math.sign(d);
        if (s !== 0) {
          if (sign !== 0 && s !== sign) {
            if (!transit && mp[i - 1] !== 1 && mr[i - 1] !== 1)
              runs.atAge("line-crossing", who, a, dA);
            else if (!branching) runs.atAge("crossing-in-transit", who, a, dA);
          }
          sign = s;
        }
        if (transit) {
          flushClose();
          continue;
        }
        const gap = Math.abs(d);
        minLineGapPx = Math.min(minLineGapPx, gap);
        if (gap < th.lineGapPx) {
          closeFrom ??= a;
          closeTo = a;
        } else flushClose();
      }
      flushClose();
    }
  }

  for (const q of lines) {
    const row = xs.get(q.index)!;
    const transit = inTransit.get(q.index)!;
    let from: number | undefined;
    let to = 0;
    const flush = () => {
      if (from !== undefined && to - from >= th.edgeYears - 1e-9) {
        runs.span("edge-column", [q.index], from, to);
      }
      from = undefined;
    };
    for (let i = 0; i < nAges; i++) {
      const x = row[i]!;
      const out = transit[i] === 0 && (x < th.edgeLeftPx || x > th.edgeRightPx);
      if (out) {
        from ??= ageAt(i);
        to = ageAt(i);
      } else flush();
    }
    flush();
  }

  // The constellation.
  const nodes = nodePeople(core);
  const pos = new Map<number, Point>(nodes.map((q) => [q.index, core.nodePos(q, core.tFade)]));
  let minNodeGapPx = Infinity;
  for (let a = 0; a < nodes.length; a++) {
    const pa = pos.get(nodes[a]!.index)!;
    for (let b = a + 1; b < nodes.length; b++) {
      const pb = pos.get(nodes[b]!.index)!;
      const gap = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]);
      minNodeGapPx = Math.min(minNodeGapPx, gap);
      if (gap < th.nodeGapPx) once("node-too-close", [nodes[a]!.index, nodes[b]!.index]);
    }
    if (!nodes[a]!.me) {
      const [x, y] = pa;
      if (x < th.nodeMinX || x > th.nodeMaxX || y < th.nodeMinY || y > th.nodeMaxY)
        once("node-out-of-bounds", [nodes[a]!.index]);
    }
  }

  const path = core.order
    .map((id) => core.byId[id]!)
    .filter((q) => q.kind !== "cross" && q.leaves === undefined);
  const nSegs = path.length - 1;
  const closed = nSegs > 1 && path[0] === path[nSegs];
  for (let a = 0; a < nSegs; a++) {
    for (let b = a + 2; b < nSegs; b++) {
      if (closed && a === 0 && b === nSegs - 1) continue;
      const [p1, p2, q1, q2] = [path[a]!, path[a + 1]!, path[b]!, path[b + 1]!];
      if (
        segmentsIntersect(
          core.nodePos(p1, core.tFade),
          core.nodePos(p2, core.tFade),
          core.nodePos(q1, core.tFade),
          core.nodePos(q2, core.tFade),
        )
      )
        once("constellation-crossing", uniqueSorted([p1, p2, q1, q2].map((q) => q.index)));
    }
  }

  if (core.mode === "today") {
    const drifters = people.filter((q) => q.alive && q.endPos !== undefined);
    const start = (q: ResolvedPerson): Point => [core.xAt(q, core.END), NOW_Y];
    for (let a = 0; a < drifters.length; a++) {
      const qa = drifters[a]!;
      for (let b = a + 1; b < drifters.length; b++) {
        const qb = drifters[b]!;
        if (segmentsIntersect(start(qa), qa.endPos!, start(qb), qb.endPos!))
          once("drift-crossing", pair(qa.index, qb.index));
      }
    }
  }

  const fade = smoothLabelOffsets(core, core.tFade, measure);
  const low = new Set<number>();
  for (const q of nodes) if (pos.get(q.index)![1] > th.titleTopPx) low.add(q.index);
  for (const l of fade.labels) {
    if (l.alpha < th.countedAlpha) continue;
    const id = l.fixed ? l.key.slice("star:".length) : l.key;
    const rect = centredRect(
      l.cx + fade.offsets[l.key]![0],
      l.cy + fade.offsets[l.key]![1],
      measure(l.text),
      th.labelHeightPx,
    );
    if (rect.b > th.titleTopPx) low.add(indexOf.get(id)!);
  }
  for (const who of low) once("title-overlap", [who]);

  if (core.order.length > 1) {
    const me = core.me!;
    const count = new Map<string, number>();
    for (const id of core.order) count.set(id, (count.get(id) ?? 0) + 1);
    const closed = core.order[0] === me.id && core.order[core.order.length - 1] === me.id;
    const bad = people.filter((q) => {
      const n = count.get(q.id) ?? 0;
      if (q === me) return !closed || n !== 2;
      return nodes.includes(q) ? n !== 1 : n > 0;
    });
    if (bad.length > 0)
      once(
        "order-incomplete",
        bad.map((q) => q.index),
      );
  }
  if (core.mode === "today") {
    for (const q of people)
      if (q.alive && !q.me && q.endPos === undefined) once("missing-endpos", [q.index]);
  }

  // Report.
  const named = (who: readonly number[]) => who.map((i) => people[i]!.name);
  // A name overlap is an error from labelOverlapSeconds, a warning from labelOverlapWarnSeconds.
  const lasts = (r: Run, s: number) => r.tTo! - r.tFrom! >= s - 1e-9;
  const severityOf = (r: Run): LayoutIssue["severity"] =>
    r.code === "label-overlap" && !lasts(r, th.labelOverlapSeconds) ? "warning" : SEVERITY[r.code];
  const kept = (r: Run) => r.code !== "label-overlap" || lasts(r, th.labelOverlapWarnSeconds);
  const issues = [...runs.finish().filter(kept), ...single]
    .sort(
      (a, b) =>
        sortKey(a) - sortKey(b) ||
        (a.code < b.code ? -1 : a.code > b.code ? 1 : 0) ||
        compareLists(a.who, b.who),
    )
    .map((run): LayoutIssue => {
      const out = {
        severity: severityOf(run),
        code: run.code,
        people: run.who.map((i) => people[i]!.id),
      };
      const age = Number.isNaN(run.ageFrom) ? {} : { ageFrom: run.ageFrom, ageTo: run.ageTo };
      const time = run.tFrom === undefined ? {} : { tFrom: run.tFrom, tTo: run.tTo! };
      return { ...out, ...time, ...age, message: messageFor(run, named(run.who)) };
    });

  const moves = people.reduce((n, q) => n + q.moves.length, 0);
  let moveDistancePx = 0;
  for (const q of people) {
    let x = q.x ?? 0;
    for (const m of q.moves) {
      moveDistancePx += Math.abs(m.to - x);
      x = m.to;
    }
  }
  const finite = (v: number) => (Number.isFinite(v) ? v : 0); // 0 when there is nothing to measure
  return {
    issues,
    errors: issues.filter((i) => i.severity === "error").length,
    warnings: issues.filter((i) => i.severity === "warning").length,
    stats: {
      samples: sampled.length,
      minLineGapPx: finite(minLineGapPx),
      labelStepOuts,
      transitCrossings: issues.filter((i) => i.code === "crossing-in-transit").length,
      moves,
      moveDistancePx,
      minNodeGapPx: finite(minNodeGapPx),
    },
  };
}

const pair = (a: number, b: number) => (a < b ? [a, b] : [b, a]);
const uniqueSorted = (list: readonly number[]) => [...new Set(list)].sort((a, b) => a - b);
const sortKey = (r: Run) => r.tFrom ?? (Number.isNaN(r.ageFrom) ? Infinity : r.ageFrom);
function compareLists(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) return a[i]! - b[i]!;
  }
  return a.length - b.length;
}

function listNames(names: readonly string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function messageFor(run: Run, names: readonly string[]): string {
  const who = listNames(names);
  const mid = (run.ageFrom + run.ageTo) / 2;
  const around = `around age ${Math.max(0, Math.round(mid))}`;
  switch (run.code) {
    case "label-overlap":
      return `${who}'s names overlap ${around}`;
    case "label-clipped":
      return `${who}'s name is cut off by the screen edge ${around}`;
    case "label-covers-head":
      return `${names[0]}'s and ${names[1]}'s name and head overlap ${around}`;
    case "age-covered":
      return `${who} covers the age counter ${around}`;
    case "line-crossing":
      return `${who}'s lines cross ${around}`;
    case "crossing-in-transit":
      return `${who}'s lines cross while one enters or leaves ${around}`;
    case "lines-too-close":
      return `${who}'s lines run too close ${around}`;
    case "edge-column":
      return `${who}'s line sits too close to the screen edge ${around}`;
    case "node-too-close":
      return `${who}'s constellation points are too close`;
    case "node-out-of-bounds":
      return `${who}'s constellation point is off the sky`;
    case "constellation-crossing":
      return `The constellation's lines cross between ${who}`;
    case "drift-crossing":
      return `${who} cross paths on the way to the constellation`;
    case "title-overlap":
      return `${who} reaches the title`;
    case "order-incomplete":
      return `The constellation order is wrong for ${who}`;
    case "missing-endpos":
      return `${who} has no place in the constellation`;
  }
}
