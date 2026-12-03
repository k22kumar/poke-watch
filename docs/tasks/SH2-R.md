# SH2-R: The ring under the Pokémon stays on its ground under overhangs (after walk 1)

**Type:** production implementation (a fix found in the owner's walk 1; render only). It ends "done"; then the owner walks
the test ground again before SH3 starts (D32 items 6 and 7).

**Written:** 2026-12-03, main d39f60e (`/design`, the owner's walk 1 of SH2).

**Assumes:** D32 (items 6, 7: a problem found in play is fixed before dependent work continues); SH2 merged (ddcd2a3);
D16 and I2c (the signal language: docs/RENDER3D.md "Signals (I2c)").

## Goal

The owner's words, walk 1 of the shape test ground (2026-12-03): "I think plays ok", and "sometimes during overhand if i go
under it the ring thing on the ground some reason goes on to the ceiling of the over hang". The camera itself was fine
under the overhang ("just the ring thing"), and moving over the shapes was fine ("Only the ring").

The ring under the Pokémon (its own marker, the facing pip, the coat and guard rings) must lie on the ground the Pokémon
stands on, wherever there is something above it: under the test ground's overhang, and under any roof or deck.

## What the cause is (found by `/design`, to confirm)

`src/render/signalfill.ts` places the own marker at `I.height(px, pz, ref)` with `ref = over ? py : undefined`, where
`over` is the tile World's deck table (`W.over`). A mesh world has none (`src/sim/meshworld.ts`: `over = null`), so the
height is read from the sky down (`MeshWorld.height` with no reference: the highest surface), which under the overhang is
the slab's top. The same rule places an enemy's raider ring (from `E.y`, also only with `over`). The 3D range has roofs
too (the camera room, the kiosk), so the ring may jump there as well.

## Scope

1. Every ground signal tied to a body reads the ground from that body's feet on every map: the own marker, its facing
   pip, its coat and its guard ring from the Pokémon's feet; an enemy's ring from the enemy's feet. On the tile maps the
   answer is the same as today wherever the feet are on the ground (check it).
2. Look at the other ground signals that call the height with no reference (objective, hazard warning, telegraphs and
   zones) and say for each whether an overhead surface can capture it; fix those tied to a body or a body's target the
   same way, and record the rest (an F-row if one can be captured and has no height to read from).
3. Tests: on the test ground under the overhang, and on the 3D range under a roof, the own marker's height is the floor
   under the Pokémon, not the top above it; on the first terrace it is the terrace; with the Pokémon in the air (a jump)
   it stays on the ground under it. The tile range's signals are unchanged.
4. Frames, headless, looked at: the ring under the overhang with a small and a large Pokémon (before and after), and
   under the 3D range's camera-room roof.

## Out of scope

The camera, the shapes and their colliders, the shape switch, the signals' look (colours, sizes), SH3.

## Records to read

docs/RENDER3D.md "Signals (I2c)"; docs/SHAPES.md 3.9; src/render/signalfill.ts; src/sim/meshworld.ts (`height`,
`support`, `over`); src/sim/worldquery.ts (`height`).

## Open questions

- **Decide now:** none.
- **Can wait:** none.
- **Needs play:** the owner walks the test ground again: does the ring stay on the ground under the overhang for every
  Pokémon, and under your feet on the terraces and the boulder?

## Gate profile

`render`.

## Stop conditions

- A change a player could see anywhere other than the ring's height where something is overhead.
- Any replay or map fingerprint that moves (none should: render only).

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md).

Set the row to its end state on the branch.
