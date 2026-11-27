/* Turns a hand-laid CastInput into a Timeline at test time (Handoff 2.3): strips every layout choice
 * and keeps ages, names, colours and the lines people branch from. No side hints. */
import type { CastInput, LoosePerson, PersonId } from "@lc/engine";
import type { Role, Timeline, TimelinePerson } from "@lc/model";

/** Roles for the owner's cast, by the ids already in video/cast.js. Everyone else is a friend. */
export const OWNER_ROLES: Readonly<Record<string, Role>> = {
  grandpa: "grandparent",
  grandma: "grandparent",
  mom: "parent",
  dad: "parent",
  me: "self",
  sister: "sibling",
  firstlove: "first-love",
};

export function timelineFromCast(
  cast: CastInput,
  roles: Readonly<Record<string, Role>> = OWNER_ROLES,
): Timeline {
  const roleOf = (id: PersonId): Role => (Object.hasOwn(roles, id) ? roles[id]! : "friend");
  const people = cast.people.map((src): TimelinePerson => {
    const p = src as LoosePerson & { id: string; name: string; color: `#${string}` };
    const from =
      p.enter !== undefined && p.enter !== "left" && p.enter !== "right" ? p.enter : undefined;
    const presence: TimelinePerson["presence"] = p.cross
      ? { kind: "cross", from: p.cross[0], to: p.cross[1] }
      : p.family
        ? { kind: "family" }
        : from === undefined
          ? { kind: "join", at: p.joins! }
          : { kind: "join", at: p.joins!, from };
    const exit: TimelinePerson["exit"] =
      p.leaves !== undefined
        ? { kind: "leaves", at: p.leaves }
        : p.dies !== undefined
          ? { kind: "star", at: p.dies }
          : { kind: "stays" };
    const parents = from !== undefined && roleOf(from) === "parent" ? [from] : [];
    return {
      id: p.id,
      name: p.name,
      color: p.color,
      role: p.me ? "self" : roleOf(p.id),
      presence,
      exit,
      parents,
    };
  });
  return {
    ownerId: cast.people.find((p) => (p as LoosePerson).me)!.id,
    endAge: cast.endAge,
    clockSeconds: cast.clockSeconds ?? 116,
    preBirthSeconds: cast.preBirthSeconds ?? 2,
    seed: cast.seed ?? 7,
    title: cast.ending.title,
    lines: [...cast.ending.lines],
    people,
  };
}
