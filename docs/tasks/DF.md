# DF: two drawing faults

- **Type:** production implementation (drawing only).
- **Written:** 2027-01-01, main df6a4b1.
- **Assumes:** D69, D57, D67, D85; docs/CAMERA.md "The game's camera"; docs/RENDER3D.md.
- **Model:** Opus 5.6 at effort medium.

## Goal

The picture follows the body in a jump, and a pause never hides the Pokémon.

## What is known

Both faults were confirmed by reading the code. Recipes: [docs/research/fault-recipes.md](../research/fault-recipes.md) sections 6 and 7.

1. **In every jump, the picture moves at about twice the speed of the body at take-off and landing** (`smoothLift` in `src/render/airfeet.ts`). All 58 playable bodies do it. It also makes 14 of them 10 to 40 % see-through in
   a plain jump.
2. **A pause just after a hit can hide the Pokémon for the whole pause.** The blink after a hit reads the drawing clock, and the clock stands still in a pause (`blink` in `src/render/renderer.ts`, the still frames in
   `src/main.ts`).

## Scope

1. **First step:** repeat both on the current `main`, and write down the numbers.
2. **The jump.** Near the ground the picture moves as the body does. Off an edge, the drawn bottom still never goes up. At a top's edge, the lowest drawn row still ends at the edge (task TW1-R).
3. **The pause.** In a still frame the Pokémon is drawn. The blink in play stays as it is.
4. **A test for each,** which fails before the repair.

## Out of scope

The camera's maths (F374). The clear crosshair (CC). Hit shapes that follow a raised picture (F379). The look of the blink.

## Data

None expected. If the repair of the jump needs a new number, it goes beside `FRAMING.airFeet`.

## Records to read

- docs/CAMERA.md (the air and the feet); docs/tasks/TW3-P.md, docs/tasks/TW1-R.md and docs/tasks/QM8.md, the parts on the lift and on still frames.
- `tests/airfeet.test.ts`, `tests/stillgate.test.ts`.

## Open questions

None.

## Done when

1. In a flat jump of every playable body, the picture's speed stays near the speed of the body at take-off and landing. The report gives the largest ratio before and after. The report of 2026-12-31 names 1.28 as the middle value with
   the intended curve.
2. No body turns see-through in a plain jump because of the lift.
3. A pause in every frame of the 0.55 s after a hit shows the Pokémon. The same holds around a faint and a respawn.
4. `rigstats` still counts 0 frames in which the lens is too near a solid.
5. Every replay prints "as recorded".

A feel check in the report: jump on flat ground, off a ledge and onto a rock, with Charmander and with Dugtrio.

## Gate profile

`render`.

## Stop conditions

- The repair of the jump changes where the camera stands in a still or a walking view.
- The repair brings back the jump of the picture at an edge that TW1-R and TW3 removed.

**A safe place to stop:** after either fault.

F- and D-numbers: take the next free ones across `main` and the branches in flight.

Set the row to its end state on the branch.
