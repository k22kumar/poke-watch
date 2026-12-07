# CE: The camera in enclosed spaces: no jerks

**Type:** production implementation (a bug fix to the game's camera; a feel check in the report).

**Written:** 2026-12-04, main 09a1914 (`/design`, from the owner's walk 2 of the shape test ground).

**Assumes:** the camera review's decision (docs/DESIGN.md "Camera": validated, "adaptive, universal, capable of being
data driven"; no follow-through); D31 answer 5 (the camera closer where geometry blocks it, nothing enlarged for the
camera); CT (docs/RENDER3D.md "Tight places"); SH3 merged.

## Goal

The owner's words (2026-12-04, walk 2): "When moving through enclosed spaces, the camera occasionally appears to jerk
or move abruptly. I cannot identify the exact conditions that trigger this behaviour. Investigate these camera
movements. The camera should remain smooth and stable when navigating confined spaces."

## Scope

1. **Find every abrupt move.** Ride the game's rig on scripted walks through the test ground's enclosed places (the
   tunnel, under the root arch, under the root bridge, along the crest, the overhang, the stair between walls) and the
   range's tight places (CT's cases), for a body of each size class, walking, dashing, turning the view and jumping. Use
   and extend `scripts/shapecam.ts` and `scripts/lib/tightcases.ts`. For every frame where the lens moves more than a
   threshold you set and record (start from 0.5 m in one frame, as CT did), log the case, the tick and the rig's state.
2. **Name each cause.** Known candidates: the lens hopping where its own point is blocked beside a wall (ROADMAP F133),
   the shoulder coming in by a hop where a corner crosses its line (F188), the pull-in at a tunnel's mouth (SH3 measured
   one 0.69 m move, Croconaw: docs/SHAPES.md 9.5), and ceilings over the lens. Confirm or rule out each with the trace.
3. **Fix the causes in the rig** (`src/render/rig3d.ts`, `src/render/rigworld.ts`, `src/rules/framing.ts`), for every
   map and every size, as data where a number is involved. The lens still never passes through or behind a solid.
4. **Pin it:** a test that fails on today's rig on at least one recorded case and passes after the fix (an invariant:
   the lens's largest move per frame against the body's own move, and no frame behind a solid), and the measure as a
   report before and after for every case.
5. **Frames looked at** around each fixed case (`tools/range3d.mjs`, headless).

## Out of scope

The camera law's distances and framing (validated), the HUD, new camera states, follow-through, the sim.

## Records to read

docs/CAMERA.md; docs/RENDER3D.md "The 3D rig", "Tight places"; docs/tasks/camera-review.md "The owner's decision";
docs/SHAPES.md 6.4, 9.5 ("The camera"); ROADMAP F133, F184, F188; `scripts/camtight.ts`, `scripts/shapecam.ts`.

## Open questions

- **Decide now:** none.
- **Can wait:** how a fix should feel when a corner forces the lens in fast (a faster but continuous move, or a short
  fade of the player's own Pokémon): build the smooth version, keep the rate as a tunable, ask with frames at the end.
- **Needs play:** does the camera now feel smooth in the tunnel, under the arch and the bridge, and beside walls?

## What to look for

- Walk and dash through the tunnel and under the bridge, turning the view: no sudden jumps of the camera.
- Run along a wall and round a rock's corner with a big Pokémon (Hariyama): the camera slides in, it never hops.

## Gate profile

`render`. The fix must keep every rig test (`tests/rig3d*.test.ts`, `tests/camlaw.test.ts`) green; a test whose only
subject is a hop the owner asked to remove is a stop, not an edit (docs/PROCESS.md "The stop list").

## Stop conditions

A cause that needs the camera law changed (distances, framing, the anatomy table); a fix that lets the lens see through
geometry; a hop that turns out to be a frame-pacing problem (F184), not the rig.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md).

Set the row to its end state on the branch.

## Record (2026-12-06)

Done on `fix/ce-camera-enclosed`. The measure, the causes, the fixes, the numbers before and after, the frames looked
at and the choices decided without asking (D10) are in docs/RENDER3D.md "Enclosed places (task CE)". Pinned by
`tests/rig3d-enclosed.test.ts`. Left: ROADMAP F263 (the hops left, mostly Extra Large bodies flicking and dashing; the
brief's "can wait" question), F264 (the probe's cost), F265 (fading with the view turning). F133 and F188 are fixed.

