/* Semantic validation of a Story. Pure: reads the story, never changes it, needs no "today". */
import { position } from "./dates.js";
import type { PartialDate, Person, PersonId, Relationship, Story } from "./types.js";

export type StoryIssueCode =
  | "bad-structure"
  | "unsupported-version"
  | "unknown-field"
  | "duplicate-id"
  | "unknown-ref"
  | "self-relationship"
  | "duplicate-relationship"
  | "parent-cycle"
  | "bad-date"
  | "date-order"
  | "bad-name"
  | "bad-text"
  | "bad-color"
  | "bad-duration"
  | "bad-hint"
  | "owner-invalid"
  | "missing-born"
  | "missing-since"
  | "unsupported-mode"
  | "unsupported-relationship"
  | "cross-not-allowed"
  | "future-date"
  | "died-before-owner"
  | "ended-before-owner"
  | "too-short"
  | "enter-from-absent"
  | "near-today"
  | "too-many-people"
  | "fast-clock"
  | "not-shown";
export interface StoryIssue {
  readonly severity: "error" | "warning" | "info";
  readonly code: StoryIssueCode;
  readonly path: string; // e.g. "relationships[3].since"
  readonly message: string; // plain English, names people by name
  readonly personIds?: readonly PersonId[];
}

export const MAX_PEOPLE = 60;
export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const SHOW = new Set(["auto", "cross", "hidden"]);
const SIDE = new Set(["left", "right"]);
const NEEDS_SINCE = new Set(["partner", "friend", "first-love", "coworker", "other"]);
const NO_CROSS = new Set(["parent", "grandparent", "sibling"]);

/** Length in code points, so an emoji or an accented letter counts once. */
export const charLength = (s: string): number => [...s].length;
/** U+0000–U+001F and U+007F–U+009F. */
export function hasControl(s: string): boolean {
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c <= 0x1f || (c >= 0x7f && c <= 0x9f)) return true;
  }
  return false;
}

/** Adds the issue to `issues`, leaving `personIds` out when there are none (plain JSON data). */
export function pushIssue(
  issues: StoryIssue[],
  severity: StoryIssue["severity"],
  code: StoryIssueCode,
  path: string,
  message: string,
  personIds?: readonly PersonId[],
): void {
  issues.push(
    personIds && personIds.length > 0
      ? { severity, code, path, message, personIds: [...personIds] }
      : { severity, code, path, message },
  );
}

/** Checks one partial date; true when it is usable. */
export function checkDate(
  issues: StoryIssue[],
  d: PartialDate,
  path: string,
  who: string,
): boolean {
  let ok = true;
  if (!Number.isInteger(d.year) || d.year < 1800 || d.year > 2200) {
    pushIssue(issues, "error", "bad-date", `${path}.year`, `${who}: the year must be 1800–2200.`);
    ok = false;
  }
  if (d.month !== undefined && (!Number.isInteger(d.month) || d.month < 1 || d.month > 12)) {
    pushIssue(issues, "error", "bad-date", `${path}.month`, `${who}: the month must be 1–12.`);
    ok = false;
  }
  return ok;
}

export function validateStory(story: Story): StoryIssue[] {
  const issues: StoryIssue[] = [];
  const add = (
    severity: StoryIssue["severity"],
    code: StoryIssueCode,
    path: string,
    message: string,
    personIds?: readonly PersonId[],
  ) => pushIssue(issues, severity, code, path, message, personIds);

  // People: ids, names, dates.
  const byId = new Map<PersonId, Person>();
  const indexOf = new Map<PersonId, number>();
  const nameOf = (id: PersonId) => byId.get(id)?.name.trim() || `"${id}"`;
  if (story.people.length > MAX_PEOPLE)
    add(
      "error",
      "too-many-people",
      "people",
      `A story can have at most ${MAX_PEOPLE} people (this one has ${story.people.length}).`,
    );
  for (const [i, p] of story.people.entries()) {
    if (p.id === "") add("error", "duplicate-id", `people[${i}].id`, "A person needs an id.");
    else if (byId.has(p.id))
      add("error", "duplicate-id", `people[${i}].id`, `Two people share the id "${p.id}".`, [p.id]);
    else {
      byId.set(p.id, p);
      indexOf.set(p.id, i);
    }
  }
  for (const [i, p] of story.people.entries()) {
    const at = `people[${i}]`;
    const name = p.name.trim();
    const who = name || `Person ${i + 1}`;
    if (charLength(name) < 1 || charLength(name) > 40 || hasControl(name))
      add(
        "error",
        "bad-name",
        `${at}.name`,
        `${who}: a name needs 1–40 characters and no control characters.`,
        [p.id],
      );
    const bornOk = p.born !== undefined && checkDate(issues, p.born, `${at}.born`, who);
    const diedOk = p.died !== undefined && checkDate(issues, p.died, `${at}.died`, who);
    if (bornOk && diedOk && position(p.born!) > position(p.died!))
      add("error", "date-order", `${at}.died`, `${who} can't die before being born.`, [p.id]);
  }

  // The owner.
  const owner = byId.get(story.ownerId);
  if (!owner)
    add("error", "unknown-ref", "ownerId", `The owner "${story.ownerId}" isn't in people.`);
  else {
    const at = `people[${indexOf.get(owner.id)}]`;
    if (owner.born === undefined)
      add("error", "owner-invalid", `${at}.born`, `${nameOf(owner.id)} needs a birth date.`, [
        owner.id,
      ]);
    if (owner.died !== undefined)
      add(
        "error",
        "owner-invalid",
        `${at}.died`,
        `${nameOf(owner.id)} is telling the story, so can't have died.`,
        [owner.id],
      );
  }

  // Relationships.
  const relIds = new Set<string>();
  const pairs = new Set<string>();
  const ownerRel = new Map<PersonId, Relationship>(); // the other person → their relationship with the owner
  for (const [j, r] of story.relationships.entries()) {
    const at = `relationships[${j}]`;
    if (r.id === "") add("error", "duplicate-id", `${at}.id`, "A relationship needs an id.");
    else if (relIds.has(r.id))
      add("error", "duplicate-id", `${at}.id`, `Two relationships share the id "${r.id}".`);
    else relIds.add(r.id);

    let refsOk = true;
    for (const end of ["a", "b"] as const) {
      if (!byId.has(r[end])) {
        add("error", "unknown-ref", `${at}.${end}`, `Unknown person "${r[end]}".`);
        refsOk = false;
      }
    }
    if (r.a === r.b) {
      add(
        "error",
        "self-relationship",
        `${at}.b`,
        `${nameOf(r.a)} can't have a relationship with themselves.`,
        [r.a],
      );
      refsOk = false;
    }
    if (refsOk) {
      const pair = JSON.stringify(r.a < r.b ? [r.a, r.b] : [r.b, r.a]);
      if (pairs.has(pair))
        add(
          "error",
          "duplicate-relationship",
          at,
          `${nameOf(r.a)} and ${nameOf(r.b)} already have a relationship; keep the one that matters most.`,
          [r.a, r.b],
        );
      else pairs.add(pair);
    }

    const who = `${nameOf(r.a)} and ${nameOf(r.b)}`;
    const sinceOk = r.since !== undefined && checkDate(issues, r.since, `${at}.since`, who);
    const untilOk = r.until !== undefined && checkDate(issues, r.until, `${at}.until`, who);
    if (sinceOk && untilOk && position(r.since!) > position(r.until!))
      add("error", "date-order", `${at}.until`, `${who}: the end is before the start.`, [r.a, r.b]);
    if (r.untilKind !== undefined && r.until === undefined)
      add("error", "date-order", `${at}.untilKind`, `${who}: say when it ended.`, [r.a, r.b]);

    if (!refsOk || (r.a !== story.ownerId && r.b !== story.ownerId)) continue;
    const other = r.a === story.ownerId ? r.b : r.a;
    if (!ownerRel.has(other)) ownerRel.set(other, r);
    if (r.kind === "grandparent" && r.a === story.ownerId)
      add(
        "error",
        "unsupported-relationship",
        at,
        `Grandchildren aren't supported yet (${nameOf(other)}).`,
        [other],
      );
    if (r.kind === "parent" && r.a === story.ownerId && byId.get(other)!.born === undefined)
      add(
        "error",
        "missing-born",
        `people[${indexOf.get(other)}].born`,
        `${nameOf(other)} needs a birth date.`,
        [other],
      );
    if (NEEDS_SINCE.has(r.kind) && r.since === undefined)
      add("error", "missing-since", `${at}.since`, `When did you meet ${nameOf(other)}?`, [other]);
  }
  checkParentCycles(story, byId, nameOf, add);

  // Story text and length.
  if (charLength(story.title) > 60 || hasControl(story.title))
    add(
      "error",
      "bad-text",
      "title",
      "The title needs at most 60 characters and no control characters.",
    );
  if (story.lines.length > 2)
    add("error", "bad-text", "lines", "Use at most 2 lines under the title.");
  for (const [i, line] of story.lines.entries()) {
    if (charLength(line) > 80 || hasControl(line))
      add(
        "error",
        "bad-text",
        `lines[${i}]`,
        "Each line needs at most 80 characters and no control characters.",
      );
  }
  if (!Number.isFinite(story.durationS) || story.durationS < 20 || story.durationS > 180)
    add("error", "bad-duration", "durationS", "The video must last 20–180 seconds.");

  // View hints.
  const hinted = new Set<PersonId>();
  for (const [k, h] of story.constellation.hints.entries()) {
    const at = `constellation.hints[${k}]`;
    const known = byId.has(h.personId);
    if (!known) add("error", "unknown-ref", `${at}.personId`, `Unknown person "${h.personId}".`);
    else if (hinted.has(h.personId))
      add(
        "error",
        "duplicate-id",
        `${at}.personId`,
        `${nameOf(h.personId)} has more than one hint.`,
        [h.personId],
      );
    hinted.add(h.personId);
    const who = nameOf(h.personId);
    const show = h.show as string | undefined;
    if (show !== undefined && !SHOW.has(show))
      add("error", "bad-hint", `${at}.show`, `${who}: show must be auto, cross or hidden.`);
    if (h.side !== undefined && !SIDE.has(h.side as string))
      add("error", "bad-hint", `${at}.side`, `${who}: side must be left or right.`);
    if (h.enterFrom !== undefined) {
      if (h.enterFrom === h.personId)
        add("error", "bad-hint", `${at}.enterFrom`, `${who} can't branch from their own line.`);
      else if (!byId.has(h.enterFrom))
        add("error", "unknown-ref", `${at}.enterFrom`, `Unknown person "${h.enterFrom}".`);
    }
    if (h.color !== undefined && !HEX_COLOR.test(h.color))
      add("error", "bad-color", `${at}.color`, `${who}: the colour must be #RRGGBB.`);
    if (h.personId === story.ownerId && (show === "hidden" || show === "cross"))
      add("error", "bad-hint", `${at}.show`, `${who} is telling the story, so is always shown.`);
    const rel = ownerRel.get(h.personId);
    if (show === "cross" && rel && NO_CROSS.has(rel.kind))
      add("error", "cross-not-allowed", `${at}.show`, `Family can't just cross: ${who}.`, [
        h.personId,
      ]);
  }

  // People the constellation won't show.
  for (const [i, p] of story.people.entries()) {
    if (owner && p.id !== story.ownerId && byId.get(p.id) === p && !ownerRel.has(p.id))
      add(
        "info",
        "not-shown",
        `people[${i}]`,
        `${nameOf(p.id)} has no relationship with ${nameOf(story.ownerId)}, so isn't in the constellation.`,
        [p.id],
      );
  }
  return issues;
}

/** Reports one parent-cycle error when parent edges loop (any length). Kahn's algorithm, no recursion. */
function checkParentCycles(
  story: Story,
  byId: ReadonlyMap<PersonId, Person>,
  nameOf: (id: PersonId) => string,
  add: (
    severity: "error",
    code: "parent-cycle",
    path: string,
    message: string,
    personIds: readonly PersonId[],
  ) => void,
): void {
  const edges = story.relationships
    .map((r, j) => ({ r, j }))
    .filter(({ r }) => r.kind === "parent" && r.a !== r.b && byId.has(r.a) && byId.has(r.b));
  const inDeg = new Map<PersonId, number>();
  const out = new Map<PersonId, PersonId[]>();
  for (const { r } of edges) {
    inDeg.set(r.b, (inDeg.get(r.b) ?? 0) + 1);
    out.set(r.a, [...(out.get(r.a) ?? []), r.b]);
  }
  const queue = [...byId.keys()].filter((id) => !inDeg.get(id));
  for (let i = 0; i < queue.length; i++) {
    for (const child of out.get(queue[i]!) ?? []) {
      const d = inDeg.get(child)! - 1;
      inDeg.set(child, d);
      if (d === 0) queue.push(child);
    }
  }
  // Left over: the loops plus everyone below them. Drop those with no parent link back into the rest.
  const stuck = new Set([...inDeg].filter(([, d]) => d > 0).map(([id]) => id));
  for (let changed = true; changed;) {
    changed = false;
    for (const id of stuck) {
      if (!(out.get(id) ?? []).some((c) => stuck.has(c))) {
        stuck.delete(id);
        changed = true;
      }
    }
  }
  const first = edges.find(({ r }) => stuck.has(r.a) && stuck.has(r.b));
  if (!first) return;
  const ids = [...byId.keys()].filter((id) => stuck.has(id));
  add(
    "error",
    "parent-cycle",
    `relationships[${first.j}]`,
    `The parent links between ${ids.map(nameOf).join(", ")} go round in a loop.`,
    ids,
  );
}
