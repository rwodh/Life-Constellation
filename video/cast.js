/* The cast. Every age is "my" age in years (born Nov 2002), which is what the camera follows.
 *
 * Person fields
 *   family: true            already there before I'm born, x = starting column
 *   joins: A, enter         arrives at age A from "left" | "right" | <id of a person> (born from them)
 *   cross: [a0, a1], dir    passes straight through, "ltr" or "rtl"
 *   leaves: A, exit         bends off the "left" | "right" edge at age A
 *   dies: A, bend, star     becomes a star: line bends sideways (-1 left / 1 right), spark rises to star [x, y]
 *   moves: [[age, x, dur]]  soft S-curve drifts to a new column (dur defaults to 0.8 years)
 *   endPos: [x, y]          "today" ending: where a living head settles in the constellation
 *   climb: true             "star" ending: keeps climbing past the now line (my child)
 */
window.LIFE = {
  seed: 20021102,
  endAge: 23.95, // today: Nov 2026
  clockSeconds: 116,
  preBirthSeconds: 2,
  ending: {
    // "today": everyone alive stays alive, the clock stops at endAge and the living heads form the constellation.
    // "star":   I become the last and biggest star at endAge; people with climb:true keep going.
    mode: "today",
    order: ["me", "sister", "mom", "grandma", "grandpa", "dad", "best", "me"],
    title: "Life is a journey",
    lines: ["Some walk with you for a while.", "Others stay in your sky forever."],
  },
  people: [
    { id: "grandpa", name: "Grandpa", color: "#FFA45C", family: true, x: 200,
      moves: [[0.3, 190, 1.5], [4.9, 170, 1.5], [15.9, 250, 1.0]], dies: 16.9, bend: -1, star: [540, 270] },
    { id: "grandma", name: "Grandma", color: "#C9A0FF", family: true, x: 330,
      moves: [[0.3, 310, 1.5], [4.9, 290, 1.5], [15.9, 360, 1.0], [17.2, 250, 1.2], [18.1, 240, 0.8], [18.9, 230], [20.0, 220, 1.5]],
      endPos: [220, 440] },
    { id: "mom", name: "Mom", color: "#FF7FA8", family: true, x: 520,
      moves: [[0.3, 440, 1.5], [4.9, 400, 1.5], [15.9, 460, 1.0], [17.2, 360, 1.2], [18.1, 340, 0.8]],
      endPos: [300, 680] },
    { id: "dad", name: "Dad", color: "#4D9BFF", family: true, x: 720,
      moves: [[0.3, 760, 1.5], [4.9, 790, 1.5], [15.9, 800, 1.0], [17.2, 700, 1.2], [18.1, 790, 0.8], [18.9, 810], [20.0, 720, 1.5]],
      endPos: [800, 470] },
    { id: "me", name: "Me", color: "#FFD36E", me: true, joins: 0, enter: "mom", x: 600,
      moves: [[4.9, 640, 1.5], [15.9, 680, 1.0], [17.2, 580, 1.2], [18.1, 560, 0.8], [18.9, 570], [20.0, 560, 1.5]] },
    { id: "sister", name: "Sister", color: "#6FE3C1", joins: 4.7, enter: "mom", x: 520,
      moves: [[15.9, 570, 1.0], [17.2, 470, 1.2], [18.1, 440, 0.8], [18.9, 450]],
      endPos: [380, 900] },

    { id: "child1", name: "Childhood friend", color: "#5CE1E6", cross: [9.3, 10.5], dir: "ltr" },
    { id: "child2", name: "Childhood friend", color: "#FFB38A", cross: [9.5, 10.7], dir: "rtl" },
    { id: "child3", name: "Childhood friend", color: "#F3A6FF", cross: [9.75, 10.95], dir: "ltr" },

    { id: "school1", name: "School friend", color: "#9DB4FF", cross: [15.0, 16.2], dir: "ltr" },
    { id: "school2", name: "School friend", color: "#5FD08A", cross: [15.2, 16.4], dir: "rtl" },
    { id: "school3", name: "School friend", color: "#E8CF9A", cross: [15.4, 16.6], dir: "ltr" },

    { id: "college1", name: "College friend", color: "#FF9F43", joins: 16.6, enter: "left", x: 130,
      leaves: 18.7, exit: "left" },
    { id: "college2", name: "College friend", color: "#B8F2FF", joins: 16.8, enter: "right", x: 920,
      moves: [[17.2, 820, 1.2], [18.1, 890, 0.8]], leaves: 18.7, exit: "right" },
    { id: "best", name: "Best friend", color: "#B6F25A", joins: 17.7, enter: "right", x: 960,
      moves: [[18.1, 990, 0.8], [18.9, 950], [20.0, 880, 1.5]], endPos: [850, 780] },
    { id: "firstlove", name: "First love", color: "#FF4F5E", joins: 18.5, enter: "right", x: 680,
      moves: [[18.9, 690]], leaves: 19.7, exit: "right" },
  ],
};
