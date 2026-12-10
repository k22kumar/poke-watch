# The tile game's maps

Written by X1b-3 (2026-12-09), before the tile generators were deleted. One paragraph per map the tile game could build:
its name, what it was, the canon it adapted, and where to read its code. This is input for later 3D maps (G1d, River
Gorge's layers 2 to 5), not a copy of the game (D52: "No copy").

Read any file below from the last commit that has it: `git show 7ec40b4:<path>`. The habitat recipes are data in
`src/world/habitat/recipes.ts`, built by the landform kernels in `src/world/habitat/landforms.ts` (with `lagoon.ts`,
`sanctuary.ts`, `graves.ts` and `ruins.ts` for their recipes). The Pokémon locations are data in `src/world/locations/`,
built by the location generator in `src/world/locgen/`. The authored arenas are `src/world/arenas.ts`. The records are
docs/HABITATS.md, docs/LOCATIONS.md, docs/HABITAT_AUDIT.md, docs/HABITAT_STATES.md and docs/HABITAT_PLAYTEST.md.

## Habitat recipes

Each recipe is data: its anchors are tagged canon, reinterpretation or original, with references, and a Hold layout
(the contest point, team A's and team B's staging, the approaches). Each has one variant with another palette.

- **Shrine Gorge** (`river-gorge`; variant "Snowbound gorge"). A forested river gorge: a river on the plateau falls over
  a lip into a plunge pool, splits around a rock island that carries a ruined shrine on a raised terrace, and runs on
  downstream. Low wooden bridges and stone causeways cross the arms; rock spurs stand off the gorge walls. Adapts Hoenn
  Route 119 (river, waterfall, tall grass) and Ilex Forest (dense forest round a small shrine). The tile Hold played here
  (the four `gorge-hold*` scenarios until X1b-1). G2a builds River Gorge's first 3D layer from it
  (`src/world/habitat/recipes.ts` `river-gorge`).
- **Cinder Crater** (`volcanic-ridge`; variant "Ashfall crater"). A breached volcanic crater: a walkable rim crest over
  a crater floor with a bounded lava lake, a solid rock flank cut by switchbacks and a dry cave network, and a foot plain
  around it. Adapts Mt. Chimney (crater summit, lava), Fiery Path (a hot cave through the mountain's base) and Firespit
  Island (cooled lava slopes). It carried the vent fields (`src/sim/hazards.ts` `hazardSystem`).
- **Shoal Grotto** (`tidal-cave`; variant "Glimmering grotto"). A tidal sea cave on two connected floors: a sea inlet
  runs into a lower chamber, a lower hall crosses the cave through it, and the point stands on the upper floor above the
  chamber. Low water leaves the hall and chamber dry as a short way to the point; high water floods them. Adapts Shoal
  Cave (Hoenn). It carried the tide (`src/sim/hazards.ts` `tideSystem`).
- **Memorial Ridge** (`forest-cemetery`; variant "Hollow memorial"). An old burial precinct on a dry ridge inside wild
  woodland: a walled terrace with a memorial forecourt, two or three staggered plot groups of grave markers along the
  contour (kerb, headstone and stele heights, with a lean), a broken perimeter wall with a gap at each approach, and
  paths along the lower wall and the upper contour. Adapts Old Cemetery (Galar), Memorial Hill (Alola) and a forest
  approach (Eterna Forest, Old Chateau). Grave markers: `src/world/habitat/graves.ts`.
- **Cascade Lagoon** (`tropical-lagoon`; variant "Lagoon at dusk"). A tropical island coast: a stream rises in a layered
  jungle, leaves the terrace over a short cascade into a plunge pool, splits round a sandy islet that carries the point
  on a raised terrace, and widens into a sheltered lagoon that drains through a barrier inlet to the sea. Dry beach and
  backshore ring the lagoon. Adapts Lush Jungle, Brooklet Hill and Loop Lagoon (Alola). Its kernel:
  `src/world/habitat/lagoon.ts`.
- **Spear Sanctuary** (`spear-sanctuary`; variant "Snowbound sanctuary"). A legendary sanctuary on a mountain: a foothill
  with a tarn, a threshold terrace, a colonnade forecourt and a focal platform, one tier above the next along a single
  processional axis. Each side climbs an external switchback cut into the massif's flank, or a dry bedrock gallery that
  enters the platform through a door in its flank; a ruined balcony on the rock shoulder is the strongest upper position.
  Adapts Mt. Coronet, Spear Pillar and the Temple of Sinnoh. Its kernel and checks: `src/world/habitat/sanctuary.ts`,
  `sanctuary-checks.ts`; the ruin kit: `ruins.ts`.

## Pokémon locations

Each location is data: canon facts with references, constraints, freedoms and creative notes kept apart, and stamps
(set pieces) placed in zones of a generated zone graph (hub, arenas, chambers, a boss hall, entrances), with decks for
layered space.

- **Viridian Forest** (`viridian-forest`). A dense natural maze of trees on Route 2 between Viridian City and Pewter City,
  full of tall grass, Bug-type Pokémon and Bug Catchers: gatehouses at both ends, Trainer Tips signs, an old forest giant
  in the boss hall and a Bug Catcher camp (`src/world/locations/viridianForest.ts`).
- **Mt. Moon** (`mt-moon`). A mountain cave between Route 3 and Route 4 (Pewter to Cerulean): several floors joined by
  ladders, Zubat and Geodude in the dark, Paras on the cave floor, fossils on the deepest floor, and the Moon Stone at its
  summit square (`src/world/locations/mtMoon.ts`). Its decks gave the giants' under-deck tests (G2a's named skips, F284).
- **Chargestone Cave** (`chargestone-cave`). A cave between Route 6 and Mistralton City where a magnetic field makes
  charged stones float; glowing crystals fill the passages, and Electric, Bug and Steel Pokémon (Joltik, Klink,
  Ferroseed, Tynamo) live there. Magnetic crystals and floating stones (loose bodies beside the crystals) were its set
  pieces (`src/world/locations/chargestoneCave.ts`).

## Authored arenas

- **The tile training range** (`src/world/arenas.ts` `buildRange`). An open firing ground north of the spawn where the
  range targets stood (`RANGE_TARGETS`), a 2 m terrace with stairs on the west, a 1.5 m block on the east that a jump
  reaches, rocks for cover, a pond in the south-east, a tall-grass patch to burn and three throwables. The 3D range (G1a,
  `src/rules/maps/range.ts`) carries its stations.
- **The four region arenas** (`src/world/arenas.ts` `buildArena`): Sunpetal Meadow, Cinder Badlands, Rimefrost Heights
  and the dusk region, one handcrafted arena per stage biome (`src/rules/stages.ts`), from the survivor game.
