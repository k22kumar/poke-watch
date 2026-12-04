# SH3: Shape system: over and under (walk 2)

**Type:** production implementation behind the shape system's default-off switch (D32 item 7). It ends "ready to
play" for the owner's walk 2.

**Written:** 2026-12-03, main 06aef66 (refined by SH0 from docs/SHAPES.md; first written at 57c7f22).

**Assumes:** D31, D32; SH0 (docs/SHAPES.md sections 6 and 11); SH2 merged; any architectural problem from walk 1 fixed
first (D32 item 7).

## Goal

The owner's words (2026-12-03, D32 G1): "Multiple vertically stacked surfaces at the same horizontal coordinates.
[...] Pokémon can move above, below, around and through environmental structures where sufficient space exists. [...]
AI navigation supports routes on different elevations, including overlapping upper and lower routes."

## Scope

1. **The test ground's east half** (docs/SHAPES.md section 11): the root arch (a `chain` 3.0 m clear over a path, its
   crest 1.6 m wide and walkable, reached from a terrace); the hollow (a `chain` shell 6 m long, 1.4 m wide, 1.6 m
   clear: Tiny to Medium pass, Large and XL go round); the root bridge 2.0 m over a lower path, each end on its own
   terrace; a dummy on the bridge and one under it.
2. **Stacked spaces in the IR** (section 6.2): the east half's spaces as polygons stacked by interval, the solid between
   them as parts, the minimum solid measured point by point.
3. **Navigation on both levels** (6.1): enemies choose either route. **F204:** test `locate` on the bridge (2.0 m over
   the lower path) and on its ramps: an agent on either level is located on its own level. If `locate` swaps levels,
   stop and report with options (the detail mesh's heights, a smaller layer tolerance for the shape maps).
4. **Size-dependent passage** (6.3): the judges (C4) on the hollow and the arch; navigation never routes a group through
   an opening one of its classes cannot pass.
5. **Sight and shots between levels:** a body on the bridge is hidden from one under it where the parts block sight;
   shots stop at the bridge's parts.
6. **The camera** (6.4): the clearance report per enclosed space (G0b's probe: the share of poses where the follow
   distance fits, per class) in the hollow, under the arch and under the bridge; the camera's pull-in in and out of
   each, measured; nothing enlarged for the camera.
7. **Tests and checks:** walkers per size class on both levels; the watch; the benchmarks (the crowd on the test ground
   against its boxes' layout); frames looked at.

## Out of scope

Objects that change (SH4), water, tall grass hiding, the map checker's reports, the range, the pool basin, final art.

## Records to read

docs/SHAPES.md sections 3, 6, 9, 11; docs/NATURAL_ENVIRONMENTS.md part 6 "The camera", "The two judges";
docs/WORLDGEN3D.md Q2, Q5.3, Q7, Q12.2; docs/CAMERA.md; `src/nav/graph.ts` `locate`.

## Open questions

- **Decide now:** none.
- **Can wait:** the crest width and the hollow's size (tuned on the map by the judges and the walk).
- **Needs play (walk 2):** the lines below.

## The owner's answers

- **F204's stop (2026-12-03, asked at SH3's checkpoint):** `locate` swapped levels off the navmesh, beside the walls
  under the bridge (docs/SHAPES.md 3.10 item 8). Asked: keep a fix for maps with stacked levels only (enemies match a
  level within 1.4 m of their feet there, 2 m elsewhere), remove it and log it, or stop the task. The owner's answer:
  "Keep the fix (Recommended)". ROADMAP F234.
- **The map guard (2026-12-04, asked after review round 1):** the test ground's fingerprint moved with its new half;
  the version rule (WORLDGEN3D Q19.6(b)) accepts a version bump or a changed requirements stamp. Asked: keep a stamp
  for hand-built maps from the spots their checks test (who must reach, who must be kept out), bump the builder's
  version instead, or accept a written reason alone. The owner's answer: "Keep the spot record (Recommended)".
  docs/SHAPES.md 3.10 item 6.

## What to look for (walk 2)

- Walk under the root arch, climb onto it, cross its top: does each look and feel possible where it does?
- Do enemies below lose sight of you on top, and follow by the right route?
- Does a large Pokémon get stopped where the tunnel looks too small, and a small one pass?
- Does the camera stay usable in the tunnel and under the arch?

## Gate profile

`full`, with the test ground in the walkers and the watch.

Allowed missing gate (amended 2026-12-03 by the conductor after review round 1, as in SH2): `holdplay` is "not built
yet"; G2b writes it. Every other gate of `full` must pass.

## Stop conditions

As SH2. Also: an overlapping route that navigation cannot represent within SH0's design (F204).

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md).

Set the row to its end state on the branch.
