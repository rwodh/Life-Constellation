/* The compiled Timeline: everyone's ages relative to the owner, and what happens to them. No positions. */
import type { Hex, PersonId, Side } from "@lc/engine";

export type Role =
  | "self"
  | "grandparent"
  | "parent"
  | "sibling"
  | "partner"
  | "child"
  | "friend"
  | "first-love"
  | "coworker"
  | "other";
export type TimelinePresence =
  | { readonly kind: "family" } // there before the owner's birth
  | { readonly kind: "join"; readonly at: number; readonly from?: PersonId } // from: the line they branch from
  | { readonly kind: "cross"; readonly from: number; readonly to: number };
export type TimelineExit =
  | { readonly kind: "stays" }
  | { readonly kind: "leaves"; readonly at: number }
  | { readonly kind: "star"; readonly at: number };
export interface TimelinePerson {
  readonly id: PersonId;
  readonly name: string;
  readonly color: Hex;
  readonly role: Role;
  readonly presence: TimelinePresence;
  readonly exit: TimelineExit;
  readonly parents: readonly PersonId[]; // people in this timeline with a parent edge to this person, story order
  readonly side?: Side; // the user's side hint
}
export interface Timeline {
  readonly ownerId: PersonId;
  readonly endAge: number;
  readonly clockSeconds: number;
  readonly preBirthSeconds: number; // always 2
  readonly seed: number; // FNV-1a 32-bit of ownerId (no personal data in the seed)
  readonly title: string;
  readonly lines: readonly string[];
  readonly people: readonly TimelinePerson[]; // story order, owner included (role "self")
}
