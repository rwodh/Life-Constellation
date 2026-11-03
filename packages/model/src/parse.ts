/* Structural parsing of untrusted stories (IndexedDB, imported files), then validateStory. */
import type {
  PartialDate,
  Person,
  PersonHint,
  Relationship,
  RelationshipKind,
  Story,
} from "./types.js";
import { pushIssue, validateStory, type StoryIssue } from "./validate.js";

export const STORY_SCHEMA_VERSION = 1;

type Raw = Readonly<Record<string, unknown>>;

const KINDS: ReadonlySet<string> = new Set<RelationshipKind>([
  "parent",
  "grandparent",
  "sibling",
  "partner",
  "friend",
  "first-love",
  "coworker",
  "other",
]);
const UNTIL_KINDS: ReadonlySet<string> = new Set(["left", "drifted"]);
const END_MODES: ReadonlySet<string> = new Set(["today", "whole-life"]);

const STORY_FIELDS = [
  "schemaVersion",
  "ownerId",
  "people",
  "relationships",
  "endMode",
  "durationS",
  "palette",
  "title",
  "lines",
  "constellation",
];
const PERSON_FIELDS = ["id", "name", "born", "died"];
const DATE_FIELDS = ["year", "month"];
const REL_FIELDS = ["id", "a", "b", "kind", "since", "until", "untilKind"];
const HINT_FIELDS = ["personId", "show", "side", "enterFrom", "color"];
const CONSTELLATION_FIELDS = ["hints"];

const join = (path: string, key: string) => (path ? `${path}.${key}` : key);
const describe = (v: unknown) => (v === null ? "null" : Array.isArray(v) ? "an array" : typeof v);

/** Reads fields from untrusted data. Only own properties count, so inherited keys such as
 * "toString" are never mistaken for data (ADR-0009 rule 3). */
class Reader {
  readonly issues: StoryIssue[] = [];
  errors = 0;

  bad(path: string, message: string): undefined {
    pushIssue(this.issues, "error", "bad-structure", path, message);
    this.errors++;
    return undefined;
  }

  /** A plain object; unknown fields are reported and dropped. */
  object(v: unknown, path: string, fields: readonly string[], what: string): Raw | undefined {
    if (v === null || typeof v !== "object" || Array.isArray(v))
      return this.bad(path, `${what} must be an object, not ${describe(v)}.`);
    for (const key of Object.keys(v)) {
      if (!fields.includes(key))
        pushIssue(
          this.issues,
          "warning",
          "unknown-field",
          join(path, key),
          `Ignored the unknown field "${key}".`,
        );
    }
    return v as Raw;
  }

  field(o: Raw, key: string): unknown {
    return Object.hasOwn(o, key) ? o[key] : undefined;
  }

  string(o: Raw, key: string, path: string): string | undefined {
    const v = this.field(o, key);
    return typeof v === "string" ? v : this.bad(join(path, key), `${key} must be a string.`);
  }

  optString(o: Raw, key: string, path: string): string | undefined {
    return this.field(o, key) === undefined ? undefined : this.string(o, key, path);
  }

  number(o: Raw, key: string, path: string): number | undefined {
    const v = this.field(o, key);
    return typeof v === "number" ? v : this.bad(join(path, key), `${key} must be a number.`);
  }

  oneOf(o: Raw, key: string, path: string, allowed: ReadonlySet<string>): string | undefined {
    const v = this.field(o, key);
    return typeof v === "string" && allowed.has(v)
      ? v
      : this.bad(join(path, key), `${key} must be one of ${[...allowed].join(", ")}.`);
  }

  array(o: Raw, key: string, path: string): readonly unknown[] | undefined {
    const v = this.field(o, key);
    return Array.isArray(v) ? v : this.bad(join(path, key), `${key} must be an array.`);
  }

  date(o: Raw, key: string, path: string): PartialDate | undefined {
    const v = this.field(o, key);
    if (v === undefined) return undefined;
    const at = join(path, key);
    const d = this.object(v, at, DATE_FIELDS, key);
    if (!d) return undefined;
    const year = this.number(d, "year", at);
    const month = this.field(d, "month") === undefined ? undefined : this.number(d, "month", at);
    if (year === undefined) return undefined;
    return month === undefined ? { year } : { year, month };
  }
}

function readPerson(r: Reader, v: unknown, path: string): Person | undefined {
  const o = r.object(v, path, PERSON_FIELDS, "A person");
  if (!o) return undefined;
  const id = r.string(o, "id", path);
  const name = r.string(o, "name", path);
  const born = r.date(o, "born", path);
  const died = r.date(o, "died", path);
  if (id === undefined || name === undefined) return undefined;
  const p: Person = { id, name };
  if (born) p.born = born;
  if (died) p.died = died;
  return p;
}

function readRelationship(r: Reader, v: unknown, path: string): Relationship | undefined {
  const o = r.object(v, path, REL_FIELDS, "A relationship");
  if (!o) return undefined;
  const id = r.string(o, "id", path);
  const a = r.string(o, "a", path);
  const b = r.string(o, "b", path);
  const kind = r.oneOf(o, "kind", path, KINDS) as RelationshipKind | undefined;
  const since = r.date(o, "since", path);
  const until = r.date(o, "until", path);
  const untilKind =
    r.field(o, "untilKind") === undefined
      ? undefined
      : (r.oneOf(o, "untilKind", path, UNTIL_KINDS) as Relationship["untilKind"]);
  if (id === undefined || a === undefined || b === undefined || kind === undefined)
    return undefined;
  const rel: Relationship = { id, a, b, kind };
  if (since) rel.since = since;
  if (until) rel.until = until;
  if (untilKind) rel.untilKind = untilKind;
  return rel;
}

function readHint(r: Reader, v: unknown, path: string): PersonHint | undefined {
  const o = r.object(v, path, HINT_FIELDS, "A hint");
  if (!o) return undefined;
  const personId = r.string(o, "personId", path);
  // show and side values are checked by validateStory (bad-hint); here only their type.
  const show = r.optString(o, "show", path);
  const side = r.optString(o, "side", path);
  const enterFrom = r.optString(o, "enterFrom", path);
  const color = r.optString(o, "color", path);
  if (personId === undefined) return undefined;
  const h: PersonHint = { personId };
  if (show !== undefined) h.show = show as PersonHint["show"];
  if (side !== undefined) h.side = side as PersonHint["side"];
  if (enterFrom !== undefined) h.enterFrom = enterFrom;
  if (color !== undefined) h.color = color;
  return h;
}

function readList<T>(
  r: Reader,
  o: Raw,
  key: string,
  path: string,
  read: (r: Reader, v: unknown, path: string) => T | undefined,
): T[] {
  const out: T[] = [];
  const list = r.array(o, key, path);
  for (const [i, v] of (list ?? []).entries()) {
    const item = read(r, v, `${join(path, key)}[${i}]`);
    if (item !== undefined) out.push(item);
  }
  return out;
}

/** Structural check of untrusted data (IndexedDB, imported files): every field's type, then migration.
 *  Returns a fresh plain copy (never the input's objects) or null with issues. Unknown fields are dropped with an
 *  "unknown-field" warning. schemaVersion missing or > 1 → "unsupported-version" error. */
export function parseStory(raw: unknown): {
  readonly story: Story | null;
  readonly issues: readonly StoryIssue[];
} {
  const r = new Reader();
  const o = r.object(raw, "", STORY_FIELDS, "A story");
  if (!o) return { story: null, issues: r.issues };

  // Migrations run here, one version at a time; version 1 is the first, so there are none yet.
  const version = r.field(o, "schemaVersion");
  if (version !== STORY_SCHEMA_VERSION) {
    const message =
      version === undefined
        ? "This file has no schemaVersion, so it can't be read safely."
        : typeof version === "number" && version > STORY_SCHEMA_VERSION
          ? `This story was saved by a newer version (schema ${version}); update the app to open it.`
          : `Unknown schemaVersion ${JSON.stringify(version)}.`;
    pushIssue(r.issues, "error", "unsupported-version", "schemaVersion", message);
    return { story: null, issues: r.issues };
  }

  const ownerId = r.string(o, "ownerId", "");
  const people = readList(r, o, "people", "", readPerson);
  const relationships = readList(r, o, "relationships", "", readRelationship);
  const endMode = r.oneOf(o, "endMode", "", END_MODES) as Story["endMode"] | undefined;
  const durationS = r.number(o, "durationS", "");
  const palette = r.string(o, "palette", "");
  const title = r.string(o, "title", "");
  const lines: string[] = [];
  for (const [i, v] of (r.array(o, "lines", "") ?? []).entries()) {
    if (typeof v === "string") lines.push(v);
    else r.bad(`lines[${i}]`, "Each line must be a string.");
  }
  let hints: PersonHint[] = [];
  const c = r.field(o, "constellation");
  const constellation = r.object(c, "constellation", CONSTELLATION_FIELDS, "constellation");
  if (constellation) hints = readList(r, constellation, "hints", "constellation", readHint);

  if (r.errors > 0) return { story: null, issues: r.issues };
  const story: Story = {
    schemaVersion: STORY_SCHEMA_VERSION,
    ownerId: ownerId!,
    people,
    relationships,
    endMode: endMode!,
    durationS: durationS!,
    palette: palette!,
    title: title!,
    lines,
    constellation: { hints },
  };
  return { story, issues: [...r.issues, ...validateStory(story)] };
}
