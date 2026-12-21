/* Story → Timeline (ADR-0010 §1): ages relative to the owner, what happens to everyone, the clock. */
import { endingSeconds, type Hex, type PersonId } from "@lc/engine";
import { age } from "./dates.js";
import type { Role, Timeline, TimelineExit, TimelinePerson, TimelinePresence } from "./timeline.js";
import type { PartialDate, Person, PersonHint, Relationship, Story } from "./types.js";
import { checkDate, HEX_COLOR, pushIssue, validateStory, type StoryIssue } from "./validate.js";

export interface CompileOptions {
  readonly asOf: PartialDate; // "today", from the caller's clock; the model never reads the clock
  readonly palette: readonly Hex[]; // ≥ 1 colour
  readonly ownerColor?: Hex; // default "#FFD36E"
}

export const DEFAULT_OWNER_COLOR: Hex = "#FFD36E";
const PRE_BIRTH_SECONDS = 2;
const MIN_STAY = 1.0; // years between a join and an exit; shorter is a crosser
const NEAR_TODAY = 0.3; // years
const MIN_CLOCK = 8; // seconds
const FAST_CLOCK = 0.6; // clock seconds per year

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const years = (a: number) => Math.round(a);

/** FNV-1a 32-bit over the UTF-8 bytes of `s`. */
export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  const byte = (b: number) => {
    h = Math.imul(h ^ b, 0x01000193);
  };
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) byte(c);
    else if (c < 0x800) {
      byte(0xc0 | (c >> 6));
      byte(0x80 | (c & 0x3f));
    } else if (c < 0x10000) {
      byte(0xe0 | (c >> 12));
      byte(0x80 | ((c >> 6) & 0x3f));
      byte(0x80 | (c & 0x3f));
    } else {
      byte(0xf0 | (c >> 18));
      byte(0x80 | ((c >> 12) & 0x3f));
      byte(0x80 | ((c >> 6) & 0x3f));
      byte(0x80 | (c & 0x3f));
    }
  }
  return h >>> 0;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

/** The role of `p` from its relationship `r` with the owner (rule 3). */
function roleOf(r: Relationship, ownerId: PersonId): Role {
  if (r.kind === "parent") return r.a === ownerId ? "child" : "parent";
  return r.kind;
}

/** The constellation's nodes in timeline order: the owner, every star, every non-crossing person who stays. */
export function constellationNodeIds(timeline: Timeline): PersonId[] {
  return timeline.people
    .filter(
      (p) =>
        p.role === "self" ||
        p.exit.kind === "star" ||
        (p.presence.kind !== "cross" && p.exit.kind === "stays"),
    )
    .map((p) => p.id);
}

/** Whether `p` has a visible line at age `a`: not a crosser, joined at or before `a`, not yet exited. */
function presentAt(p: { presence: TimelinePresence; exit: TimelineExit }, a: number): boolean {
  if (p.presence.kind === "cross") return false;
  if (p.presence.kind === "join" && p.presence.at > a) return false;
  return p.exit.kind === "stays" || p.exit.at > a;
}

interface Draft {
  readonly person: Person;
  readonly index: number; // in story.people
  readonly role: Role;
  readonly rel: Relationship | undefined; // with the owner; undefined for the owner
  readonly hint: PersonHint | undefined;
  presence: TimelinePresence;
  exit: TimelineExit;
}

export function compileTimeline(
  story: Story,
  options: CompileOptions,
): { readonly timeline: Timeline | null; readonly issues: readonly StoryIssue[] } {
  const issues = validateStory(story);
  const add = (
    severity: StoryIssue["severity"],
    code: StoryIssue["code"],
    path: string,
    message: string,
    personIds?: readonly PersonId[],
  ) => pushIssue(issues, severity, code, path, message, personIds);
  const failed = () => ({ timeline: null, issues });
  const hasErrors = () => issues.some((i) => i.severity === "error");

  // Options come from the caller, not the user, but are checked the same way.
  const { asOf } = options;
  checkDate(issues, asOf, "asOf", "Today");
  if (options.palette.length === 0) add("error", "bad-color", "palette", "The palette is empty.");
  for (const [k, c] of options.palette.entries())
    if (!HEX_COLOR.test(c)) add("error", "bad-color", `palette[${k}]`, "Colours must be #RRGGBB.");
  if (options.ownerColor !== undefined && !HEX_COLOR.test(options.ownerColor))
    add("error", "bad-color", "ownerColor", "Colours must be #RRGGBB.");
  // Rule 1 (ADR-0005).
  if (story.endMode === "whole-life")
    add(
      "error",
      "unsupported-mode",
      "endMode",
      'Only "up to today" videos can be made for now (ADR-0005).',
    );
  if (hasErrors()) return failed();

  const ownerId = story.ownerId;
  const ownerIndex = story.people.findIndex((p) => p.id === ownerId);
  const owner = story.people[ownerIndex]!;
  const born = owner.born!;
  const END = age(asOf, born);
  if (!(END >= 1 && END <= 120)) {
    add(
      "error",
      "owner-invalid",
      `people[${ownerIndex}].born`,
      `${owner.name.trim()} must be 1–120 years old today (not ${years(END)}).`,
      [ownerId],
    );
    return failed();
  }

  const relIndex = new Map(story.relationships.map((r, j) => [r, j]));
  const hintIndex = new Map<PersonId, number>();
  for (const [k, h] of story.constellation.hints.entries()) hintIndex.set(h.personId, k);
  const hintOf = (id: PersonId) => {
    const k = hintIndex.get(id);
    return k === undefined ? undefined : story.constellation.hints[k];
  };
  const ownerRel = new Map<PersonId, Relationship>();
  for (const r of story.relationships) {
    if (r.a === ownerId && !ownerRel.has(r.b)) ownerRel.set(r.b, r);
    if (r.b === ownerId && !ownerRel.has(r.a)) ownerRel.set(r.a, r);
  }
  const relPath = (r: Relationship, field: string) => `relationships[${relIndex.get(r)}].${field}`;

  // Rule 2, and rule 5's first case: who is shown.
  const drafts: Draft[] = [];
  for (const [index, person] of story.people.entries()) {
    const name = person.name.trim();
    const hint = hintOf(person.id);
    if (person.id === ownerId) {
      drafts.push({
        person,
        index,
        role: "self",
        rel: undefined,
        hint,
        presence: { kind: "join", at: 0 },
        exit: { kind: "stays" },
      });
      continue;
    }
    const rel = ownerRel.get(person.id);
    if (!rel || hint?.show === "hidden") continue;
    if (hint?.show !== "cross" && person.died && age(person.died, born) < 0) {
      add(
        "warning",
        "died-before-owner",
        `people[${index}].died`,
        `${name} died before ${owner.name.trim()} was born, so isn't shown yet.`,
        [person.id],
      );
      continue;
    }
    if (hint?.show !== "cross" && rel.until && age(rel.until, born) < 0) {
      add(
        "warning",
        "ended-before-owner",
        relPath(rel, "until"),
        `${name}'s time with ${owner.name.trim()} ended before ${owner.name.trim()} was born, so isn't shown.`,
        [person.id],
      );
      continue;
    }
    const placeholder = { kind: "family" } as const;
    const stays = { kind: "stays" } as const;
    drafts.push({
      person,
      index,
      role: roleOf(rel, ownerId),
      rel,
      hint,
      presence: placeholder,
      exit: stays,
    });
  }
  const draftOf = new Map(drafts.map((d) => [d.person.id, d]));

  // Rules 4 and 5: presence and exit (default `from` lines are chosen afterwards).
  for (const d of drafts) {
    if (!d.rel) continue;
    const { person, rel, hint, index } = d;
    const name = person.name.trim();
    if (hint?.show === "cross") {
      const from = age(rel.since!, born);
      const raw = rel.until ? age(rel.until, born) : from + 1;
      const to = from + clamp(raw - from, 0.8, 1.6);
      d.presence = { kind: "cross", from, to };
      if (from < 0)
        add(
          "error",
          "date-order",
          relPath(rel, "since"),
          `${name} can't cross before you were born.`,
          [person.id],
        );
      if (to > END)
        add(
          "error",
          "near-today",
          relPath(rel, rel.until ? "until" : "since"),
          `${name}'s crossing would run past today; show them as joining instead.`,
          [person.id],
        );
      // A crossing lasts ≥ 0.8 years, so one starting within NEAR_TODAY of today is always the error above.
      continue;
    }

    if (d.role === "parent" || d.role === "grandparent") {
      if (person.born && age(person.born, born) > 0)
        add(
          "error",
          "date-order",
          `people[${index}].born`,
          `${name} can't be born after ${owner.name.trim()}.`,
          [person.id],
        );
    } else if (d.role === "sibling" || d.role === "child") {
      const b = person.born;
      if (b && age(b, born) > 0) d.presence = { kind: "join", at: age(b, born) };
    } else if (age(rel.since!, born) > 0) {
      d.presence = { kind: "join", at: age(rel.since!, born) };
    }

    const joinPath =
      d.role === "sibling" || d.role === "child" ? `people[${index}].born` : relPath(rel, "since");
    const dA = person.died ? age(person.died, born) : undefined;
    const uA = rel.until ? age(rel.until, born) : undefined;
    if (d.presence.kind === "join" && d.presence.at > END)
      add("error", "future-date", joinPath, `${name} arrives after today.`, [person.id]);
    if (dA !== undefined && dA > END)
      add("error", "future-date", `people[${index}].died`, `${name}'s death is after today.`, [
        person.id,
      ]);
    if (uA !== undefined && uA > END)
      add("error", "future-date", relPath(rel, "until"), `${name}'s end date is after today.`, [
        person.id,
      ]);
    if (uA !== undefined && (dA === undefined || uA < dA)) d.exit = { kind: "leaves", at: uA };
    else if (dA !== undefined) d.exit = { kind: "star", at: dA };

    const exitPath = d.exit.kind === "leaves" ? relPath(rel, "until") : `people[${index}].died`;
    if (
      d.presence.kind === "join" &&
      d.exit.kind !== "stays" &&
      d.role !== "sibling" &&
      d.role !== "child" &&
      d.exit.at - d.presence.at < MIN_STAY
    )
      add(
        "error",
        "too-short",
        exitPath,
        `${name} is only there for ${Math.max(0, Math.round((d.exit.at - d.presence.at) * 12))} months; show them as a crosser instead.`,
        [person.id],
      );
    if (d.presence.kind === "join" && d.presence.at <= END && END - d.presence.at <= NEAR_TODAY)
      add("warning", "near-today", joinPath, `${name} arrives right at the end.`, [person.id]);
    if (d.exit.kind !== "stays" && d.exit.at <= END && END - d.exit.at <= NEAR_TODAY)
      add("warning", "near-today", exitPath, `${name}'s story ends right at the end.`, [person.id]);
  }

  // Shown people with a parent edge to each person, in the order of story.people.
  const parentEdges = story.relationships
    .filter((r) => r.kind === "parent" && draftOf.has(r.a))
    .sort((x, y) => draftOf.get(x.a)!.index - draftOf.get(y.a)!.index);
  const shownParents = new Map<PersonId, PersonId[]>();
  for (const r of parentEdges) shownParents.set(r.b, [...(shownParents.get(r.b) ?? []), r.a]);
  const parentsOf = (id: PersonId) => shownParents.get(id) ?? [];

  // Rules 4 and 6: which line each joiner branches from.
  for (const d of drafts) {
    if (d.presence.kind !== "join") continue;
    const at = d.presence.at;
    const name = d.person.name.trim();
    const hinted = d.hint?.enterFrom;
    let from: PersonId | undefined;
    if (hinted !== undefined) {
      const target = draftOf.get(hinted);
      if (!target || !presentAt(target, at)) {
        add(
          "error",
          "enter-from-absent",
          `constellation.hints[${hintIndex.get(d.person.id)}].enterFrom`,
          `${name} can't branch from ${story.people.find((p) => p.id === hinted)?.name.trim() ?? hinted}: that line isn't there at age ${years(at)}.`,
          [d.person.id, hinted],
        );
        continue;
      }
      from = hinted;
    } else if (d.role === "self" || d.role === "sibling" || d.role === "child") {
      // The first shown parent whose line is there to branch from (story order).
      // A child always finds one: the owner is their parent and is there from age 0.
      from = parentsOf(d.person.id).find((id) => presentAt(draftOf.get(id)!, at));
    }
    d.presence = from === undefined ? { kind: "join", at } : { kind: "join", at, from };
  }
  // A loop of equal-age joiners branching from each other has no line to start from.
  for (const d of drafts) {
    const seen = new Set<PersonId>();
    let cur: Draft | undefined = d;
    while (cur && cur.presence.kind === "join" && cur.presence.from !== undefined) {
      if (seen.has(cur.person.id)) {
        const k = hintIndex.get(d.person.id);
        add(
          "error",
          "enter-from-absent",
          k === undefined ? `people[${d.index}]` : `constellation.hints[${k}].enterFrom`,
          `${d.person.name.trim()}'s line branches from a loop of lines that start together.`,
          [d.person.id],
        );
        break;
      }
      seen.add(cur.person.id);
      cur = draftOf.get(cur.presence.from);
    }
  }

  // Rule 7: colours.
  let k = 0;
  const people: TimelinePerson[] = drafts.map((d) => {
    // Every shown non-owner person uses up an index, so a hint colour leaves the others' colours alone.
    const fallback =
      d.role === "self"
        ? (options.ownerColor ?? DEFAULT_OWNER_COLOR)
        : options.palette[k++ % options.palette.length]!;
    const color: Hex = (d.hint?.color as Hex | undefined) ?? fallback;
    const p: TimelinePerson = {
      id: d.person.id,
      name: d.person.name.trim(),
      color,
      role: d.role,
      presence: d.presence,
      exit: d.exit,
      parents: parentsOf(d.person.id),
    };
    return d.hint?.side === undefined ? p : { ...p, side: d.hint.side };
  });

  // Rule 8: the clock is what's left of the duration after the ending.
  const draft: Timeline = {
    ownerId,
    endAge: END,
    clockSeconds: 0,
    preBirthSeconds: PRE_BIRTH_SECONDS,
    seed: fnv1a(ownerId),
    title: story.title,
    lines: [...story.lines],
    people,
  };
  const nSeg = constellationNodeIds(draft).length;
  const clockSeconds = story.durationS - endingSeconds(nSeg);
  if (clockSeconds < MIN_CLOCK)
    add(
      "error",
      "too-short",
      "durationS",
      `${story.durationS} s is too short for ${nSeg} people in the constellation; make the video longer.`,
    );
  else if (clockSeconds / END < FAST_CLOCK)
    add(
      "warning",
      "fast-clock",
      "durationS",
      `Each year passes in under ${FAST_CLOCK} s; a longer video is easier to follow.`,
    );
  if (hasErrors()) return failed();
  return { timeline: deepFreeze({ ...draft, clockSeconds }), issues };
}
