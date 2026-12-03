# SH2: Shape system: the test ground, one level (walk 1)

**Type:** production implementation behind a default-off switch (D32 item 7). It ends "ready to play" for the owner's
walk 1; the switch stays off by default until the owner approves after play.

**Written:** 2026-12-03, main 57c7f22. SH0 refines this brief from its design before the task starts (D24); start only
from the refined brief.

**Assumes:** D31, D32; SH0 (docs/SHAPES.md), SH1 merged; PC built, reviewed, merged and technically validated (D32 item
5; the owner's play verdict on PC is not required); D27, D30.

## Goal

The first playable test ground, as early as possible. The owner's words (2026-12-03, D32 G1): "Demonstrate movement,
collision, navigation, combat, line of sight and camera behaviour within this environment." and (G3): "Players must be
able to reliably infer where they can move, stand, climb, fall, take cover and aim based on the visible environment."

## Scope

1. **Review PC first.** Read PC's merged code. Verify the shared collision and movement contracts are correct and
   stable before building on them (D32 item 5); record what the shape system uses and any fault found.
2. **The integration**, as SH0 designs it: the contract change (`MODEL_VERSION` bump: the goldens move once, planned,
   with `gameplayHash:` lines; replays print "as recorded"), physics colliders from the shape pieces, navigation over
   them (the inside rule), sight and shots through the same representation, the camera's probes, the renderer's
   builders over the pieces.
3. **The test ground, one level** (SH0's layout): an irregular faceted boulder with a walkable top, a natural overhang
   that gives cover, connected terraces with slopes and ledges, a gap or drop to fall from; range targets (dummies and
   walkers) that route around and over them. A dev page parameter opens it; the range is unchanged. Today's plain look.
4. **The switch.** The shape system's switch, off by default, and its URL parameter; it plays apart from and together
   with PC's switch.
5. **Tests and checks:** a test that proves the switched path ran; fit-measure tests on the test ground's objects;
   navwalk and stuckwatch on the test ground for every size class; the benchmarks SH0 defines, against their targets;
   frames of each feature, looked at (docs/TESTING.md, headless).
6. **The validation set:** representative Pokémon of each size class and movement capability (SH0's list).

## Out of scope

Stacked surfaces and spaces (SH3), objects that change (SH4), water, tall grass hiding, the map checker's reports, the
range, the pool basin, final art.

## What to look for (walk 1)

- Do you ever get stopped by air, or sink into a rock, or float above it?
- Can you stand on the boulder, walk the terraces' slopes and ledges, and fall off the drop where it looks possible?
- Does the overhang block shots and sight where it looks like it should?
- Do enemies walk around and over the shapes sensibly?
- Does the camera behave next to and under the rocks?

## Gate profile

`full`. The walkers and the watch run on the test ground as well as the listed maps.

## Stop conditions

- A fault in PC's shared contracts: stop and report before building on it.
- A replay that moves, or a golden that moves for a reason other than the planned bump.
- A benchmark past its target with no measured justification.
- An architectural problem: stop and report (D32 item 7).

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md).

Set the row to its end state on the branch.
