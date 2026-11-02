/* A small valid today-mode cast with generic roles, used by the validation tests. */
import type { CastInput } from "../../src/index.js";

export const minimal: CastInput = {
  seed: 3,
  endAge: 20,
  clockSeconds: 40,
  preBirthSeconds: 2,
  ending: {
    mode: "today",
    order: ["me", "parent", "friend", "me"],
    title: "Life is a journey",
    lines: ["Line one.", "Line two."],
  },
  people: [
    {
      id: "elder",
      name: "Grandparent",
      color: "#FFA45C",
      family: true,
      x: 220,
      dies: 8,
      star: [400, 300],
    },
    { id: "parent", name: "Parent", color: "#FF7FA8", family: true, x: 420, endPos: [300, 600] },
    {
      id: "me",
      name: "Me",
      color: "#FFD36E",
      me: true,
      joins: 0,
      enter: "parent",
      x: 560,
      moves: [[10, 600, 1.2]],
    },
    {
      id: "friend",
      name: "Friend",
      color: "#B6F25A",
      joins: 12,
      enter: "right",
      x: 800,
      endPos: [800, 600],
    },
    {
      id: "mover",
      name: "Classmate",
      color: "#FF9F43",
      joins: 6,
      enter: "left",
      x: 150,
      leaves: 9,
      exit: "left",
    },
    { id: "passer", name: "Neighbour", color: "#5CE1E6", cross: [4, 5], dir: "ltr" },
  ],
};
