# EA2d: Environment art: rocks, cliffs and roots on the shape system

*2027-01-01 (D85): **stale, and the row is on hold.** Environment art waits until the fight is proven.*

**Type:** production implementation (the drawn form of the shape system's natural pieces). Prototypes may start before
SH3 (D32 refinement); placement in the pool basin waits for the owner's sign-off of the shape system (docs/POOL_BASIN.md
M5, M6).

**Written:** 2026-12-03, main b9dffe5.

**Assumes:** D29, D31, D32; SH1 merged (the generators and parts); EA2b merged (the bench and the material base);
docs/ENVIRONMENT_ART.md parts 4.5, 6.2, 6.6; docs/POOL_BASIN.md "Shared rules".

## Goal

Rocks, boulders, cliff bands, standing stones, stepping stones, roots and root arches that look like the concept and
collide where they are drawn. The owner's words (2026-12-03, D32 G3): "Players must be able to reliably infer where they
can move, stand, climb, fall, take cover and aim based on the visible environment."

## Scope

1. **Builders over the shape system's parts:** facets, bevels, moss caps, strata, cracks and claw marks drawn on SH1's
   generators, never a separate mesh with its own outline (one shape source).
2. **Families:** boulders and rocks of every size, cliff masses and ledge blocks with grass lips, standing stones,
   stepping stones, roots, root arches and bridges (part 6.2).
3. **Rounds** on the art bench and, once SH2 and SH3 land, on their test ground: contact sheets beside pictures 01, 02,
   06 and 07, the fit measure (SH0) on every family, the frame cost.

## Out of scope

The collision and generators themselves (SH tasks), the pool basin map (EA2f), the range.

## Open questions

- **Needs the owner:** each round's contact sheet; on the test ground, whether what you see matches what you bump into.

## Gate profile

`render`, plus `worldcheck` once the pieces are on a map.

## Stop conditions

A drawn form that cannot stay within the fit measure of its parts (report it to the SH task that owns the generator);
a change to collision from the art side.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md).

Set the row to its end state on the branch.
