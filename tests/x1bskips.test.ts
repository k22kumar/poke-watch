// The named skips of X1b-1 (docs/tasks/X1b-1.md item 6; D9, D52): tests and replay scenarios whose subject is the Hold,
// a habitat hazard, a surface state, a destructible or stacked spaces, and whose tile fixtures X1b deletes. None is
// deleted silently: each is a todo here, `<owning task>: <old file> › <old test or scenario>`, until its owning task
// writes its 3D form on a map that carries the subject. Each owning task's ROADMAP row names the F-row that lists its
// group, so the skips are on that task's gate list. The tile versions are in the project history (git show
// <X1b-1's base>:<old file>).
import { test } from 'node:test';

/** G2a, the first generated match map with stacked spaces (F149): the giants under a deck and at its edge */
const G2A: string[] = [
  "headroom.test.ts › headroom (tall giants): at a 2.7 m gap Onix, as tall as drawn, stops at the edge and Feraligatr walks under (its E.tall half stays in headroom.test.ts)",
  "scenarios.ts › mtmoon-onix (underDeck: a 2.78 m giant walks under a 2.9 m deck; the shape test ground has no space between 2.78 m and 3.23 m clear)",
  "scenarios.ts › mtmoon-wailord (deckEdge, never underDeck: a 3.23 m giant is refused at that deck)",
  'locations.test.ts › decks in the sim: height and collision follow the walker’s level; a jump from beneath never reaches the deck, and the head stops at the slab',
];

/** G2b, the Hold on the 3D Hold map: the point, the Raid party, the drop links on River Gorge */
const G2B: string[] = [
  "navseam.test.ts › gorge-hold-navmesh steers by the navmesh (its hashes alone cannot show it)",
  "actors3d.test.ts › gorge-hold-3d: raiders take drop links, land and rejoin; a walking enemy is always on its navmesh",
  "footprint.test.ts › the tidal-cave retreat no longer pins on a loose rock (habplay drove the trainer into its centre), even with no crowd drag",
  "range.test.ts › the Hold mode opens the point on a habitat map at the start (its range half stays in range.test.ts)",
  "scenarios.ts › gorge-hold (holdTicks, raiders: the Hold contract, the Raid party from team B's staging)",
  "scenarios.ts › gorge-hold-rapier",
  "scenarios.ts › gorge-hold-navmesh",
  "scenarios.ts › gorge-hold-3d (raiders take drop links; contacts)",
  "gates › habplay-raid (spawn → objective → retreat on every habitat, raid party live)",
  'habitat.test.ts › sim seam: the map loads through the normal entry point; the objective is a Hold on the generated point',
  'habitat.test.ts › playable run: spawn → objective → retreat through the real sim on both recipes',
  "lagoon.test.ts › play-through in the real sim: both approaches reach the point, hold it and walk back dry; the Raid party arrives by team B's routes",
  "habtac.test.ts › volcanic-ridge seed 7: the Raid party starts at team B's staging even when the trainer is on the far side of the point, and walks to it",
  "habtac.test.ts › volcanic-ridge seed 3: the Raid party starts at team B's staging even when the trainer is on the far side of the point, and walks to it",
  "habtac.test.ts › river-gorge seed 25: the Raid party starts at team B's staging even when the trainer is on the far side of the point, and walks to it",
];

/** I4, hazards, surface states and destructibles on the 3D stack: burning, ice, the tide, vents, breakables */
const I4: string[] = [
  "beam3d.test.ts › foliage: a hedge, a bush and a berry bush (leaf: blocksShots false) are not cover; with rules.aim.foliageCover they are (its foliageCover-on half: the rule does not reach the 3D stack's foliage; the owner, 2026-12-09: park it)",
  "navseam.test.ts › a run-time geometry change rebuilds only the navmesh tiles it touches, as a fresh build would make them",
  "actors3d.test.ts › WORLDGEN3D Q21.9: a broken tree leaves no collider on the 3D stack (its stump is still the tile World's platform)",
  "scenarios.ts › grotto-totodile (floods: the tide hazard; swimTicks stays on range-swap)",
  "scenarios.ts › crater-charmander (hazardEnter, hazardExit: lava's exposure; coats moved to range-charmander)",
  "scenarios.ts › range-charmander (cells, tileBurn: Ember setting the tall grass alight and a walk through the burning tiles; the 3D range's grass is inert until I4, D15)",
  "gates › hazplay (liquid exposure and exposed falls through the real sim, on the tile habitat maps)",
  'habitat.test.ts › sim seam: vents erupt on a fixed cycle and hurt what stands in them; lava never freezes',
  'habstate.test.ts › Cinder Crater: the vent cycle through wind-up, eruption and recovery, with actors on the boundary, entering late and leaving early',
  'habstate.test.ts › Cinder Crater: a seed without a vent branch never reads the vent cycle',
  'habstate.test.ts › Shrine Gorge: ice under the trainer and a creature, at the seam and in the upper reach; every water tile has a shore; spawn, support and routes with the river frozen at load',
  "habstate.test.ts › both recipes: cover burnt and broken in the same match (to the sim's loss cap) leaves the Hold usable with the vents and river running",
  "habstate.test.ts › vent damage is the environment's, not a move: independent of the trainer's buffs, the combat RNG and hit i-frames, and the same fraction for everyone",
  'habstate.test.ts › ice that opens puts everyone ashore the same way twice: the shore is a pure function of the map, the body and the level',
  'habstate.test.ts › hazards off: ice that opens under the trainer on a river (Shrine Gorge) puts them ashore instead of leaving them stuck in the water (the rule before liquids could be entered)',
  'habstate.test.ts › hazards on: ice that opens under the trainer on a river (Shrine Gorge) leaves them in the water where they stood, and the exposure rule decides',
  'habstate.test.ts › a river (Shrine Gorge) with frozen water behaves as before when nobody is on the ice',
  'habtide.test.ts › tide clock: whole sim steps, low → warning → high → low, and the rule data bends it (always low, always high)',
  'habtide.test.ts › flooding is a per-run overlay: the cached map is untouched and a new run starts at low water',
  'habtide.test.ts › the tide does nothing on other maps or with liquid hazards off',
  "habtide.test.ts › tidal cave seed 1: the hall's access changes with the water, both dry approaches hold, actors caught by the flood get out",
  "habtide.test.ts › tidal cave seed 2: the hall's access changes with the water, both dry approaches hold, actors caught by the flood get out",
  "habtide.test.ts › tidal cave seed 7: the hall's access changes with the water, both dry approaches hold, actors caught by the flood get out",
  'habtac.test.ts › Cinder Crater: the vent warning puts a hostile ring on every vent tile at its first step, and nothing at any other time',
  'habtac.test.ts › Cinder Crater: a seed without a vent branch sends no vent warning',
  'cells.test.ts › Heat lights tall grass, the fire spreads, burns out to ash, and the grass regrows',
  'cells.test.ts › Wet grass will not light; Cold puts a fire out to ash',
  'cells.test.ts › Cold freezes water into walkable ice that thaws after 12 s',
  'cells.test.ts › Charge floods at most 30 connected wet cells; jumping avoids it',
  'surfaces.test.ts › the reaction table holds for all 24 cells (6 materials × 4 agents)',
  'surfaces.test.ts › a burning tree lights the tall grass beside it, burns out to a stump, and the overlay reopens the ground',
  'surfaces.test.ts › a Push of the prop’s Weight breaks it; weaker pushes only chip it; stone leaves rubble bodies',
  'surfaces.test.ts › permanent cover loss is capped: past it, fire no longer takes cover',
  'surfaces.test.ts › bridges are terrain, not props: heat on a bridge does nothing',
  'surfaces.test.ts › the overlay is deterministic and part of the state hash',
  'weather.test.ts › harsh Sun lights the tall grass beside the player',
  'weather.test.ts › Hail chills the water beside the player',
  'hazards.test.ts › every live hazard case passes (water, lava, chasms, ledges, creatures)',
  'hazards.test.ts › the live cases cover what the hazard rules promise',
  'hazards.test.ts › hazards off: water is a wall again and chasms are rock (the rules before this layer)',
  'caps.test.ts › scenario (Firebreak): enemies route around burning tiles; with the cost at 1 they walk straight through',
];

for (const [task, list] of [['G2a', G2A], ['G2b', G2B], ['I4', I4]] as const) for (const name of list) test.todo(`${task}: ${name}`);
