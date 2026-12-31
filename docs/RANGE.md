# The training range, targets and hero modes

The match foundation the hero shooter's replay baseline is built on (`docs/hero-shooter-pivot.md` §8 step 7; decisions Q10, Q11, Q14–Q17, Q20, Q23, Q30, Q39, Q48). Stats, speed and kits are in `docs/HEROES.md`.

## Modes (`src/mods/index.ts`)

| Mode | Systems | Rules |
|---|---|---|
| `range` (`RANGE`) | the foundation systems (the survivor loop is gone: the director at pivot step 9, the chests and `noSurvivorLoop` at C1), no swap (`solo`) | `hero.fillE`, `hero.respawn` 3 s, `evolution.freeTrigger` |
| `range-swap` (`RANGE_SWAP`) | the range plus the opt-in `swap` Mod | `hero.loadout` 3 |
| `hold` (`HOLD`) | solo, `holdMod` (opens a Hold on the first tick of a habitat map) | — |

The survivor modes (Classic, Survival, Glass Cannon, Boss Rush) were deleted at pivot step 9; `MODES` is `[RANGE]` since the cutover (X1a, D9: Hold needs a habitat map, which the 3D game does not ship; it returns with G2b, and `?mode=hold` opens the range; tests import `HOLD` directly until X1b); the title screen offers `TITLE_MODES`, only `RANGE`. `RANGE` also serves tests and gates as "the foundation" on any map. The shipped page plays the range on the 3D range (below). In the frozen tile game (`?tiles=1`, until X1b) the range *arena* is a separate choice (`rules.worldgen.arena: 'range'`), which the title flow makes for the range modes (`src/main.ts startRun`) unless the URL names a map (`?loc=`, `?world=`).

## The range arena (`src/world/arenas.ts buildRange`)

Map id `range`, the meadow's palette. An open firing field north of the spawn where the range targets stand, a 2 m terrace with a stair flight on the west (walk off its edge, climb back by the stairs), a 1.5 m block on the east that a jump reaches (the 1.84 m apex), four rocks for cover, a pond in the south-east, a tall-grass patch west of the spawn (Fire sets it alight), and three Light throwables beside the spawn.

- **Throwables** (`ArenaMap.throwables`, seeded by `src/sim/bodies.ts seedBodies`): the `cobble` body template, Weight 1 and unbreakable (integrity 0), so any hold move (Wrap, Vine Whip: Power 1; Psychic) picks one up and its release throws it along the aim. It stays to be thrown again. The scattered loose rocks (Weight 2) still need Power 2.

## The 3D range (`src/rules/maps/range.ts`, task G1a)

The range the cutover ships (D9), as authored space IR (docs/WORLDGEN3D.md Q22): map id `range`, 128 × 128 m, played
with `rules.world.source = 'mesh'` on the 3D stack (both flags). Since X1a it is the game: the page with no query plays it
on the shipped rules (`src/rules/shipped.ts`: Rapier, the navmesh, the generated range, shots from the eye; docs/RENDER3D.md
"The 3D range (G1b)"). Its replay baseline is X1a's (below). The familiar areas keep today's places (owner, G1a answer 1): the spawn at (0, 10), the firing
field and the targets north of it, the terrace (2.00 m) and its stairs to the west, the jump block (1.45 m) to the east,
four cover rocks (1.45 m: answer 3), the pond south-east (now three tiers), the tall grass west of the spawn, the three
throwables beside the spawn. The new stations stand round them, each a named station marker (37 in all):

| Area | Stations |
|---|---|
| core | spawn, firing-field, terrace, jump-block, cover-rocks, throwables, tall-grass (a concealment volume; burning and concealment wait for I4), pond-wade (waits for I4), pond-swim, pond-dive (waits for dive) |
| west: movement | ramp (5.00 m wide, grade 0.25, to a 2.00 m deck), step (0.45 m, walked up), wall (1.40 m, jumped; ROADMAP F146: the exact 0.50 / 0.80 m edges are test fixtures), hills (a terrain patch, a 2 m mound) |
| north: size, clearance, cover, camera | cover-rungs (1.45, 2.00, 3.70 m), gap-narrow (1.20 m), gap-large (1.60 m: F145), gap-any (2.00 m), low-ceiling (2.00 m), high-ceiling (3.70 m), narrow-tunnel (1.20 m, the narrow group: answer 6; F141), camera-room (10.40 × 12.00 m, 3.70 m), camera-corridor (5.00 m wide) |
| east: water | underwater-passage (a submerged passage and an air pocket; waits for dive) |
| south: hazards and the future abilities, off the practice route (answer 2) | breakables (a stump, a log, a tree), timed-hazard, lethal-edge (a railed pit with a kill volume), feature, spawn-barrier, item, sandbox, soft-soil, burrow-exit, climb, flight-course, flight-perch, cave (each but the lethal edge waits for its task) |

A station that waits names its task in its record (`waits`) and what it is presented as waiting for (`cue`,
src/rules/stationcues.ts; G1b, the owner's answer 2): a low ground plate with the ability's icon and a hatched rim, its
own space muted, and a message at the top of the screen when a player comes within 4 m: the station's name, "not active
yet", and why. When the ability lands, its cue joins `CUES_LIVE` and the station turns active. The walk from
the spawn takes 0.5–15.0 s for a Medium body (docs/tasks/G1a.md). `range-slice` is the owner's first checkpoint, a 96 ×
80 m piece of the core.

## Targets (`src/rules/targets.ts`, `src/sim/targets.ts`)

A target set is data: per target a species, a kind, an anchor (`spawn`, a habitat ModeGraph place: `contest`, `stageA`, `stageB`, or `marker`, a generated map's named marker: X1a, WORLDGEN3D Q22.4) and an offset, plus a patrol's loop. `RunOptions.targets` puts one down when the run starts; a set that names a marker the map lacks throws then.

| Kind | Moves | Damage |
|---|---|---|
| dummy | stands still | none, and no contact |
| patrol | walks its loop (`targetGoal`, read by `src/sim/enemies.ts`) | none |
| strafe | the ranged behaviour: keeps its distance, shoots | `rules.targets.strafeDamage` 0.3 of its own |

- **Health:** the canon curve, `heroHealth(HP) × rules.targets.hp[kind]`, so a target and a future hero bot take the same time to kill. Incoming damage is divided by the target's guard (docs/HEROES.md).
- **No survivor curves:** a target's speed is its base speed (no stage-time curve), and nothing drops on a kill (XP and pickups were deleted at pivot step 9).
- **Every other enemy** (the Hold Raid party, `pokewatch.spawn` in the dev console) takes the same canon curve, `heroHealth(HP) × rules.enemy.behaviourHp[behaviour]` × its role's `hp` (Raiders also `rules.roles.raiderHp`); `rules.mode.difficulty` no longer scales it. Health never grows with match time or region. Base speed keeps its own formula (`rules.enemy.speedBase + Spe × speedPerSpe`, capped at `speedMax`, × the behaviour's factor) until the co-op wave puts enemies on the hero speed band (pivot Q36).
- **Placement:** `src/sim/placement.ts allowedAt` (habitat restrictions and wide-field reach), else the nearest walkable tile, then `spawnEnemy`'s footprint fit.
- **Pinned:** the far-behind relocation (`rules.enemy.despawnDistance`) never moves a target.
- **Respawn:** a fixed tick count, `round(rules.targets.respawn / dt)` (3 s), at its anchor; no RNG.
- `RANGE_TARGETS`: Geodude and Snorlax dummies, a Rattata patrol, a Gastly strafer. `MESH_TARGETS.range` (`RANGE_MESH_TARGETS`, X1a): the same four on the 3D range's markers `target-1` to `target-4`, which stand at `RANGE_TARGETS`' spawn offsets, the patrol's loop relative to its marker (`tests/meshtargets.test.ts`: the same places, and the same play as the offset set). `HABITAT_TARGETS`: a dummy and a patrol on the contest, a strafer on team B's staging.

## Range rules

- **No fail state:** with `rules.hero.respawn` > 0, a player who faints with no Pokémon left is down for that long (rooted, invulnerable), then back at the spawn with every member at full health (`respawn` event; `src/sim/squad.ts`). With 0 the run ends as before.
- **Free Breakthrough:** `rules.evolution.freeTrigger` makes holding Touch (F) for `rules.evolution.holdTime` (0.4 s) a Breakthrough for an evolver (docs/HEROES.md; `src/sim/evolution.ts`). Elsewhere Touch does nothing yet; Candy prices come with growth.

## Breakthrough (`src/sim/evolution.ts`)

A per-player state, never a world freeze: for `rules.evolution.breakSeconds` (2 s) the Pokémon is rooted and invulnerable (hits and hazards) with its status cleared, then it becomes its next form at full health. `startEvolution(ctx, player, member)` is the one entry (the survivor level trigger that also called it was deleted at pivot step 9); `?evolve=<seconds>` (or `pokewatch.evolve()`) is the dev trigger. The renderer alternates the two forms' sprites over the Breakthrough and the overlay is not modal. Growing needs no code of its own: the new footprint applies from the next tick and `World.moveBody` lets a body out of a tight spot, never further in (`tests/evolution.test.ts`: a corridor, a deck).

## Loadout and swapping (`src/sim/swap.ts`)

`Player.squad` stays an array. `rules.hero.loadout` (1) caps how many Pokémon a player brings; `RunOptions.loadout` names the rest, each with its hero kit (`addLoadoutMember`). Swapping is the `swap` system a mode registers (the `swap` Mod): Tag input and cooldown, the faint replacement, Tag Actions, grey health and the bench. With one Pokémon it never runs. The `tagAction` readiness check counts only where `hero.loadout` > 1. The squad's core (`squadSystem`: the field timer, Flash Fire, the respawn) runs in every mode.

## Hold (`src/sim/modes/hold.ts`)

The control point as its own module: the point (the habitat contest floor, else a site near the player), the offer time, charging, the Raiders' drain and the Raid party from team B's staging. `src/sim/objectives.ts` still schedules and finishes objectives and calls these; `src/sim/enemies.ts` pins Raiders of an active habitat Hold (CLAUDE.md "Hold Raid party"). The item-ball reward is the survivor loop's: it is paid only where the progression system runs.

## The replay baseline

`tests/fixtures/scenarios.ts`: twenty-one scripted input tracks (no bot) on the range, Mt. Moon, Shoal Grotto, Cinder Crater and Shrine Gorge (some of them the same tracks on the 3D flags: `-rapier`, `-navmesh`, `-viewsight`, `-3d`; docs/OVERHAUL_3D.md), hashed every 10 s against `tests/fixtures/replays.json` (`npx tsx scripts/checksum.ts [scenario|all] [--update]`). The shipped game's baseline (X1a, WORLDGEN3D Q22.7) is the five `-mesh` tracks: Charmander, Caterpie, Tauros, Mewtwo and the swap squad on the generated 3D range, on the shipped rules and `MESH_TARGETS.range`. Each is a chain of the range's named stations and markers (no tile map, no navmesh query), so a station's name survives G1d's layout, when they are re-recorded (D31 item 7). `range-kinds` (TW4) covers the aimed kinds of attack and casts with nobody there (`aimedKinds`, `freeCasts`). They keep their tile twins' needs, apart from the grass's burning (inert until I4, D15), and add `contacts`; the ones whose kit fires aimed attacks add `aimedCasts` (TW4), and the swap squad, Totodile in Tauros' place, swims in the pond (`swimTicks`). Each scenario names the coverage it must reach (`needs`: holds, throws, parries, Breakthroughs, ticks under a deck, Tag Actions…; `never`: Wailord's ticks under a 2.9 m deck), counted from events and state every tick; `tests/replays.test.ts` asserts them before the hashes. The harness aims as the browser does: the crosshair ray and the ground aim point under it.
