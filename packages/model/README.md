# @lc/model

The Story graph and its compile step (ADR-0010). A `Story` is what the user said: people, dates,
relationships, and view hints. `compileTimeline` turns it into a `Timeline`: everyone's ages relative to the
owner, what happens to them, and the clock length. There are no positions yet; `@lc/layout` (Handoff 2.3)
turns a `Timeline` into the engine's `CastInput`.

```
raw data ──parseStory──▶ Story ──compileTimeline(story, { asOf, palette })──▶ Timeline ──layoutTimeline──▶ CastInput
            (structure)          (runs validateStory first)                     (@lc/layout)
```

Every stage is pure. "Today" is the caller's `asOf`: nothing here reads the clock (the determinism lint covers
`src/`). The only runtime dependency is `@lc/engine`, for `endingSeconds` and its types. `src/` type-checks
without the DOM lib (`tsconfig.core.json`).

## API

```ts
import { parseStory, validateStory, compileTimeline, constellationNodeIds } from "@lc/model";

const { story, issues } = parseStory(JSON.parse(text)); // null story on structural errors
const result = compileTimeline(story!, { asOf: { year: 2026, month: 11 }, palette });
if (result.timeline) layoutTimeline(result.timeline, { measure }); // Handoff 2.3
```

- `parseStory(raw: unknown)`: checks every field's type of untrusted data (IndexedDB, imported files), drops
  unknown fields with an `unknown-field` warning, and returns a fresh plain copy that shares no objects with the
  input. `story` is `null` when the structure is wrong (`bad-structure`) or the version isn't 1
  (`unsupported-version`). Otherwise it also runs `validateStory` and returns the story even when that finds
  errors, so a broken draft can still be opened and fixed.
- `validateStory(story)`: the semantic rules below. Pure; needs no "today".
- `compileTimeline(story, options)`: `validateStory`, then the compile rules. `timeline` is `null` when any
  issue is an error. The timeline is fresh, deep-frozen, plain data (equal to its JSON round trip).
- `constellationNodeIds(timeline)`: the owner, every star, and every non-crossing person who stays, in timeline
  order. Their count is `nSeg` for the clock.
- `position(date)`, `age(date, born)`: a date is `year + (month − 0.5) / 12`, or `year + 0.5` without a month.

## Compile rules

See ADR-0010 and Handoff 2.1 for the full text. `END = age(asOf, owner.born)`.

1. `endMode: "whole-life"` → `unsupported-mode` (ADR-0005).
2. Shown: the owner, plus everyone with a relationship to the owner whose hint isn't `hidden`.
3. Role from that relationship: a parent edge to the owner → `parent`, from the owner → `child`; otherwise the kind.
4. Presence: the owner joins at 0. `show: "cross"` → a crossing of 0.8–1.6 years from `since`. Parents and
   grandparents are `family`. Siblings and children join at birth (or are `family` if born before the owner).
   Partners and the social kinds join at `since` (or are `family` if it's before the owner's birth).
5. Exit: leaves at `until`, becomes a star at `died` (whichever is first), otherwise stays. Died before the
   owner was born → left out with a warning.
6. A joiner's `from` line: the `enterFrom` hint, which must be present at the join age; otherwise, for the
   owner, siblings and children, the first shown parent (story order) whose line is there at that age.
7. Colour: the hint colour, else `palette[k % length]` (k counts shown non-owner people); the owner gets
   `ownerColor` (default `#FFD36E`).
8. Clock: `clockSeconds = durationS − endingSeconds(nodes)`.
9. Story order; `seed` is FNV-1a 32-bit of the UTF-8 `ownerId`; names are trimmed.

## Issue codes

| Code | Sev. | From | When |
|---|---|---|---|
| `bad-structure` | error | parse | a field has the wrong type, an enum value is unknown, or the root isn't an object |
| `unsupported-version` | error | parse | `schemaVersion` isn't 1 (missing, newer, or not a number) |
| `unknown-field` | warning | parse | a field the schema doesn't know; it is dropped |
| `duplicate-id` | error | validate | a person or relationship id is empty or repeated; more than one hint per person |
| `unknown-ref` | error | validate | `ownerId`, a relationship end, a hint's `personId` or `enterFrom` doesn't exist |
| `self-relationship` | error | validate | `a === b` |
| `duplicate-relationship` | error | validate | two relationships for one pair of people |
| `parent-cycle` | error | validate | parent edges loop (names only the people on the loop) |
| `bad-date` | error | validate, compile | year not an integer 1800–2200, or month not 1–12 (compile: `asOf`) |
| `date-order` | error | validate, compile | born after died, since after until, `untilKind` without `until`; compile: a parent born after the owner, a crossing before birth |
| `bad-name` | error | validate | trimmed name not 1–40 characters, or a control character |
| `bad-text` | error | validate | title > 60 characters, > 2 lines, a line > 80, or a control character |
| `bad-color` | error | validate, compile | a hint colour, a palette entry or `ownerColor` isn't `#RRGGBB`; an empty palette |
| `bad-duration` | error | validate | `durationS` not finite or outside 20–180 |
| `bad-hint` | error | validate | unknown `show` or `side`, `enterFrom` is the person, the owner hidden or crossing |
| `owner-invalid` | error | validate, compile | the owner has no birth date or has died; compile: the owner isn't 1–120 today |
| `unsupported-relationship` | error | validate | a grandparent edge from the owner (grandchildren) |
| `missing-born` | error | validate | a child of the owner without a birth date |
| `missing-since` | error | validate | a partner or social relationship with the owner without `since` |
| `cross-not-allowed` | error | validate | `show: "cross"` for a parent, grandparent, sibling or child |
| `too-many-people` | error | validate | more than 60 people |
| `not-shown` | info | validate | a person with no relationship to the owner |
| `unsupported-mode` | error | compile | `endMode: "whole-life"` |
| `future-date` | error | compile | a join (`born` for siblings and children, otherwise `since`), a death or an end after today |
| `died-before-owner` | warning | compile | died before the owner was born: not shown yet |
| `too-short` | error | compile | a join and an exit < 1 year apart (show them as a crosser), or a clock < 8 s |
| `enter-from-absent` | error | compile | the `enterFrom` line isn't shown, is a crosser, isn't there at the join age, or branches in a loop |
| `near-today` | error / warning | compile | error: a crossing would run past today; warning: a join or exit within 0.3 years of today |
| `fast-clock` | warning | compile | fewer than 0.6 clock seconds per year |

## Tests

`pnpm --filter @lc/model test` (Node, with coverage: ≥ 90 % lines and ≥ 85 % branches per file).

- `test/fixtures/synthetic-family.ts`: the second Phase 2 reference story. Fictional, generic roles, crowded
  at ages 17–19; Handoffs 2.2 and 2.3 use it too.
- `test/helpers/naive-place.ts`: a test-only placer that proves a `Timeline` works with the engine.
