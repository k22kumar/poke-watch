# TW3: The test ground walk 3: the camera as dials

- **Type:** gameplay experiment (render lane). One flag, off by default. It ends "ready to play" (D20), then the
  owner tunes the dials in play and gives a verdict.
- **Written:** 2026-12-20, `main` 7a8fae4, by `/design TW3`.
- **Assumes:** D53 items 3 and 4 (the order; the six dials, the opened "no follow-through"); D54 item 4 (the
  see-through look) and item 6 (the silhouette's look); D57 items 2 and 3 (the camera keeps the Pokémon in view; near
  a wall on the right, both behaviours as a live switch); D61 (this brief's answers: one task; obstruction by gameplay
  properties; the silhouette as the fallback); D26 (natural hiding); D49 (the GPU budget at the realistic crowd).
  DESIGN: "Camera" in "Systems"; "Active experiments" row TW3. The camera review's verdict (2026-11-28) and the
  2026-11-18 rule "props never stop the lens, they dissolve" are opened for this experiment, not superseded.

## Goal

The owner (2026-12-17, the test ground walk): "The Pokémon currently feels too close to the screen"; "Increase the
default camera distance slightly"; "Keep the camera relatively low in height relative to the Pokémon"; jerky "When
dropping from elevated surfaces", "When moving near walls", "In enclosed spaces, particularly the tunnel"; "Review the
overall camera system rather than treating these as isolated issues."

The experience goal (owner, 2026-12-17, D53 item 4): "I want smooth, natural, and expressive camera movement without
excessive trailing, swinging, or input delay. Keep aiming responsive and precise. Ensure camera smoothing does not
introduce clipping or obstruct the player's view."

The owner's standing rule (2026-12-19): "Treat the Pokémon, object, or scenario in my feedback as an example of the
problem, not as the intended scope of the fix."

## What is known (2026-12-20, `main` 7a8fae4)

- **Distance.** The rig follows at `FRAMING.law.share` 0.6 of the far bound (3.5 × the body's height inside
  1.8–9.0 m; `src/rules/framing.ts`). Pichu's camera is about 1.1 m behind it. The maps are sized for the far bound
  (`cameraClearance`), so any distance up to it needs no map change.
- **Height.** The lens is at the anatomical eye for every view at or above the neutral pitch (`lensHeight`).
- **The lock.** Every probe and the eye ride the feet 1:1 (`src/render/rig3d.ts` header). Only grounded steps are
  smoothed (`CHASE_CONFIG.step`). Every sudden body move reaches the lens: the roll-off shove (F181), landings, the
  collision push, knockback, the put-out of a moved object (SH4).
- **Walls.** The arm comes in at `RIG3D.in` 15 m/s, holds 0.25 s, eases out over 0.45 s (task CE). It hops where a
  turn or a move cuts it faster than that (F263). The shoulder comes in near a wall on the right, so the own Pokémon
  moves from about 27 % across the screen to 46–50 % (F316).
- **A solid between the lens and the body.** The rig tests only the arm, not the body. Behind the log and on the worn
  stair a solid hides the body from the lens (F318). The own silhouette then draws the hidden part.
- **Props.** The lens passes the roles `cover`, `foliage` and `trunk` (`src/rules/lenspasses.ts`); they fade between
  the lens and the Pokémon (TW2: `worldmat.ts LensDissolve`, docs/RENDER3D.md "The clean picture (TW2)"). The rule is
  by material role, not by what the object does in play.
- **Gameplay properties exist per collider.** Every collider carries `blocksShots`, `blocksSight` and `foliage`
  (`src/world/model.ts`; hashed). The archetype kinds (Q15.4): solid stops bodies, shots and sight; foliage stops bodies
  and sight; grate stops bodies only. Dressing has no collider.
- **A fading prop shows what is behind it** (docs/RENDER3D.md: "what is behind a fading prop shows through it"). Under
  natural hiding (D26) only the depth buffer hides an enemy, so an enemy behind the faded part of a bush may show
  (F328; read from the records, not measured).
- **The aim reads the lens rule.** `src/sim/aim.ts` lets a shot on the crosshair's line skip a prop the lens passes,
  between the lens and the eye's plane (`physics.lensPasses`). The sim reads the camera's rule here. TW4 replaces this
  launch (D53 items 5 and 6).
- **The replays read the follow distance.** `tests/fixtures/scenarios.ts` aims through `scripts/lib/aimbot.ts`, which
  uses `followDistance`. A new default distance moves replay hashes. With the flag off, nothing may move.
- **The testing panel.** TW2 built it for TW3's dials: `src/rules/picture.ts` `TESTING_ROWS`, drawn by the tuning
  panel's "Testing values" (`` ` ``), live, not saved. The three.js side file reads the page's object through its host
  (`ThreeHost.picture`; TW2's finding: a bundled copy never sees the panel's edits).
- **The references** (Plants vs. Zombies: Garden Warfare 2 and Battle for Neighborville) are YouTube videos. No session
  can watch them. The first setting comes from what is generally known of those games' cameras (an over-the-shoulder
  view that follows with a short, soft lag and comes in smoothly at walls), set lower and closer as the owner asked.

## Scope

Build one experiment camera behind the flag. With the flag off, the game draws today's camera exactly.

1. **The flag.** Add one flag, off by default, that switches the experiment camera on. Make it a dev parameter
   (`?camx=1`; `cam` is a retired tile parameter that only prints a warning) and a row of the testing panel that
   switches it live. With the flag on, show the active dial values on the panel.
2. **The dials.** Put every number below in `src/rules/` as data (the camera's testing values), each as a row of
   `TESTING_ROWS` under a "Camera" group. Give each of the six named dials a strength and an on/off switch. Off means
   today's behaviour for that dial. Label every first value as a starting value.

   | Dial (the owner's name) | What it does | Off (today) | Starting value |
   |---|---|---|---|
   | Horizontal movement smoothing | the lens's anchor follows the feet across the ground through a critically damped spring | 1:1 | a time constant of about 0.06 s |
   | Vertical movement smoothing | the anchor follows the feet up and down on the ground | today's step smoothing | about 0.10 s |
   | Smoothing during jumps, falls and landings | the anchor's height in the air, and the catch on landing | 1:1 in the air | air about 0.08 s, landing about 0.15 s |
   | Camera displacement and recovery near obstacles | how fast the lens comes in, how long it holds, how it goes back out | 15 m/s, 0.25 s, 0.45 s | today's values |
   | Positional follow-through during normal movement | the lens trails the body a little in its direction of travel, then settles | none | at most 0.25 m, settling over about 0.3 s |
   | Camera rotation and aiming responsiveness | smoothing of the view's turn from mouse or stick | instant | instant (0) |

   Add these rows too:
   - **Distance:** the share of the far bound. Starting value 0.8 (Pichu about 1.4 m). The row cannot go past the far
     bound.
   - **Height:** the lens's offset from the eye. Starting value 0 (at the eye). The row reaches down to half the eye's
     height and up to 0.3 m above it.
   - **Near a wall on the right** (D57 item 3): a switch between "move in smoothly and steadily" and "swap to the left
     shoulder". Give the swap a hysteresis (the room needed to swap, the room needed to swap back, the time held) and a
     transition time, each a row.
3. **What smoothing must never do.** Apply each rule in every dial setting:
   - The view's yaw and pitch stay exactly the player's input unless the rotation dial is above 0. No other part of
     the camera turns the view.
   - The crosshair aims from the camera as drawn. Keep `tests/rig3d-aim.test.ts`'s truths with the flag on.
   - Smoothing never puts the lens within the lens clearance of a solid, and never behind a solid as the eye sees it.
     Apply the world's limits after the smoothing, every frame.
   - No input delay: a dial's spring acts on the lens's position, never on the input.
4. **Obstruction by gameplay properties** (D61 item 2). Classify each piece of geometry that stands between the lens and
   the own Pokémon, or at the lens, by the gameplay properties of its collider, never by its material role or its
   object. Write the classification as one function over those properties, so every collider with the same properties
   gets the same rule, whether it is static, moved, destructible or made by a Pokémon.
   - **Retract:** geometry that stops shots (`blocksShots`): walls, terrain, solid cover, logs, trunks. The camera moves
     so that this geometry does not stand at the lens or between the lens and the own Pokémon.
   - **Concealment:** geometry that stops sight but not shots (`blocksSight` without `blocksShots`: foliage). It may
     fade only while concealment stays effective: an enemy that this geometry hides with the flag off stays hidden with
     the flag on. Where that cannot hold, do not fade it; the silhouette shows the own Pokémon.
   - **Non-tactical:** geometry that stops neither (no collider, grates, railings, dressing). It fades smoothly and only
     where it stands in the way. The camera keeps its normal position.
   - Make the fade amounts, the transition speeds and the thresholds rows of the panel. The owner sets them in play.
5. **The camera keeps the own Pokémon in view** (D57 item 2). Test the body itself, not only the arm: sample points on
   the own body (as `VISIBILITY.camera.samples` does for enemies). When retract geometry hides more than a threshold
   share of the samples for longer than a hold time, move the lens to the nearest point that sees the body: first in
   along the arm, then up, then toward the other shoulder. Move at the obstacle dial's speed. Come back with
   hysteresis. Never turn the view. Make the threshold, the hold time and the hysteresis rows.
6. **The silhouette as the fallback** (D61 item 3). With the flag on:
   - Draw it only after the camera has moved and the geometry has faded, over the parts of the own Pokémon that stay
     hidden, and over all of it when all of it is hidden.
   - Fade it in and out smoothly, with hysteresis, so it does not flicker while the Pokémon moves.
   - Keep the hiding geometry visible under it.
   - Draw no other Pokémon through geometry.
   - Make its opacity, its transition speed and its activation threshold rows (the colour and opacity rows of TW2
     stay).
7. **Keep the systems apart** (D61 item 2). The camera's choices change no physical collision, no sight or sensing, no
   cover or concealment, and no attack line of sight. With the flag on, keep the aim truthful: the crosshair rests on
   what the shot meets. If the classification changes what the lens passes, the aim's skip of lens-passed props
   (`src/sim/aim.ts`) follows the camera, and the report names the coupling for TW4 to remove.
8. **Measure, as diagnostics** (not gates; the owner judges by play): flag off against flag on, on the shape test
   ground and the range:
   - the lens's largest move in one frame and how often it moves over 0.5 m (`scripts/camtight.ts --enclosed`; F263);
   - how often the own Pokémon fades (F265, F121);
   - where the own Pokémon stands across the screen beside a wall on the right, in both wall modes (F316);
   - the share of the own body hidden by retract geometry at F318's ten places;
   - with the flag on, the enemy pixels shown through concealment that the flag-off camera hides (F328): 0 is a gate,
     see below.
9. **The owner's play setup.** The shape test ground (`?mesh=shapeground&shapes=1`) and the range, both with
   `?camx=1`, and the panel open. Put the exact URLs and the panel's rows in the report's "For you to do".
10. **Records.** Update docs/CAMERA.md (a section for the experiment camera: what each dial does, its rows, its
    starting values) and docs/RENDER3D.md (the fade by gameplay properties, the silhouette's fallback rule). Add the
    task's "Record" to this brief.

## Out of scope

- Where attacks start, how they fly, the reticle's states and the aim's coupling to the lens (TW4). TW3 keeps the aim
  truthful and reports the coupling.
- The ground ring and the indicators (TW7). The picture rule (TW2-P). The look of the see-through fade and of the
  silhouette fill (TW2), apart from the rows named above.
- The enemy visibility policy (D26) and the information gate. TW3 only keeps them working.
- The sim: movement, collision, the knockback and the shoves that jolt the lens (TW1's; TW3 smooths their picture).
- The maps and the far bound. No distance past the far bound.
- The hero bots' camera (F137), and any new default outside the flag (a promotion brief does that).

## Records to read

- docs/CAMERA.md "The game's camera"; docs/tasks/camera-review.md "The owner's decision".
- docs/RENDER3D.md "Enclosed places" (task CE), "The clean picture (TW2)", "The picture rule (task TW2-P)", "Signals
  (I2c)".
- docs/VISIBILITY.md; `src/rules/visibility.ts`.
- docs/playtests/2026-12-17-test-ground.md sections 1 and "The owner's answers for TW3 (2026-12-20)".
- ROADMAP D53, D54, D57, D61; F121, F131, F132, F136, F263, F265, F310, F316, F318, F328.
- `src/render/rig3d.ts`, `src/render/rigworld.ts`, `src/rules/framing.ts`, `src/rules/picture.ts`,
  `src/render/three/worldmat.ts`, `src/sim/aim.ts` (the lens-pass skip).
- Memory of the camera review: build the smallest playable comparison first, one variable at a time; feel numbers are
  diagnostics, not gates.

## Open questions

- **Decide now:** none open. The owner answered the batch of 2026-12-20 (D61).
- **Can wait:**
  - The promoted default distance. A new default moves the replays' scripted aim (`aimbot.ts` reads
    `followDistance`). The flag keeps today's distance when off, so no hash moves now. A promotion re-records once,
    with the reason in the commit.
  - Whether the 2026-11-28 "no follow-through" and the 2026-11-18 "props never stop the lens" are superseded. The
    verdict decides it.
- **Needs play** (what to look for):
  1. Drops, walls, the tunnel: does the camera move smoothly, with no jerk and no bounce back and forth?
  2. Aiming: does the view turn and the crosshair land at once and exactly where you point?
  3. Your Pokémon: is it always in view without the camera fighting you, and does the outline show only when nothing
     else can help?

## Hypothesis, variants, flag

- **Hypothesis** (the owner's words, D53 item 4): "smooth, natural, and expressive camera movement without excessive
  trailing, swinging, or input delay"; a camera "slightly farther away than our current camera" and low; the camera
  "keeps it in view".
- **Variants:** the flag off (today's camera) against the flag on, and each dial on or off against the rest, live on
  the panel. Near a wall on the right: "move in smoothly" against "swap to the left shoulder".
- **Flag:** `?camx=1` and the panel's switch; off by default.
- **What is faked:** the first values (starting values from what is known of the references, not from the videos).

## Gate profile

`npx tsx scripts/gates.ts --profile render`. Also run, as gates:
- `npx tsx scripts/rigstats.ts --gate` (0 lenses within the clearance on every replay track), with the flag on and off;
- `npx tsx scripts/checksum.ts all`: every scenario "as recorded" (the flag is off in every scenario);
- a test that proves the flagged path ran (the experiment's rig moves the lens differently from today's on a scripted
  jolt);
- a concealment test: with the flag on, an enemy hidden by concealment geometry with the flag off shows 0 pixels;
- the GPU release gate (`gpu-release`, part of the profile) with the flag on: WebGL 2 p95 ≤ 4.0 ms at 1080p with
  50 Pokémon on the range.

`camtight` and `camlab` are diagnostics here. No gate may be skipped.

## Stop conditions

Stop and report when:
- a flag-off replay hash moves, or the flag-off picture differs from `main`;
- concealment cannot stay effective while foliage fades and no silhouette-only fallback works;
- the GPU release gate fails with the flag on;
- the keep-in-view rule oscillates (the lens goes back and forth) in a measured case that no hysteresis row fixes;
- keeping the aim truthful needs a sim change beyond following the camera's lens rule (TW4's);
- a dial needs a distance past the far bound, or any map change.

## F-number note

The next free numbers at writing, across `main` and the branches in flight: F329 and D62 (F328 and D61 are taken by
this brief's records; D60 is the status proposal on its own branch).

Set the row to its end state on the branch.

## Record (task TW3, 2026-12-20, `feat/tw3-camera-dials`)

What was built is described in docs/CAMERA.md "The experiment camera (TW3)" (the dials, the rows, the starting values,
what stops the lens, the aim) and docs/RENDER3D.md "The experiment camera's fade (TW3)" (the fade by gameplay class, the
silhouette). This record holds the measurements and the choices. Machine: Apple M3 Max; browsers: Chrome for Testing in
the new headless mode on the real GPU.

### What changed where

- `src/rules/camx.ts` (new): the flag, the dials and rows (`CAMX`, `CAMX_ROWS`, spread into `TESTING_ROWS`), the one
  obstruction function (`obstructionOf`). `?camx=1` turns the flag on (`src/main.ts`).
- `src/render/rig3d.ts`: every experiment branch reads `this.x.on`; with it off each expression is today's. The lens's
  move numbers became a parameter of `LensShare.set` (today's `RIG3D` when the flag is off).
- `src/render/rigworld.ts`: `PropIndex(model, 'tactical')`, the probe by gameplay properties.
- `src/render/world3d/tactical.ts` (new), `src/render/three/worldmat.ts` (`TacFade`), `src/render/three/view.ts`: the fade
  by gameplay class, built only once the flag is first on; the silhouette's strength.
- `src/sim/types.ts`, `src/sim/aim.ts`, `src/render/hostframe.ts`, `src/render/camera.ts`: the crosshair ray's
  `lensPass: 0` (the aim follows the experiment's lens rule; absent with the flag off, so every replay is as recorded).
- Tools: `scripts/rigstats.ts --camx`, `scripts/camtight.ts --camx [--camx-set k=v,…]`, `scripts/camxprobe.ts`
  (F316, F318), `tools/vischeck.mjs conceal [--never]`, `tools/gpugate.mjs --query`.

### Flag off: today's camera

- `node tools/framecheck.mjs <this build> <out> --ref <main's build> --backend both`: 10 of 10 frames pixel-identical
  (title, backdrop, spawn, a shot, a crowd; WebGL 2 and WebGPU).
- `npx tsx scripts/checksum.ts all`: every scenario as recorded (the gates' run below).
- `npx tsx scripts/rigstats.ts --gate`: clip 0 of 24,007 frames; fade moving 1.9 %, stationary 0.1 %, pulled 16.5 %, hops 9.

### Flag on: the measurements (diagnostics; the owner judges by play)

- **Every replay track** (`npx tsx scripts/rigstats.ts --gate --camx`): clip 0 of 24,007 frames; fade moving 1.3 %
  (today 1.9 %), stationary 0.0 % (0.1 %); pulled in 20.0 % (16.5 %: the longer arm, and cover that now stops the lens);
  hops 12 (9); 48–64 rays and 35–52 µs a frame in Node (today 28 rays, 21 µs on Mewtwo's track).
- **Beside a wall on the right** (F316; `npx tsx scripts/camxprobe.ts f316`; a 2.0 m wall on a test map, the body
  walking north along it; the body's centre across the screen, % from the left, at rest / the largest move in a frame):

  | Body | Open: today / move in / swap | 0.60 m clear | 0.02 m clear |
  |---|---|---|---|
  | Pichu | 26.5 / 33.7 / 33.7 | 32.4 / 37.8 / 37.8 | 50.0 / 50.0 / 66.3 (crossing 1.2 % a frame) |
  | Charmander | 27.8 / 33.7 / 33.7 | 38.9 / 43.0 / 43.0 | 50.0 / 50.0 / 66.3 (0.5 %) |
  | Croconaw | 27.0 / 32.7 / 32.7 | 41.9 / 44.4 / 44.4 | 48.3 / 48.8 / 67.3 (0.6 %) |
  | Tauros | 27.1 / 32.5 / 32.5 | 38.6 / 41.9 / 41.9 | 46.0 / 47.2 / 67.5 (0.7 %) |
  | Feraligatr | 27.3 / 32.3 / 32.3 | 40.0 / 42.8 / 42.8 | 46.2 / 47.3 / 67.7 (0.7 %) |
  | Mewtwo | 27.2 / 32.4 / 32.4 | 39.7 / 42.7 / 42.7 | 46.4 / 47.4 / 67.6 (0.7 %) |

  On open ground the experiment's longer distance puts the Pokémon about 6 points nearer the middle (its right edge
  keeps the 7° keep-out, and a farther body is smaller). "Move in" behaves as today beside the wall; "swap" crosses to
  the mirrored place (about 67 %) at 2 cm and does not swap at 0.6 m (the right shoulder keeps over 40 % of its room).
  No run moved the Pokémon more than 1.2 % of the screen in a frame (today's largest in this probe: 0 % walking straight;
  F316's 4.3–15 % were measured passing a wall's end).
- **The own body hidden by solids** (F318; `npx tsx scripts/camxprobe.ts f318`; ten places on the shape test ground,
  Avalugg, Feraligatr, Tauros, Pichu, at rest; today / move in / swap): mean 12.8 % / 10.0 % / 8.6 %; places over the
  keep-in-view threshold (35 %): 3 / 0 / 0 of 40. Behind the yard box Avalugg and Tauros go from 67 % hidden to 22 %;
  on the stair's top step by the right wall Tauros from 56 % to 22 %. Behind the log the feet row stays hidden (33 %,
  under the threshold: the silhouette shows the feet).
- **Concealment** (F328; gate `camx-conceal`): Snorlax at 32 places in and behind the tall grass and behind the cover
  rungs, the same lens: pixels drawn with the flag on and not with it off: 0. Behind the rungs the experiment draws
  fewer (5,284 against 5,339 at one place: the rung no longer fades). With the concealment row at 0
  (`conceal --never`), the pixels today's fade shows through the tall grass that a grass that never fades hides: 8,683
  over 15 places behind the grass, 1,544,134 over 12 places with the Pokémon inside it (the near-lens fade): F328 is real
  for the tall grass with the flag off, and the row turns it off.
- **Enclosed places** (F263, F265; `npx tsx scripts/camtight.ts --enclosed [--camx] [--camx-set …]`, 300 runs: ten
  places, five ways of walking, six bodies; a move over 0.5 m in one frame against the same rig with nothing in the way):

  | Run | Runs with such a move | Frames | The largest | Frames behind a solid | Frames faded over half |
  |---|---|---|---|---|---|
  | Today (flag off) | 66 | 135 | 3.22 m | 0 | 940 |
  | The experiment, starting values (move in) | 94 | 268 | 4.64 m | 0 | 800 |
  | The experiment, swap | 94 | 268 | 4.64 m | 0 | 813 |
  | The experiment at today's distance (0.6) | 69 | 142 | 3.26 m | 0 | 879 |
  | The experiment at 0.8, the four movement dials off | 90 | 247 | 4.64 m | 0 | 895 |

  The added abrupt moves come from the longer starting distance, not from the smoothing: a longer arm is cut by a
  corner faster than the lens may follow (F263's limit, the obstacle dial's 15 m/s), mostly the biggest bodies dashing
  and flicking. At today's distance the dials add 3 runs. The body fades over half less often (940 to 800 frames). The
  first run of the experiment had 1 frame with the lens behind the wall of the slope (Croconaw dashing down it): the
  offset's cut tested the eye as the sim has it, and the stair offset lifted the drawn eye; both are tested now.

### Decided without asking (D10)

Each can be undone in code or by a row, without moving a recorded decision, a contract or a shipped baseline; each is
covered by a test or a gate; each has a measured result above.

1. **The flag is a page-wide object** (`CAMX.on`), set by `?camx=1` or the panel's row, read by the rig by reference.
   Alternative: a rule in `ctx.rules` (hashed: it would reach the replays). Test: `tests/camx.test.ts` (the panel; the
   flag off by default); gate: the frame check and every replay as recorded.
2. **The camera's rows are five groups** ("Camera", "Camera: smoothing dials", "Camera: near a wall", "Camera: keep your
   Pokémon in view", "Camera: silhouette") instead of one group of 33 rows, so the panel stays readable. Test: every row
   is a row of `TESTING_ROWS` under a group starting "Camera".
3. **Starting values the brief did not give** (rows, so the owner sets them): the swap at under 40 % of the right
   shoulder's room and back at 80 %, held 0.3 s, crossing in 0.35 s; keep in view at 35 % of the body hidden, held
   0.1 s, back at 20 %, rising at most 1.2 m; the silhouette from 5 % hidden, gone at 1 %, at 6 a second; the landing's
   catch for up to 4 × its time; nine sample points on the body's front. Measured: F316's and F318's tables.
4. **The horizontal dial is a plain critically damped spring**, so it trails a moving body by its speed × its time
   (0.36 m at a 6 m/s run at 0.06 s); the follow-through is a second, slower spring held within its most. Alternative:
   a spring that predicts the body's move (no steady trail, but it overshoots a jolt). Test: the jolt probe (the
   experiment's lens moves under half of a 0.3 m jolt in its first frame).
5. **Every offset is applied after the arm and cut by halving** until the lens keeps its clearance and both the eye and
   the eye as drawn (the stair offset on it) see it; the keep-in-view rise is part of the offset. Alternative: smoothing
   the arm's shares (the world's limits would then have to be searched again). Gates: `rigstats-camx` (0 frames within
   the clearance on every replay track), `camtight --enclosed --camx` (0 frames behind a solid; one before the second
   origin was added).
6. **Keep in view picks the nearest of three candidates** (in along the arm, never nearer the body than where it starts
   to fade; up; toward the middle), by the lens's move; the arm is tried first on a tie. Test: the log scene (hidden
   share under the threshold with the rule, over it without), no back-and-forth over 2 s.
7. **The swap measures each shoulder's room by the eye's reach along it** (`RigProbe.reach`), and the side crosses with
   a sine ease. Test: the wall scene (one swap at 5 cm, back past the wall's end, at most two crossings).
8. **Concealment fades as the flag-off camera fades it** (the row's 1): the brief's measure of "effective" (an enemy it
   hides with the flag off stays hidden), and a row (0) that never fades it. Gate: `camx-conceal` (0 pixels).
9. **The fade's class is a vertex attribute written once per mesh**, and the experiment's materials are built only
   when the flag is first on (F324: a flag-off page builds the same objects as `main`). Alternative: split the world's
   chunks by class at build (more meshes for every page). Gate: the frame check, 10 of 10 identical.
10. **A face with no collider of its own takes the collider it is part of** (a cut trunk's top), else the concealment
    volume it stands in, else clear. Test: the class table in `tests/camx.test.ts`.
11. **The aim follows the experiment's lens through the ray** (`AimRay.lensPass: 0`, optional, absent with the flag
    off) rather than per-collider lens flags in the physics world (rebuilt on every toggle). Test: the cover-prop aim
    test; every replay as recorded.
12. **The brief's extra gates join the `render` profile** (`rigstats`, `rigstats-camx`, `camx-conceal`,
    `gpu-release-camx`) for as long as the flag lives; its promotion or removal brief retires the flagged three.

### What to look for in play

1. Drops, walls, the tunnel: does the camera move smoothly, with no jerk and no bounce back and forth? The longer
   starting distance hops more in tight places for the biggest bodies (above); the Distance row brings it back.
2. Aiming: does the view turn and the crosshair land at once and exactly where you point? The turn dial starts at 0
   (instant).
3. Your Pokémon: is it always in view without the camera fighting you, and does the outline show only when nothing
   else helps? Behind the log the feet stay hidden under the threshold, so the outline shows the feet.
4. Running: the camera trails a little (the horizontal spring and the follow-through, up to about 0.6 m at a run). Is it
   expressive or does it drag?
5. Near a wall on the right: "move in" (your Pokémon near the middle) against "swap" (your Pokémon right of the
   crosshair).
6. Cover rocks and trunks no longer go see-through: the camera stops in front of them. Railings now fade. Tall grass
   fades as today; its row at 0 keeps it solid (then you see through leaves at the lens: F331).

### Found not fixed

F329 (the materials compile when the flag turns on in play), F330 (the aim reads the experiment's lens rule, TW4),
F331 (with concealment never fading, a lens inside it looks through leaves), F332 (a moved or changed object keeps the
fade class of its authored place; found in the review, not reachable on the play maps today). F328 measured (its row in
ROADMAP).

### Review fixes (round 1, 2026-12-21)

- The concealment gate now asserts that the flag-on page runs the experiment (its flag, and the world meshes drawn with
  its materials, from `pokewatchThree.report().camx`; 9 on the range) and that the flag-off page does not.
- `tests/rig3d-aim.test.ts` repeats both of its truths with the flag on, on the full distance grid.

### Presets and the GW2 measurements (2026-12-21)

The owner gave three presets from measurements of Garden Warfare 2 (GW2) and asked what they give here, before they
were added. They are added as given (`CAMX_PRESETS`; the panel's "Preset" row, `?campreset=1|2|3`). The numbers below
come from `npx tsx scripts/camxframing.ts static` and `scenes` (the rig in Node, real sprite outlines, 16:9, at rest).

- **The camera's fixed numbers.** Field of view 64° vertical (Settings shifts it −10° to +12°); the neutral look 11°
  down (the horizon about 35 % down, as GW2's third); the side offset is not a row: the sprite's ordinary outline keeps
  its right edge 7° left of the crosshair (`FRAMING.reticle.side`), the offset at most 0.75 × the distance
  (`FRAMING.law.shoulderMax`). So the right edge sits at 44–45 % across for every body and camera.
- **Heights come in size-class steps.** The measured roster's median is 1.21 m (Chikorita); nothing stands at 1.44 m,
  the nearest is 1.58 m (Bayleef). The tallest is Eternatus, 3.55 m.
- **At rest, head top % down / centre % across / height on screen %:**

  | Body | Today | Starting values | The GW2 presets (share 0.4, +0.3 m) |
  |---|---|---|---|
  | Joltik 0.55 m | 9 / 19 / 72 | 15 / 25 / 55 | 32 / 20 / 65 |
  | Chikorita 1.21 m | 1 / 29 / 72 | 10 / 33 / 54 | 0 / 22 / 100 (head cut at the top) |
  | Bayleef 1.58 m | 17 / 29 / 55 | 21 / 33 / 42 | 20 / 23 / 77 |
  | Eternatus 3.55 m | 10 / 19 / 77 | 13 / 22 / 68 | 15 / 20 / 75 |

  Share 0.4 is too close for GW2's 55 %: Bayleef reaches 55 % at a share of about 0.57 (camera 3.4 m behind, centre
  28 %), Chikorita about 0.75 (3.35 m, centre 32 %).
- **The head's height on screen is the lens's height, not the distance.** GW2's head top at about 49 % down needs the lens
  above the head: about 1.2–1.5 m over the eye, each body at its 55 % share (Bayleef 44 % at +1.0 m, 54 % at +1.4 m;
  Chikorita 36 % at +1.0 m, 47 % at +1.4 m). The row stops at +0.3 m (the brief's range), which gives 25 % for Bayleef
  and 17 % for Chikorita.
- **The centre across is the sprite's width.** With the right edge held at 44–45 %, a wide sprite's centre stands
  further left: our sprites are wider for their height than GW2's characters (Bayleef 2.19 m wide, 1.92 m tall), so the
  centre reaches 28–33 %, not 35 %, unless the picture comes nearer the crosshair.
- **A softer size law** (the follow distance ∝ height^p from Chikorita at share 0.6): exponent 1.0 Joltik 65 %, Bayleef
  53 %, Eternatus 64 % high; 0.7: 53 %, 57 %, 75 %; 0.5: 46 %, 60 %, 75 %. Small bodies' cameras then stand farther
  (Joltik 1.37 → 1.87 m, inside its far bound); Eternatus's is held back by its drawn width (0.9 × 6.98 m), so it does
  not come nearer than 7.44 m.
- **The scenes, per preset:**
  - Tynamo (eye 0.33 m): the presets' lens is 0.63 m over the ground looking level or up (0.88 m looking down), so it
    clears 0.50 m dressing; today's is 0.33 m.
  - Eternatus: its idle picture's right edge stays at 44 %, clear of the crosshair, with every camera (its attack and
    hurt frames are not reserved: F131).
  - A jump in place (10.5 m/s, gravity 30) and a run off a 3.6 m edge, Bayleef: today's camera keeps the picture still
    on the screen; "GW2 tight" lets it dip 16.5 % of the screen's height at the jump's landing (back by 0.22 s after it)
    and 20 % at the drop's (back by 0.8 s); "GW2 soft" 25 % and 27 %. The air spring trails a falling body by its speed
    × its time (0.6 m at 10.5 m/s and 0.06 s).
  - Backing into a 2.0 m wall at 2 m/s: the presets behave as today (largest lens move against the body 0.18–0.25 m a
    frame; Tynamo faded over half for about 50 frames with every camera, the lens coming in to 0.5–0.6 m).
  - A corridor 2.4 m wide at 6 m/s: no wall moved the lens; the presets' lens trails by 0.07 m a frame at the start
    ("GW2 tight") and 0.19 m ("GW2 soft", with follow-through).
  - Standing in the tall grass: Tynamo's lens (0.63 m up, 0.9 m back) is inside the grass with every camera, so the
    near-lens fade clears the grass as today; Bayleef's lens is outside it.
- **Decided without asking (D10):**
  1. A preset applies over the starting values, not over the values in use, and never changes the flag, so a preset is
     the same camera every time it is picked. Alternative: over the values in use (a preset would then depend on what
     was set before). Test: `tests/camx.test.ts`, each preset equals the starting values with its own over them.
  2. A preset is picked with the panel's "Preset" row (the panel draws its rows again when it is let go, so every row
     shows the preset's values) or `?campreset=<index>`. Alternative: a button per preset. Test: the same test's row
     check.

### The rigid camera (2026-12-21)

The owner (2026-12-21): "I want a tight, responsive third-person shooter camera. The current camera feels floaty, making
movement, aiming and firing feel delayed." "Investigate the underlying architecture before making changes. Measure
input-to-camera latency, camera tracking error and crosshair-to-shot alignment. Propose fixes based on the evidence." And
"Update the GW2 tight preset" with the decisions: distance toward 0.57–0.75 for about 55 % of the screen for a medium
body; a higher height cap, the lens 1.2–1.5 m over the eye; 28–33 % across accepted; size exponent 0.7; 70° vertical; no
movement, rotation, jump, fall or landing smoothing; no camera inertia or velocity-based offsets.

**The frame as built** (`src/render/hostframe.ts` runFrame, `src/main.ts`, `src/render/renderer.ts`): each display
frame applies the mouse to the camera first (`Rig3D.look`, composed at once), takes one view sample, runs the sim ticks
due (each aims with that sample's crosshair ray), then draws: the renderer interpolates every body between the last two
ticks and the rig follows the drawn feet. The mouse has no smoothing in code; the pointer lock asked for no raw input, so
the operating system's acceleration applied. Smoothing left in the rig with every dial off: the step smoothing on stairs
(`CHASE_CONFIG.step`, the lens and the picture), the pull-in's 15 m/s glide and 0.45 s recovery, the look ahead (0.08 s
along the turn and the move).

**Measured** (`npx tsx scripts/camxlatency.ts [--hz 60,144] [--species id]`: real runs on test maps through that frame
order; Charmander, then Tynamo, Hariyama and Wailord at 144 Hz):

| | Today (flag off) | Starting values | "GW2 tight" as first given | "GW2 tight" now |
|---|---|---|---|---|
| Mouse to the drawn view | same frame | same frame | same frame | same frame |
| Key to the drawn lens moving | 1 frame | 1 frame | 1 frame (3 at 144 Hz) | same frame |
| The drawn body against where it is at the frame's moment, running | 0.098 m (one tick) | 0.098 m | 0.098 m | 0 m (by construction: the latest tick carried forward) |
| Lens against the drawn body, running (most) | 0 m | 0.55 m | 0.13 m (3 % of the screen) | 0 m |
| A jump (most; the body on screen) | 0 m | 0.61 m (18 %) | 0.46 m (23 %) | 0 m |
| Backing off a 2.0 m ledge | 0 m | 0.85 m (26 %) | 0.50 m (30 %) | 0 m |
| Up three 0.15 m steps | 0 m (lens and picture smoothed together) | 0.58 m | 0.16 m | 0 m |
| Shot against the crosshair seen when firing (10 m) | 0 m | 0 m | 0 m | 0 m |

So today's camera (flag off) is locked to the drawn body and turns in the same frame: what floats is the experiment's
springs (the starting values and the first "GW2 tight"), and, for every camera, the drawn frame showing the state of one
tick ago (F333). A shot always flies along the crosshair the player saw when firing; the crosshair drawn after the tick
has moved with the body by its own move since then (0.098 m at 60 Hz, 0.041 m at 144 Hz, strafing at full speed), as it
does in any shooter. Carrying the ray's origin along with the body was tried and made that gap larger (0.106 m at
144 Hz): reverted.

**Built** (each a row; with the flag off nothing changes: `tools/framecheck.mjs` against `main`'s build, 10 of 10 frames
identical on both backends): the field of view row; the size law (exponent and reference) and "Height grows with size";
the height cap raised to 2 m; "Pull in at once"; "Look ahead" (off: none); "Draw at the frame's moment" (the own Pokémon
and the camera at the latest tick carried forward by its velocity; a fall carried forward never goes under the ground: a
landing frame dipped 8 cm into the floor and the instant pull-in snapped the lens to the eye before the clamp); "Raw
mouse"; and the vertical dial at 0 s also stops the picture's step smoothing.

**The calibration** (`npx tsx scripts/camxframing.ts calibrate`: 70°, exponent 0.7, the height growing with size;
Chikorita, 1.21 m, the medium body; height on screen % / head top % down / centre % across):

| Share | +1.20 m | +1.35 m | +1.50 m |
|---|---|---|---|
| 0.55 | 55 / 45 / 32 | 50 / 50 / 32 | 46 / 54 / 32 |
| 0.60 | 54 / 44 / 33 | 51 / 49 / 33 | 47 / 53 / 33 |
| 0.65 | 50 / 44 / 34 | 49 / 48 / 34 | 48 / 51 / 34 |
| 0.70 | 47 / 43 / 34 | 46 / 47 / 35 | 46 / 50 / 35 |
| 0.75 | 45 / 43 / 35 | 44 / 46 / 35 | 43 / 50 / 35 |

About 55 % within the owner's ranges is at their low end: **share 0.57, +1.2 m** ("GW2 tight"). The higher lens
shrinks the picture (it looks down on it more), so 1.35–1.5 m would need a share under 0.55 for 55 %. Every size class
with the preset: Joltik 45 % / 55 / 28, Squirtle 42 / 58 / 31, Chikorita 55 / 45 / 32, Bayleef 44 / 56 / 31,
Eternatus 54 / 46 / 25; the right edge at 45 % for all, none covers the crosshair. **Outside the owner's accepted 28–33 %
across:** Eternatus at 25 % (its drawn width, 6.98 m, holds its centre left of the 7° keep-out); Joltik at the edge,
28 %. Without "Height grows with size" the
same 1.2 m over every eye put Joltik at 22 % of the screen, its head 78 % down.

**The checks across sizes with "GW2 tight":**
- `npx tsx scripts/rigstats.ts --gate --campreset 1`: clip 0 of 24,007 frames; fade while moving 1.6 % (today 1.9 %),
  pulled in 11.7 % (16.5 %), hops 10 (9).
- `tests/rig3d-aim.test.ts`: the crosshair's truths with the preset, Tynamo to Wailord, near and far, from the muzzle and
  the eye.
- `npx tsx scripts/camtight.ts --enclosed --campreset 1` (300 runs; runs with a move over 0.5 m in a frame / frames /
  the largest / frames faded over half; walking: runs, faded): today 66 / 135 / 3.22 m / 940; 3, 0. "GW2 tight"
  125 / 336 / 5.33 m / 1,338; 15, 81. With the glide (pull-in not at once) 74 / 163 / 3.46 m / 989; 8, 81. With the
  lens at +0.3 m 130 / 313 / 4.81 m / 1,212; 16, 0. The pull-in at once makes the snaps; the high lens, meeting the
  tunnel's and the stairs' ceilings, makes the fades (F334). 0 frames behind a solid in every run.

**Decided without asking (D10):**
1. "GW2 tight"'s distance 0.57 and height 1.2 m: the pair in the owner's ranges nearest 55 % for the medium body
   (table above). Alternative: a share of 0.6–0.65 at +1.35 m (49–51 %). Measure: `camxframing.ts calibrate`.
2. "Height grows with size", on in "GW2 tight": a height in metres for every body breaks "consistent framing" across
   sizes (Joltik 22 % of the screen from above, against 45 % with it); the row turns it off. Alternative: the same
   metres over every eye. Test: `tests/camx.test.ts` "the flagged paths of the rigid rows" (the lift scales by
   (height / reference)^exponent with it on, is the same metres with it off).
3. "Movement smoothing: disable" is the vertical and air dials on at 0 s (1:1, no step smoothing, the picture included),
   because their "off" is today's step smoothing. Alternative: the dials off (today's step smoothing on stairs). Test:
   the same test (the picture's step offset 0 with the dial at 0 s, today's with it off).
4. "Camera inertia and velocity-based offsets: disable" is the follow-through off and the look ahead off; the recovery
   after a pull-in (0.25 s hold, 0.45 s out) is kept, as the owner's decision names only the pull-in. Alternative: an
   instant recovery too (a lens that jumps back out each time a wall ends). Test: "the rigid rows" (no look ahead; the
   lens never farther than the arm the world leaves).
5. "Draw at the frame's moment" and "Raw mouse" are on in "GW2 tight": the measured delays the owner asked to remove.
   Alternatives: interpolated (one tick late); the operating system's mouse acceleration. Tests: "the drawn feet"
   (render/drawnfeet.ts: interpolated off, carried forward on, the landing and the fall clamp) and
   `tests/pointerlock.test.ts` "raw mouse" (the option asked, a refused option asked again plainly with no refusal
   counted, today's call with the row off).
6. "GW2 soft" keeps the first "GW2 tight" as its base (its comparison is unchanged); "GW2 tight + swap" follows the new
   one. Test: the preset test (each preset is the starting values with its own over them).
7. The aim's ray is not carried along with the body (measured worse, reverted). Measure: `camxlatency.ts`.

**The drawn position** is one function, `src/render/drawnfeet.ts`: the renderer draws the own Pokémon's picture, shadow,
ring and signals and composes the camera from it, the three.js scene's fallback list and its sun read the same point
(`ThreeCamera.feet`), and `scripts/camxlatency.ts` measures with it. (The review of `feat/tw3-rigid` found the scene's
fallback and sun still interpolating on their own; the page's own card already came from the renderer's list.)

**Not measured:** the browser's own delays (input events to the frame on screen); the raw mouse in a browser (a headless
browser has no pointer lock: only the stubbed tests run); and "0 m behind" with "Draw at the frame's moment" is the latest
tick carried forward by construction, not a measured agreement with a real clock.

### Every camera number as a row (2026-12-21)

The owner (2026-12-21): "can you add all the possible camera tuning so I can just manually tune myself ... and also add
some comments so when i tweak something I can read what it changes (i have no idea about camera systems or anyhting like
that) ... I like the height setting you did originally where the height was like the height of the pokemon I thought that
felt nice but I like the stickiness of this new preset".

- **New rows** (`CAMX.frame`, `look`, `clearance`, `fade`, `aheadTime`, `aheadTurn`): the gap to the crosshair, the most
  side offset, the room for wide Pokémon, the far limit per metre of height and its smallest; the starting look angle and
  the look-up and look-down limits; the space from walls; when the own Pokémon goes
  see-through close up; the look ahead's time and turn. Each starts at the game's number, only the experiment camera
  reads it, and the shipped constants are untouched (the maps are sized from `FRAMING.law`). At the starting values
  nothing moves: `rigstats` with the flag off, with the experiment's starting values and with "GW2 tight" prints the
  same numbers as before the rows (16.5 / 1.9 / 9; 20.0 / 1.3 / 12; 11.7 / 1.6 / 10: pulled %, fade moving %, hops; clip 0).
- **Plain words:** every camera row's help text is rewritten for a player, and the panel shows each row's help under it
  (the picture's rows too). The guide docs/CAMERA_GUIDE.md says the same at more length, with how to tune and the presets.
- **"Sticky at eye height"** (preset 4): "GW2 tight" with the lens at the Pokémon's eye and the height not growing with
  size, at distance 0.7, where a medium Pokémon fills about 55 % of the screen's height (Chikorita: 0.57 → 68 %, 0.65 →
  59 %, 0.7 → 55 %, 0.75 → 52 %). Every class: Joltik 44 %, Squirtle 42 %, Chikorita 55 %, Bayleef 46 %, Eternatus
  68 %; the heads 11–23 % down; none covers the crosshair (`camxframing.ts calibrate`, its per-class run of the preset).
- **The far limit may go past today's** (the owner's answer, 2026-12-21, asked in the review: "Allow farther back
  (Recommended)"): the rows "Far limit per metre of height" and "Far limit, smallest" can put the experiment camera
  farther back than today's far bound for a Pokémon, up to the 9 m the maps are sized for. This changes the brief's
  out-of-scope line "No distance past the far bound" for the experiment's rows; the 9 m top stays.
- **The review's corrections** (`feat/tw3-tuning`, round 1): three help texts said the wrong thing and were rewritten
  as measured: "Most side offset" (lowering it first moves the camera back, then the Pokémon toward the middle),
  "Starting look angle" (where the view starts and returns after a reset; nothing brings the view back to it), and
  "Space from walls" (no effect for a small Pokémon above half its eye's height). The row "Camera swing when looking
  down" was removed: it moved the camera's angle by 3° at most at any pitch.
- **Found, not fixed:** the lens's own rule for staying out of the close-up fade still reads `RIG3D.fadeFrom`, so "See-
  through starts" changes when the Pokémon fades, not where the camera prefers to stand; with the flag on, the rows'
  `wide` and `shoulderMax` override a Pokémon's own `FRAMING.lawOf` row (the table is empty today).
- **Decided without asking (D10):**
  1. The far limit's top (9 m) is not a row: the maps are sized for it (`cameraClearance`). Alternative: a row past 9 m
     (cameras inside walls the maps never expected). Test: the rows' clamp (`min` never over 9 m).
  2. The close-up fade keeps today's rule with its two distances as rows. Alternative: a new curve. Test: "every other
     camera number is a row" (today's numbers at the starting values, within 1e-12).
  3. "Sticky at eye height"'s distance 0.7: the share in the owner's 0.57–0.75 range nearest 55 % for the medium body at
     eye height. Alternative: "GW2 tight"'s 0.57 (68 %). Measure: `camxframing.ts calibrate`.
  4. The help shows under every testing row, the picture's included. Alternative: the camera rows only. Criterion: every
     row has a plain explanation of at least 20 characters. Test: "every testing row carries its explanation".

### Balanced at eye height

Preset 5 is a playtest recommendation. It keeps preset 4's eye height and immediate movement. The selection
favoured consistent framing across classes, a clear crosshair and a smaller vertical correction to the first
range dummy. The targets were the earlier 55% medium outline height and 28–33% horizontal centre at 16:9.

I compared distance shares of 0.55–0.70, exponents of 0.8–1, width multipliers of 0.9–1.4, far limits of
3.5–3.9 per metre of height, gaps of 7–9°, fields of view of 68–72° and starting angles of 3–11° in several
passes. I chose a 3° starting angle to bring the sight closer to the 8 m Geodude's height. At 9° of horizontal
gap, fewer attacks triggered the fade. A 72° field of view gave wide sprites room on narrower screens.
These are trade-offs for play, with no claim that one set of values feels best to every player.

**Framing.** Run `node --import tsx scripts/camxframing.ts roster`. The rig uses the anatomy and the sprite
outline for each species on flat ground. The projection uses the renderer's card stretch and a zero FOV offset.
The outline covers all idle and walking poses. The crop counts use each pose separately. The fade counts use
the renderer's crosshair test on attack, shoot, charge and hurt frames, counting every direction and frame once.
Each pose has equal weight regardless of its duration. The vertical gap ignores horizontal aim.

| Starting view | 4 · Sticky | 5 · Balanced |
|---|---:|---:|
| Median outline height by class, Tiny through Extra Large, 58 heroes | 44 / 44 / 53 / 53 / 67% | 50 / 53 / 54 / 51 / 57% |
| Heroes centred 28–33% across at 16:9 | 31 | 56 |
| Heroes with any idle or walking crop at 16:9 / 16:10 / 4:3 | 3 / 5 / 19 | 0 / 0 / 0 |
| Same check across all 240 measured species | 14 / 32 / 81 | 0 / 0 / 3 |
| Hero combat frames triggering the fade out of 16,104 | 953 | 497 |
| Mean absolute vertical angle from the crosshair to Geodude's centre, 58 heroes | 8.25° | 1.46° |

I also loaded all 58 heroes individually on the seed 1 range in Node. At spawn the rig kept the full arm
and each hero's eye height. Tynamo's arm was 1.16 m, Charmander's 1.94 m and Hariyama's 5.04 m.
At level aim the 240 measured species fit at 16:9 and 16:10 with preset 5. The three 4:3 exceptions are Guzzlord,
Cetitan and Gouging Fire. At steep angles or against walls the sprite can still crop or fade. The largest open
ground shoulder offset among the heroes grew from 2.82 to 3.29 m. Very close targets inside that offset
cannot be centred (F132).

**Motion.** The replay and obstacle scripts use class outlines. For each of `4` and `5`, run
`node --import tsx scripts/rigstats.ts --gate --campreset 5` and
`node --import tsx scripts/camtight.ts --enclosed --campreset 5` with that number.

| Check | 4 · Sticky | 5 · Balanced |
|---|---:|---:|
| Lens clearance failures, 24,007 replay frames | 0 | 0 |
| Close-up fade while moving | 2.5% | 1.6% |
| Obstacle-induced moves over 0.5 m in one frame, 300 runs | 471 | 241 |
| Frames behind a solid, same runs | 0 | 0 |

Adding `--camx-set obstacle.instant=true` to the preset 5 obstacle run gave 464 abrupt moves. This is why
the preset allows the camera to slide near walls. The largest move with the slide was still 4.88 m.
In `scripts/camxlatency.ts --hz 60,144 --species <id>`, Tynamo, Charmander, Chikorita, Corviknight and
Hariyama all responded to mouse and movement in the same simulated frame. The shot line agreed with the
crosshair at firing to 0.001 m at 10 m. This measures the game loop only. Browser and display latency and
the player's judgment remain unmeasured.

### Balanced centred

Preset 6 puts the body axis at 50% of the screen width. It retains preset 5's immediate tracking, raw mouse,
72° vertical field of view and obstacle settings. With just the side gap and shoulder limit set to zero on 5,
all 58 playable idle/walk outlines reached the crosshair fade zone. The centred camera therefore looks over
each sprite's head. It uses one outline across idle and walking poses so the camera stays steady through a stride.

I chose 2.15 times the full drawn height for the distance minimum and 4° for the vertical gap. I used the
bottom 8% of the screen as a margin for the feet. At 2.05 times height, 32 playable outlines entered that
margin. At 2.15, one did, reaching 92.05% down the screen. At 2.25, none did and the Pokémon appeared smaller.
With a 3° gap, 1,706 combat frames triggered the fade. At 5° the count fell to 1,187 but 18 outlines entered
the bottom margin. I chose 12° down to keep more horizon in view than 14° while giving up only 0.05° in
mean vertical alignment with the range dummy.

Run the [same diagnostics as preset 5](#balanced-at-eye-height) with `--campreset 6` for motion. The roster
command compares all presets. The starting view assumes open ground and a zero field-of-view adjustment.

| Check | 5 · Shoulder | 6 · Centred |
|---|---:|---:|
| Median idle/walk outline height by playable size class, Tiny to Extra Large | 50 / 53 / 54 / 51 / 57% | 35 / 35 / 35 / 35 / 35% |
| Playable species with any idle/walk crop at 16:9 / 16:10 / 4:3 | 0 / 0 / 0 | 0 / 0 / 0 |
| Playable idle/walk frames triggering crosshair fade out of 4,936 | 0 | 0 |
| Playable combat frames triggering crosshair fade out of 16,104 | 497 | 1,423 |
| Mean vertical correction to Geodude at 8 m | 1.46° | 3.31° |
| Lens clearance failures in 24,007 replay frames | 0 | 0 |
| Obstacle moves over 0.5 m in a frame, 300 enclosed runs | 241 | 257 |
| Frames with more than half close-up fade in those runs | 841 | 2,046 |
| Frames behind a solid in those runs | 0 | 0 |

At the seed 1 range spawn all 58 playable bodies started with a clear crosshair and full arm. In the wider
set of 240 sprites, the 9 m cap allowed the bottoms of Stakataka and Eternatus to crop. The limit stays in place
for the maps. Very tight turns can still force an abrupt pull-in. The largest obstacle move in the enclosed
test was 10.01 m with Wailord. Look ahead reduced the count of abrupt moves to 194 at 0.20 s but introduced
velocity-based movement, so it stays off as in preset 5.

The 80 shots in the preset 6 aim test landed. Charmander responded to turns and movement within the same
simulated frame at 60 and 144 Hz. [Compare the presets in play](../CAMERA_GUIDE.md#compare-presets-5-and-6)
to judge tracking, the space around your Pokémon and the fade during combat.

### Sharing a camera (2026-12-22)

The owner (2026-12-22): "optimize the ui/ux etc whatever you need to to make it easy/efficient/effective for us to test
out tweak camera settings to quickly find what we like and report back easily". The owner plans to let friends test
presets 5 and 6 and send back what they like.

What it adds (`src/rules/camx.ts` "Sharing a camera", `src/ui/tuning.ts`, docs/CAMERA_GUIDE.md "Send your camera, or
load a friend's"):
- **Share** in the Camera tab: a notes box, **Copy report** and **Paste a report or link** with **Load**.
- The report is plain text: the preset, each changed row (old → new), the Pokémon, the notes, and an **Open it** link
  (`?go=1&species=<id>&camx=1&campreset=<i>&cam=<path>:<value>,…`). The link starts the range as that Pokémon with
  that camera; its values show as edits of the preset.
- The address bar holds the camera in use (preset and changed values), 400 ms after the dials rest. A reload keeps the
  preset in use and its edits.
- Notes and the paste box are text fields: game keys, preset keys and the panel's close key (except backquote and Esc)
  do not act while typing in them.

Decided without asking (D10):
- **The values as CAMX paths, not row indices or an encoded blob.** A path (`frame.tall:2.4`) stays right when rows
  move or are added, and a person can read it. Rejected: row indices (a link breaks when a row is added) and a base64
  blob (unreadable in a chat). Test: tests/tuning.test.ts "a shared camera round-trips".
- **Only a CAMX number or switch of the same kind is set, never the flag `on` or the sample points; then every row is
  written back through its own setter, so each value is snapped to its row's range and step.** A switch held as a
  number (`conceal`, `wall.swap`) becomes 0 or 1: `conceal:5` would otherwise weight the leaves' fade past the game
  camera's and show enemies the leaves hide (D61; found in review). A pasted link can change nothing else. Tests: "a
  pasted camera sets only camera numbers and switches", "a switch held as a number loads as 0 or 1, and the report
  lists every value its link carries".
- **With the experiment camera off, the report names the game's camera and its link carries no camera parameters**
  (review). Test: "with the experiment camera off the report says so" (the report and the link). The panel's choice
  (`CAMX.on` in `TuningPanel.report`) was checked in headless Chromium on a private build of 745a519: Tynamo with the
  camera off copied "Camera: the game's camera (experiment camera off)" and the link `?go=1&species=tynamo`; the
  address kept no camera parameters; no page errors.
- **The address bar, not local storage, keeps the camera across a reload.** The address is also the link to send, and
  nothing stays hidden in the browser after the test. Rejected: local storage (invisible, and it would reload old
  edits after the test ended). Test: "the address keeps other parameters and holds the camera in use".
- Numbers in a link are rounded to 4 decimals. Every row's step is 0.005 or coarser, so a row's value is never changed.

Tests read every preset value they compare from the data, so retuning a preset breaks none (D22; review).

Gates: the `render` profile. `scripts/prereview.ts TW3` needs `--profile render`: it does not parse this brief's
"Gate profile" command line.

Checks: the unit tests above plus "a report reads back as its camera" and "values a link set at load count as edits".
In headless Chromium on a private build: copy, the clipboard text, typing "2" and "C" in the notes (no preset change),
the address after an edit, loading the report after switching to preset 1, and opening the report's link in a fresh
page (preset 6, "Edited 1", Height 0.5). No console errors.

### Live values on screen (2026-12-29)

The owner (2026-12-29): "can you add on screen values so I can see stuff like what angles vertical im at currently etc
while im testing". **Values** in the Camera tab, or `?values=1`, shows a readout of the camera in use (the experiment's
or the game's): `src/ui/camvalues.ts`, docs/CAMERA_GUIDE.md "See the camera's numbers while you play". It is off by
default and only reads the rig, the drawn sprite and the player's last tick.

Decided without asking (D10):
- **A new readout, not the camera lab's.** `?camlab` takes the number keys, which pick presets here.
- **The address keeps the choice**, as it keeps the camera; a report's link does not carry it.
- **Ten updates a second.** Faster digits cannot be read. Tests: tests/camvalues.test.ts.

### The vertical gap (2026-12-29)

The owner (2026-12-29), on the horizontal gap to the crosshair: "is there something equivalent but for like vertical",
and on the offer to add one for the shoulder presets: "yes add please just to see". **Vertical gap (°)** in the Camera
tab's framing group (`CAMX.frame.lower`, `src/render/rig3d.ts` `armFor`). It starts at 0 in every preset, and 0 is the
camera as it was.

Decided without asking (D10):
- **Degrees lower than now, not degrees below the crosshair.** At eye height the Pokémon stands beside the crosshair, so
  an absolute gap would jump the view at its first step. The readout's "Its top from crosshair" gives the absolute gap.
- **The arm swings about the eye and keeps its length**, so the distance and the size on screen stay. Raising the lens
  alone (the Height row) also moves it farther away, and its degrees differ between Pokémon.
- **Centred ignores it**: "Gap to the crosshair" is its vertical gap already.
- **The swing comes after the Height row**, so presets 1 to 3 (Height above 0) also keep their distance and degrees
  (found in review).
- It stops at 85° above the eye, short of overhead. Test: tests/camx.test.ts "the vertical gap moves the eye".

### More rows for the centred view (2026-12-29)

The owner (2026-12-29), on four gaps named after tuning preset 6 for Charmander: "add these plus I wana know the values
as im playing so like angles and stuff". The rows (`src/rules/camx.ts`), each starting at today's camera:
- **Side offset when centred** (`frame.across`, 0°): the lens stands to the side by its distance × the angle's tangent.
- **Line up the standing pose** (`frame.standing`, off): the gap is measured from the idle frames seen from behind
  (`Outline.stand`), not the tallest idle or walk frame.
- **See-through near the crosshair** (`fade.below`, 3°) and **Crosshair see-through strength** (`fade.strength`, 1):
  the renderer's fade near the crosshair (`Rig3D.keepOut`). With the experiment off it is FRAMING.reticle, as before.
- **Size exponent** now scales Room when centred too. Before, that room overrode the distance the exponent changed.

The live values gain **Distance set by** and **Its middle from crosshair**.

Measured in Node on open ground at the starting angle, the 58 playable bodies, with preset 6 and
`fov:63,frame.tall:1.7,frame.side:3,frame.wide:1.1,distance:0.3`:

| Change | Standing head, % down the screen | Idle and walk frames see-through |
|---|---|---|
| none | 54–70 | 0 of 4,936 |
| Line up the standing pose | 54–54 | 817 |
| the same, see-through from 0° | 54–54 | 279 |
| Size exponent 0.7 | 54–71 | 12 |

Decided without asking (D10):
- **The side offset is in degrees**, so one value reads the same for every size. Rejected: metres, or a share of the
  distance that a player cannot read on screen. Test: "centred: the side offset moves the Pokémon left (or right)".
- **The standing pose moves the head line only.** Room when centred still counts the full idle and walk height, so the
  switch does not zoom the camera. Test: "centred: the standing pose row puts each standing head on the gap".
- **The size exponent's own row, not a second one.** At 1, every preset 6 link keeps its camera. A link shared with
  preset 6 and an exponent under 1 changes. Test: "centred: a size exponent under 1".
- **The see-through rows act in shoulder view too**: the rule is the same one. Its 7° sideways limit stays fixed. Test:
  "the see-through rows set where the Pokémon fades near the crosshair".

### The camera that fits every Pokémon (2026-12-29)

The owner (2026-12-29): "I think I have chosen my desired camera and would like to hard go and make this same
experience against all possible shapes sizes etc." and "Implement an optimized camera preset or adaptive camera model
that I can test immediately." The reference is preset 6 with
`vertical.on:0,air.on:0,fov:63,frame.tall:2.25,frame.side:4.5,frame.wide:0.9,frame.k:8,frame.min:1.9,look.neutral:4,look.up:72,look.down:73,distance:0.3,height:-0.2,keep.threshold:0.15`,
tuned on Charmander. Preset 7, "Fit every Pokémon", is new. Presets 0 to 6 are unchanged.

What the reference does on Charmander: the standing head 3.7° under the crosshair, the lens 3.27 m back and 1.66 m up.
On the other 57 playable Pokémon the same numbers put the head at 0.9° to 9.7°, for two reasons. The −0.2 m height is a
fixed length. The distance and the head line come from the largest pose of all eight directions, so one raised wing or
tail sets them.

**The rule** (`src/render/rig3d.ts` `law`, `src/render/framing.ts` `seenBody`, `seenSize`). Angles are constant and
lengths come from the body, measured on the idle and walk frames of the three rear views:
- `H`, `W`: the medians of the drawn height and width. The height starts at the lowest drawn row, so a floating body
  counts only what is drawn.
- size `S = H × (W / H / 0.925) ^ 0.25`. 0.925 is Charmander's proportion and the median of the 240 measured sprites.
- nearness `n = max(1, S / 1.038) ^ −0.32`: 1 up to Charmander's size, less above it (`frame.grow`, below).
- distance `D = min(9 m, 3.15 × n × S)`.
- the standing head stands `3.5° × n` under the crosshair. Where the highest pose would come nearer than 1.5°, the lens rises
  until it does not.
- in the air the card rises by its reach under the feet (task JL). The lens rises as far as keeps the highest pose 1.5°
  under the crosshair at the starting angle, solved with the card's real stretch (`airNeed`). On the ground the rise is
  0. Going up it is never faster than the feet, so a step up looks as it does without the rise, and walking off an edge
  never lifts the lens.
- the close-up see-through distances scale with `D / 3.27`.

Constant for every body: the field of view (63°), the starting angle (4°), the look limits, no smoothing, the lens on the
body's axis. The world's limits (walls, the 9 m cap, the wall clearance) are as before.

Measured in Node on open ground at the starting angle, idle and walk frames from behind:

| 58 playable bodies | The reference | Preset 7, `frame.grow` 0 | Preset 7 |
|---|---|---|---|
| Standing head under the crosshair, lowest to highest (median) | 0.9°–9.7° (3.8°) | 3.5°–8.9° (3.5°) | 2.5°–10.2° (3.4°) |
| Highest pose under the crosshair | 0.3°–7.8° | 1.5°–3.5° | 1.5°–3.5° |
| Height on screen | 21–38 % | 25–32 % | 25–45 % |
| Square root of the area covered, of the screen's height | 19–35 % | 24–29 % | 24–38 % |
| Rear frames see-through | 10 % | 0 % | 0 % |

**Closer to big bodies** (`frame.grow`). The owner played the version without it (2026-12-29): "I want that feel of being
as close as possible to the pokemon and can ignore some feet stuff if happens to be taller. for example although azurill
i liked the bigger pokmenn i adjusted hariyama something like this (maybe can be better optimized not sure)", with
`frame.tall:2.25,height:-0.55`. So Azurill's and Charmander's 3.15 sizes stay, and Hariyama wants 2.25. The power that joins
Charmander to that Hariyama is 0.32:

| At the starting angle | Distance | Height on screen | Lens above the feet | Highest walking pose under the crosshair |
|---|---|---|---|---|
| Azurill, unchanged | 2.26 m | 29 % | 1.03 m | 3.5° |
| Charmander, unchanged | 3.27 m | 28 % | 1.65 m | 3.5° |
| Hariyama, `frame.grow` 0 | 9.00 m | 28 % | 4.53 m | 2.7° |
| Hariyama, the owner's numbers | 6.67 m | 39 % | 3.93 m | −1.1° (over it, see-through also at rest) |
| Hariyama, preset 7 | 6.68 m | 40 % | 4.34 m | 1.5° |

The owner's −0.55 m brings the lens toward the shoulders. The rule goes as low as keeps every walking pose solid, 0.4 m
higher. The feet of the biggest go off the bottom: Tauros, Corviknight, Steelix and Eternatus.

Charmander's lens is within 5 cm of the reference. In the page's jump, Dugtrio covered the crosshair (0.9° over it) and
Charmander was 63 % see-through with the reference; with preset 7 they stand 4.3° and 4.6° under it. Eight bodies were
captured in the jump with preset 7 (those two, Tynamo, Salamence, Snorlax, Hariyama, Geodude, Corviknight): the nearest,
Salamence, stands 2.1° under it, and all are solid. With `frame.grow` 0.32 the same check gives Salamence 2.3°, Steelix
2.7°, Hariyama 8.4°, all solid.

Attack origins need no per-Pokémon term: shots fly along the crosshair's line (D51), so they land where it points from any
lens. What the camera sets is how far over the mouth that line passes the body: 0.4–3.1 m, 1.06 body heights at the
median (the reference: 0.5–3.5 m, 1.08).

Limits:
- Two of the 240 bodies, Guzzlord and Eternatus, want more than the 9 m the maps are sized for. No playable one does.
- Bodies that raise wings or arms while walking stand lower when idle: Corviknight 10.2°, Corvisquire 10.1°, Salamence
  9.8°, Honchkrow 7.4°, Geodude 7.1°. No other playable body stands lower than 5.5°.
- Looking down past about 25°, some heads come nearer the crosshair than the gap. The card leans back there.
- A centred body hides a strip of ground straight ahead. "Side offset when centred" or looking down shows it.
- Large bodies are pulled in by walls more often: Hariyama on 13.5 % of the replay tracks' frames (16.5 % with
  `frame.grow` 0), against 10.7 % with preset 6 as shipped and 11.2 % with the game's camera. The see-through distances
  follow the camera's distance, so near walls it is also at least half see-through more often: 4.7 % of those frames with
  `frame.grow` 0, against 3.5 % and 0.1 %.
- (Measured with `frame.grow` 0.) Walking off a low edge, the card rises faster than the lens may, so for a moment the
  framing misses its 1.5°. Off a
  0.45 m top, 20 of the 58 playable bodies go at least half see-through for up to 0.1 s, and 11 cross the crosshair
  (Azurill by the most, 3.6°). This is the cost of never lifting the lens off an edge, and is shorter than without the
  rise. Jumping onto a low top and running on off it gives nearly the same: 20 fade, 10 cross.
- After a fall the lens comes down at up to about twice the feet's speed over the last stretch: from a 3.7 m ledge,
  43–55 cm a frame at 60 fps, against 24 without the rise. It does not bounce.
- A Pokémon with a longer reach swapped in while hovering gets no more rise until its feet move (Charmander to Salamence
  holds 0.22 m). Only the opt-in swap mode can show it.

Decided without asking (D10):
- **Medians of the rear views, not the outline's largest pose.** Test: "fit: every measured Pokémon stands its head".
- **Proportions at the power 0.25.** At 0 every body is equally tall and wide ones cover up to 32 % (root area); at 0.5
  areas match and heights spread to 22–33 %. 0.25 stands between. It is a row.
- **The see-through limit near the crosshair is 1.5°, not the reference's 3°**, so no idle or walking pose from behind
  flickers. Attack frames may still fade.
- **One size on screen up to Charmander, then bigger by the power 0.32.** One power through Azurill and Hariyama (0.24)
  would have moved Charmander 9 % closer and the tiny bodies farther, away from what the owner liked. Test: "fit: every
  measured Pokémon stands its head".
- **The gap shrinks by the same factor as the distance**, not by the owner's fixed −0.55 m: that length lifts Charmander's
  head 4° over the crosshair.
- **The lens rises in a jump, never on the ground.** Tests: "fit: in the air the lens rises with the card" (every measured
  body, with the lift as drawn) and "fit: walking up a step". The first version rose by the card's own rule. Review found
  that it lifted the lens on low steps and left 14 of the 58 playable bodies nearer than 1.2°.
- **See-through distances scale with the camera distance.** Test: "fit: every body starts to go see-through".
- **No test compares preset 7 with the reference**: both are feel values (D22). The comparison is the table above.
- **`scripts/rigstats.ts` gives the rig the support under the feet**, as the page does, so its clip count covers the rise.
  Only the fitted view reads it.

### Edges, falls and landings (2026-12-30)

The owner (2026-12-30): "Improve camera preset 7 ("Fit every Pokémon") to deliver a smoother, more natural third-person
gameplay experience while preserving its current framing, responsiveness and aiming precision." Preset 8, "Fit, smooth
falls", is preset 7 with `CAMX.fall` on. Presets 0 to 7 are unchanged: the switch is off in all of them, and preset 7's table
from `scripts/camfall.ts` is the same before and after.

**Root causes** (preset 7, all 58 playable bodies, 60 fps):
1. At an edge the ground under the feet drops away at once, so the card's rise in the air (task JL) jumps up at 8 m/s, up
   to 13.3 cm in a frame, while the body has hardly fallen. The head goes toward the crosshair.
2. That rise, and the lens's own, are taken back over the last centimetres of a fall. The lens then falls at up to 2.9
   times the body's speed and stops in one frame.
3. The largest one: a ledge left behind cuts the arm in one frame, by up to 2.79 m. The arm shortens toward the eye, so the
   lens drops up to 2.1 m under its place and the head stands up to 50° over the crosshair.
4. The rise at a top's edge (`edgeLift`) pushes the head into the crosshair's space on 0.2 m steps.

**The rules of preset 8** (`src/render/rig3d.ts`, `src/render/airfeet.ts` `smoothLift`):
- *The lift.* The card's rise is a smooth curve of the feet's height over the ground, across `span`. While the body falls it
  grows by at most `share` of the way fallen, so the picture never goes up. It never takes the space under the crosshair.
- *The landing.* From `ease` s before touching down to `ease` s after, the lens follows a cubic to rest, solved again every
  frame, also through the tick in which the feet are down and the sim does not yet say "on the ground". The body sinks at
  most `sag`° in the picture. A wall's top ahead is not ground to land on.
- *The fall ahead.* The arm is measured along the fall for the next `ahead` s, and the lens comes in along a curve that
  reaches each cut as the body does. A wall in the way stops the predicted body. A cut seen late is met as fast as the
  time left asks. A cut of at most two samples (0.05 s each) is held through, where the lens, left where it is on the arm,
  stands clear of every solid all the way; the decision, once taken, stands for one sample more. "Keep in view" and the
  general look ahead wait while the body falls.
- *Over the head.* A lens pushed in stands where the highest pose is 1.5° under the crosshair, as the card is drawn from
  there. This never takes the lens up during a fall, also while the player turns the view. After a landing it catches up
  at 4 m/s.
- The view's yaw and pitch stay the input. Nothing here delays or turns them.

**What was compared:**

| Approach | Result |
|---|---|
| A spring on the lens's height (the "air" and "vertical" dials) | Rejected: it trails the whole fall and takes time to catch up after the landing. Little Polygon and Cinemachine's "Lookahead Ignore Y" both warn about following jumps. |
| A dead zone: the lens holds level until the body leaves a band | Rejected: the Pokémon moves toward or off the bottom edge in each jump, and the close framing leaves no room for it. |
| A cubic landing from the predicted touchdown | Used: only the last 0.12 s and the first 0.12 s after differ from the body. |
| The arm cut as today, with a slower pull-in | Rejected: the lens would stand inside the ledge. |
| The arm measured along the fall | Used. |

**Before and after** (`npx tsx scripts/camfall.ts --presets 7,8,9 --phases 2 --offsets 3`: 58 bodies, 2 walk phases, 60 fps, the frames 0, 1/3 and 2/3 of a tick late). See-through: bodies
at least half see-through, and the longest time. Crosshair: bodies over it, and the most degrees. Rise: the most the lens /
the card / the lens after landing moves up in a frame (cm). Landing: the median body's hardest acceleration of the lens (m/s²). Jerk: median
(1,000 m/s³). Arm: its largest change in a frame (m).

| Scene | See-through | Crosshair | Rise | Landing | Jerk | Arm |
|---|---|---|---|---|---|---|
| low edge 0.45 | 26 (0.15 s) → 0 | 14 (3.5°) → 0 | 0.0 / 13.3 / 20.0 → 0.0 / 0.0 / 0.0 | 469 → 40 | 30.7 → 2.4 | 0.00 → 0.00 |
| mid edge 1.45 | 44 (0.98 s) → 4 (0.05 s) | 40 (36.3°) → 0 | 22.5 / 13.3 / 25.0 → 0.0 / 0.0 / 6.7 | 1335 → 134 | 122.9 → 9.6 | 2.79 → 0.48 |
| high edge 3.7 | 58 (1.52 s) → 29 (0.13 s) | 58 (51.9°) → 6 (1.0°) | 15.0 / 13.3 / 28.8 → 0.0 / 0.0 / 1.8 | 1606 → 291 | 218.1 → 24.5 | 3.04 → 0.75 |
| high, diagonal | 50 (1.32 s) → 2 (0.02 s) | 48 (23.0°) → 0 | 8.9 / 13.3 / 25.0 → 1.3 / 0.0 / 0.7 | 1736 → 266 | 187.4 → 24.0 | 2.79 → 0.58 |
| high, facing cam | 26 (2.18 s) → 8 (2.18 s) | 17 (9.3°) → 6 (3.4°) | 0.0 / 8.5 / 0.0 → 0.0 / 0.0 / 0.0 | 1264 → 157 | 100.3 → 8.0 | 0.00 → 0.00 |
| steps up and down | 28 (1.05 s) → 0 | 19 (3.6°) → 0 | 0.0 / 0.0 / 0.0 → 0.0 / 0.0 / 0.0 | 0 → 0 | 26.6 → 26.6 | 0.00 → 0.00 |
| jump on, walk off | 45 (1.07 s) → 9 (0.15 s) | 41 (36.7°) → 2 (1.2°) | 22.5 / 13.3 / 0.0 → 0.0 / 0.0 / 0.0 | 400 → 62 | 156.4 → 62.4 | 2.79 → 0.41 |
| jump off 3.7 | 25 (0.87 s) → 0 | 21 (13.5°) → 0 | 0.0 / 0.0 / 25.0 → 0.0 / 0.0 / 3.1 | 1572 → 251 | 157.5 → 62.4 | 2.93 → 0.32 |
| flat jump | 2 (0.13 s) → 0 | 1 (0.5°) → 0 | 0.0 / 0.0 / 0.0 → 0.0 / 0.0 / 0.0 | 909 → 71 | 116.0 → 62.4 | 0.00 → 0.00 |
| three jumps | 4 (0.20 s) → 0 | 1 (0.5°) → 0 | 0.0 / 0.0 / 0.0 → 0.0 / 0.0 / 0.0 | 1415 → 873 | 116.0 → 63.1 | 0.00 → 0.00 |
| dash off 1.45 | 31 (0.23 s) → 0 | 20 (6.2°) → 0 | 0.0 / 13.3 / 0.0 → 0.0 / 0.0 / 0.0 | 826 → 85 | 56.5 → 5.5 | 0.00 → 0.00 |
| beside a wall 2.0 | 55 (1.20 s) → 10 (0.12 s) | 55 (44.6°) → 0 | 23.3 / 13.3 / 25.0 → 0.0 / 0.0 / 6.8 | 1704 → 290 | 177.1 → 21.7 | 3.04 → 0.57 |
| between walls 2.0 | 55 (1.20 s) → 10 (0.12 s) | 55 (44.6°) → 0 | 23.3 / 13.3 / 25.0 → 0.0 / 0.0 / 6.8 | 1704 → 290 | 177.1 → 21.7 | 3.04 → 0.57 |
| against a wall 3.7 | 58 (1.73 s) → 30 (0.13 s) | 58 (56.8°) → 10 (0.7°) | 15.0 / 13.3 / 1.1 → 0.0 / 0.0 / 0.3 | 1624 → 291 | 230.1 → 24.5 | 3.04 → 0.63 |
| tunnel 1.45 | 46 (1.78 s) → 5 (1.13 s) | 42 (36.3°) → 1 (18.9°) | 22.5 / 13.3 / 25.0 → 3.7 / 0.0 / 6.7 | 1301 → 150 | 122.9 → 10.0 | 2.79 → 0.48 |
| mid, looking up | 28 (0.52 s) → 9 (0.10 s) | 27 (22.3°) → 6 (6.7°) | 22.5 / 13.3 / 25.5 → 0.0 / 0.0 / 6.8 | 1176 → 187 | 114.0 → 13.7 | 3.10 → 0.30 |
| mid, looking down | 32 (0.88 s) → 7 (0.88 s) | 23 (8.7°) → 1 (1.0°) | 0.0 / 13.3 / 0.0 → 0.0 / 0.0 / 0.0 | 826 → 85 | 56.5 → 5.5 | 0.00 → 0.00 |

The view turns by a hair before every frame of this table, as the page does while the mouse moves. The lens is never inside a
solid in any preset. How often the arm changes by over 0.7 m in a frame ("mid edge", "high edge", "high, diagonal", "jump on, walk off",
"beside a wall" and "against a wall", 58 bodies; 60 fps with five frame offsets, the other rates with one). A second offset at
144 fps gives up to 1.04 m for preset 8 (review):

| Preset | 60 fps | 144 fps | Uneven rate | Largest |
|---|---|---|---|---|
| 7 | 1,299 of 1,740 | 262 of 348 | 257 of 348 | 3.05 m |
| 8 | 0 of 1,740 | 9 of 348 | 2 of 348 | 0.96 m |
| 9 | 0 of 1,740 | 6 of 348 | 0 of 348 | 1.12 m |

**What each part gives** (high edge, one walk phase, measured on the first build of the look ahead): without "over the head" 53 bodies cross the crosshair (47.9°); without the
look ahead the arm hops 2.79 m in a frame; with no landing ease the median hardest landing is 600 m/s² instead of 304.

**Limits:**
- Off a 3.7 m ledge 29 bodies are still see-through, for at most 0.13 s, and 6 cross the crosshair by at most 1.0°. The
  lens is not allowed up during a fall, so the highest pose can pass it for a few frames.
- Because the camera waits out a short cut instead of diving in, a ledge can hide over half of the body for a moment: off a
  1.45 m ledge 25 bodies with preset 8 (at most 0.22 s) and 29 with preset 9 (0.27 s), beside a wall at most 0.32 s. The outline
  behind walls shows it meanwhile.
- Off a high ledge walked at 45° the lens can rise during the fall: by up to 1.3 cm in a frame of the table's runs, and up to
  about 3 cm at other offsets and rates.
- While a ledge or wall holds the camera close, the Pokémon stands lower: the median body's head 15° under the crosshair at worst, against 7°.
  For a moment only the ears of Azurill or the head and hands of Hariyama show. The alternative is covering the crosshair.
- In a fall the feet's lowest rows hang under the body's feet by more: 33 cm for the median body against 15, and 1.6 m against 1.1 for the
  longest-reaching one. In a flat jump it is 3 cm against 0. This departs from task JL's exact alignment (D45), for
  the own Pokémon under this preset only.
- Looking up 20° off a 1.45 m ledge, 6 bodies cross the crosshair after the landing (27 with preset 7), and 3 leave the
  picture at the bottom for up to 0.07 s.
- Under a roof the lens can still rise during a fall, by up to 3.7 cm in a frame: the roof held it down, and the fall frees it.
- Walking toward the camera, 8 bodies are see-through even at rest: their front poses are taller than the rear ones the
  fit measures. Preset 7 has the same.
- Under a low roof (4.15 m of room) Corviknight covers the crosshair even at rest in both presets: there is no room over it.
- After a pull-in the arm takes 0.7–1.2 s to go back out (the "Hold" and "Out" rows, as in preset 7).

Decided without asking (D10):
- **A new preset, not a change to preset 7**, as the owner asked. Test: "smooth falls: with the switch off".
- **The lens may not rise during a fall, though the head then passes the crosshair for some frames.** The owner: "The camera
  must never rise unnecessarily". Tests: "walking off an edge never lifts the lens", "off a high ledge that cuts the arm".
- **`ease` 0.12 s, `sag` 4°, `ahead` 0.4 s, `span` 1.5 m, `share` 0.5.** 0.12 s is inside the owner's 100–150 ms. All are rows. No test pins them (D22).
- **Take-off stays rigid**, so a jump answers at once.
- **Enemies keep JL's rule**: only the own card shares the crosshair's space.

**Review round 1 (2026-12-30, FIX), and what changed.** The first table of this section was measured with a still view, and
the first build broke three of its own rules in real play. Each fault has a test that fails on the first build.
1. The landing curve was dropped on the touch-down tick, because the sim says "on the ground" one tick after the feet are
   down. Test: "the landing carries on through the tick". The median hardest landing went from 160 to 30 m/s² at the low
   edge and from 306 to 74 in a flat jump.
2. Any look input switched off the limit on rising in a fall (up to 44 cm in a frame). Test: "a view turned in every frame
   changes nothing".
3. The predicted body stopped after about 0.1 s everywhere, by an exact comparison of times. Test: "the fall ahead runs on
   past the edge". The arm's largest change in a frame went from 0.36 to 0.41 m, and fewer bodies are see-through.
4. A tag to another body made the lens hop by up to 15 cm, in preset 7 too: the gap to the crosshair now eases with the
   other sizes. Test: "another body tagged in".
5. The switch turned on in the middle of a fall could throw the lens up by 0.49 m. Test: "switched on in the middle".

**Review round 2 (2026-12-30, FIX), and what changed.** All earlier measurements drew their frames exactly on the sim's ticks,
which a screen does not. Between ticks the arm still jumped by up to 2.8 m (Eelektross and Totodile off a 1.45 m ledge).
1. A cut was a graze or not by how many samples it covered, so the same cut counted as short from far away and as long when
   it came. And the "keep in view" rule pulled the arm in at full speed to see feet the ledge hid, which took the lens down
   into that ledge. The rule for short cuts above replaces both. Test: "wherever a frame falls between two ticks".
   `scripts/camfall.ts --offsets n` now measures it.
2. With a wall behind the camera an evolution moved the lens by up to 2.35 m in a frame: the highest pose changed at once.
   It now eases with the other sizes. Test: "another body tagged in with a wall behind the camera".

### Lower, and a soft circle (2026-12-30)

*(The soft circle is superseded: after playing it the owner chose a fade of the whole Pokémon. docs/tasks/TW3-P.md "The see-through after
the playtest". The lower camera stands.)*

The owner (2026-12-30): "The camera feels slightly too high on taller Pokémon. I suspect a lower camera position may provide a
better experience, but investigate the underlying cause before changing any parameters." And: "The current flashing effect
when camera obstruction occurs is distracting, particularly during fast-paced combat." The solution must hold beyond the
playable bodies, with no per-Pokémon adjustment. Preset 9, "Fit, low and clear", is preset 8 with `frame.crown`,
`frame.level` and `fade.zone`. Presets 0 to 8 are unchanged, and with the flag off the page is pixel-identical on both
backends (`tools/framecheck.mjs`).

**Why the camera was too high** (240 measured bodies, `framedSpecies()`; preset 8, `Rig3D` at rest on open ground, the bodies of `tests/camshape.test.ts`):
1. The gap over the head was an angle. In metres it grows with the distance: the lens stood 0.7 m over the middle of the head
   for a Charmander-sized body and 1.8 m for the biggest, in a world whose size does not change.
2. The lens stood over the highest single pose. For 69 of 240 bodies that is over 15 % higher than the head usually is (Ho-Oh
   and Geodude 43 %): one raised wing or arm lifted the camera for good.
3. Both come back larger while aiming. A higher lens looks down more steeply at a target on the ground, and the lens swings up
   as the view looks down. Aiming at a point 0.7 m up and 10 m past the body, the biggest bodies' lens stood at 7.8 m.
4. The height could not simply come down: a head that reached the crosshair turned the whole Pokémon see-through. The height
   and the flash were one problem.

Width and shape were already in the size law (`frame.shape`). Depth does not exist in a flat picture.

**The rules:**
- *The typical head* (`frame.crown` 0.75; `src/assets/measure.ts` `crownOf`). Each sprite is measured once, at load: the top
  opaque pixel of every column in the middle 30 % of the body, over the idle and walk frames seen from behind. The lens stands
  over the height that 75 % of them stay under. A pose of one frame, or an antenna at the side, hardly counts.
- *The height in metres* (`frame.level` 0.7). For a body seen from farther than the reference body, the lens's height over the
  head grows with the distance to the power 1 − level, not in proportion. The gap never goes under `frame.peak` (1.5°).
- *The soft circle* (`fade.zone`; the card shader). The own picture is 80 % see-through within 1° of the crosshair and solid
  from 4° out, smooth between. It is a function of the place on the screen, with no state, so nothing in it can switch. Where
  the picture covers the crosshair the circle widens by up to 5°, eased over 0.15 s. The see-through of a camera pressed
  against the back is eased the same way, and the outline behind walls fades with it instead of switching off.
- A lens pushed in by a wall still stands over the highest pose, because a near picture covers more.

**Result, height** (medians, preset 8 → 9; `lens over head`: over the middle of the head):

| Body's size | Bodies | Lens at rest | Lens over head | Lens while aiming at the ground target |
|---|---|---|---|---|
| under 0.8 m | 32 | 1.14 → 1.13 m | 0.49 → 0.47 m | 1.06 → 1.03 m |
| 0.8–1.2 | 52 | 1.58 → 1.58 | 0.68 → 0.68 | 1.57 → 1.56 |
| 1.2–1.7 | 53 | 2.26 → 2.17 | 0.94 → 0.83 | 2.58 → 2.43 |
| 1.7–2.4 | 58 | 2.98 → 2.69 | 1.17 → 0.92 | 3.95 → 3.37 |
| over 2.4 | 45 | 4.36 → 3.71 | 1.76 → 1.23 | 7.76 → 5.78 |

Hariyama's lens at rest is 3.92 m. The owner's own setting for it (`frame.tall:2.25,height:-0.55`) gives 3.93 m, and was not
used to find the rule's form.

**Result, flashes** (the same runs as the table of "Edges, falls and landings"). A flash: the picture's opacity
changes by a fifth or more within 0.05 s. Thin: the most of the picture that is see-through at once.

| Scene | Bodies that flash, and the most times | Thin |
|---|---|---|
| run and turn on the flat (3 s) | 3 (14) → 0 | 63 → 12 % |
| off a 1.45 m ledge, looking down | 7 (14) → 0 | 75 → 9 % |
| off a 3.7 m ledge | 29 (4) → 0 | 75 → 8 % |
| off a 3.7 m ledge, facing the camera | 8 (10) → 0 | 75 → 12 % |
| against a wall | 30 (4) → 0 | 74 → 8 % |
| beside a wall | 10 (1) → 0 | 63 → 8 % |
| tunnel | 5 (5) → 0 | 75 → 11 % |

All 18 scenes end at 0 flashes, also at 30, 144 and uneven frame rates. Within 1° of the crosshair the picture is never more
than 20 % solid. The lens is never inside a solid. Cost: `rigstats --gate --campreset 9` passes; the GPU's share is the
`render` profile's to judge.

**What was compared for the obstruction:**

| Approach | For | Against | |
|---|---|---|---|
| The whole picture see-through at once (presets 0–8) | Simple; everything behind shows | It is the flash. The character disappears in the moment it matters | Replaced |
| The same with smooth steps and hysteresis | No hard step | The whole character still pulses with each jump and step, and is a ghost while it covers | Rejected |
| Dithered (screen-door) transparency | Cheap, keeps depth | The owner removed it (D53 item 2: "Remove the dotted, grainy visual effect") | Rejected |
| A hard cut-out | Clearest view | Removes the head; its edge jumps with each pose | Rejected |
| Outline only | Character stays readable | Lines round the crosshair in the busiest place | Rejected; the outline stays for walls |
| A soft circle round the crosshair | Local, no state, the character stays | An enemy behind the body, away from the crosshair, stays hidden | Used |

Evidence: a user study of dynamic transparency found it faster and more accurate than none, warns that whole objects that
appear and disappear "may be confusing and disorienting", keeps some of the cover visible for context and uses a soft edge
([Elmqvist, Assarsson, Tsigas](https://www.cse.chalmers.se/~uffe/dyntrans-journal.pdf)). A study with 33 people found a cut-away
rated easiest to use, but poor where it removes something that matters
([Liao, Zhou, Popescu](https://par.nsf.gov/servlets/purl/10428309)). Both are about visualization, not shooters. A Minecraft
mod for this same problem fades "the area around the crosshair" by default
([Clear Third Person Aim](https://www.curseforge.com/minecraft/mc-mods/clear-third-person-aim)).

**Tried and dropped:** bringing the camera closer as the view looks down. It raised the biggest bodies' lens while aiming (6.26 m
against 5.78 without it), because a nearer camera must look down more steeply over the same head.

**Made-up bodies** (`tests/fixtures/shapes.ts`, `tests/camshape.test.ts`): 13 shapes no Pokémon has (a pole, a slab, a 14 cm and a
12 m body, a ring, a raised arm, an antenna, a head far to one side), measured as sprites are, and each scaled in 2 % steps
over a range of 60 times. The tests hold rules, not the tuned numbers.

**Limits:**
- An enemy close in front of the Pokémon, behind its body and over 4° from the crosshair, is hidden, as in every preset while the
  picture is solid.
- The tip of a big Pokémon's head is often soft while it walks: it stands inside the circle. "Soft circle: solid from" and
  "Fit: closest walking pose" move it.
- The highest pose passes the crosshair more often than in preset 8, because the lens no longer stands over it: at some moment
  of the flat run in 11 of 58 bodies (at most 4.1°; none in preset 8), in the falls in 4 to 15 (at most 12.1°; 0 to 10 in
  preset 8). The circle covers it.
- The arm still changes by up to 1.12 m in one frame at 144 fps (Dugtrio, a 3.7 m ledge walked at 45°), in 6 of 348 runs.
- Under a low roof there is no room over Corviknight: it stands 10.0° over the crosshair, with the circle open.
- While aiming at the ground the biggest bodies still look down from 5.8 m. A lens that keeps the head under the crosshair
  cannot be lower at that distance.
- The flicker when the Pokémon is hit is not this effect: the picture blinks 20 times a second while it cannot be hurt
  (`src/render/renderer.ts` `blink`). Not changed here.

Decided without asking (D10): a new preset, not a change to 8; `crown` 0.75, `level` 0.7, `strength` 0.8, 1° and 4°, `open` 5°, `ease`
0.15 s, all rows in the panel. The gap row is 5° in preset 9 because it is measured to the typical head, which puts
Charmander's lens where preset 8 has it (1.65 m).
