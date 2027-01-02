# AN: a small arena

- **Type:** production implementation (one authored map, reached by its own address).
- **Written:** 2027-01-01, main df6a4b1.
- **Assumes:** D85, D15, D31, D32, D79, D82; docs/WORLDGEN3D.md Q6 and Q7; docs/SHAPES.md.
- **Model:** Sonnet 5.6 at effort high, or Opus 5.6 at effort medium.

## Goal

A small place for a fight of one against one, where water, a drop, cover and grass are close enough to matter. The training range is a place to practise. This map is a place to fight.

## Scope

1. **One map, made by hand, 40 × 40 m,** with the id `arena`. It opens with `?mesh=arena`.
2. **What is in it:**
   - a pond inside the fighting area. It has shallow water at its edge and deep water in its middle. A body can get out on every side;
   - one drop with an open edge, and a way back up;
   - three pieces of cover of different heights, from the heights that the kit allows;
   - marked areas of dry grass;
   - two starting points that face each other, with the same distance to the pond, the drop and the cover;
   - its own set of targets.
3. **Every size class can reach every station,** and can leave the low ground below the drop.
4. **The map joins the gates:** `worldcheck` with its walkers, and its golden fingerprint in `tests/fixtures/worldhashes.json`, recorded once.
5. Today's plain look.

## Out of scope

The duel (SP0, SP). New rules for water, electricity or falls (WD, EP1, GW). Burning: the dry grass does nothing new until EL. A place in the menu. Environment art. The arena does not replace River Gorge.

## Data

| What | Where |
|---|---|
| The map | `src/rules/maps/arena.ts`, listed in `AUTHORED_MAPS` |
| Its targets | `src/rules/targets.ts`, one entry in `MESH_TARGETS` |
| The dry grass | an area or a role in the map's data. If the map format has no field for it, name the places as markers |

## Records to read

- docs/WORLDGEN3D.md Q6 (steps and gaps), Q7 (sizes and the camera), Q9 (liquids).
- docs/SHAPES.md sections 11 and 12; the head of `src/rules/maps/shapeground.ts`; `src/rules/maps/range.ts` (how the pond is made).
- docs/elements/WATER.md section 4 and docs/tasks/WD.md scope 2 to 7: what the pond must offer.
- docs/tasks/EP1.md: a jump must carry a body over the edge of the pulse.

## Open questions

- **Can wait:** the exact layout. Walk it in the game and change it freely until the map is used in a fight.
- **Needs play:** is the pond near enough to be used in a fight, and is there room to get out?

## Done when

1. `npx tsx scripts/worldcheck.ts` passes with the new map.
2. Headless walkers of every size class reach every station. None is trapped.
3. Every other map's golden and every replay are unchanged.
4. The report holds a picture from above and the address that opens the map.

## Gate profile

`world`.

## Stop conditions

- The fingerprint of another map moves.
- The map needs a new field in the contract of the world model (`MODEL_VERSION`). Then use markers and report it.
- `worldcheck` refuses the pond or the drop, and only a change of the generator would help.

F- and D-numbers: take the next free ones across `main` and the branches in flight.

Set the row to its end state on the branch.
