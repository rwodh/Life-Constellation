/* The cast format the engine reads (v0 cast.js, typed). */

export type Hex = `#${string}`; // validated as #RRGGBB
export type PersonId = string;
export type Side = "left" | "right";
export type Vec2 = readonly [x: number, y: number];
export type RGB = readonly [r: number, g: number, b: number];
export type EndingMode = "today" | "star";
/** [age, toX, durYears?]. dur defaults to 1.4 when omitted or 0 (v0 `dur || 1.4`; the cast.js comment saying 0.8 is wrong). */
export type MoveInput = readonly [age: number, x: number, dur?: number];

interface PersonCommon {
  id: PersonId;
  name: string;
  color: Hex;
  me?: boolean;
  moves?: readonly MoveInput[];
  endPos?: Vec2; // "today" ending: where a living head settles
  climb?: boolean; // "star" ending: keeps climbing past the end
}
export type FamilyPresence = { family: true; x: number; joins?: undefined; cross?: undefined };
export type JoinPresence = {
  joins: number;
  enter: Side | PersonId;
  x: number;
  family?: undefined;
  cross?: undefined;
};
export type CrossPresence = {
  cross: readonly [from: number, to: number];
  dir: "ltr" | "rtl";
  family?: undefined;
  joins?: undefined;
};
export type Stays = { leaves?: undefined; dies?: undefined };
export type Leaves = { leaves: number; exit: Side; dies?: undefined };
export type BecomesStar = { dies: number; bend?: -1 | 1; star: Vec2; leaves?: undefined };
export type PersonInput = PersonCommon &
  (FamilyPresence | JoinPresence | CrossPresence) &
  (Stays | Leaves | BecomesStar);

export interface EndingInput {
  mode?: EndingMode; // default "star" (v0)
  order?: readonly PersonId[]; // constellation path; repeat the first id to close the loop
  title: string;
  lines: readonly string[];
}
export interface CastInput {
  seed?: number; // default 7
  endAge: number;
  clockSeconds?: number; // default 116
  preBirthSeconds?: number; // default 2
  ending: EndingInput; // required (v0's renderer needs title/lines)
  people: readonly PersonInput[];
}

/** Every person field as optional: how the core and validator read a person without narrowing the union. */
export interface LoosePerson {
  id?: unknown;
  name?: unknown;
  color?: unknown;
  me?: boolean;
  moves?: readonly MoveInput[];
  endPos?: Vec2;
  climb?: boolean;
  family?: boolean;
  x?: number;
  joins?: number;
  enter?: Side | PersonId;
  cross?: readonly [number, number];
  dir?: "ltr" | "rtl";
  leaves?: number;
  exit?: Side;
  dies?: number;
  bend?: -1 | 1;
  star?: Vec2;
}
