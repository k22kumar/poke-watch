# SH3: Shape system: over and under (walk 2)

**Type:** production implementation behind the shape system's default-off switch (D32 item 7). It ends "ready to
play" for the owner's walk 2.

**Written:** 2026-12-03, main 57c7f22. SH0 refines this brief from its design before the task starts (D24); start only
from the refined brief.

**Assumes:** D31, D32; SH0 (docs/SHAPES.md); SH2 merged; any architectural problem from walk 1 fixed first (D32 item 7).

## Goal

The owner's words (2026-12-03, D32 G1): "Multiple vertically stacked surfaces at the same horizontal coordinates.
[...] Pokémon can move above, below, around and through environmental structures where sufficient space exists. [...]
AI navigation supports routes on different elevations, including overlapping upper and lower routes."

## Scope

1. **Stacked surfaces and spaces**, as SH0 designs them: several walkable surfaces over one ground point, ceilings,
   openings, tunnels and hollows.
2. **The test ground's second part:** a giant root arch with room to walk under it and along its top; a hollow or short
   tunnel; upper and lower routes that overlap.
3. **Navigation** on both levels, enemies choosing either route; size-dependent passage by body size (D31 item 3).
4. **Sight and shots** between levels; the camera under ceilings and in confined spaces (D31 item 5: closer when the
   world blocks it, smooth in and out, clearance on primary routes).
5. **Tests and checks:** walkers per size class on both levels, the watch, the benchmarks, frames looked at.

## Out of scope

Objects that change (SH4), water, tall grass hiding, the map checker's reports, the range, the pool basin, final art.

## What to look for (walk 2)

- Walk under the root arch, climb onto it, cross its top: does each look and feel possible where it does?
- Do enemies below lose sight of you on top, and follow by the right route?
- Does a large Pokémon get stopped where the tunnel looks too small, and a small one pass?
- Does the camera stay usable in the tunnel and under the arch?

## Gate profile

`full`, with the test ground in the walkers and the watch.

## Stop conditions

As SH2. Also: an overlapping route that navigation cannot represent within SH0's design.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md).

Set the row to its end state on the branch.
