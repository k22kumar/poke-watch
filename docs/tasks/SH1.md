# SH1: Shape system: isolated geometry pieces

**Type:** production implementation (a library no game path calls yet; every replay and golden prints "as recorded").

**Written:** 2026-12-03, main 57c7f22. SH0 refines this brief from its design before the task starts (D24); start only
from the refined brief.

**Assumes:** D31, D32 (item 5: beside PC, outside shared movement and collision code); SH0's record docs/SHAPES.md.

## Goal

Build the parts of the shape system that stand alone, so the playable steps start on tested ground. The owner's words
(2026-12-03, D32 G5): "Implement isolated geometry components and tests where they do not interfere with the ongoing
Pokémon body collision work. [...] Avoid temporary implementations that will require replacement during integration."

## Scope

As SH0's design names them. Expected:
1. The geometry pieces of the authoritative representation: solid parts (boxes, turned boxes, convex parts, the exact
   mesh fallback where SH0 allows it), their deterministic construction and hashing.
2. The shape generators SH0 designs (for example boulder, slab, root, chain along a curve) and composition of pieces
   into formations, seeded and deterministic.
3. The fit measure (D32 item 3): drawn shape against collision, per gameplay function and Pokémon size class.
4. Tests for each: determinism (`tests/determinism.test.ts` gains no allow-list entry unless SH0 justifies one), exact
   reproduction across runs, the fit measure on known shapes, and the composition rules.
5. Docs: docs/SHAPES.md updated where the build differs from the design.

## Out of scope

- Shared movement and collision code: `src/physics/`, `src/sim/` (bodies, enemies, enemy3d, player, locomotion),
  `src/nav/`, and any file PC's branch changes. If a piece needs one of them, stop: it belongs to SH2.
- `src/world/model.ts`'s contract and `MODEL_VERSION` (SH2), the renderer, any map.

## Records to read

docs/SHAPES.md (all); docs/NATURAL_ENVIRONMENTS.md parts 3, 8 and 9; docs/WORLDGEN3D.md Q3, Q15.2, Q15.7, Q17.3, Q19;
`tests/determinism.test.ts`; the spike `spike/g0b-shapes` hull code.

## Open questions

- **Decide now:** none beyond SH0's design.
- **Can wait:** generator parameters for the test ground's objects (SH2 and SH3 tune them on the map).

## Gate profile

`base`. Every scenario prints "as recorded" and every golden holds.

## Stop conditions

- A piece needs a change to shared movement, collision or navigation code (SH2's), or to PC's files.
- A test that looks wrong; a replay or golden that moves.
- The design cannot be built as SH0 wrote it: report the difference.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md).

Set the row to its end state on the branch.
