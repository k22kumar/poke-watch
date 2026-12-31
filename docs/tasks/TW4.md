# TW4: The test ground walk 4: aiming, attack origins and what a move needs

- **Type:** production implementation (sim), with a measuring step that can stop it; ends with the owner's check.
- **Written:** 2026-12-30, `main` 24b5022, by `/design` with the owner's answers of that day (D66).
- **Assumes:** D66; D53 items 5 and 6; D26 (drawing, sensing, targeting and obstruction are separate); D61 item 2
  (the camera, sight, collision and attacks are independent); D57 (hits stay on the body until this task asks); D8.
  It supersedes D51's launch when it lands.
- **Do not start before** TW3-P is merged and the owner has checked the new camera. The owner (2026-12-30): "Don't start
  building until the new camera is merged and I've checked it."

## Goal

Attacks leave the Pokémon, fly to the point under the crosshair and stop on what is in between. The crosshair tells the
truth about that before the player fires.

The owner (2026-12-17): "I want attacks to originate naturally from the Pokémon and travel toward the point the player is
aiming at. I do not want projectiles to visibly warp, swerve, or snap onto the camera's crosshair line after being fired."

The owner (2026-12-30):
- The crosshair: "Change the crosshair when I'm on an enemy my Pokémon can see, my move can reach it and nothing is in the
  way. Show it with a shape as well as red. A blocked shot gets its own shape and is no longer red. An enemy my Pokémon
  can't see never changes the crosshair."
- The distance: "When my crosshair is close to an enemy my Pokémon can see, the shot uses that enemy's distance. Make the
  change gradual so shots never swerve. Never bend the shot toward the enemy. Measure the miss first."

## Measured (2026-12-30, before the task)

All 58 `PROTOTYPE` heroes, `Rig3D` at rest on open ground in Node, sprite outlines, a 1.0 m enemy 10 m ahead, the
crosshair at the height of its middle, the launch at the anatomy table's `mouth`. "Old" is the shoulder camera, "new" is
preset 9 (TW3-P). The scripts were throwaway: step 1 writes the harness.

| Aiming just ahead of a running enemy | Old | New |
|---|---|---|
| Flat ground: side miss, median (worst) | 0.74 m (1.35) | 0 (0) |
| Flat ground: height miss, median (worst) | 0.07 m low (0.14) | 0.30 m low (0.37) |
| Flat ground: heroes whose shot passes under or over the body (height only) | 0 | 0 |
| Enemy 2 m up, wall at 40 m: height miss, median (worst) | 0.46 m low (0.65) | 0.89 m low (1.70) |
| The same: heroes whose 0.4 m shot (Water Gun) passes under | 0 | 29 |
| Enemy 2 m up, open sky: the same count | 0 | 41 |

| Cover halfway (5 m), the enemy on the ground behind it | Old | New |
|---|---|---|
| 0.9 m high: heroes who see the enemy's middle over it | 3 | 46 |
| Of those, shots that hit the cover | 0 | 43 |
| 1.45 m high: see over it, and hit it | 0, 0 | 14, 14 |

What this means:
- Today the miss is 0, because a shot starts on the crosshair's line (D51). The launch from the Pokémon creates it.
- With the centred camera the miss is in height only, while the origin is on the body's middle line. An origin at the
  side (a hand, a cannon) brings a side miss back.
- Blocked shots over low cover become common. The owner's rule stands: the cover takes the hit (D53 item 5).

## Scope

1. **Measure first.** Read this brief again against `main` after TW3-P. Write the harness (`scripts/`, a diagnostic) with
   the origins of step 2, and report the tables above again, with side origins. If no hero's shot misses a flying or
   jumping enemy any more, stop before step 4 and tell the owner.
2. **Origins as data** (D53 item 6; F88). Named origins per Pokémon in the anatomy table (`src/rules/anatomy.ts`), with
   defaults by body shape. The origin a move uses is data by kind of move, and a move can override it. No species or move
   is special in code.
3. **The launch.** The shot flies straight from its origin to the aim point, with its own size, path and range. The first
   thing in between stops it. A wall between the body and the origin moves the origin back to the body. Remove D51's line, the
   drawn shot's easing onto it (`src/render/shotdraw.ts`, `src/rules/shotlook.ts`) and the aim's reading of the camera's
   lens rule (F330).
4. **The aim distance** (D66 item 2).
   - The aim point moves along the crosshair's line only. It never leaves the line toward an enemy.
   - An enemy that counts (step 5) and is under the crosshair decides alone.
   - Otherwise an enemy that counts and is close to the crosshair gives its distance, by a weight that falls smoothly to 0
     with the gap. With no such enemy, the aim point is what the crosshair rests on.
   - Blend 1 / distance, not the distance. Start from docs/research/attack-feedback.md "Aim distance rule", with this
     change: the weights stay continuous when the crosshair moves from one enemy onto another, or off it.
   - A shot in the air never changes its path because of this rule.
   - Every number is in `rules.aim`. The testing panel has a switch, so the owner can compare with and without.
5. **Which enemies count.** One rule for the crosshair and the aim distance:
   - the Pokémon sees it: a clear line from its eye, tested against what blocks **sight** (`blocksSight`), so leaves and
     tall grass hide. `eyeSeesEnemy` tests what blocks shots and sees through leaves: do not use it as it is;
   - and the player's picture does not hide all of it (the owner, 2026-12-17: "Invisible or fully obstructed targets
     should not activate the red reticle"). The lens is the ray's start, so the sim can test it.
   - An enemy that does not count changes nothing before the shot: not the crosshair, not the aim point, not the angle.
     The shot still hits it if it is in the path. This closes F340.
6. **One attack check, for every kind of attack.** A pure function with the real attack's origin, size, path and range:
   shots, beams, volleys, homing shots, cones, dashes and melee. It writes nothing to the sim. It includes the world,
   allies and shields that stop attacks. A move with no path (a buff) shows the plain crosshair. It reads the move the player is
   about to use: the one winding up, else the one held or queued, else the primary (F341).
7. **The crosshair's states, as data.**

   | State | When | Look until TW7 |
   |---|---|---|
   | On target | The crosshair is on an enemy that counts, the move reaches it, and nothing is in the way | Its own shape, and red |
   | Blocked | The world, an ally or a shield stops the attack short of the aim point | Its own shape, not red |
   | Out of reach | The crosshair is on an enemy that counts, past the move's reach | Today's dimmed shape |
   | Plain | Everything else, also a wall the player aims at on purpose | Today's ring |

   - Short of the aim point: start with more than 0.3 m, or 5 % of the distance if that is larger.
   - A volley or a cone also reports the blocked share. Its look is TW7's.
   - Another enemy that counts and takes the hit first is not "blocked". The crosshair is then plain.
   - A state shows on the next frame and goes after a short hold, so a thin pole does not make it flicker.
8. **Free to attack** (the owner, 2026-12-17). `chain`, `drain`, `barrage`, `vortex` and `strike` go on the 3D path and fire
   with no target. A move that needs a target says so in its data. So does a move that pierces, bypasses or goes round
   obstacles.
9. **The hero bots' eye rule** (F275): align it or keep it, and report which.
10. **Records.** docs/THIRD_PERSON.md, docs/VISIBILITY.md (targeting gets its rule), docs/CAMERA.md "The aim",
    docs/RENDER3D.md, the notes on D51 and D53, `src/sim/aim.ts`'s header, the ROADMAP and DESIGN rows. The replays are
    recorded again once, and the commit says why (D8).

## Out of scope

- The landing outline for thrown and placed moves, and thrown moves that hit walls (TW5; D66 item 3, F342).
- The final shapes, the ring on the surface that is hit, the bar (TW7, with the owner's reticle). Hit marks (TW6).
- New keys, Focus, charged moves. The camera's values.

## Records to read

docs/research/attack-feedback.md (first its table of differences; then "Rules the system must follow", "Aim distance
rule", "Shared attack check", "Starting numbers"); docs/playtests/2026-12-17-test-ground.md sections 2 to 4 and "What the
investigation found" 3 to 5; docs/VISIBILITY.md; docs/THIRD_PERSON_IMPLEMENTATION.md §13, §14; ROADMAP D51, D53, D66,
F88, F90, F241, F275, F330, F340, F341; docs/research/sprite-body-mismatch.md (the hit-shape step).

## Open questions

- **Decide now (the owner, before code):**
  - Do attacks hit the body, as today, or the drawn picture's width? The owner moved this to this task (2026-12-20:
    "Decide at aiming task"). The pictures are wider than the bodies: median 2.0×, up to 3.8× (F317).
  - Does a shot need as much room at a corner as its drawn size (0.4 to 0.9 m), or only its centre, as today (F241)? D53
    item 5 asks for both: "projectile dimensions", and no attack stopped "unnecessarily" near corners or ledges. Measure
    both on the test ground's corners, then ask.
- **Can wait:** which moves leave from which body part, past the defaults by kind.
- **Needs play (what to look for):**
  - Low cover: you see an enemy over a wall and the wall takes the hit. Does that feel fair, or does it happen too often?
  - Aim ahead of a runner, a jumper and a flyer, with the distance rule on and off.
  - Fire past an enemy at the wall behind it: do you notice that the shot lands high?
  - Do shots leave from a believable place on every Pokémon?

## Pass marks (proposed; confirm the numbers with the owner before tuning)

- The check and the real attack agree on every recorded shot in which no hidden enemy takes part.
- The same run with the hidden enemies removed gives the same crosshair state, aim point and launch direction on every
  tick before a shot meets one of them.
- Aiming ahead of an enemy 2 m up: 0 of 58 heroes' Water Gun passes under a 1.0 m body (29 and 41 without the rule).
- The aim point is on the crosshair's line on every tick.
- A slow sweep past one enemy and past two at different distances: the launch turns at most 3° per 1° of crosshair, for
  every hero, with no step.
- Walking past a pole, a fence and a doorway: no state shows for less than its hold time.
- Every state is told apart in greyscale.
- `perf-sim-mesh-50` holds.

## Gate profile

`movement,render`.

## Stop conditions

- TW3-P is not merged, or the owner has not checked the new camera.
- A replay moves for a reason other than this task's launch, origins or target-free moves.
- A rule needs a species or a move named in code.
- The sight test in the tick breaks `perf-sim-mesh-50`.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state on the branch.

## The owner's answers (2026-12-31)

Asked before the code, with the measurements of `scripts/aimmiss.ts` ("Record", below). The words as given.

1. **What attacks hit, the body or the whole picture** (offered: keep the body, recommended; as wide as the picture; decide after
   playing):
   > Use simplified, Pokémon-specific combat hurtboxes that accurately closely approximate each Pokémon's physical body. Keep combat
   > hurtboxes separate from movement collision. Keep stable body hitboxes rather than making collision follow every sprite frame. But
   > check unusually wide Pokémon individually. If about 20% of Avalugg's visible picture lets Water Gun pass through, that deserves
   > adjustment; a low average across the roster doesn't resolve that case. Fit the main visible body reasonably closely, without making
   > every animation change what can be hit.
   >
   > Use a single primitive where it provides sufficient accuracy. Use multiple primitives for Pokémon with complex body shapes. Do not
   > use exact visual mesh collision or require every Pokémon to use an upright capsule.
   >
   > Include substantial physical body parts. Exclude decorative effects and minor details where appropriate. Minimize visible false
   > hits and false misses.
   >
   > Ensure that the crosshair communicates actual attack feasibility. Do not use crosshair feedback as a substitute for accurate
   > hurtboxes.

   Asked when to build it: "Own task, right after (Recommended)" (offered: in this task; body shapes first). Row HB.
2. **A shot's room at corners** (offered: half its width, recommended; only its middle, as today; its full width):
   > Use the effective physical collision volume of each attack when evaluating obstructions. Do not use a centerline-only check for
   > attacks with meaningful physical width.
   >
   > Distinguish the physical collision volume from decorative visual effects. Keep the effective collision volume consistent with the
   > attack's visual representation.
   >
   > Use attack-specific collision shapes and dimensions rather than a universal collision radius or arbitrary percentage of visual width.
   > Keep the current centre-line rule for now. I want to preserve "if the crosshair sees past the corner, I can shoot past it." Make the
   > shot's appearance match that behaviour as closely as practical. Only introduce extra clearance if playtesting shows the clipping
   > looks worse than having otherwise clear shots blocked.

   Read as: the centre line decides now; the room is data per attack, 0 for each, so it can grow after playtesting. The owner was told
   this reading and that "half its width" meant about 0.19 m on each side, not 0.375 m.
3. **An enemy seen over a low wall that the shot's path meets** (asked because answer 2 and D53 item 5 differ there): "The wall takes
   the hit (Recommended)" (offered: the shot goes over; decide after playing).
4. **Red** (asked because the answer below and D66 item 1 differ): "Red = clear enemy (Recommended)" (offered: red = blocked).
5. **The pass marks** (offered: use these marks, recommended; a smoother sweep; decide after playing):
   > Accept the proposed criteria with the following refinements:
   >
   > Attack previews and crosshair feedback must use the same trajectory and collision rules as the actual attack.
   >
   > Hidden enemies must not influence pre-attack feedback, aim direction, convergence distance or aim correction. Actual attacks must
   > still interact with them normally.
   >
   > Correct unintended misses caused by camera-to-attack-origin parallax across horizontal and vertical aiming.
   >
   > Preserve deliberate projectile leading and aiming at empty space. Do not introduce unintended target tracking or automatic aim
   > correction.
   >
   > Ensure smooth, predictable changes in attack direction without unexpected snapping or redirection.
   >
   > Treat the proposed 3:1 angular ratio as an initial test threshold, not a permanent design requirement.
   >
   > Test close-range combat, distant combat, airborne targets, elevation differences, environmental obstructions, moving targets and
   > transitions between targets and empty space.
   >
   > Validate the system across different Pokémon body proportions, attack origins, attack types and representative multiplayer network
   > conditions.
   >
   > Use automated tests to verify mechanical correctness. Use competitive playtesting to evaluate readability, responsiveness,
   > predictability, fairness and skill expression.
   >
   > Establish general rules that remain applicable as the Pokémon roster and attack library expand. Avoid solutions that only resolve the
   > current Water Gun test cases.Those are useful checks, with these refinements:
   > - The aiming indicator and actual collision must use the same rules. Verify this on stationary targets within range; moving targets
   >   can dodge during projectile travel.
   > - Hidden enemies must not change aiming feedback or shot direction before contact.
   > - Aiming ahead of a flying enemy should follow the chosen line naturally. Fix unwanted depth changes without adding a downward bias or
   >   automatic lead.
   > - Sweeping across enemies must produce no sudden direction changes. "At most 3° per 1° turned" is only a safety ceiling; ordinary
   >   mouse aiming should stay close to 1:1.
   >
   > Test close and distant targets, wide and tiny Pokémon, elevated enemies, and cover edges. Passing the measurements makes it ready for
   > the final playtest; the playtest decides whether it feels finished. Two details worth catching: half of a 75 cm shot's width means
   > 37.5 cm clearance, so that is a substantial change to corners. Also, red currently means "blocked" in your game—keep that meaning
   > consistent rather than also using red for "this will hit an enemy."

   The game has no online play, so network conditions cannot be tested; the owner was told.

## Record (2026-12-31)

Branch `feat/tw4-aiming`. The rules as built: docs/THIRD_PERSON.md "Aiming and attacks".

### Step 1: the measurements before the change (`scripts/aimmiss.ts miss,cover,corners,width`)

58 heroes with the shipped camera, a 1.0 m enemy 10 m away, the crosshair just ahead of it, the shot aimed at what the crosshair
rests on. "Side": an origin 0.8 footprints to the side, which adds 0.28 to 0.32 m of side miss (median; worst 0.61 m).

| Scene | Height miss, median (worst) | Heroes whose Water Gun passes under it |
|---|---|---|
| on flat ground | 0.30 m (0.37) | 0 |
| jumping, 1 m up | 0.85 m (1.08) | 16 |
| 2 m up, a wall at 40 m | 0.91 m (1.70) | 29 |
| 2 m up, open sky | 1.04 m (1.70) | 41 |
| 4 m up, open sky | 1.62 m (2.48) | 57 |

- The stop of step 1 does not apply: most heroes miss a flier without the distance rule.
- Low cover 5 m away: 58 heroes see over 0.45 m and 9 hit it; 46 and 43 at 0.90 m; 14 and 14 at 1.45 m.
- Corners of the shape test ground, the share of free shots a wider shot would lose: 0.1 m 1.4 %, 0.2 m 2.8 %, 0.3 m 4.2 %,
  0.4 m 5.9 %, 0.7 m 11.0 %, 0.9 m 15.8 %. (The same run on the finished task: 6.2, 12.0 and 16.8 % for the last three.)
- The picture against the body: a 0.4 m shot misses 0 % of the median hero's picture and 19.8 % of Avalugg's.

### The pass marks

| Mark | Result |
|---|---|
| The check and the attack agree | `tests/attackaim.test.ts`: every aimed kind, five heroes, open ground, a low wall and two corners, 1,990 shots at still enemies (1,532 on target, 361 out of reach, 97 blocked): the crosshair says on target exactly when the attack hits. Blocked shots end where the crosshair said |
| Hidden enemies change nothing before contact | The same run with and without the enemy: identical state, aim point and launch on every tick it is hidden behind a wall, in a hedge, or behind a deck that hides it from the picture only. The same with 50 of them packed beside the crosshair, and with 40 on the line to the target. The attack still hits them |
| Aiming ahead of an enemy 2 m up | 0 of 58 heroes pass under or over it, at 5, 10 and 15 m, and the same on the ground, 1 m and 4 m up. With the rule off: 58, 40 and 36. Runners and fliers at 5 m/s are hit |
| The aim point is on the line | Within 1e-9 m on every tick of the sweeps |
| Sweeps: at most 3° per 1°, no step | 15 scenes, 58 heroes. Sideways: 3.00 at most, median 1.1 to 2.1. Up and down: 2.96 at most from 4 m on. **Not met 3 m away: 3.16** up and down (Corviknight; median 2.77): F355. Ordinary aiming past an enemy 14 m away: under 1.3 |
| No state for less than its hold | A pole, a fence and a doorway at walking speed: every state stays 0.06 s or longer |
| Told apart in greyscale | Three shapes; out of reach is the plain ring dimmed (`tests/hudmodel.test.ts`) |
| `perf-sim-mesh-50` | Passes: p95 about 0.39 ms, p99 about 0.44 ms (at most 2 and 3 ms; the report has the gate's numbers). The branch point on the same machine, minutes earlier: 0.213 and 0.286 ms. About two thirds of the rise is the distance rule (one run each: p95 0.443 ms with it, 0.332 ms without). The 500-Pokémon benchmark, never judged (D49): p95 about 2.2 ms, p99 about 2.4 ms; 1.778 and 2.089 ms on 2026-12-17 |

An enemy under the crosshair decides beside a nearer one: 30 placements (one 3 or 5 m away, the other 6 to 12 m, 2 to 12° apart,
level and 2 m up) × 58 heroes, no shot lost that a shot at the farther enemy alone would have hit.

### Where it departs from the brief

- **Up and down 3 m from an enemy** the launch turns 3.16° for 1°: the mark of 3° is not met there (F355).
- **An enemy under the crosshair does not decide quite alone** (scope 4). In a narrow band beside a much nearer enemy the shot still
  has some of the nearer one's distance, because the launch may not turn faster than the owner's ceiling. The reviewer's check: of
  33,408 aims at such pairs, 63 did not hit the one under the crosshair, and all 63 hit the nearer one, which stood in the way.
- **The distance is blended as the launch's angle,** not as 1 / distance (below).
- **Four kinds more than scope 8 names** joined the aimed path: homing, boomerang, cone and dash. Scope 6 wants one check for all.
- **A gamepad's and a touch screen's aim assist** no longer bends the kinds that joined (F354). The player notices this.
- **The drawn shot keeps its size.** The owner asked that its look match the middle-line rule at corners "as closely as practical"
  (answer 2): TW5's row has it.

### Decided without asking (D10)

- **The distance rule is a limit, not a weight.** The research file's weights either jumped where two enemies meet or gave an enemy
  under the crosshair the nearer one's distance. Alternatives measured: weights by gap (steps of up to 208° for 1°), one limit
  for every direction (a tall hero's shot at an enemy 12 m away passed 2 m over it because another stood 4 m away). Built: the
  launch turns at most `turnMost` for each degree, per direction. One number, the owner's ceiling.
- **How far the enemy's distance holds:** as far as a player leads a runner, 6 m/s × the shot's flight time. An instant attack has no
  such zone.
- **Sixteen enemies and rocks are weighed** (`most`). With 8, one aim in 40 in a crowd of 50 was off, by up to 20°; with 16, 2.9°.
- **Rocks count too,** so a crosshair on a boulder is not given a near enemy's distance.
- **Origins:** three names (`mouth`, `hands`, `body`) by body shape. No species row was needed: on the 58 heroes' pictures
  (`tools/originsheet.ts`) every origin is on the picture or within 0.17 m of it. Only Thunder Punch and Arm Thrust leave from the
  hands; strikes, dashes and moves round the body leave from the body.
- **Every aimed kind is on one path,** with the same functions for the attack and the check: strikes, homing shots, drains,
  volleys, cones, dashes, chains, boomerangs and vortexes too. They now respect walls and height.
- **The first shot of a volley flies straight** to the aim point; the others stray as before. A volley leaves from the body as it moves.
- **Thunder Shock** is an instant bolt along the aim with a 0.4 m radius. It no longer snaps to an enemy within 5 m.
- **The bots** (step 9): the eye rule is gone for everybody. Bots send no ray and keep the planar path (F275 closed).
- **The crosshair:** 0.06 s of hold; the shapes and the red are placeholders for TW7.
- **The replay tracks:** `range-mewtwo-eye` went with its subject; `range-kinds` covers seven aimed kinds and casts with nobody there.
  The six others were recorded again once. Tick by tick against the branch point, each is identical until its first aimed attack.

### Data (docs/DATA.md, D72)

- New values in `rules.aim` (`src/rules/defaults.ts`): the kinds on the aimed path, what each kind and move needs (`needs`,
  `needsBy`), the distance rule (`distance`), which enemies count (`sight`), when an attack is blocked (`blocked`). The origins: `rules.anatomy.origins` (same file). The crosshair's
  look and hold: `src/ui/reticle.ts`. The testing panel's row: `src/rules/aimtrial.ts`.
- No system names a move or a species.
- In the rows of `rules.archetypes`, because the aimed and the planar path (the bots) both use them: the fans (a drain's apart), how far past its range a
  kind picks a target, the lock, a volley's stray and gap, the homing turn, the out-and-back shot's way home, where a strike lands,
  a chain's width. They were numbers in `src/sim/moves.ts` and `src/sim/effects.ts`. The planar path plays as before: 11 moves in three
  combat modes, 15 s each with enemies and without, are identical tick by tick.
- Left in code, for DA4a: what only one place reads (a chain's falloff, a dash's divisor, a boomerang's extra time); how the planar
  drain spaces its shots, 1 and 0.2, where the aimed one reads `drain.fan` (a drain fires one shot today); and the planar shot's
  life, `× 1.25 + 0.2`, the older twin of `rules.aim.reachMult` and `reachPad`.
- The testing panel's switch writes into the running game's copy of the rules on each frame (`src/main.ts`). docs/DATA.md section 5
  wants one function for that; DA2 builds it.

### Tests retired or changed

- Retired with the rule they tested (D8): `tests/crosshairline.test.ts` (D51's line and the drawn shot's easing) and the eye-launch
  scenes of `tests/viewsight.test.ts` (CL-Q10, CL-Q11, CL-Q13, its rungs and its replay twin). The corner and over-a-wall scenes are in
  `tests/attackaim.test.ts` under the new rule.
- Changed because the contract moved (D53, D66, D70): `aim3d`, `beam3d`, `camera-rules`, `camlaw`, `freelook`, `hudmodel`,
  `rig3d-aim`, `shipped`, `browser/range.py`. The report names each line.

### Found

F354 to F358 (ROADMAP "Found in TW4").

### Needs play

- Aim ahead of a runner, a jumper and a flier, with the testing panel's "Aiming" row on and off.
- Low cover: you see an enemy over a wall and the wall takes the hit. Fair, or too often?
- Fire past an enemy at the wall behind it. Do you notice that the shot lands high?
- Do shots leave from a believable place on every Pokémon?
- Stand 3 m from one enemy and aim at another just behind it.
- Is the red crosshair clear, and is the blocked one?
