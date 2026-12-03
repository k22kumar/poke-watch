# SH4: Shape system: objects that change (walk 3)

**Type:** production implementation behind the shape system's default-off switch (D32 item 7). It ends "ready to
play" for the owner's walk 3.

**Written:** 2026-12-03, main 57c7f22. SH0 refines this brief from its design before the task starts (D24); start only
from the refined brief.

**Assumes:** D31, D32 (item 2); SH0 (docs/SHAPES.md); SH3 merged; any architectural problem from walk 2 fixed first.

## Goal

The owner's words (2026-12-03, D32 G2): "The first step must demonstrate that environmental objects can retain
independent identities and undergo runtime changes without rebuilding the entire map. [...] The objective is to
validate architectural extensibility and correctness, not to deliver complete environmental gameplay mechanics."

## Scope

1. **Identity and lifecycle** as SH0 designs them: each object's stable id, its category (terrain, static decoration,
   interactive) as an optimisation hint only.
2. **A minimal proof** with a few test objects on the test ground: move, turn, change shape, change state, remove.
   Developer controls trigger each change on the dev page; a scripted scenario triggers the same changes in the sim.
3. **In step:** collision, navigation (only the tiles a change touches), sight and shots, the camera's probes and the
   drawing all follow each change on the same tick; deterministic: a replay scenario with changes reproduces exactly.
4. **Tests and checks:** the scenario, a test per change kind (a body standing on a moved object, a path through a
   removed one, a shot past a turned one), the benchmark for one change's rebuild time, frames looked at.

## Out of scope

Destruction mechanics, elemental reactions, the environmental interaction system, general physics simulation (D32 item
2), water, tall grass hiding.

## What to look for (walk 3)

- When a rock moves, turns or disappears, do you, your shots and enemies react to where it now is, at once?
- Any hitch or stutter when a change happens?
- Does anything still bump into the old shape?

## Gate profile

`full`, with the new scenario recorded as a planned addition.

## Stop conditions

As SH2. Also: a change that needs a whole-map rebuild, or that cannot stay deterministic within SH0's design.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md).

Set the row to its end state on the branch.
