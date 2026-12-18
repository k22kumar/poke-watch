# TW1-R: The test ground walk 1, refined: up only by a step or a slope; feet on the surface

- **Type:** production implementation (fixes), ending with the owner's check of TW1 and TW1-R together.
- **Written:** 2026-12-17, `main` 451645c, by `/design` after the owner's check of TW1.
- **Assumes:** D55 (this task: the owner's answers of 2026-12-17), D53 (the order; TW2 waits for the owner's approval of
  TW1, D54 item 7), D45 (jumps and landings match what is seen; the air-feet rule; no climbing or mantling), D30 (the
  ledge rule per Pokémon), F69 (the roll: the owner's answer of 2026-11-25), F66 (the support rule), D3 and D29 (pixel
  Pokémon stay). DESIGN: "Movement", "The owner's check of TW1 (2026-12-17)".

## Goal

The owner (2026-12-17), after walking TW1:

> "Normal walking should allow Pokémon to move smoothly over gentle slopes, uneven terrain, and small changes in surface
> height. However, walking into an obstacle should not automatically lift the Pokémon onto it or cause it to ride up a
> steep or rounded side." "The distinction between walkable terrain and obstacles should feel natural and physically
> consistent. If an obstacle is too high or steep to walk over naturally, the Pokémon should need to jump." "Apply this
> behaviour consistently across all Pokémon and environmental geometry. Avoid log-specific fixes. I do not have a
> specific height or slope threshold in mind yet."

> "The Pokémon should look naturally grounded on the surface it stands on, regardless of its elevation. Preserve the
> original sprite proportions and pixel art. The feet should appear to rest on the supporting surface rather than clip
> through it or hang down its side when the Pokémon is standing fully on top of it. If the Pokémon is genuinely standing
> near an edge, some visual overhang is acceptable, provided it looks natural and consistent with its position." "The
> behaviour should work consistently across different Pokémon, sprite orientations, body shapes and environmental
> surfaces. Avoid fixes specific to logs or individual Pokémon. I am describing the desired visual result rather than
> prescribing a specific rendering technique."

## What `/design` found (2026-12-17, `main` 451645c; read from the code and measured, nothing changed)

1. **The climb.** Walking straight into the change yard's root segment ("the log", 0.85 m) with no jump, Pichu ends on
   its top; Tauros and Feraligatr ride 0.35 to 0.41 m up its rounded side; on the yard boulder every class rides up 0.14
   to 0.34 m and Pichu reaches 0.85 m. The same numbers on `main` 26bb151, before TW1: older than TW1. The traced cause
   for Pichu: the roll (LOCOMOTION rule 3) measures each rise from what the body rests on now, and on a hull the "top" it
   lands on is the height of the contact on the part's side (src/physics/controller.ts `roll`, `met.top`): 0.45 m, then
   0.63, 0.83, 0.85, one roll a tick, each within the 0.6 m step of the last. ROADMAP F71 ("Steps measured top to top
   can chain") on rounded shape parts, which have no edge for WORLDGEN3D Q6's band to keep clear. What lifts Tauros and
   Feraligatr part way up is not traced (the roll's rule 1, "a body part way up an edge holds its height", or Rapier's
   slide lifting a round bottom: LOCOMOTION "A round bottom rides small lips").
   The measure (a throwaway script of this talk, not kept): each class of the validation set put on the ground 2 m from
   the log's side and end, the yard box and boulder, the 0.80 m ledge and the turned boulder, at three offsets, the wish
   held at the object for 120 ticks with no jump; the highest feet. The task writes its own harness in `scripts/`.
2. **The feet.** Every class stands exactly on the log's top (TW1, `scripts/logrest.ts`); the picture is the fault. A
   PMD sprite draws its nearer feet below its anchor (the outline's `drop`: Pichu 0.21 m to Feraligatr 0.59 m before the
   stretch; docs/RENDER3D.md "Pokémon in the air (task JL)"), as if on the ground in front of the body. On open ground
   that reads as standing. On anything raised (the log, the yard box and slab, a ledge, a terrace's edge) nothing is in
   front, so those rows hang down the side, and since TW1's card pull they draw over it (the owner's four screenshots,
   2026-12-17). JL's air-feet lift (render/airfeet.ts) raises a card by that reach only by its feet's height over the
   support under its axis, which is 0 on a top.

## Scope

1. **Up only by a step or a slope (sim, shared rule).** A body on its support goes up only:
   - by stepping onto a top no higher than the step above the ground it stands on (`rules.player.stepHeight`); or
   - by walking up a walkable slope (`rules.physics.controller.maxSlopeDeg`).
   Walking into anything else blocks the body at its height: it is never lifted onto it, and never rides up a steep or
   rounded side, from any side, whatever the object's form (axis box, turned box, hull, closed mesh, terrain). Uneven
   ground, small lips and gentle slopes stay smooth to walk over. Measure first, with a harness in `scripts/`, which
   mechanism lifts each case (the roll's chain, the roll's hold, Rapier's slide), for every class of the validation
   set, every authored map's objects and the 3D range; then fix each at the shared rule. Every threshold is a number in
   `src/rules/`, read from `ctx.rules` (the owner has none in mind yet: they are tunables).
2. **Feet on the surface (render, shared rule).** A Pokémon standing wholly on a top looks grounded on it: no rows hang
   down the side or cross the surface. Near an edge some overhang is allowed where it looks natural for where the body
   stands. Open ground keeps today's look (the owner's pick of D45: "Use the air-feet variant"). The pixel art and its
   proportions are unchanged. The technique is the task's (one candidate: the air-feet lift taking the support under
   the drawn feet, toward the camera, as well as under the axis). Verify with the validation set and more body shapes
   (a long body, a tall one, a wide one, a floating one), every facing row, on open ground, the log, the yard box and
   slab, the 0.45 and 0.80 m ledges, the terraces' edges, the slope, and the 3D range's rocks.
3. **Pass marks before frames** (the owner's plan-review rule): write the pass marks for item 2 as checkable statements
   before capturing (for example: with the footprint wholly on a top, no opaque card pixel lies below that top's edge on
   the screen; on open ground every frame equals today's). Then capture before and after from the gameplay camera
   (`tools/tw1frames.mjs`, extended) and look at them.
4. **Before and after, in numbers:** the climb harness, `scripts/jolts.ts` (TW1's table), the stuck checks and
   `worldcheck`.

## Out of scope

- The step height and climb angle's values (tunables; the owner sets them later).
- New traversal: climbing, mantling (D45), the ledge catch's own rule (D30) beyond keeping it working.
- The camera (TW3), the clean picture (TW2), the ground ring (TW7).
- The objects' fit rules (FM) and the log's own size (F309).

## Records to read

- docs/tasks/TW1.md "Record"; docs/LOCOMOTION.md "Resolvers (I1b)" rules 3 to 7, "Where it differs from the tile
  resolver"; ROADMAP F69, F71, F202, F295, F306, F309, D45, D55.
- docs/SHAPES.md 3.9 and 3.10 (shape parts in the roll, the test ground); docs/WORLDGEN3D.md Q6 (the step band).
- docs/RENDER3D.md "Pokémon in the air (task JL)", "Cards at the body's front (task TW1)"; render/airfeet.ts,
  render/framing.ts (the outline's `drop`, `drawnRise`); docs/tasks/JL.md (the unified anchor, evaluated and refused).
- docs/playtests/2026-12-17-test-ground.md "The owner's check of TW1 (2026-12-17)".

## Open questions

- **Decide now:** none (D55).
- **Can wait:** the step height and the climb angle (tunables, unchanged); how much overhang near an edge looks natural
  (a presentation number from the frames, the owner's to tune).
- **Needs play (the owner's check of TW1 and TW1-R):** walk into the log, the yard boulder and box, the ledges and the
  terrace walls with a small and a big Pokémon, without jumping: blocked, never lifted. Walk over the uneven ground,
  the slopes and the stair: smooth. Stand on the log, the box and the slab, and near their edges: feet on the surface.

## Gate profile

`movement`, and `render` for item 2. A replay hash that moves because of item 1 is re-recorded once with the reason in
the commit (D8); a moved map `gameplayHash` is a stop.

## Stop conditions

Stop and report if:
- a fix needs a per-Pokémon, per-object or per-map exception;
- a station or route an authored map needs becomes unreachable (`worldcheck`, `stuckwatch-mesh`), or the stepping and
  jump tests need their numbers changed;
- item 2 needs the sprite art changed, or changes the look on open ground;
- anything on the docs/PROCESS.md stop list happens.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md). On 2026-12-17 the next
free numbers were F311 and D56.

Set the row to its end state on the branch.
