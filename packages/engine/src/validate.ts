/* Cast validation. Pure: reads the cast, never changes it. */
import type { CastInput, LoosePerson } from "./types.js";

export type Severity = "error" | "warning";
export type CastIssueCode =
  | "duplicate-id"
  | "me-count"
  | "presence"
  | "missing-field"
  | "unknown-ref"
  | "self-ref"
  | "bad-color"
  | "bad-number"
  | "bad-range"
  | "exit-conflict"
  | "unused-field"
  | "unsorted-moves";
export interface CastIssue {
  readonly severity: Severity;
  readonly code: CastIssueCode;
  readonly path: string;
  readonly message: string;
}

export class CastError extends Error {
  readonly issues: readonly CastIssue[];
  constructor(issues: readonly CastIssue[]) {
    const errors = issues.filter((i) => i.severity === "error");
    super(
      `Invalid cast: ${errors.length} error(s). ` +
        errors.map((i) => `${i.path}: ${i.message}`).join("; "),
    );
    this.name = "CastError";
    this.issues = issues;
  }
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function validateCast(cast: CastInput): CastIssue[] {
  const issues: CastIssue[] = [];
  const add = (severity: Severity, code: CastIssueCode, path: string, message: string) =>
    issues.push({ severity, code, path, message });
  const num = (v: unknown, path: string) => {
    if (v !== undefined && !isNum(v)) add("error", "bad-number", path, "must be a finite number");
  };

  const top = cast as unknown as Record<string, unknown>;
  for (const key of ["seed", "clockSeconds", "preBirthSeconds"]) num(top[key], key);
  if (top.endAge === undefined) add("error", "missing-field", "endAge", "endAge is required");
  else num(top.endAge, "endAge");
  if (isNum(cast.endAge) && !(cast.endAge > 0))
    add("error", "bad-range", "endAge", "endAge must be > 0");
  const clock = cast.clockSeconds || 116;
  const pre = cast.preBirthSeconds || 2;
  if (isNum(clock) && isNum(pre) && !(clock > pre))
    add("error", "bad-range", "clockSeconds", "clockSeconds must be greater than preBirthSeconds");

  const ending = cast.ending as Partial<CastInput["ending"]> | undefined;
  const mode = (ending && ending.mode) || "star";
  if (!ending || typeof ending.title !== "string")
    add("error", "missing-field", "ending.title", "ending.title must be a string");
  if (
    !ending ||
    !Array.isArray(ending.lines) ||
    !ending.lines.every((s: unknown) => typeof s === "string")
  )
    add("error", "missing-field", "ending.lines", "ending.lines must be an array of strings");

  if (!Array.isArray(cast.people)) {
    add("error", "missing-field", "people", "people must be an array");
    return issues;
  }
  const people = cast.people as readonly LoosePerson[];

  const seen = new Set<string>();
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
    const isJoin = p.joins !== undefined;
    const isCross = p.cross !== undefined;
    const presence = Number(isFamily) + Number(isJoin) + Number(isCross);
    if (presence !== 1)
      add("error", "presence", at, "needs exactly one of family: true, joins, cross");

    if (typeof p.color !== "string" || !HEX.test(p.color))
      add("error", "bad-color", `${at}.color`, "color must be #RRGGBB");

    num(p.x, `${at}.x`);
    num(p.joins, `${at}.joins`);
    num(p.leaves, `${at}.leaves`);
    num(p.dies, `${at}.dies`);
    if (p.cross !== undefined) {
      num(p.cross[0], `${at}.cross[0]`);
      num(p.cross[1], `${at}.cross[1]`);
    }
    for (const [j, m] of (p.moves || []).entries()) {
      num(m[0], `${at}.moves[${j}][0]`);
      num(m[1], `${at}.moves[${j}][1]`);
      num(m[2], `${at}.moves[${j}][2]`);
    }
    if (p.star !== undefined) {
      num(p.star[0], `${at}.star[0]`);
      num(p.star[1], `${at}.star[1]`);
    }
    if (p.endPos !== undefined) {
      num(p.endPos[0], `${at}.endPos[0]`);
      num(p.endPos[1], `${at}.endPos[1]`);
    }

    if ((isFamily || isJoin) && p.x === undefined)
      add("error", "missing-field", `${at}.x`, "family and joining people need x");
    if (isJoin && p.enter === undefined)
      add("error", "missing-field", `${at}.enter`, "joining people need enter");
    if (isCross && p.dir === undefined)
      add("error", "missing-field", `${at}.dir`, "crossing people need dir");
    if (p.leaves !== undefined && p.exit === undefined)
      add("error", "missing-field", `${at}.exit`, "leaving people need exit");
    const selfStar = p.me === true && mode === "star";
    if (p.dies !== undefined && p.star === undefined && !selfStar)
      add("error", "missing-field", `${at}.star`, "people who become stars need star");

    if (p.enter !== undefined && p.enter !== "left" && p.enter !== "right") {
      if (p.enter === p.id) add("error", "self-ref", `${at}.enter`, "enter cannot be the person");
      else if (!ids.has(p.enter))
        add("error", "unknown-ref", `${at}.enter`, `unknown person "${p.enter}"`);
    }

    if (p.leaves !== undefined && p.dies !== undefined)
      add("error", "exit-conflict", at, "a person cannot both leave and become a star");
    else if (isCross && (p.leaves !== undefined || p.dies !== undefined))
      add("error", "exit-conflict", at, "crossing people cannot leave or become stars");

    if (isCross && isNum(p.cross?.[0]) && isNum(p.cross?.[1]) && !(p.cross[0] < p.cross[1]))
      add("error", "bad-range", `${at}.cross`, "cross[0] must be < cross[1]");
    if (p.bend !== undefined && p.bend !== -1 && p.bend !== 1)
      add("error", "bad-range", `${at}.bend`, "bend must be -1 or 1");

    if (p.endPos !== undefined && mode === "star")
      add("warning", "unused-field", `${at}.endPos`, "endPos is only used by the today ending");
    if (p.climb !== undefined && mode === "today")
      add("warning", "unused-field", `${at}.climb`, "climb is only used by the star ending");
    if (selfStar && p.dies !== undefined)
      add("warning", "unused-field", `${at}.dies`, "me becomes a star at endAge in star mode");

    let prev = -Infinity;
    for (const [j, m] of (p.moves || []).entries()) {
      if (m[0] < prev)
        add("warning", "unsorted-moves", `${at}.moves[${j}]`, "move ages should not decrease");
      if (m[2] !== undefined && !(m[2] > 0))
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
