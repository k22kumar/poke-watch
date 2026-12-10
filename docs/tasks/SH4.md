# SH4: Shape system: objects that change (walk 3)

**Type:** production implementation behind the shape system's default-off switch (D32 item 7). It ends "ready to
play" for the owner's walk 3.

**Written:** 2026-12-03, main 06aef66 (refined by SH0 from docs/SHAPES.md; first written at 57c7f22).

**Assumes:** D31, D32 (item 2); SH0 (docs/SHAPES.md section 5); SH3 merged; any architectural problem from walk 2 fixed
first.

## Goal

The owner's words (2026-12-03, D32 G2): "The first step must demonstrate that environmental objects can retain
independent identities and undergo runtime changes without rebuilding the entire map. [...] The objective is to
validate architectural extensibility and correctness, not to deliver complete environmental gameplay mechanics."

## Scope

1. **Run-time state** (docs/SHAPES.md 5.1): `ctx.objects` per object (pose, state, exists, revision), in the sim's
   snapshot and replay checkpoints.
2. **The change command** (5.3): `objectChange(id, change)` at a tick boundary, several in id order; a change is a new
   pose (move, turn), a new shape (another part list or generator params), a new state, or removal. The parts from the
   object's shape source; its colliders re-emitted with the same count rules.
3. **Physics in step:** the object's colliders replaced on the change's tick (the spike's `replaceCollider`, measured
   0.10–0.59 ms a collider); its 64-bit triangles and top (F202) with them.
4. **Navigation's tile queue** (5.4): the union of old and new tiles queued in tile-index order; one tile per tick; a
   change complete in as many ticks as tiles in that union (1–4 for an object under about 11 m on 12.8 m tiles;
   changes landing together queue in tile order). **F203:** replace only the changed object's triangles in the navigation soup, not
   the whole soup. Measure the tick cost of a queued tile against the crowd gate (p95 2 ms, p99 3 ms). If one tile per
   tick breaks p99, try, in order: 6.4 m tiles for the shape maps only (a per-map setting; no shipped replay moves),
   then one group per tick; report the numbers.
5. **Categories** (5.2): terrain, static, interactive as optimisation hints; a changed static object is promoted to
   interactive (its own render node from then on). No category refuses a change.
6. **Events:** `objectChanged { id, revision }`; the renderer rebuilds that object's node; the camera's `PropIndex`
   re-indexes its cells.
7. **The proof on the test ground:** a few test objects (a boulder, a slab, a root segment, a turned box): move, turn,
   change shape, change state, remove. Developer controls on the dev page trigger each change; a scripted scenario
   triggers the same changes in the sim.
8. **Tests and checks:** the scenario, recorded as a planned addition to `tests/fixtures/replays.json` (every existing
   scenario prints "as recorded"); a test per change kind: a body standing on a moved object moves with the support or
   falls where none is left, a path through a removed object opens within as many ticks as tiles its footprint touches, a shot past a turned object meets
   its new faces on the change's tick; the change benchmark (`scripts/sh0/change.ts` on `spike/sh0-shapes` as the
   method) against section 9.3's target; frames looked at.

## Out of scope

Destruction mechanics, elemental reactions, the environmental interaction system, general physics simulation (D32 item
2), water, tall grass hiding.

## Records to read

docs/SHAPES.md sections 5 and 9; docs/OVERHAUL_3D.md "Navigation (I3)" (geometry changes and obstacles);
`src/nav/world.ts` `replace`, `addObstacle`; `src/physics/world.ts`; the spike `spike/sh0-shapes` `scripts/sh0/change.ts`.

## Open questions

- **Decide now:** none.
- **Can wait:** the developer controls' layout (a dev page; the owner's walk).
- **Needs play (walk 3):** the lines below.

## What to look for (walk 3)

- When a rock moves, turns or disappears, do you, your shots and enemies react to where it now is, at once?
- Any hitch or stutter when a change happens?
- Does anything still bump into the old shape?

## Gate profile

`full`, with the new scenario recorded as a planned addition.

*Amended at the review (2026-12-09), as for SH2 and SH3:* `holdplay` may be "not built yet" (G2b writes it). Nothing
else may be skipped.

## Stop conditions

As SH2. Also: a change that needs a whole-map rebuild, or that cannot stay deterministic within SH0's design.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md).

Set the row to its end state on the branch.

## Record (2026-12-09)

Built on `feat/sh4-objects-change` from `main` `bb0fb59`. The record of what was built, where it differs from this brief,
the measurements and the choices made without asking is docs/SHAPES.md 3.12. In short:

- **Scope 1–3, 5, 6:** `ctx.objects` (src/sim/objects.ts), `objectChange` at a tick boundary in id order, the parts by
  build's rules (src/world/gen/objectgeom.ts), Rapier's colliders replaced on the change's tick, a static object promoted
  to interactive, the `objectChanged` event; the renderer draws the object again from its parts and the camera re-indexes
  its props. A Pokémon on a moved support goes with it; one a new shape overlaps goes the shortest way out.
- **Scope 4:** F203 built (only the changed objects' faces are copied). One tile with every group a tick measured 3.4 ms
  (build) + 6.1 ms (the graphs read again) on the test ground; 6.4 m tiles still 3.5 ms at worst for the build alone. So
  the brief's second fallback: one width group a step, the graph's re-read a step of its own, no step on a change's tick,
  and the drop checks kept until a change reaches them. With a crowd of 50 and a change every 2 s the tick holds p95
  1.09 ms and p99 2.56 ms (gate `shapechange`). A change is whole in every group's navmesh after 7 to 10 ticks on one
  or two tiles (the brief's "as many ticks as tiles" becomes "the group's tiles and its re-read").
- **Scope 7:** the change yard on the test ground (a boulder with a `low` state, a slab, a root segment, a box), the keys
  on the dev page (`?mesh=shapeground&shapes=1`: T, G, Y, U, B, X, Z) and `pokewatch.object`.
- **Scope 8:** `tests/shapechange.test.ts`, the scenario `shapes-change` (a planned addition: every other scenario as
  recorded), `scripts/shapechange.ts`, `tools/shapechange.mjs` (gate `shapes-3d`), frames looked at.
- **Recorded once, planned:** the test ground's golden (`gameplayHash`: the yard's objects and two stations change its
  requirements stamp; Node and Chromium agree) and its nav hash; the range's are as recorded.
- **Found:** F299 (a static object's floor cut stays), F300 (a graph's re-read costs the whole map), F301 (loose bodies
  are not carried or pushed), F302 (the checksum writer's indent).

### What to look for (walk 3)

- When a rock moves, turns or disappears, do you, your shots and enemies react to where it now is, at once?
- Any hitch or stutter when a change happens?
- Does anything still bump into the old shape?
- Standing on the slab when it moves: you go with it, facing where you faced. Standing where a rock lands: you are put
  on its top or beside it, the shorter way. Does either feel wrong?
