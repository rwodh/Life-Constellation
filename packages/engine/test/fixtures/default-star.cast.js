/* The cast. Every age is "my" age in years, which is what the camera follows.
 * This is the DEFAULT cast (a whole life to 85, "star" ending). Replace it with the user's people.
 *
 * Person fields
 *   family: true            already there before I'm born, x = starting column
 *   joins: A, enter         arrives at age A from "left" | "right" | <id of a person> (born from them)
 *   cross: [a0, a1], dir    passes straight through, "ltr" or "rtl" (about 0.8-1.2 years reads well)
 *   leaves: A, exit         bends off the "left" | "right" edge at age A
 *   dies: A, bend, star     becomes a star: line bends sideways (-1 left / 1 right), spark rises to star [x, y]
 *   moves: [[age, x, dur]]  soft S-curve drift to a new column (dur defaults to 1.4 years)
 *   endPos: [x, y]          "today" ending only: where a living head settles in the constellation
 *   climb: true             "star" ending only: keeps climbing past the now line (my child)
 *
 * Screen: 1080 x 1920, now line at y = 998, age axis on the left, keep columns between 130 and 1000,
 * at least ~110 px apart. Stars and endPos go in the top half (y 220-950); the title sits at y = 1440.
 */
window.LIFE = {
  seed: 7,
  endAge: 85,
  clockSeconds: 116,
  preBirthSeconds: 2,
  ending: {
    // "star":  I become the last and biggest star at endAge; people with climb:true keep going.
    // "today": everyone alive stays alive, the clock stops at endAge (today) and the living heads
    //          drift to their endPos to form the constellation with the stars.
    mode: "star",
    // Closed loop of ids; place the stars / endPos around it in this order so no lines cross.
    order: ["me", "wife", "mom", "grandma", "grandpa", "dad", "me"],
    title: "Life is a journey",
    lines: ["Some walk with you for a while.", "Others stay in your sky forever."],
  },
  people: [
    { id: "grandpa", name: "Grandpa", color: "#FFA45C", family: true, x: 200,
      moves: [[0.3, 190, 1.5]], dies: 12, bend: -1, star: [520, 240] },
    { id: "grandma", name: "Grandma", color: "#C9A0FF", family: true, x: 330,
      moves: [[0.3, 300, 1.5], [12.5, 250, 1.5]], dies: 21, bend: -1, star: [260, 380] },
    { id: "mom", name: "Mom", color: "#FF7FA8", family: true, x: 500,
      moves: [[0.3, 420, 1.5], [21.5, 330, 1.5]], dies: 62, bend: -1, star: [190, 620] },
    { id: "dad", name: "Dad", color: "#4D9BFF", family: true, x: 700,
      moves: [[0.3, 720, 1.5], [26.3, 880, 1.5]], dies: 58, bend: 1, star: [820, 450] },
    { id: "me", name: "Me", color: "#FFD36E", me: true, joins: 0, enter: "mom", x: 560,
      moves: [[21.5, 500, 1.5], [62.5, 540, 2]] },

    { id: "kg", name: "Kindergarten friend", color: "#5CE1E6", cross: [4.4, 5.3], dir: "ltr" },
    { id: "childhood", name: "Childhood friend", color: "#FFB38A", joins: 6, enter: "right", x: 860,
      leaves: 11, exit: "right" },
    { id: "grade", name: "Grade school friend", color: "#F3A6FF", cross: [8, 8.9], dir: "rtl" },
    { id: "middle", name: "Middle school friend", color: "#9DB4FF", cross: [12.6, 13.5], dir: "ltr" },
    { id: "high", name: "High school friend", color: "#5FD08A", cross: [14.6, 15.5], dir: "rtl" },
    { id: "firstlove", name: "First love", color: "#FF4F5E", joins: 16, enter: "right", x: 640,
      leaves: 18.2, exit: "right" },
    { id: "college", name: "College friend", color: "#FF9F43", joins: 19, enter: "left", x: 170,
      leaves: 23, exit: "left" },
    { id: "coworker", name: "Coworker", color: "#E8CF9A", cross: [25.5, 26.4], dir: "ltr" },
    { id: "wife", name: "Wife", color: "#FF8AD8", joins: 28, enter: "right", x: 680,
      moves: [[58.5, 760, 2]], dies: 80, bend: 1, star: [300, 850] },
    { id: "son", name: "Son", color: "#7FE8FF", joins: 31, enter: "wife", x: 780,
      moves: [[58.5, 880, 2]], climb: true },
  ],
};
