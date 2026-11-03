/* A test-only placer (Handoff 2.1): turns a Timeline into a CastInput the engine accepts, with no
 * attempt at a good layout. Columns are evenly spaced in story order; the real layout is Handoff 2.3. */
import type { CastInput, PersonInput, Vec2 } from "@lc/engine";
import { constellationNodeIds, type Timeline } from "../../src/index.js";

export function naivePlace(timeline: Timeline): CastInput {
  const nodes = constellationNodeIds(timeline).filter((id) => id !== timeline.ownerId);
  const spot = (id: string): Vec2 => {
    const a = (2 * Math.PI * nodes.indexOf(id)) / Math.max(1, nodes.length);
    return [540 + 300 * Math.cos(a), 600 + 300 * Math.sin(a)];
  };
  const step = 870 / Math.max(1, timeline.people.length - 1);
  const people = timeline.people.map((p, i): PersonInput => {
    const common = { id: p.id, name: p.name, color: p.color };
    const x = 130 + i * step;
    if (p.presence.kind === "cross")
      return { ...common, cross: [p.presence.from, p.presence.to], dir: "ltr" };
    const presence =
      p.presence.kind === "family"
        ? { family: true as const, x }
        : { joins: p.presence.at, enter: p.presence.from ?? "left", x };
    if (p.role === "self") return { ...common, ...presence, me: true };
    if (p.exit.kind === "leaves")
      return { ...common, ...presence, leaves: p.exit.at, exit: "left" };
    if (p.exit.kind === "star")
      return { ...common, ...presence, dies: p.exit.at, star: spot(p.id) };
    return { ...common, ...presence, endPos: spot(p.id) };
  });
  return {
    seed: timeline.seed,
    endAge: timeline.endAge,
    clockSeconds: timeline.clockSeconds,
    preBirthSeconds: timeline.preBirthSeconds,
    ending: {
      mode: "today",
      order: [timeline.ownerId, ...nodes, timeline.ownerId],
      title: timeline.title,
      lines: timeline.lines,
    },
    people,
  };
}
