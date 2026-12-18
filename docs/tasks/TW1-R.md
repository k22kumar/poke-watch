# TW1-R: The test ground walk 1, refined: up only by a step or a slope; feet on the surface

- **Type:** production implementation (fixes), ending with the owner's check of TW1 and TW1-R together.
- **Written:** 2026-12-17, `main` 451645c, by `/design` after the owner's check of TW1.
- **Assumes:** D55 (this task: the owner's answers of 2026-12-17), D53 (the order; TW2 waits for the owner's approval of
  TW1, D54 item 7), D45 (jumps and landings match what is seen; the air-feet rule; no climbing or mantling), D30 (the
  ledge rule per Pokémon), F69 (the roll: the owner's answer of 2026-11-25), F66 (the support rule), D3 and D29 (pixel
  Pokémon stay). DESIGN: "Movement", "The owner's check of TW1 (2026-12-17)".

## Goal

The owner (2026-12-17), after walking TW1:

> "Normal walking should allow Pokémon to move smoothly over gentle slopes, uneven terrain, and small changes in surface
> height. However, walking into an obstacle should not automatically lift the Pokémon onto it or cause it to ride up a
> steep or rounded side." "The distinction between walkable terrain and obstacles should feel natural and physically
> consistent. If an obstacle is too high or steep to walk over naturally, the Pokémon should need to jump." "Apply this
> behaviour consistently across all Pokémon and environmental geometry. Avoid log-specific fixes. I do not have a
> specific height or slope threshold in mind yet."

> "The Pokémon should look naturally grounded on the surface it stands on, regardless of its elevation. Preserve the
> original sprite proportions and pixel art. The feet should appear to rest on the supporting surface rather than clip
> through it or hang down its side when the Pokémon is standing fully on top of it. If the Pokémon is genuinely standing
> near an edge, some visual overhang is acceptable, provided it looks natural and consistent with its position." "The
> behaviour should work consistently across different Pokémon, sprite orientations, body shapes and environmental
> surfaces. Avoid fixes specific to logs or individual Pokémon. I am describing the desired visual result rather than
> prescribing a specific rendering technique."

## What `/design` found (2026-12-17, `main` 451645c; read from the code and measured, nothing changed)

1. **The climb.** Walking straight into the change yard's root segment ("the log", 0.85 m) with no jump, Pichu ends on
   its top; Tauros and Feraligatr ride 0.35 to 0.41 m up its rounded side; on the yard boulder every class rides up 0.14
   to 0.34 m and Pichu reaches 0.85 m. The same numbers on `main` 26bb151, before TW1: older than TW1. The traced cause
   for Pichu: the roll (LOCOMOTION rule 3) measures each rise from what the body rests on now, and on a hull the "top" it
   lands on is the height of the contact on the part's side (src/physics/controller.ts `roll`, `met.top`): 0.45 m, then
   0.63, 0.83, 0.85, one roll a tick, each within the 0.6 m step of the last. ROADMAP F71 ("Steps measured top to top
   can chain") on rounded shape parts, which have no edge for WORLDGEN3D Q6's band to keep clear. What lifts Tauros and
   Feraligatr part way up is not traced (the roll's rule 1, "a body part way up an edge holds its height", or Rapier's
   slide lifting a round bottom: LOCOMOTION "A round bottom rides small lips").
   The measure (a throwaway script of this talk, not kept): each class of the validation set put on the ground 2 m from
   the log's side and end, the yard box and boulder, the 0.80 m ledge and the turned boulder, at three offsets, the wish
   held at the object for 120 ticks with no jump; the highest feet. The task writes its own harness in `scripts/`.
2. **The feet.** Every class stands exactly on the log's top (TW1, `scripts/logrest.ts`); the picture is the fault. A
   PMD sprite draws its nearer feet below its anchor (the outline's `drop`: Pichu 0.21 m to Feraligatr 0.59 m before the
   stretch; docs/RENDER3D.md "Pokémon in the air (task JL)"), as if on the ground in front of the body. On open ground
   that reads as standing. On anything raised (the log, the yard box and slab, a ledge, a terrace's edge) nothing is in
   front, so those rows hang down the side, and since TW1's card pull they draw over it (the owner's four screenshots,
   2026-12-17). JL's air-feet lift (render/airfeet.ts) raises a card by that reach only by its feet's height over the
   support under its axis, which is 0 on a top.

## Scope

1. **Up only by a step or a slope (sim, shared rule).** A body on its support goes up only:
   - by stepping onto a top no higher than the step above the ground it stands on (`rules.player.stepHeight`); or
   - by walking up a walkable slope (`rules.physics.controller.maxSlopeDeg`).
   Walking into anything else blocks the body at its height: it is never lifted onto it, and never rides up a steep or
   rounded side, from any side, whatever the object's form (axis box, turned box, hull, closed mesh, terrain). Uneven
   ground, small lips and gentle slopes stay smooth to walk over. Measure first, with a harness in `scripts/`, which
   mechanism lifts each case (the roll's chain, the roll's hold, Rapier's slide), for every class of the validation
   set, every authored map's objects and the 3D range; then fix each at the shared rule. Every threshold is a number in
   `src/rules/`, read from `ctx.rules` (the owner has none in mind yet: they are tunables).
2. **Feet on the surface (render, shared rule).** A Pokémon standing wholly on a top looks grounded on it: no rows hang
   down the side or cross the surface. Near an edge some overhang is allowed where it looks natural for where the body
   stands. Open ground keeps today's look (the owner's pick of D45: "Use the air-feet variant"). The pixel art and its
   proportions are unchanged. The technique is the task's (one candidate: the air-feet lift taking the support under
   the drawn feet, toward the camera, as well as under the axis). Verify with the validation set and more body shapes
   (a long body, a tall one, a wide one, a floating one), every facing row, on open ground, the log, the yard box and
   slab, the 0.45 and 0.80 m ledges, the terraces' edges, the slope, and the 3D range's rocks.
3. **Pass marks before frames** (the owner's plan-review rule): write the pass marks for item 2 as checkable statements
   before capturing (for example: with the footprint wholly on a top, no opaque card pixel lies below that top's edge on
   the screen; on open ground every frame equals today's). Then capture before and after from the gameplay camera
   (`tools/tw1frames.mjs`, extended) and look at them.
4. **Before and after, in numbers:** the climb harness, `scripts/jolts.ts` (TW1's table), the stuck checks and
   `worldcheck`.

## Out of scope

- The step height and climb angle's values (tunables; the owner sets them later).
- New traversal: climbing, mantling (D45), the ledge catch's own rule (D30) beyond keeping it working.
- The camera (TW3), the clean picture (TW2), the ground ring (TW7).
- The objects' fit rules (FM) and the log's own size (F309).

## Records to read

- docs/tasks/TW1.md "Record"; docs/LOCOMOTION.md "Resolvers (I1b)" rules 3 to 7, "Where it differs from the tile
  resolver"; ROADMAP F69, F71, F202, F295, F306, F309, D45, D55.
- docs/SHAPES.md 3.9 and 3.10 (shape parts in the roll, the test ground); docs/WORLDGEN3D.md Q6 (the step band).
- docs/RENDER3D.md "Pokémon in the air (task JL)", "Cards at the body's front (task TW1)"; render/airfeet.ts,
  render/framing.ts (the outline's `drop`, `drawnRise`); docs/tasks/JL.md (the unified anchor, evaluated and refused).
- docs/playtests/2026-12-17-test-ground.md "The owner's check of TW1 (2026-12-17)".

## Open questions

- **Decide now:** none (D55).
- **Can wait:** the step height and the climb angle (tunables, unchanged); how much overhang near an edge looks natural
  (a presentation number from the frames, the owner's to tune).
- **Needs play (the owner's check of TW1 and TW1-R):** walk into the log, the yard boulder and box, the ledges and the
  terrace walls with a small and a big Pokémon, without jumping: blocked, never lifted. Walk over the uneven ground,
  the slopes and the stair: smooth. Stand on the log, the box and the slab, and near their edges: feet on the surface.

## Gate profile

`movement`, and `render` for item 2. A replay hash that moves because of item 1 is re-recorded once with the reason in
the commit (D8); a moved map `gameplayHash` is a stop.

## Stop conditions

Stop and report if:
- a fix needs a per-Pokémon, per-object or per-map exception;
- a station or route an authored map needs becomes unreachable (`worldcheck`, `stuckwatch-mesh`), or the stepping and
  jump tests need their numbers changed;
- item 2 needs the sprite art changed, or changes the look on open ground;
- anything on the docs/PROCESS.md stop list happens.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md). On 2026-12-17 the next
free numbers were F311 and D56.

Set the row to its end state on the branch.

## Record (task TW1-R, 2026-12-17, `fix/tw1-r-step-feet`)

### Item 1: up only by a step or a slope

**The measure** (`npx tsx scripts/climb.ts`): every obstacle of every authored map (a shape object's parts together; a
kit box or a closed mesh on its own; open terrain meshes are ground), walked into by each hero of the validation set
from eight headings at three aims (its middle, a third of the way to either side), from the ground one footprint and
1 m from it, the wish held for 120 ticks with no jump. A walk is a CLIMB when, on a tick its feet rise, they are more
than 5 cm above the highest height a walker may reach by D55's rule along its own path and one footprint and 0.25 m
round it: the heights under the path every 2 cm, where a stretch steeper than the climb angle (a riser) counts only
once it ends in a top or a walkable slope within the step. Each lifting tick is tagged by the mechanism that lifted it
(`step`: the roll from the feet; `chain`: the roll from a perched body's contact, F71; `slide`: Rapier's own slide;
`rest`: the rest rule). Starts in a liquid are skipped (the range's pool).

**What lifted the bodies, on `main` c37e8d5** (the shape test ground, 2719 walks, 204 climbs; the range and the range
slice, 11,277 walks, 0): the roll, every time. Its landing took the height of the contact it landed on, which on the
side of a rounded part is below the part's top, and a perched body measured its next roll from that contact. So Pichu
rolled onto the 0.85 m log, 0.45 → 0.63 → 0.83 → 0.85 m (`--trace shapeground:yard-root:2:pichu`); from the boulder's
0.45 m step it rolled 0.39 m in one tick up the 2.2 m boulder's flank. Rapier's slide lifted nothing over 5 cm in a
climb (0.05 m in all, against 64.8 m by the roll from the feet and 26.7 m by the chain). Head-on walks into the log 2 m
from its sides and ends lift Tauros and Feraligatr 0.00 m on `main` and on the branch (the review's check): /design's
"0.35 to 0.41 m up its side" is a walk along the yard slab's flank (F314, below).

**The fix** (src/physics/controller.ts, one shared rule; LOCOMOTION rule 3):
1. A roll is taken only when it leads onto a top no more than the step above what the body rested on (`leadsOnto`):
   from where the round bottom lands, inward, the support every `step.lead` m (0.04) from the highest top the step
   allows, while the surface rises steeper than the climb angle along the walk or across it on both sides; a top or a
   walkable slope ends the walk. A ray that starts inside a solid reads its start, and a sideways sample past the limit
   counts as steep (inside the log it read the probe's start, which beside a sample just under the limit looked level).
2. A perched body measures from its feet unless its round bottom rests on a top: an axis box's top, a part's top
   within `rest` of its highest point (the stair's turned treads), or a contact within the climb angle, and that top no
   more than the step above its feet (review round 1: Feraligatr between the log's west end and the yard box, from
   (4.15, 15.85) with the wish (−0.707, 0.707), touched the log's 0.85 m edge with its round bottom's side from the
   ground, measured its roll from there and rolled onto the 1.2 m box: 1.20 m on `main`, 0.05 m now).

**The rule's test** (`tests/climbrule.test.ts`, review round 2): on the shape test ground with no jump, Pichu,
Totodile, Tauros and Feraligatr walking into the log from both sides and both ends rise at most 0.5 m; Feraligatr from
(4.15, 15.85) never reaches the yard box (at most 0.1 m); every class still walks onto the yard slab (0.45 m). Checked
both ways: on the `git archive` copy of `main` c37e8d5 the first two fail (Pichu rose 0.850 m onto the log, Feraligatr
1.157 m onto the box) and the third passes; on the branch all three pass.

**After** (the same harness; the record's numbers re-run after review round 1, `main` c37e8d5 against 127e7ba):
- The default sweep (8 headings, 3 aims, 1 m from the obstacle; 13,996 walks each side): climbs on the shape test
  ground 204 → 0, the range 0 → 0, the range slice 0 → 0.
- The dense sweep of the shape test ground (`--headings 24 --aims 5 --gaps 1,0.3`; 27,442 walks each side): flagged
  2413 → 23. The 23 after, traced: 22 start on the log (0.85 m) and step 0.30 to 0.35 m onto the yard box (1.2 m), a step
  the harness's verdict misses where the body has slid off the log's edge before stepping; 1 is Feraligatr walking along
  the hollow's ramp (about 11°) with its round bottom on the ramp and its axis over the floor beside it (0.24 m in
  0.6 cm lifts), a walkable slope. Holds part way up 1256 → 939.
- Holds part way up (feet over 0.1 m above the support under the axis, grounded, 12 ticks in a row; the harness counts
  them since review round 1): the shape test ground 140 → 106, the range 197 → 197, the range slice 8 → 8. Most are a
  round bottom on a step's or a box's edge it is rolling onto or riding past (LOCOMOTION "A round bottom rides small
  lips"); the long ones are F314.

The obstacles' highest rises after: the log 0.00 (Tiny) to 0.45 m (Extra Large) — the yard slab beside it, 0.45 m, is a
step; the yard boulder 0.45 m (its low skirt and the slab); the boulder 0.45 m (its step). Steps, slopes and the stair
are unchanged: every class still walks onto the 0.45 m ledge, slab and step, up the 25° slope, the stair and the arch
slope.

**Not fixed: a body moving along a low step's flank rides part way up it** (F314). Tauros from (2.27, 17.03) with the
wish (0.966, −0.259) slides along the log's south side, then along the yard slab's flank (0.45 m, a step), held
0.35 m up it for 19 ticks with the support under its axis on the ground, then slides back down; Feraligatr 0.42 m for
12 ticks. The same on `main` and the branch: older than TW1-R. Tried and not kept: lifting or holding only while the
wish points at the edge (a cosine of 0.5 between the wish and the direction to the edge stops it, but refused Extra
Large's 45° climb of a 0.5 m step at 0.5 m/s and a tick of Tiny's 9 m/s flight, which `tests/stepping.test.ts` asks
for; 0.3 keeps those and does not stop it).

### Item 2: feet on the surface

**The rule** (render/airfeet.ts `edgeLift`, `FRAMING.airFeet.edge`; docs/RENDER3D.md "Feet on the surface (task
TW1-R)"): the view ray through the card's lowest drawn row crosses the feet's level (less `tol`, 0.03 m) in front of
the anchor; where the support there is lower, the top's front edge is bisected and the card rises until the ray through
its lowest row meets the feet's level at that edge, less `overhang` (0), at most to the feet and no more than the drop
past the edge. It joins JL's lift and its easing, for the player and every enemy (a hovering enemy keeps JL's alone).

**Pass marks, written before the frames:** (1) with the footprint wholly on a top, no opaque card pixel below that
top's front edge on the screen; (2) on open ground every frame equals today's; (3) near an edge, the lowest row ends at
the edge's line; (4) the art's size and proportions unchanged.
- Marks 1 and 3: `tests/feetsurface.test.ts` on the card shader's CPU twin (tops 0.1 to 3 m deep, cameras 5° to 60°,
  1.1 to 6 m, reaches 0.21 to 0.59 m; a perched body; a step down under the tolerance; the overhang).
- Mark 2: `node tools/framecheck.mjs <branch build> <out> --ref <main build>`: 10 of 10 frames pixel-identical on WebGL 2
  and WebGPU (the title, its backdrop, the hero at the spawn, a shot, a crowd).
- Mark 4: the card only moves up (`airLift`'s lift); nothing else of the card changes.

**Frames** (`node tools/tw1frames.mjs <build>/index.html <out> --set feet`, on a build of `main` c37e8d5 and one of the
branch, over 400 frames each; looked at side by side): the validation set and Eelektross (long), Mewtwo (tall), Avalugg
(wide) and Magnemite (floating), on open ground, the log, the yard box and slab, both ledges, the first terrace, the
slope, the boulder and the range's rock nearest its spawn, in three facing rows; Feraligatr and Tauros on the log in all
eight; and each species held as an enemy on the log, the yard box and slab, both ledges and the boulder, seen from about
3 m (`feet-held-*`: lower, as the owner's screenshots look across the tops). Seen:
- Feraligatr on the log (`feet-held-log-feraligatr-0`): before, its feet hung over the log's near side; after, they end
  on the log's top edge. The same on the yard box's end (`feet-held-yardbox-feraligatr-0`).
- Tauros on the log, side on (`feet-held-log-tauros-2`): after, its hooves end above the log's top line in that frame.
  The lift uses the most any frame of the clip reaches below the anchor (JL's rule, so the card never bobs with the
  walk); a frame whose legs are drawn shorter stands that much higher. Play item (F313).
- Pichu, Magnemite, the range's rock (wide, 1.45 m): unchanged, as the rows end on the top.
- A capture of the same build twice differs by up to 395,000 pixels (the yard's text, the lens's ease, wall-clock
  effects), so these frames are compared by eye, not by pixel; the pixel check is framecheck's (F311).

### Item 4: before and after

- The climb harness: above.
- `npx tsx scripts/jolts.ts` (TW1's table; jolts / over 5 cm / over 10 cm / largest, m), `main` c37e8d5 against the
  branch. No hits: step-up 473 / 202 / 89 / 0.424 → 400 / 151 / 53 / 0.370; walk-down 504 / 116 / 27 / 0.308 →
  493 / 98 / 14 / 0.258; roll-off 173 / 18 / 0 / 0.094 → 174 / 18 / 0 / 0.094; the rest unchanged. With hits: step-up
  657 / 318 / 125 / 0.610 → 520 / 226 / 84 / 0.408; walk-down 669 / 324 / 85 / 0.322 → 644 / 311 / 76 / 0.284;
  roll-off 501 / 212 / 42 / 0.124 → 491 / 211 / 42 / 0.124; knocked off a top by a hit: Tiny 137 → 129, Large 154 →
  153, Extra Large 164 → 164, Small and Medium unchanged. (Re-run on 127e7ba after review round 1; the walks without
  hits did not change with it.)
- `npx tsx scripts/worldcheck.ts`: every map passes, `main` c37e8d5 and 127e7ba alike (573 ok lines each; the files
  differ only in the build timings).
- `npx tsx scripts/stuckwatch.ts mesh:range 3 120 --known tests/fixtures/stuckwatch-known.json` (`stuckwatch-mesh`):
  9 player episodes, 9 pinned, 0 TRAPPED, 0 enemy episodes, before and after alike.
- `npx tsx scripts/stuckwatch.ts mesh:shapeground 3 120 --known tests/fixtures/stuckwatch-known.json`: 10 player
  episodes, 8 pinned, 0 TRAPPED, 0 enemy episodes before; 12, 10 pinned, 0 TRAPPED, 0 after. Pinned is the crowd pile
  (F270), TRAPPED the gate.
- Replays: no hash moved (`npx tsx scripts/checksum.ts all`, `tests/replays.test.ts`).

### Decided without asking (D10)

1. **The roll's probe walks inward from the landing** (`step.lead` 0.04 m), not one point a footprint inward (the ledge
   catch's probe, JL). One point read the slab's height past a low step under a slope, and, from the log's end walked
   along its flank, a height that is level along the log and 60° across it. Criterion: `tests/climbrule.test.ts` (no
   body rises past 0.5 m walking into the log from its sides and its end; a step stays a step), and the climb harness,
   204 → 0 on the test ground and 0 → 0 elsewhere, with every step test unchanged (`tests/stepping.test.ts` 11 of 11). Undone by
   removing `leadsOnto`'s call.
2. **The cross-check takes one side or the other** (the surface level within the climb angle on at least one side
   across the walk), so a box's corner, where one side falls off the top, still reads as a top. Criterion: as item 1
   (`tests/climbrule.test.ts`, the step tests, the harness).
3. **A perched body on no top measures from its feet**, not from the support under its axis: a ledge catch perches a
   body at most its `rise` below the top it rides onto, often far above the support under its axis, so measured from
   there the next roll would be refused and the catch would stop carrying it on (D30). Criterion:
   `tests/rockedges.test.ts` and `tests/jumplanding.test.ts` pass unchanged.
4. **The feet's lift is the view ray's** (`edgeLift`), not the support under the drawn feet one footprint toward the
   camera (the brief's candidate): where the rows end on screen depends on the camera's elevation, and one point
   toward the camera lifted bodies whose rows end well inside a wide top. Criterion: pass marks 1 to 3 in
   `tests/feetsurface.test.ts`; framecheck 10 of 10 identical. `tol` 0.03 m, `halvings` 8 (a 1/256 share of the ray's
   reach), `overhang` 0: rule data in `FRAMING.airFeet.edge`, not pinned by any test.
5. **A walking enemy asks one support a frame** for its edge (two more and the bisection only on a top). Before, a
   walker on the ground asked none. The cost is one physics ray per enemy per frame; `gpu-release` in the gate run.
6. **The harness's verdict** (`scripts/climb.ts`): a CLIMB is judged on rising ticks against D55's rule along the
   body's own path and one footprint and 0.25 m round it. A straight-line verdict flagged bodies that slid along a wall
   into the stair, and a verdict on every tick flagged a body held 8 cm up a boulder's foot as it came down off the
   step beside it.

7. **A perched body's base is a top only within the step of its feet** (review round 1). Alternatives: a base only
   from a contact within the climb angle (drops the box and part tops the diagonal staircase and the stair's turned
   treads use). Criterion: `tests/climbrule.test.ts` "a big body between the log's end and the yard box (1.2 m) never
   ends on the box" (the reviewer's repro, 1.20 → 0.05 m), the climb sweeps, `tests/stepping.test.ts` 11 of 11.
8. **The feet's lift reads supports in the drawn frame** (`edgeLift`'s `drawnAbove`, review round 1): after a step down
   the stair smoothing draws the sprite above the body, and the supports read at the body's height lifted the card on
   level ground by that much again. Criterion: `tests/feetsurface.test.ts` "a card drawn above its feet by the stair
   smoothing lifts nothing on level ground".

### Not changed, and why

- Rapier's slide ("a round bottom rides small lips") is unchanged: it lifted nothing over 5 cm in a climb.
- The card's sideways overhang (a card wider than the body past a top's side edge) is not lifted: the lift checks the
  card's centre line (F312).

### Review and merge

Three review rounds (`task-reviewer`): round 1 FIX 1–4 (answered: the perched base, the drawn frame, the before and
after numbers; the flank ride recorded as F314), round 2 FIX (the climb rule's test, `tests/climbrule.test.ts`), round 3
FIX on two lines of the draft report only (the base commit, the count of D10 items), corrected; the reviewer found the
branch itself passing every check. The owner, asked whether to merge after the third round (2026-12-18): "Merge now".
