/* Auto-layout (ADR-0011 §4, Handoff 2.3): Timeline → CastInput, today mode only. Deterministic: no
 * randomness, ties break by story order, and every repair is a parameter change followed by a fresh run. */
import {
  NOW_Y,
  createCore,
  type CastInput,
  type PersonId,
  type PersonInput,
  type Side,
  type Vec2,
} from "@lc/engine";
import { segmentsIntersect } from "./geometry.js";
import { constellationNodeIds, type Role, type Timeline, type TimelinePerson } from "@lc/model";
import {
  validateLayout,
  type LayoutIssue,
  type LayoutReport,
  type Thresholds,
} from "./validate.js";
import type { TextMeasure } from "./measure.js";

export const LAYOUT_CONSTANTS = Object.freeze({
  X_MIN: 130,
  X_MAX: 990, // the handoff says 1000; a line there wobbles past the validator's 1000 px edge
  X_MID: 565,
  SPACING_MAX: 170,
  LEAD: 0.5, // years a slot change starts before an arrival
  CLOSE: 0.4, // years a slot change starts after a leave or a death
  MOVE_DUR: 1.2,
  MERGE: 0.3, // arrivals (or departures) this close together are one slot change
  CROSS_STAGGER: 0.2,
  CROSS_SHIFT_MAX: 0.4,
  LOOP_RX: 330,
  LOOP_RY: 389,
  LOOP_CY: 609,
  LOOP_CX_MIN: 440,
  LOOP_CX_MAX: 640,
  ARC_START: 115, // degrees; screen angles, 90° = straight down
  ARC_SPAN: 155,
  SPACING_STEP: 20,
  SPACING_LIMIT: 220,
  X_MIN_STEP: 20,
  X_MIN_LIMIT: 170,
  RETIME_STEP: 0.3,
});
const C = LAYOUT_CONSTANTS;

export interface LayoutOptions {
  readonly measure: TextMeasure;
  readonly maxRepairPasses?: number; // default 8
  readonly thresholds?: Partial<Thresholds>;
}
export interface LayoutResult {
  readonly cast: CastInput; // plain, deep-frozen, passes engine validateCast with 0 errors
  readonly report: LayoutReport; // validateLayout(cast) of the returned cast
  readonly decisions: readonly string[]; // what the algorithm and each repair pass did, in order
}

/** Rule 2: who sits next to the owner. */
const RANK: Readonly<Record<Role, number>> = {
  self: 0,
  partner: 1,
  sibling: 1,
  child: 1,
  parent: 2,
  grandparent: 3,
  friend: 4,
  "first-love": 4,
  coworker: 4,
  other: 4,
};

/** Everything a repair pass may change. A pass is a fresh run with new parameters. */
export interface Params {
  readonly spacingMax: number;
  readonly xMin: number;
  readonly retime: ReadonlyMap<number, number>; // slot-change index → years earlier
  readonly swaps: readonly (readonly [PersonId, PersonId])[];
  readonly arcShift: number; // half steps upward
  readonly arcMoves: number; // outermost nodes moved from the fuller arc
}

/** The first pass: the handoff's constants, no retiming, swaps or arc changes. */
export const INITIAL_PARAMS: Params = Object.freeze({
  spacingMax: C.SPACING_MAX,
  xMin: C.X_MIN,
  retime: new Map<number, number>(),
  swaps: [],
  arcShift: 0,
  arcMoves: 0,
});

export interface SlotChange {
  readonly index: number;
  readonly start: number; // age the moves start
  readonly moved: ReadonlySet<PersonId>;
}
export interface Placement {
  readonly cast: CastInput;
  readonly changes: readonly SlotChange[];
  /** Slot order at an age (owner included), for adjacency checks. */
  slotsAt(age: number): readonly PersonId[];
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/** Column x of every slot for `n` slots: evenly spaced, centred on X_MID, inside [xMin, X_MAX]. */
export function columns(n: number, spacingMax: number, xMin: number = C.X_MIN): number[] {
  if (n <= 0) return [];
  if (n === 1) return [Math.min(C.X_MAX, Math.max(xMin, C.X_MID))];
  const s = Math.min(spacingMax, (C.X_MAX - xMin) / (n - 1));
  const span = s * (n - 1);
  let left = C.X_MID - span / 2;
  left = Math.max(xMin, Math.min(C.X_MAX - span, left));
  return Array.from({ length: n }, (_, i) => left + i * s);
}

function place(timeline: Timeline, params: Params, decisions: string[] | null): Placement {
  const note = (s: string) => decisions?.push(s);
  const people = timeline.people;
  const owner = people.find((p) => p.role === "self")!;
  const order = new Map(people.map((p, i) => [p.id, i]));
  const byId = new Map(people.map((p) => [p.id, p]));
  const out = new Map<PersonId, Mutable<PersonInput> & Record<string, unknown>>();
  for (const p of people) {
    const base: Record<string, unknown> = { id: p.id, name: p.name, color: p.color };
    if (p.role === "self") base.me = true;
    out.set(p.id, base as Mutable<PersonInput> & Record<string, unknown>);
  }
  const moves = new Map<PersonId, [number, number, number][]>();

  // Rule 1: crossers take no slot; alternate directions and stagger close starts.
  const crossers = people
    .filter((p) => p.presence.kind === "cross")
    .sort((a, b) => {
      const pa = a.presence as { from: number },
        pb = b.presence as { from: number };
      return pa.from - pb.from || order.get(a.id)! - order.get(b.id)!;
    });
  let alternate = 0;
  let prevStart = -Infinity;
  for (const p of crossers) {
    const c = p.presence as { from: number; to: number };
    let from = c.from;
    let to = c.to;
    if (from - prevStart < C.CROSS_STAGGER - 1e-9) {
      const shift = prevStart + C.CROSS_STAGGER - from;
      if (shift <= C.CROSS_SHIFT_MAX + 1e-9 && to + shift <= timeline.endAge) {
        from += shift;
        to += shift;
        note(
          `${p.name} (${p.id}) crosses ${shift.toFixed(2)} years later, to stagger the crossers`,
        );
      } else
        note(`${p.name} (${p.id}) crosses within ${C.CROSS_STAGGER} years of another; left as is`);
    }
    prevStart = from;
    const dir =
      p.side === "left" ? "ltr" : p.side === "right" ? "rtl" : alternate++ % 2 ? "rtl" : "ltr";
    Object.assign(out.get(p.id)!, { cross: [from, to], dir });
  }

  // Rule 3: the starting slots. Inside out on each side: rank 1, parents, grandparents, rank 4.
  const left: PersonId[] = []; // owner outward
  const right: PersonId[] = [];
  const fewer = (): Side => (left.length < right.length ? "left" : "right");
  const family = people.filter((p) => p.presence.kind === "family" && p.role !== "self");
  for (const [roles, first] of [
    [["partner", "sibling", "child"], "right"],
    [["parent"], "left"],
    [["grandparent"], "left"],
  ] as const) {
    let k = 0;
    for (const p of family.filter((q) => (roles as readonly Role[]).includes(q.role))) {
      const side = p.side ?? (k++ % 2 === 0 ? first : first === "left" ? "right" : "left");
      (side === "left" ? left : right).push(p.id);
    }
  }
  for (const p of family.filter((q) => RANK[q.role] === 4))
    ((p.side ?? fewer()) === "left" ? left : right).push(p.id);
  let slots: PersonId[] = [...left.reverse(), owner.id, ...right];
  note(`Starting slots, left to right: ${slots.map((id) => byId.get(id)!.name).join(", ")}`);

  // The owner joins at 0 in the middle, so nobody moves at birth.
  const ownerFrom = owner.presence.kind === "join" ? owner.presence.from : undefined;

  // Rule 4: the sweep. Arrivals and departures are grouped separately (see README).
  interface Ev {
    readonly age: number;
    readonly p: TimelinePerson;
    readonly kind: "arrive" | "leaves" | "star";
  }
  const events: Ev[] = [];
  for (const p of people) {
    if (p.role === "self" || p.presence.kind === "cross") continue;
    if (p.presence.kind === "join") events.push({ age: p.presence.at, p, kind: "arrive" });
    if (p.exit.kind !== "stays") events.push({ age: p.exit.at, p, kind: p.exit.kind });
  }
  events.sort((a, b) => a.age - b.age || order.get(a.p.id)! - order.get(b.p.id)!);
  const groups: Ev[][] = [];
  for (const e of events) {
    const g = groups[groups.length - 1];
    const last = g?.[g.length - 1];
    if (last && (last.kind === "arrive") === (e.kind === "arrive") && e.age - last.age <= C.MERGE)
      g!.push(e);
    else groups.push([e]);
  }

  const colsOf = (list: readonly PersonId[]) => {
    const xs = columns(list.length, params.spacingMax, params.xMin);
    return new Map(list.map((id, i) => [id, xs[i]!]));
  };
  let cols = colsOf(slots);
  for (const id of slots) out.get(id)!.x = cols.get(id)!;
  if (owner.presence.kind === "join") {
    const me = out.get(owner.id)!;
    me.joins = 0;
    me.x = cols.get(owner.id)!;
    me.enter = ownerFrom ?? (cols.get(owner.id)! < C.X_MID ? "left" : "right");
    me.family = undefined;
  }
  for (const id of slots) if (id !== owner.id) out.get(id)!.family = true;

  const history: { age: number; slots: readonly PersonId[] }[] = [{ age: -Infinity, slots }];
  const changes: SlotChange[] = [];
  const sideOf = (id: PersonId, list: readonly PersonId[]): Side =>
    list.indexOf(id) < list.indexOf(owner.id) ? "left" : "right";
  const lastMove = (id: PersonId) => {
    const m = moves.get(id);
    return m && m.length ? m[m.length - 1]![0] : -Infinity;
  };

  for (const [gi, group] of groups.entries()) {
    const before = cols;
    let next = slots.slice();
    for (const e of group) {
      const p = e.p;
      if (e.kind === "arrive") {
        const from = p.presence.kind === "join" ? p.presence.from : undefined;
        let at: number;
        let enter: Side | PersonId;
        if (from !== undefined && next.includes(from)) {
          const fi = next.indexOf(from);
          const oi = next.indexOf(owner.id);
          const side =
            from === owner.id ? (p.side ?? fewerIn(next, oi)) : fi < oi ? "right" : "left";
          at = side === "right" ? fi + 1 : fi;
          enter = from;
        } else if (RANK[p.role] <= 1) {
          const oi = next.indexOf(owner.id);
          const side = p.side ?? fewerIn(next, oi);
          at = side === "right" ? oi + 1 : oi;
          enter = side;
        } else {
          const oi = next.indexOf(owner.id);
          const side = p.side ?? fewerIn(next, oi);
          at = side === "right" ? next.length : 0;
          enter = side;
        }
        next.splice(at, 0, p.id);
        for (const [a, b] of params.swaps) {
          const other = a === p.id ? b : b === p.id ? a : undefined;
          const oi = other === undefined ? -1 : next.indexOf(other);
          if (oi >= 0 && Math.abs(oi - at) === 1) {
            [next[oi], next[at]] = [next[at]!, next[oi]!];
            note(`${p.name} (${p.id}) takes ${byId.get(other!)!.name}'s side (swap)`);
          }
        }
        Object.assign(out.get(p.id)!, { joins: e.age, enter });
      } else {
        const side = sideOf(p.id, next);
        if (e.kind === "leaves") Object.assign(out.get(p.id)!, { leaves: e.age, exit: side });
        else {
          const x = before.get(p.id)!;
          Object.assign(out.get(p.id)!, { dies: e.age, bend: x < C.X_MID ? -1 : 1 });
        }
        next = next.filter((id) => id !== p.id);
      }
    }
    const after = colsOf(next);
    const arrive = group[0]!.kind === "arrive";
    const base = arrive ? group[0]!.age - C.LEAD : group[group.length - 1]!.age + C.CLOSE;
    const start = base - (params.retime.get(gi) ?? 0);
    const moved = new Set<PersonId>();
    for (const id of next) {
      const x = after.get(id)!;
      if (!before.has(id)) {
        out.get(id)!.x = x; // a joiner starts in its column
        continue;
      }
      if (Math.abs(x - before.get(id)!) < 1e-6) continue;
      const joined = out.get(id)!.joins as number | undefined;
      const age = Math.max(start, lastMove(id), joined ?? -Infinity);
      const list = moves.get(id) ?? [];
      const prev = list[list.length - 1];
      // Two slot changes starting together are one move to the later column.
      if (prev && prev[0] >= round(age)) prev[1] = round(x);
      else list.push([round(age), round(x), C.MOVE_DUR]);
      moves.set(id, list);
      moved.add(id);
    }
    changes.push({ index: gi, start, moved });
    slots = next;
    cols = after;
    history.push({ age: group[0]!.age, slots });
  }
  for (const [id, m] of moves) out.get(id)!.moves = m;

  // Rule 6: the constellation loop.
  const nodes = constellationNodeIds(timeline).filter((id) => id !== owner.id);
  const xAtEnd = cols;
  const anchor = new Map<PersonId, number>();
  for (const id of nodes) {
    const p = byId.get(id)!;
    anchor.set(id, p.exit.kind === "star" ? deathColumn(id) : xAtEnd.get(id)!);
  }
  function deathColumn(id: PersonId): number {
    // The column at death: the last slot change before it.
    const o = out.get(id)!;
    const m = moves.get(id);
    return m && m.length ? m[m.length - 1]![1] : (o.x as number);
  }
  const meX = xAtEnd.get(owner.id)!;
  const byAnchor = (a: PersonId, b: PersonId) =>
    anchor.get(a)! - anchor.get(b)! || order.get(a)! - order.get(b)!;
  // Inner first: the left arc from the owner outward (right to left), the right arc likewise.
  const leftArc = nodes.filter((id) => anchor.get(id)! < meX).sort((a, b) => byAnchor(b, a));
  const rightArc = nodes.filter((id) => anchor.get(id)! >= meX).sort(byAnchor);
  for (let i = 0; i < params.arcMoves; i++) {
    const [from, to] =
      leftArc.length >= rightArc.length ? [leftArc, rightArc] : [rightArc, leftArc];
    if (from.length === 0) break;
    to.push(from.pop()!);
  }
  const cx = Math.min(C.LOOP_CX_MAX, Math.max(C.LOOP_CX_MIN, meX));
  const point = (deg: number): Vec2 => {
    const r = (deg * Math.PI) / 180;
    return [round(cx + C.LOOP_RX * Math.cos(r)), round(C.LOOP_CY + C.LOOP_RY * Math.sin(r))];
  };
  const placeArc = (arc: readonly PersonId[], sign: 1 | -1) => {
    const k = arc.length;
    const step = C.ARC_SPAN / (k + 1);
    arc.forEach((id, i) => {
      const lift = (step / 2) * params.arcShift;
      const deg =
        sign === 1
          ? C.ARC_START + step * (i + 1) + lift
          : 180 - C.ARC_START - step * (i + 1) - lift;
      const pos = point(deg);
      const o = out.get(id)!;
      if (byId.get(id)!.exit.kind === "star") o.star = pos;
      else o.endPos = pos;
    });
  };
  placeArc(leftArc, 1);
  placeArc(rightArc, -1);

  const build = (): CastInput => ({
    seed: timeline.seed,
    endAge: timeline.endAge,
    clockSeconds: timeline.clockSeconds,
    preBirthSeconds: timeline.preBirthSeconds,
    ending: {
      mode: "today",
      order: [owner.id, ...leftArc, ...rightArc.slice().reverse(), owner.id],
      title: timeline.title,
      lines: [...timeline.lines],
    },
    people: people.map((p) => clean(out.get(p.id)!) as unknown as PersonInput),
  });

  // Untangle drift paths. With "inner lowest", an inner head can drift to the arc's widest point and
  // cross an outer head's path; swapping two living heads' places on one arc uncrosses them and
  // shortens the total drift, so this ends. The loop order follows the places, not the people.
  const core = createCore(build());
  const start = (id: PersonId): Vec2 => [core.xAt(core.byId[id]!, core.END), NOW_Y];
  for (const arc of [leftArc, rightArc]) {
    for (let changed = true, guard = 0; changed && guard < arc.length ** 2; guard++) {
      changed = false;
      for (let i = 0; i < arc.length && !changed; i++) {
        for (let j = i + 1; j < arc.length && !changed; j++) {
          const [a, b] = [out.get(arc[i]!)!, out.get(arc[j]!)!];
          if (!a.endPos || !b.endPos) continue;
          if (!segmentsIntersect(start(arc[i]!), a.endPos, start(arc[j]!), b.endPos)) continue;
          [a.endPos, b.endPos] = [b.endPos, a.endPos];
          [arc[i], arc[j]] = [arc[j]!, arc[i]!];
          note(
            `${byId.get(arc[i]!)!.name} and ${byId.get(arc[j]!)!.name} swap places on the loop, so their drifts don't cross`,
          );
          changed = true;
        }
      }
    }
  }
  const cast = build();
  return {
    cast,
    changes,
    slotsAt(age) {
      let s = history[0]!.slots;
      for (const h of history) if (h.age <= age) s = h.slots;
      return s;
    },
  };
}

/** The side of the owner with fewer slots; ties go right. */
function fewerIn(list: readonly PersonId[], ownerIndex: number): Side {
  return ownerIndex < list.length - 1 - ownerIndex ? "left" : "right";
}

const round = (v: number) => Math.round(v * 1000) / 1000;

/** Plain data in a stable key order, without undefined fields. */
function clean(o: Record<string, unknown>): Record<string, unknown> {
  const keys = [
    "id",
    "name",
    "color",
    "me",
    "family",
    "joins",
    "enter",
    "cross",
    "dir",
    "x",
    "moves",
    "leaves",
    "exit",
    "dies",
    "bend",
    "star",
    "endPos",
  ];
  const r: Record<string, unknown> = {};
  for (const k of keys) if (o[k] !== undefined) r[k] = o[k];
  return r;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

const errorsOf = (r: LayoutReport) => r.issues.filter((i) => i.severity === "error");
const better = (a: LayoutReport, b: LayoutReport) =>
  a.errors < b.errors || (a.errors === b.errors && a.warnings < b.warnings);

/** Rule 7: the repair for the earliest error, as new parameters, or null to stop. */
export function repair(
  issue: LayoutIssue,
  params: Params,
  placement: Placement,
  timeline: Timeline,
  tEnd: number,
): { params: Params; what: string } | null {
  const byId = new Map(timeline.people.map((p) => [p.id, p]));
  const names = issue.people.map((id) => byId.get(id)?.name ?? id).join(" and ");
  const afterClock = issue.tFrom !== undefined && issue.tFrom > tEnd;
  switch (issue.code) {
    case "label-overlap":
    case "label-covers-head":
      if (!afterClock) {
        if (params.spacingMax < C.SPACING_LIMIT) {
          const spacingMax = params.spacingMax + C.SPACING_STEP;
          return {
            params: { ...params, spacingMax },
            what: `${names}: names overlap; spacing up to ${spacingMax} px`,
          };
        }
        const [a, b] = issue.people;
        if (a === undefined || b === undefined) return null;
        const slots = placement.slotsAt(issue.ageFrom ?? 0);
        const adjacent = Math.abs(slots.indexOf(a) - slots.indexOf(b)) === 1;
        const social = RANK[byId.get(a)!.role] === 4 && RANK[byId.get(b)!.role] === 4;
        const known = params.swaps.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
        if (!adjacent || !social || known) return null;
        return {
          params: { ...params, swaps: [...params.swaps, [a, b] as const] },
          what: `${names}: names overlap; swap their slots`,
        };
      }
      return arcRepair(params, names);
    case "line-crossing": {
      const age = issue.ageFrom ?? 0;
      const involved = new Set(issue.people);
      const candidates = placement.changes.filter(
        (c) => c.start <= age && [...c.moved].some((id) => involved.has(id)),
      );
      const change = candidates[candidates.length - 1];
      if (!change) return null;
      const retime = new Map(params.retime);
      retime.set(change.index, (retime.get(change.index) ?? 0) + C.RETIME_STEP);
      return {
        params: { ...params, retime },
        what: `${names}: lines cross at age ${age.toFixed(1)}; slot change ${change.index + 1} starts ${C.RETIME_STEP} years earlier`,
      };
    }
    case "age-covered":
    case "edge-column":
      if (params.xMin >= C.X_MIN_LIMIT) return null;
      return {
        params: { ...params, xMin: params.xMin + C.X_MIN_STEP },
        what: `${names}: too close to the age; leftmost column moved to ${params.xMin + C.X_MIN_STEP} px`,
      };
    case "node-too-close":
    case "title-overlap":
      return arcRepair(params, names);
    default:
      return null;
  }
}

function arcRepair(params: Params, names: string): { params: Params; what: string } | null {
  if (params.arcShift < 1)
    return {
      params: { ...params, arcShift: params.arcShift + 1 },
      what: `${names}: constellation crowded; both arcs shifted half a step up`,
    };
  if (params.arcMoves < 2)
    return {
      params: { ...params, arcMoves: params.arcMoves + 1 },
      what: `${names}: constellation crowded; outermost node of the fuller arc moved across`,
    };
  return null;
}

/** Pure and deterministic: same timeline + options → deep-equal result. Never throws for a valid Timeline. */
export function layoutTimeline(timeline: Timeline, options: LayoutOptions): LayoutResult {
  const maxPasses = options.maxRepairPasses ?? 8;
  const validate = (cast: CastInput) =>
    validateLayout(cast, { measure: options.measure, thresholds: options.thresholds });
  let params = INITIAL_PARAMS;
  const decisions: string[] = [];
  let placement = place(timeline, params, decisions);
  let report = validate(placement.cast);
  let best = { placement, report, pass: 0 };
  decisions.push(`Pass 0: ${report.errors} errors, ${report.warnings} warnings`);
  const tEnd = timeline.clockSeconds;
  for (let pass = 1; pass <= maxPasses && report.errors > 0; pass++) {
    const fix = repair(errorsOf(report)[0]!, params, placement, timeline, tEnd);
    if (!fix) {
      const e = errorsOf(report)[0]!;
      decisions.push(`No repair for ${e.code} (${e.people.join(", ")}); stopped`);
      break;
    }
    params = fix.params;
    placement = place(timeline, params, null);
    report = validate(placement.cast);
    decisions.push(
      `Pass ${pass}: ${fix.what} → ${report.errors} errors, ${report.warnings} warnings`,
    );
    if (better(report, best.report)) best = { placement, report, pass };
  }
  if (best.report !== report)
    decisions.push(`Kept pass ${best.pass} (fewest errors, then fewest warnings)`);
  return deepFreeze({
    cast: JSON.parse(JSON.stringify(best.placement.cast)) as CastInput,
    report: best.report,
    decisions,
  });
}
