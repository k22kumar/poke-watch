# EG: Movement on rock edges

**Type:** production implementation (bug fix). Start with the `diagnosing-bugs` loop: a deterministic repro before any
fix.

**Written:** 2026-12-02, main 1ad9277.

**Assumes:** D1, D2; S1 O1–O9 and F34 (the step rule); I1b (docs/OVERHAUL_3D.md "Movement (I1b)"); I1c;
`docs/DESIGN.md` Movement row (played-changes).

## Goal

The owner's words (2026-12-02, after playing `?mesh=range`):

> Jumping onto the edges of rocks from the side sometimes causes unexpected camera behaviour. It also feels like the
> Pokémon occasionally slides off the rock, although this needs further investigation.
>
> Review camera behaviour and movement when jumping onto, landing on, and moving along the edges of rocks. Both should
> feel stable and predictable.

This task takes the movement half. Task CT takes the camera half.

## Scope

1. Reproduce, headless on the 3D range with scripted input: jump onto a rock's edge from the side, land on the edge,
   stand still and walk along the edge. Use several species, at least one per size class (docs/SIZING.md).
2. Find out whether the body slides, and why. Suspects:
   - the controller's ground snap or slope limit at a box corner;
   - the step rule catching the edge;
   - a difference between the drawn rock and its collision. G1b draws rocks faceted inside their box, so the visible
     edge is inside the collision edge, and a body can stand on what looks like air or seem to slip.
3. Fix what is a movement fault. Record a measurable acceptance (D10). For example: a body that lands with its centre
   over a top stays within a set drift over a set time with no input, and a body walking along an edge falls only after
   its centre passes the edge.
4. Pin each fix with a test beside `tests/locomotion.test.ts` or `tests/physics.test.ts`.
5. If the cause is the drawn-against-collision difference, do not change the rock collision. Record it for G0b's first
   step (natural shapes with matching collision, docs/NATURAL_ENVIRONMENTS.md question 1), and say so in the report.

## Out of scope

- The camera (task CT).
- Natural rock collision (G0b's steps, waiting on the owner's review).
- Movement feel values, such as run speed and jump height: task BR makes them editable.
- The tile game (frozen, D8).

## Records to read

- docs/LOCOMOTION.md.
- docs/OVERHAUL_3D.md "Physics (I1a)", "Movement (I1b)" and "Actors (I1c)".
- docs/spikes/S1-physics.md O1–O9.
- docs/RENDER3D.md "The 3D range (G1b)" (rocks faceted inside their box).
- docs/NATURAL_ENVIRONMENTS.md part 9, question 1.

## Open questions

- **Decide now:** none known. A fix that changes how a Pokémon moves in a way a player would notice, beyond removing the
  slide, is an owner question.
- **Can wait:** the natural rock collision (G0b).
- **Needs play:** the owner jumps onto and walks along rock edges. Look for: no slide, and landing where it looks like
  you landed.

## Gate profile

`movement`. Flag-off hashes stay as recorded. A `-rapier` or `-3d` scenario that moves is a stop unless this task's fix
names it (D8: re-record once, with the reason in the commit).

## Stop conditions

- A fix needs a change to the step rule or another recorded movement decision.
- A replay moves for a reason the fix does not name.
- A new TRAPPED appears in the both-flags stuckwatch.

## Lanes

Sim lane. Never run it beside another sim task. It runs before BR and PC.

## F-number note

Take the next free numbers across `main` and the branches in flight. On 2026-12-02 they were F176 and D29.

Set the row to its end state on the branch.
