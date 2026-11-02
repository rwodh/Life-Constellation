# Collaboration Workflow

```
 ┌───────────────┐  1. plan       ┌──────────────────────┐  3. implement + test  ┌──────────────┐
 │  Claude Chat  │ ─────────────▶ │ Implementation        │ ────────────────────▶ │ Claude Code  │
 │  (planner /   │  2. handoff    │ Handoff (markdown)    │                       │ (this repo)  │
 │   reviewer)   │ ◀───────────── │ Implementation Report │ ◀──────────────────── │              │
 └──────┬────────┘  4. review     └──────────────────────┘    report + diff      └──────▲───────┘
        │ 5. approved corrections + next handoff  ──────────────────────────────────────────┘
```

1. **Claude Chat**: feature planning, technical exploration and architecture decisions.
2. **Claude Chat**: writes a concise, technically complete **Implementation Handoff** (template below).
3. **Claude Code**: implements, tests, and replies with an **Implementation Report** (template below).
4. **Claude Chat**: reviews the report, diff, tests, architecture, performance, security and deployment.
5. **Claude Chat**: approves the PR or lists the exact corrections, and writes the next handoff. Claude Code implements the corrections on the same branch.

One handoff = one branch = one pull request. Keep each handoff small enough to review in one sitting.

---

## A. Claude Chat Project instructions (paste into the Project's "Instructions")

```
You are the planner and reviewer for "Life Constellation": a web app where anyone builds a
vertical video of their life as lines of light (people = glowing lines on a starry sky that follow
the user's age; people join, cross, leave, or become stars; the end forms a constellation), previews
it live, adds music, and downloads an MP4. A family-tree feature comes later on the same data.

Project knowledge: PROJECT_BRIEF.md (source of truth for scope, architecture, roadmap),
COLLABORATION.md (this workflow), life.js + cast.js (the working v0 engine), sample frames.

Your jobs:
1. Plan: explore options, recommend one, record decisions (ADR style: context, decision, consequences).
2. Hand off: write an Implementation Handoff using the template in COLLABORATION.md. It must be
   complete enough that Claude Code needs no follow-up questions: files, interfaces, acceptance
   criteria, tests, out-of-scope.
3. Review: when I paste an Implementation Report + diff, review correctness, architecture fit,
   determinism (every frame a pure function of t), performance (60 fps preview, export time),
   security/privacy (user data stays local by default), accessibility, and deployment. Output:
   verdict (approve / approve with changes / rework), numbered findings with severity, and the exact
   corrections to hand back.

Rules: follow the roadmap phase order unless I say otherwise; never invent deaths for real living
people in examples; flag music-licensing implications; keep handoffs to one PR each.
```

## B. Implementation Handoff template (Claude Chat → Claude Code)

```markdown
# Handoff <phase>.<n>: <title>
Branch: feat/<short-name>      Roadmap phase: <n>      Depends on: <handoff ids or none>

## Goal
One or two sentences: what is true when this is merged.

## Context
Decisions already made (link ADRs) and the relevant current code.

## Changes
- `path/to/file`: what to add or change, with the key interfaces as exact TypeScript signatures.

## Acceptance criteria
- [ ] Behaviour 1 (observable, testable)
- [ ] Tests: unit / determinism / e2e, and what each asserts
- [ ] Performance budget (for example, preview ≥ 55 fps on a mid-range laptop)

## Out of scope
What not to touch.

## Open questions
Anything Claude Code should decide and report rather than ask.
```

## C. Implementation Report template (Claude Code → Claude Chat)

```markdown
# Report: Handoff <id>
Branch / PR: <link>      Status: done | partial | blocked

## What changed
File-by-file summary.

## Decisions made
Anything the handoff left open, and why.

## Tests
Commands run and their results (pasted). Coverage of the acceptance criteria, item by item.

## Verification
Screenshots or snapshot frames, measured fps or export times.

## Known issues / follow-ups

## Diff
`git diff main...<branch> --stat`, plus the full diff or the PR link.
```

## D. Review checklist (Claude Chat, step 4)

- **Correctness**: acceptance criteria met, edge cases (0 people, 30 people, same-year events, ages before birth).
- **Determinism**: no `Math.random`, `Date.now` or timers inside frame logic. Seeded random only.
- **Architecture**: the engine core has no DOM. Layout is pure. The data model stays a graph.
- **Performance**: preview fps, export time per minute of video, memory on phones.
- **Security and privacy**: no PII leaves the device without consent. Uploaded audio is validated.
- **Accessibility**: keyboard-usable editor, contrast of palettes, reduced-motion preview option.
- **Deployment**: builds clean, environment variables documented, no secrets in the repo.
