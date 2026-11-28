# Camera review (task CR)

Follow-up to I2b, before G1a. Branch `feat/cam-lab`, off I2b's `9e74824`. Started 2026-11-27.

The owner played the 3D range on 2026-11-27 with Hariyama, Charmander and Tynamo and found the camera too low and
the viewing angle wrong. The map generator sizes rooms from the camera law (`src/rules/framing.ts cameraClearance`),
so the direction is settled before G1a. This file is the task's record: what the owner approved, what was found, what
was built, and what is still open.

## What the owner approved (2026-11-27)

- The reversible, playable comparison. Permanent camera rules and map rules are approved separately, later.
- First delivery, then stop: the pitch-only A/B, on the three Pokémon of the first test, with the game's actual
  camera as the baseline and one key that restarts the same exercise (a moving target, a jump, a landing) in either
  configuration.
- One map or seed stays genuinely unseen until the final check. It is `spear-sanctuary`, seed 4: not opened, captured
  or measured by this task before then.
- Before any generator dimension is recommended: the largest body is tested in a measured doorway, corridor and low
  combat room, across the intended shoulder and field-of-view ranges.
- The airborne preview (a later step) is a framing demonstration only. Aerial aim feedback comes from playable glide.
- The owner chooses framing and movement feel after playing. Nothing below decides them.

## How the work is ordered (owner's sequence)

| Step | What | Status |
|---|---|---|
| 1 | Reproduce the current camera problems | done, below |
| 2 | Build the minimal playable comparison environment | first comparison built |
| 3 | Isolate the most consequential variables, one at a time | 3A built; 3B to 3D wait for the owner |
| 4 | The owner plays | **next** |
| 5 | Shortlist from the owner's feedback | |
| 6 | Deeper technical investigation and verification of the shortlist | |
| 7 | Expand the lab only where a question remains | |
| 8 | Spatial guarantees for G1a | |
| 9 | Finalise the approved architecture, rules, tests and docs | needs its own approval |

Step 3's comparisons, each an A/B pair that differs in one control:

- **3A. Pitch and lens height.** Built. See "The first comparison".
- **3B. Lens height**, everything else held; then composition at a held height, one control at a time (distance, side
  offset, field of view, no-input pitch).
- **3C. Vertical follow:** direct against softened, from the identical starting composition. No assumption that
  smoothing helps.
- **3D. Framing source:** one fixed shared configuration; framing derived from a stable outline of the body (not per
  animation frame); a hybrid with limited body-shape adjustments. Per-species configurations are allowed.

## Requirements, kept apart from preferences

**Technical gates** (must hold for any configuration that goes forward):

- The lens and its near plane stay out of solid ground, walls and ceilings.
- The view direction changes only with the player's look input. The crosshair is the screen centre.
- The shot preview (aim marker, blocked state) predicts where the attack lands, in both launch modes.
- The information gate behaves as it does today under every camera position: it tests an enemy's top and centre,
  re-tests every 4th frame, and fades over 0.1 s. A stricter visibility policy is a design change and is presented as
  one.
- No regression: `tests/rig3d.test.ts` unedited and green, every test, all 16 replay checks "as recorded", the signal
  check, `range.py`. With the lab off the game is unchanged.

**Diagnostics** (measured and reported; never used to drop a configuration before the owner has played it): lens
height when aiming level; where the no-input crosshair meets the ground; the share of the frame the Pokémon fills; the
largest camera move in one frame; pull-in share and hops; fading, split by its two causes (the lens too close to the
body; the body inside the crosshair's keep-out, from the animated sprite as drawn); terrain the lens shows that the eye
does not.

**The owner's judgement:** final framing, movement response, screen share, the terrain-peeking policy, how much
pull-in is acceptable, the permanent rules.

## Step 1: the current camera, reproduced

The owner's setup: `?render=three&go=1&mode=range&cam=chase` (tile physics, flow navigation), at the spawn, facing
north. Numbers are the live rig's (`src/render/rig3d.ts`), read from the page.

| Pokémon (height) | Lens over the feet, no input (11° down) | Lens over the feet, aiming level | Arm in use, aiming level |
|---|---|---|---|
| Tynamo (0.55 m) | 0.33 m | 0.11 m | pulled in to 1.17 of 1.93 m |
| Charmander (0.95 m) | 0.81 m | 0.20 m | 3.24 of 3.34 m |
| Hariyama (2.29 m) | 2.06 m | 0.54 m | 8.00 m |

On the 3D stack (`&physics=rapier&nav=navmesh`) the same poses give the same numbers on the open field. The settings
differ near terrain (ROADMAP F124); the owner's link ran the tile physics.

What the rig does (verified by running it, and by `tests/riglab.test.ts`):

- The lens is at the eye's height only at the no-input pitch. The arm swings with the view, so aiming level lowers the
  lens by D × (sin 14° − sin 3°), 0.66 body heights. On open ground the lens would be under the ground for Tynamo; the
  pull-in keeps it 0.11 m up.
- The body stands above the crosshair's line (its top 12° to 17° over it) and 19° to 20° to the side (F126).
- With no input the crosshair meets flat ground 0.9 m past Charmander's feet, 2.8 m past Hariyama's, and behind Tynamo.
- The field of view is 64° vertical (96° horizontal at 16:9) and the distance 3.5 × height: the body fills 24 % of the
  frame's height.

Frames, aiming level, A the game's camera and B the first comparison's variant:
`docs/tasks/camera-review/<tynamo|charmander|hariyama>-<a|b>-level.png`.

Not established: that this is what the owner disliked. The first comparison tests it.

## The first comparison (3A)

`?camlab` with `?render=three`. Camera A is the game's rig: the same class and code path, not a copy
(`src/render/lab/rig.ts LabRig extends Rig3D`; with its switch off the two are equal frame for frame, tested).
Camera B changes one thing: when the view is above the no-input pitch, the lens stays at the eye's height. The
no-input pitch, the distance, the shoulder, the field of view, the body reference, the arm's horizontal reach at every
pitch and the rise when looking down are unchanged.

Keys: `B` switches A and B in place. `N` restarts the exercise: the same run again (mode, seed), so the targets walk
the same paths at the same times, with the Pokémon back at the start point and the view reset. `H` moves to the other
start point. `1`, `2`, `3` restart as Tynamo, Charmander, Hariyama. `[` and `]` step down and up the size ladder
(below). `?camlab=b` starts in B.

Start points on the range: **Field** (the spawn, facing north: the Rattata walks its loop 10 to 16 m ahead; jump with
Space, 1.84 m at the apex) and **Terrace edge** (on the 2 m terrace, facing the same Rattata; walk off the edge
ahead).

The readout shows the camera, the lens height over the feet, the view pitch, the Pokémon with its size class, height
and eye height, the start point and the active physics and navigation settings.

### The size ladder (owner, 2026-11-27: every size class, with the unusual bodies and the extremes)

`src/ui/camlab.ts LAB_LADDER`, shortest first; `tests/riglab.test.ts` holds that it covers the five classes in order
and that each body can be played. Heights and eyes are the anatomy table's. The last two columns are the game's camera
(A) aiming level at the range's spawn, as first played (tile physics), read from the page: a diagnostic, not a mark.
Camera B's lens is at the eye's height there for every body.

| # | Pokémon | Class | Height | Eye | Why it is on the ladder | A: lens over the feet | A: arm in use |
|---|---|---|---|---|---|---|---|
| 1 | Tynamo | Tiny | 0.55 m | 0.33 m | the lowest eye; glides | 0.11 m | 1.17 of 1.93 m |
| 2 | Magnemite | Tiny | 0.64 m | 0.38 m | a floating ball with a low eye | 0.13 m | 1.35 of 2.23 m |
| 3 | Pikachu | Small | 0.86 m | 0.69 m | a small quadruped | 0.20 m | 2.59 of 3.01 m |
| 4 | Charmander | Small | 0.95 m | 0.81 m | a small upright body | 0.20 m | 3.24 of 3.34 m |
| 5 | Dugtrio | Medium | 1.13 m | 0.79 m | wide and low | 0.20 m | 3.13 of 3.95 m |
| 6 | Butterfree | Medium | 1.28 m | 0.96 m | winged; glides | 0.20 m | 4.03 of 4.48 m |
| 7 | Tauros | Large | 1.66 m | 1.33 m | a long quadruped | 0.23 m | 5.80 m, all of it |
| 8 | Charizard | Large | 1.75 m | 1.49 m | winged and upright; glides | 0.33 m | 6.12 m, all of it |
| 9 | Snorlax | Extra Large | 2.22 m | 2.00 m | round and wide | 0.53 m | 7.78 m, all of it |
| 10 | Corviknight | Extra Large | 2.26 m | 1.80 m | a large bird; glides | 0.31 m | 7.89 m, all of it |
| 11 | Hariyama | Extra Large | 2.29 m | 2.06 m | the tallest hero | 0.54 m | 8.00 m, all of it |
| 12 | Onix | Extra Large | 2.78 m | 2.36 m | a long serpent; the distance cap (9 m) binds | 0.65 m | 9.00 m, all of it |
| 13 | Wailord | Extra Large | 3.23 m | 1.94 m | a giant with a low eye | 0.23 m | 9.00 m, all of it |
| 14 | Celesteela | Extra Large | 3.46 m | 3.12 m | the tallest eye (the generator's bound); glides | 1.41 m | 9.00 m, all of it |
| 15 | Eternatus | Extra Large | 3.55 m | 2.84 m | the tallest body | 1.14 m | 9.00 m, all of it |

Read from it: with camera A, aiming level on flat open ground, the lens is 0.11 to 0.65 m over the feet for every body
up to 2.8 m tall (0.23 m for the 3.23 m Wailord), and the ground shortens the arm for every body under 1.3 m.
Left off: the authored boss bodies (Sudowoodo, Articuno, Houndoom, Magcargo, 3.4 to 4.5 m), which no mode uses
(ROADMAP F99) and whose control is graded partial.

## Known, and not yet known

Verified in the code:

- The information gate (`src/render/gate.ts`, `src/render/renderer.ts`) hides enemy bodies and their blob shadows.
  Tags, status rings, sparks, damage numbers and the threat ring are not gated (F122).
- The crosshair ray starts at the lens; the shot launches from the muzzle, or from the eye under
  `rules.aim.viewSight` (`src/sim/aim.ts`). Camera position enters a replay only through that recorded ray.
- The generator's ceiling is the tallest eye + 0.45 m; its short side and keep-out are the longest arm + margins.

To check in step 6, not yet verified: fainting bodies are drawn from their own list with no gate test in sight; the aim
marker and the crosshair's state follow what the crosshair ray meets, which may be an enemy the gate hides.

Hypotheses:

- F121 (Tynamo fading on River Gorge) was measured at the no-input pitch, so it is not explained by the level-aim
  drop. It is investigated on its own in step 6.
- The reference (Garden Warfare 2), measured from three screenshots only: the lens about 1.2 to 1.7 body heights up,
  the whole body under the crosshair, its top 6 to 14 % of the frame's height below it, the body 33 to 40 % of the
  frame's height, its centre 9 to 11 % of the frame's width left of centre. The distance is uncertain (2.5 to 3.7
  heights): two sources give the default field of view as 70 and as 90. The mechanism is inferred. Its behaviour in
  motion is not verified: video could not be analysed here.

## External evidence so far

Each is a starting point; the fuller review is step 6's, for the questions still open then.

| Source | What it gives | Weight here |
|---|---|---|
| Unity Cinemachine, Third Person Follow (manual) | A rig as pivot, shoulder offset, vertical arm, distance; damping per axis; separate damping into and out of a collision | Engine documentation: reliable for the model, silent on feel |
| Unreal spring arm (forum threads) | Lag per axis is a custom setup; attach the arm to the body's root, not the animated mesh | Practitioner reports: uneven, consistent on the root point |
| GDC 2014, J. Nesky, "50 Game Camera Mistakes" | The reference list for third-person camera faults | Title and coverage only; the talk itself not yet read |
| GDC 2024, D. Mattson, "A Second Shot" (The Last of Us Part II) | Camera against character perception; shots traced from the camera, launched from the weapon | Slides saved, not yet read |
| SCUM (encyclopedia entry, player reports) | Third person that hides players the character could not see in first person; reported gaps | Shows the approach ships; no developer account found |
| Fortnite (guides) | A fixed right shoulder gives a one-sided peek advantage; players ask for a shoulder swap | Well attested by players; no measured study |
| Marvel Rivals (developer talk, coverage) | The team tunes camera position and field of view for heroes "from the towering Hulk to the tiny Rocket Raccoon" | Confirms per-hero tuning exists; no numbers |

## Decided without asking (D10)

- A new branch off I2b's head, in the designated worktree; I2b stays reviewable at `9e74824`.
- The lab's rig extends the game's rig through one seam (`Rig3D.armFor`, behaviour unchanged, the spec test
  unedited). Alternative: a copied rig as the baseline; refused, since the owner asked for the actual camera.
- "Does not lower the lens" holds the lens at the eye's height above the no-input pitch and keeps the arm's
  horizontal reach. Alternative: freezing the whole arm at its no-input pose; refused, since it also changes the
  distance by 3 %.
- The restart re-creates the run with the same seed. Alternative: moving the Pokémon only; refused, since the targets
  would be mid-loop at a different place each time.
- Lab keys are B, N, H, 1, 2, 3, [ and ]: none is a default binding.
- The size ladder's fifteen bodies: two per class up to Large, seven Extra Large (the class is the widest, 2.2 to
  3.6 m, and holds the extremes). Keys 1 to 3 stay the first test's three.
- The lab's clearance test is relative to the game's rig (F130).

## Found, not fixed

- F130: the game's rig ends within its lens clearance on one grid sample beside a range rock (ROADMAP).
- F125 shows on the terrace start for Charmander (the x-ray's stipple over the body); I2c's.

## Sources

- https://docs.unity3d.com/Packages/com.unity.cinemachine@3.1/manual/CinemachineThirdPersonFollow.html
- https://forums.unrealengine.com/t/spring-arm-constrain-camera-lag-to-axis/91958
- https://forums.unrealengine.com/t/limit-camera-lag-to-z-axis/645408
- https://gdcvault.com/play/1020460/50-Camera
- https://www.gdcvault.com/play/1034215/A-Second-Shot-Improving-Ranged
- https://en.wikipedia.org/wiki/Scum_(video_game)
- https://steamcommunity.com/app/513710/discussions/0/1735462352504549869
- https://esports.gg/news/fortnite/fortnite-mechanics-right-hand-peaks-and-angles-fortnite-pro-tips
- https://www.dbltap.com/posts/6018415-fortnite-desperately-needs-an-option-to-shoulder-swap
- https://marvelrivals.gg/dev-talk-vol-02%e4%b8%a8why-a-third-person-shooter/
- https://gamepretty.com/plants-vs-zombies-garden-warfare-2-deluxe-edition-hidden-settings-fov-deferred-anti-aliasing-and-internal-resolution/
- Reference screenshots supplied by the owner (Steam user content, Garden Warfare 2).
