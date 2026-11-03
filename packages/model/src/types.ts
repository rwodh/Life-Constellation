/* The stored Story graph, version 1 (ADR-0010 §3, verbatim). Facts live in the graph; how the
 * constellation shows someone is a view hint. */

export type PersonId = string; // opaque; the app generates UUIDs
export type RelationshipId = string;
export interface PartialDate {
  year: number;
  month?: number; // 1–12; no day
}
export interface Person {
  id: PersonId;
  name: string;
  born?: PartialDate;
  died?: PartialDate;
}
export type RelationshipKind =
  | "parent" // a is a parent of b (directed). The editor's "child" preset is a parent edge from owner to child.
  | "grandparent" // a is a grandparent of b (directed). A shortcut the family tree can later refine into two parent edges.
  | "sibling"
  | "partner"
  | "friend"
  | "first-love"
  | "coworker"
  | "other"; // symmetric
export interface Relationship {
  id: RelationshipId;
  a: PersonId;
  b: PersonId;
  kind: RelationshipKind;
  since?: PartialDate;
  until?: PartialDate;
  untilKind?: "left" | "drifted";
}
export interface PersonHint {
  personId: PersonId;
  show?: "auto" | "cross" | "hidden"; // default "auto"
  side?: "left" | "right"; // where they enter/leave or cross from
  enterFrom?: PersonId; // whose line they branch from (overrides the default parent)
  color?: string; // #RRGGBB override of the palette colour
}
export interface Story {
  schemaVersion: 1;
  ownerId: PersonId;
  people: Person[]; // array order = the editor's order
  relationships: Relationship[];
  endMode: "today" | "whole-life"; // "whole-life" is rejected by compile in the MVP (ADR-0005)
  durationS: number; // target total length: 30, 60, 90 or 130 in the editor
  palette: string; // palette id; colours resolved by the caller
  title: string;
  lines: string[]; // 0–2 lines
  constellation: { hints: PersonHint[] };
}
