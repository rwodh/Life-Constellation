/* A today-mode cast whose ids and names are prototype-sensitive keys (ADR-0009, Q7). Generic, no deaths. */
import type { CastInput } from "../../src/index.js";

export const PROTOTYPE_KEYS = [
  "constructor",
  "toString",
  "valueOf",
  "hasOwnProperty",
  "__proto__",
] as const;

export const prototypeKeysCast: CastInput = {
  seed: 5,
  endAge: 20,
  clockSeconds: 40,
  preBirthSeconds: 2,
  ending: { mode: "today", order: [], title: "Life is a journey", lines: ["One.", "Two."] },
  people: [
    { id: "me", name: "Me", color: "#FFD36E", me: true, joins: 0, enter: "left", x: 560 },
    ...PROTOTYPE_KEYS.map((key, i) => ({
      id: key,
      name: key,
      color: "#9DB4FF" as const,
      family: true as const,
      x: [160, 330, 760, 900, 990][i]!,
    })),
  ],
};
