# Camera review (task CR)

Follow-up to I2b, before G1a. Branch `feat/cam-lab`, off I2b's `9e74824`. Started 2026-11-27. **Closed 2026-11-28: the
owner made camera T the game's camera, permanently** ("The owner's decision", near the end; the rule as it stands is
docs/CAMERA.md "The game's camera"). The sections before it are the record of how it was reached; the cameras, keys
and addresses they name (`Z`, `B`, `C`, `X`, `G`, `U`, `?camlab=<id>`, `?cam3=law`, `src/render/lab/rig.ts`,
`tests/riglab*.test.ts`) were removed with the decision.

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
| 2 | Build the minimal playable comparison environment | built: six cameras, the size ladder (seventeen bodies) |
| 3 | Isolate the most consequential variables, one at a time | 3A played (the owner prefers B); 3B's distance and framing played; the revised closest played: **the owner chose T** (2026-11-28); 3C built: a follow-through toggle, off to start; 3D waits |
| 4 | The owner plays | 3A, the closer framing, T against G, and the follow-through done 2026-11-28 (the owner felt no difference with it on, then: "I don't want follow-through") |
| 5 | Shortlist from the owner's feedback | camera T: B's lens rule, at 60 % of its distance, beside the crosshair. **The 3D game starts in it** (owner, 2026-11-28) |
| 6 | Deeper technical investigation and verification of the shortlist | done for the lens and the aim (F130 fixed; the final check on the unseen map). Open: fainting bodies and the gate, the aim marker on a gated enemy |
| 7 | Expand the lab only where a question remains | |
| 8 | Spatial guarantees for G1a | the clearances are unchanged and hold the camera (a test). The doorway, corridor and low-room test goes with any proposal to shrink them (F138) |
| 9 | Finalise the approved architecture, rules, tests and docs | **done 2026-11-28**, on the owner's approval: "The owner's decision" below |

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
  check, `range.py`. With the lab off the game is unchanged. *(This held for every comparison. The owner's decision of
  2026-11-28 then changed the rule itself: the three figures of `tests/rig3d.test.ts` that stated the first distance
  were amended, and are listed under "The owner's decision".)*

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

Keys: each camera has its own key (`Z` camera A, `B` camera B; as first delivered `B` toggled the two). `N` restarts
the exercise: the same run again (mode, seed), so the targets walk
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

## The owner's verdict on 3A, and the closer framing (2026-11-28)

The owner prefers camera B. The request that followed, in the owner's terms: a more immersive over-the-shoulder view,
selectable beside the original B in the same fight; the camera physically closer; the Pokémon a little farther left,
its head or upper body slightly higher on screen; most of the Pokémon visible at level aim, a little cropping at the
bottom allowed, more on taller Pokémon; room at the reticle and just below it to read small enemies and ground hazards;
about 70 % of B's follow distance to start and 50 % as a stronger option; B's field of view and B's steady camera
height at level aim; "slightly higher" is a screen-framing goal; a wide silhouette that crowds the centre gets a little
more room.

### What was built

Each camera has its own key, so any two can be flipped between in place: `Z` camera A (the game's), `B` camera B,
`C` B close (70 %), `X` B closest (50 %). A change of distance eases over the rig's own 0.45 s. `?camlab=c` or `=x`
starts in one.

The two closer cameras are camera B with a framing (`src/render/lab/rig.ts LabFraming`, values in
`src/ui/camlab.ts LAB_CAMERAS`). Everything not listed is B's: the field of view, the no-input pitch, the lens height
(the eye's, steady at level aim), the pull-in, the fade.

| Control | B | B close | B closest | What it does |
|---|---|---|---|---|
| `dist` | 1 | 0.7 | 0.5 | the follow distance as a share of B's for the same body |
| `side` | 7° | 9° | 9° | the body's widest drawn frame lies this far left of the crosshair |
| attack frames | not reserved | reserved | reserved | the widest frame includes attack, shoot and hurt frames: one fixed allowance per sprite, the camera never moves with a frame (owner, 2026-11-18) |
| `wide` | none | 0.9 | 0.9 | the camera comes no closer than 0.9 × the sprite's full drawn width, and no closer than lets its widest frame clear the crosshair with the body on screen |
| `shoulderMax` | 0.6 | 0.75 | 0.75 | the most the side offset may be, as a share of the distance |
| `rise` | 0 | 0 | 0 | extra height of the eye line over the crosshair's level; 0 keeps B's lens height. The head already shows higher because the camera is closer |

### Measured on screen (the real sprites, level aim, the range's spawn, tile physics, 1280 × 720)

`head` and `feet` are the drawn sprite's top and bottom as shares of the frame's height from the top (the crosshair
is 0.50; the move bar starts at 0.905). `visible` is the share of the sprite's area on screen above the move bar.
`edge` is the nearest any frame's right edge comes to the crosshair over idle, a strafe each way, a hurt frame and the
basic attack, in degrees (the game dissolves the sprite inside 7°). `fade` is the largest dissolve seen.

| Pokémon | Camera | Share of B's distance | Back / side offset (m) | Head | Feet | Visible | Edge | Fade |
|---|---|---|---|---|---|---|---|---|
| Tynamo | B | 100 % | 1.93 / 0.70 | 0.41 | 0.65 | 100 % | 7.9° | 0 |
| | close | 70 % | 1.35 / 0.67 | 0.36 | 0.71 | 100 % | 10.3° | 0 |
| | closest | 50 % | 0.97 / 0.61 | 0.30 | 0.80 | 100 % | 10.8° | 0 |
| Magnemite | B | 100 % | 2.23 / 0.89 | 0.37 | 0.59 | 100 % | −0.9° (past the crosshair) | 0.75 |
| | close, closest | 74 % (held: attack frames) | 1.65 / 1.23 | 0.32 | 0.62 | 100 % | 10.6° | 0 |
| Pikachu | B | 100 % | 3.01 / 1.15 | 0.40 | 0.66 | 100 % | 10.6° | 0 |
| | close | 70 % | 2.10 / 1.11 | 0.34 | 0.73 | 100 % | 14.1° | 0 |
| | closest | 50 % | 1.50 / 1.02 | 0.27 | 0.82 | 100 % | 16.1° | 0 |
| Charmander | B | 100 % | 3.34 / 1.27 | 0.44 | 0.72 | 100 % | 5.7° | 0.63 |
| | close | 70 % | 2.34 / 1.30 | 0.41 | 0.82 | 100 % | 9.0° | 0 |
| | closest | 50 % | 1.67 / 1.20 | 0.35 | 0.94 | 94 % | 9.0° | 0 |
| Dugtrio | B | 100 % | 3.95 / 2.04 | 0.44 | 0.76 | 100 % | 7.9° | 0 |
| | close, closest | 91 % (held: wide) | 3.58 / 2.69 | 0.44 | 0.79 | 100 % | 18.4° | 0 |
| Butterfree | B | 100 % | 4.48 / 1.71 | 0.37 | 0.60 | 100 % | 6.7° | 0.50 |
| | close | 70 % | 3.14 / 1.68 | 0.31 | 0.64 | 100 % | 9.0° | 0 |
| | closest | 50 % | 2.24 / 1.54 | 0.22 | 0.69 | 100 % | 9.0° | 0 |
| Tauros | B | 100 % | 5.80 / 2.18 | 0.32 | 0.68 | 100 % | 7.0° | 0 |
| | close | 70 % | 4.06 / 2.19 | 0.23 | 0.76 | 100 % | 10.1° | 0 |
| | closest | 50 % | 2.90 / 2.00 | 0.10 | 0.87 | 100 % | 10.6° | 0 |
| Charizard | B | 100 % | 6.12 / 2.58 | 0.43 | 0.75 | 100 % | 3.3° | 0.75 |
| | close | 70 % | 4.28 / 2.90 | 0.39 | 0.86 | 100 % | 9.0° | 0 |
| | closest | 61 % (held: attack frames) | 3.75 / 2.81 | 0.38 | 0.91 | 99 % | 9.0° | 0 |
| Snorlax | B | 100 % | 7.78 / 2.45 | 0.40 | 0.67 | 100 % | 6.3° | 0.55 |
| | close | 70 % | 5.45 / 2.66 | 0.35 | 0.75 | 100 % | 11.0° | 0 |
| | closest | 50 % | 3.89 / 2.41 | 0.26 | 0.84 | 100 % | 11.8° | 0 |
| Corviknight | B | 100 % | 7.89 / 2.86 | 0.41 | 0.71 | 100 % | 7.0° | 0 |
| | close | 70 % | 5.53 / 2.77 | 0.36 | 0.79 | 100 % | 9.0° | 0 |
| | closest | 50 % | 3.95 / 2.52 | 0.29 | 0.91 | 99 % | 9.0° | 0 |
| Hariyama | B | 100 % | 8.00 / 2.80 | 0.45 | 0.75 | 100 % | 7.0° | 0 |
| | close | 70 % | 5.60 / 2.70 | 0.42 | 0.86 | 100 % | 9.0° | 0 |
| | closest | 50 % | 4.00 / 2.45 | 0.37 | 1.01 | 84 % | 9.0° | 0 |
| Onix | B | 100 % | 9.00 / 4.22 | 0.41 | 0.75 | 100 % | 9.1° | 0 |
| | close | 70 % | 6.30 / 4.11 | 0.37 | 0.85 | 100 % | 12.0° | 0 |
| | closest | 62 % (held: wide) | 5.60 / 4.00 | 0.35 | 0.90 | 100 % | 12.3° | 0 |
| Wailord | B | 100 % | 9.00 / 3.38 | 0.39 | 0.73 | 100 % | 7.0° | 0 |
| | close | 70 % | 6.30 / 3.27 | 0.34 | 0.83 | 100 % | 9.0° | 0 |
| | closest | 50 % | 4.50 / 2.99 | 0.26 | 0.96 | 92 % | 9.0° | 0 |
| Celesteela | B | 100 % | 9.00 / 3.42 | 0.41 | 0.80 | 100 % | 7.0° | 0 |
| | close | 70 % | 6.30 / 3.31 | 0.36 | 0.93 | 95 % | 9.0° | 0 |
| | closest | 50 % | 4.50 / 3.03 | 0.26 | 1.11 | 71 % | 9.0° | 0 |
| Eternatus | B | 100 % | 9.00 / 4.60 | 0.37 | 0.88 | 100 % | 7.0° | 0 |
| | close, closest | 71 % (held: wide) | 6.41 / 4.65 | 0.31 | 1.03 | 81 % | 10.2° | 0 |

Read from it, against what the owner asked:

- **Closer, farther left, head slightly higher:** in B close the head sits 3 to 9 % of the frame's height higher than
  in B for every body but Dugtrio (unchanged), with the lens at B's height. The body's right edge is 9° or more from
  the crosshair for all fifteen (B: 7°, less on five).
- **Centre clearance (Eternatus, Wailord):** clear in both closer cameras, with no dissolve in any frame sampled.
  Eternatus is held at 71 % for both, with its left edge at the frame's edge and its lowest fifth under the move bar.
- **Tall framing (Celesteela):** close shows 95 % of it; closest crops its lower 29 % (its feet are below the frame).
- **Low framing (Tynamo, Dugtrio):** Tynamo's lens stays at 0.33 m, B's height. Dugtrio barely closes in (91 %): its
  sprite is 3.3 m wide and its attack frames reach 2.1 m to one side, so the room rule holds it back. Bringing it
  closer means letting its widest attack frame dissolve; that is a choice for the owner.
- **Camera B itself dissolves five of the fifteen while they attack** (Charmander 63 %, Magnemite 75 %, Butterfree
  50 %, Charizard 75 %, Snorlax 55 %), and so does the game's camera: F131. The closer cameras do not, because they
  reserve the attack frames.

Frames: `docs/tasks/camera-review/close-<pokémon>-<b|c|x>.png` (c: close, x: closest).

### Turn, jump, dash and aim beside a wall

`npx tsx scripts/camlab.ts` runs one scripted 14.5 s exercise per camera beside the range's 2 m terrace wall (back into
it, a full turn, two jumps, a dash away and back, a run along it with a jump, aim up and down, a half turn while
walking), with the game's world probe, on class outlines. Tile physics; the 3D stack (`--physics rapier`) gives the same
picture.

| Pokémon | Camera | Lens under the ground (ticks) | Lens within its clearance (ticks) | Largest camera shift in one tick | Shifts over 1 m | Body dissolved (share of ticks) |
|---|---|---|---|---|---|---|
| Tynamo | A / B / close / closest | 0 | 0 | 0.17 / 0.17 / 0.19 / 0.24 m | 0 | 28.9 / 28.9 / 31.0 / 35.6 % |
| Dugtrio | A / B / close / closest | 0 | 0 | 0.34 / 0.34 / 0.41 / 0.38 m | 0 | 6.2 / 6.2 / 6.7 / 7.2 % |
| Charmander | A / B / close / closest | 0 | 2 / 2 / 2 / 3 | 0.37 / 0.37 / 0.33 / 0.31 m | 0 | 6.4 / 6.4 / 7.0 / 7.7 % |
| Hariyama | A / B / close / closest | 0 | 0 | 7.18 / 7.18 / 4.70 / 3.08 m | 5 / 5 / 4 / 4 | 4.0 / 4.0 / 4.1 / 3.8 % |
| Wailord | A / B / close / closest | 0 | 0 | 6.65 / 6.65 / 5.28 / 3.12 m | 3 / 3 / 3 / 2 | 4.4 / 4.4 / 4.6 / 4.8 % |
| Celesteela, Eternatus | B / close / closest | 0 | 0 | 0 | 0 | 0 % (the lens is above the 2 m wall) |

- No camera puts the lens under the ground. The closer cameras add one tick within the clearance for Charmander at
  closest; the other two are the game's own (F130's family).
- Sudden shifts: none over 0.41 m for the small bodies in any camera. For the big ones the game's camera and B jump up
  to 7.2 m in one tick when the lens meets the wall; the closer cameras jump less far (4.7 m, 3.1 m) and about as
  often. This is the rig's pull-in rule, not the framing: F133.
- A tiny body dissolves a little more often at a wall the closer the camera is (Tynamo 29 → 31 → 36 %).

### Do attacks still line up with the reticle at close range

`tests/riglab-aim.test.ts`: for each camera the view is turned until the crosshair is on a small target (a Rattata),
the sim gets that view's crosshair ray, and the primary shot is fired. Four bodies (Tynamo, Charmander, Hariyama,
Wailord), both launch modes (the muzzle; the eye under `rules.aim.viewSight`), targets from 0.45 m past the nearest
reachable distance out to 12 m beyond it, ahead and 35° to the lens's side: 320 shots, the preview on the target and
clear, every shot lands, in all four cameras.

One thing the check brought out, true of the game's camera too (F132): the crosshair's line passes the Pokémon at its
side offset, so nothing nearer than that offset can be under the reticle. The offset is the "side offset" column above:
0.7 m for Tynamo, 1.3 m for Charmander, 2.8 m for Hariyama, 3.4 to 4.6 m for the giants, from the Pokémon's centre.
The closer cameras keep it the same or a little smaller (closest: Hariyama 2.45 m, Wailord 2.99 m), except where they
reserve attack frames or width: Dugtrio 2.04 → 2.69 m, Magnemite 0.89 → 1.23 m, Charizard 2.58 → 2.90 m. In the first
0.1 to 0.3 m past it a shot can be fired and miss (the target is beside the muzzle), in every camera. How far to the
side the Pokémon stands is one of the owner's open decisions; this is its cost at close range.

## The owner's verdict on the closer framing, and the revised closest (2026-11-28)

The owner played B close and B closest. B closest feels close, but the Pokémon sits too far left. The request: bring it
rightward toward the reticle, still on the left side; as a start its centre 35 to 40 % across the screen at level aim;
breathing room at the left edge; a clear view around the reticle; if moving it inward crowds the aim area, frame its
upper body slightly lower; a little bottom crop is fine. References: a Marvel Rivals screenshot (Jeff) and Garden
Warfare 2 footage (Chomper, from 3:14).

The rules the owner set while the plan was reviewed, in the order given:

- Camera G starts and resets at 60 % of B's follow distance, the centre 37.5 % across.
- "Check the actual sprite and reticle clearance at 60 % before committing to the above-head camera. Try the inward
  shift first, then lower the Pokémon slightly in the frame if it crowds the reticle during normal movement or attacks."
- Full-body framing at level aim is fine. A bottom crop may reach about 10 % of the Pokémon's full height, about 15 %
  for the largest if that gives the reticle more room. The head and most of the body stay visible. Starting points.
- The crop limit counts what is off the bottom of the screen. What the move buttons cover is reported for all
  seventeen ladder entries, for a later look at the HUD layout (F135).
- "Check how steady the camera feels as I aim through level."
- Every ladder entry is tested, the fifteen plus Diglett and Azurill: idle framing at the same position and level aim,
  then strafing and attacks. Any Pokémon that is heavily cropped, crowds the reticle or fades during normal play is
  flagged.
- This round is framing only. The camera stays locked to the Pokémon. A follow-through toggle that starts off (a
  subtle catch-up on big jumps, hard landings and strong shoves, a quick settle, responsive aim) is the next round.
  The game's camera has no follow-through today: it rides the body 1:1 and only smooths stairs.

### The check: the inward shift alone

Camera G with nothing but the shift (60 % of B's distance, the centre 37.5 % across, the lens at B's height), real
sprites, level aim. The first column is where the standing frame's right edge is against the crosshair. The others
are how much the game dissolves the sprite in that state (it dissolves a frame that is within 7° of the crosshair and
not 3° under it), from the frames' measured places.

| Pokémon | Standing frame's edge | Standing | Walking, strafing | Attacking | Hit |
|---|---|---|---|---|---|
| Tynamo | 8.3° left | clear | 75 % | 75 % | 75 % |
| Diglett | 7.9° past it | 75 % | 75 % | 75 % | 75 % |
| Azurill | 4.7° left | 75 % | 75 % | 75 % | 75 % |
| Magnemite | 4.0° past it | 75 % | 75 % | 75 % | 75 % |
| Pikachu | 2.3° left | 75 % | 75 % | 75 % | 75 % |
| Charmander | 5.5° left | 65 % | 75 % | 75 % | 75 % |
| Dugtrio | 6.6° past it | 75 % | 75 % | 75 % | 75 % |
| Butterfree | 2.1° past it | 75 % | 75 % | 75 % | 75 % |
| Tauros | 5.2° left | 69 % | 75 % | 75 % | 75 % |
| Charizard | 2.1° past it | 75 % | 75 % | 75 % | 75 % |
| Snorlax | 1.2° past it | 75 % | 75 % | 75 % | 75 % |
| Corviknight | 1.9° left | 75 % | 75 % | 75 % | 75 % |
| Hariyama | 3.2° past it | 75 % | 75 % | 75 % | 75 % |
| Onix | 7.3° left | clear | 75 % | 75 % | 52 % |
| Wailord | 0.3° left | 75 % | 75 % | 75 % | 75 % |
| Celesteela | 8.6° past it | 75 % | 75 % | 75 % | 75 % |
| Eternatus | 12.1° past it | 75 % | 75 % | 75 % | – |

Two of the seventeen are clear standing (Tynamo, Onix), none walking. Eight stand with their edge past the crosshair.
The cause is the sprites' width: Charmander is 0.95 m tall, and its walk frames reach 0.62 m to the right of its
centre, its attack frames 0.93 m; at 2.0 m with its centre 37.5 % across, the crosshair's line is 0.56 m from that
centre. So at this placement every sprite has to sit under the crosshair, not beside it.

### What was built

Two cameras beside the old ones, both at 60 % of B's distance, each on a key: `T` and `G`. `X` (old B closest, 50 %)
stays for the comparison.

| Camera | What it is | Lens |
|---|---|---|
| `G` B closest, revised | The owner's numbers: the centre 37.5 % across at level aim (the window's own shape and field of view). A sprite that would be inside the keep-out is lowered: the arm turns about a pivot on the sprite's drawn top, as the game's old rig did, so the top is 3° under the crosshair (`under`, the least that clears it). A sprite that is clear beside the crosshair would keep B's arm; none on the ladder is at 37.5 % | over the head: Charmander 1.62 m at level aim (B: 0.81 m) |
| `T` B closest, beside | What the check brought out: the most inward a whole sprite stands beside a clear crosshair. B at 60 % with the game's shoulder rule on the ordinary outline (idle and walk frames 7° left of the crosshair; attack frames not reserved, where B close and B closest reserve them 9° left) | B's: the eye's height, steady |

Camera G's tuning keys (the readout shows each value; `/` puts the start back):

| Keys | What | Range |
|---|---|---|
| `,` `.` | the Pokémon left, right on screen | 15 to 48 % across, 1 % steps |
| `;` `'` | higher, lower on screen: "not lowered" (B's height; it then dissolves where it crowds), then the top 3°, 4° … 14° under the crosshair at level aim | the lens holds still for any aim above that number − 3° down |
| `-` `=` | closer, farther | 40 to 100 % of B's distance, 5 % steps |
| `\` | the crop limit: the camera backs off until at most 10 % of the sprite (15 % for the largest size class) is off the bottom of the screen | off to start |

The readout also shows, for every camera but A, how much of the sprite as drawn is off the bottom of the screen and
whether the game is dissolving it. Keys `4` and `5` are Diglett and Azurill; both are on the size ladder (seventeen
bodies).

### Measured on the seventeen (real sprites, the range's spawn, level aim, tile physics, 1280 × 720)

`across`: the centre's place across the screen. `off / buttons`: the share of the standing sprite's height off the
bottom of the screen, and the share behind the move buttons (their top edge is at 0.919 of the frame's height).
`dissolve`: by the game's own rule, from where each state's frames are (0: clear; –: the state did not occur in the
window). Flags: "cropped over the guide" is over 10 % off-screen (15 % for the Extra Large), "heavily cropped" over
40 %; "crowds/fades" names the states whose frames are inside the keep-out. The last column is camera G with the crop
limit on: the distance it backs off to, and what is then still off-screen.

| # | Pokémon | Old X: across | T: distance | T: across | T: off / buttons | T: dissolve idle / walk / attack / hurt | T flags | G: across | G: camera height (B) | G: top of idle frame | G: off / buttons | G: dissolve idle / walk / attack / hurt | G flags | Crop limit on: distance, off |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Tynamo | 21 % | 60 % | 28 % | 0 % / 0 % | 0 / 0 / 0 / 0 | none | 37 % | 0.97 m (0.33) | 11° under | 32 % / 16 % | 0 / 0 / 0 / 75 % | cropped over the guide; crowds/fades: hurt | 71 %, 13 % |
| 2 | Diglett | 16 % | 74 % (wide) | 19 % | 0 % / 0 % | 0 / 0 / 0 / 0 | none | 37 % | 1.15 m (0.36) | 22° under | 71 % / 13 % | 0 / 0 / 0 / 0 | heavily cropped | 100 %, 0 % |
| 3 | Azurill | 18 % | 60 % | 19 % | 0 % / 0 % | 0 / 0 / 0 / 0 | none | 37 % | 1.14 m (0.42) | 11° under | 45 % / 13 % | 0 / 0 / 75 % / – | heavily cropped; crowds/fades: attack | 100 %, 0 % |
| 4 | Magnemite | 16 % | 60 % | 29 % | 0 % / 0 % | 0 / 0 / 0 / 75 % | crowds/fades: hurt | 37 % | 1.26 m (0.38) | 6° under | 30 % / 13 % | 0 / 0 / 75 % / 75 % | cropped over the guide; crowds/fades: hurt, attack | 78 %, 0 % |
| 5 | Pikachu | 20 % | 60 % | 25 % | 0 % / 0 % | 0 / 0 / 0 / 0 | none | 37 % | 1.57 m (0.69) | 14° under | 45 % / 15 % | 0 / 0 / 0 / 0 | heavily cropped | 78 %, 5 % |
| 6 | Charmander | 18 % | 60 % | 30 % | 0 % / 0 % | 0 / 0 / 0 / 75 % | crowds/fades: hurt | 37 % | 1.62 m (0.81) | 9° under | 35 % / 14 % | 0 / 0 / 0 / 75 % | cropped over the guide; crowds/fades: hurt | 78 %, 0 % |
| 7 | Dugtrio | 16 % | 75 % (wide) | 21 % | 0 % / 0 % | 0 / 0 / 0 / 0 | none | 37 % | 2.28 m (0.79) | 19° under | 66 % / 12 % | 0 / 0 / 0 / – | heavily cropped | 100 %, 6 % |
| 8 | Butterfree | 19 % | 60 % | 30 % | 0 % / 0 % | 0 / 0 / 0 / 75 % | crowds/fades: hurt | 37 % | 2.35 m (0.96) | 5° under | 9 % / 17 % | 0 / 0 / 75 % / – | crowds/fades: attack | 71 %, 0 % |
| 9 | Tauros | 19 % | 60 % | 26 % | 0 % / 0 % | 0 / 0 / 0 / 0 | none | 37 % | 4.15 m (1.33) | 20° under | 75 % / 10 % | 0 / 0 / 0 / – | heavily cropped | 98 %, 7 % |
| 10 | Charizard | 16 % | 60 % | 27 % | 0 % / 0 % | 0 / 0 / 0 / 75 % | crowds/fades: hurt | 37 % | 2.87 m (1.49) | 6° under | 37 % / 12 % | 0 / 0 / 66 % / 0 | cropped over the guide; crowds/fades: attack | 75 %, 11 % |
| 11 | Snorlax | 22 % | 60 % | 30 % | 0 % / 0 % | 0 / 0 / 0 / 61 % | crowds/fades: hurt | 37 % | 4.95 m (2.00) | 17° under | 59 % / 13 % | 0 / 0 / 0 / 0 | heavily cropped | 85 %, 7 % |
| 12 | Corviknight | 21 % | 60 % | 26 % | 0 % / 0 % | 0 / 0 / 0 / 0 | none | 37 % | 6.15 m (1.80) | 22° under | 77 % / 10 % | 0 / 0 / 0 / – | heavily cropped | 92 %, 14 % |
| 13 | Hariyama | 22 % | 60 % | 27 % | 0 % / 0 % | 0 / 0 / 0 / 0 | none | 37 % | 4.89 m (2.06) | 8° under | 43 % / 12 % | 0 / 0 / 0 / 0 | heavily cropped | 85 %, 13 % |
| 14 | Onix | 18 % | 62 % (wide) | 19 % | 0 % / 0 % | 0 / 0 / 0 / 0 | none | 37 % | 6.07 m (2.36) | 13° under | 61 % / 10 % | 0 / 0 / 0 / – | heavily cropped | 85 %, 11 % |
| 15 | Wailord | 20 % | 60 % | 25 % | 0 % / 0 % | 0 / 0 / 0 / 0 | none | 37 % | 5.40 m (1.94) | 10° under | 55 % / 10 % | 0 / 0 / 0 / – | heavily cropped | 90 %, 11 % |
| 16 | Celesteela | 20 % | 60 % | 25 % | 1 % / 12 % | 0 / 0 / 0 / 0 | none | 37 % | 6.60 m (3.12) | 6° under | 57 % / 8 % | 0 / 0 / 0 / – | heavily cropped | 89 %, 12 % |
| 17 | Eternatus | 17 % | 70 % (wide) | 19 % | 3 % / 11 % | 0 / 0 / 0 / 0 | at the left edge | 37 % | 7.56 m (2.84) | 9° under | 71 % / 6 % | 0 / 0 / 0 / – | heavily cropped | 100 %, 26 % |

Read from it:

- **Camera T** keeps every standing, walking and attacking frame clear, whole on screen (Celesteela 1 %, Eternatus
  3 % off the bottom). It brings the centre in from 16–22 % (old B closest) to 19–30 %: 28 to 30 % for the narrow
  sprites (Tynamo, Magnemite, Charmander, Butterfree, Snorlax), 19 to 21 % for the wide ones (Diglett, Azurill,
  Dugtrio, Onix, Eternatus), which barely move. It does not reach 35 %. Being hit dissolves five for the frames of the
  flinch (F131).
- **Camera G** has the centre at 37.5 % for all seventeen and the crosshair clear standing and walking. The cost: 9 to
  77 % of the sprite is off the bottom of the screen (one inside the 10 % guide, Butterfree; twelve over 40 %), and
  another 6 to 17 % is behind the move buttons. Diglett, Dugtrio, Tauros, Corviknight and Eternatus show little more
  than their tops. The lens is 1.7 to 2.7 body heights up (Tauros 4.15 m, Corviknight 6.15 m). An attack frame taller than
  the body dissolves four (Azurill, Magnemite, Butterfree, Charizard), a hurt frame three.
- **Camera G with the crop limit** meets the guide for fourteen (Tynamo 13 %, Charizard 11 % and Eternatus 26 % stay
  over it on their standing frames), at 71 to 100 % of B's distance: it is no longer a closer camera.
- **No camera on the ladder gives 35 to 40 % across with the whole body and a clear crosshair at 60 %.** The reason is
  in two numbers per sprite: its width against the distance (it cannot stand beside the crosshair that far in), and its
  drawn height against the half-frame under the crosshair (a sprite at 60 % is 50 to 100 % of the frame's height tall,
  and only half the frame is under the crosshair).

The drawn height is larger than it needs to be (F134): the game stretches a sprite by how steeply the lens looks down
at it, and a lens over the head that aims level over-stretches it (Charmander 1.27 × at level aim, 1.5 × at the
resting aim; the big bodies reach the 1.6 cap). Without that stretch Charmander's standing frame would be about 13 %
off the bottom in camera G instead of 35 %.

Frames: `docs/tasks/camera-review/revised-ladder-<x|t|g>.jpg` (the seventeen in each camera),
`revised-charmander-<x|t|g>-level.png` (the same position and aim angle), `revised-charmander-g-rest.png`.

### How steady camera G is when aiming through level

The lens height over the feet (m) as the aim goes from 10° down to 10° up, by the "top under the crosshair" setting
(`tests/riglab.test.ts` holds the rule; these are the four named sprites' own outlines):

| Pokémon | Camera | 10° down | 5° down | 3° down | level | 5° up | 10° up | Moves |
|---|---|---|---|---|---|---|---|---|
| Charmander | A (the game's) | 0.75 | 0.47 | 0.35 | 0.18 | 0.12 | 0.12 | 0.63 m |
| | B, T | 0.81 | 0.81 | 0.81 | 0.81 | 0.81 | 0.81 | 0 |
| | G, 3° (the start) | 2.22 | 1.91 | 1.79 | 1.62 | 1.62 | 1.62 | 0.60 m |
| | G, 6° | 2.22 | 1.91 | 1.79 | 1.79 | 1.79 | 1.79 | 0.43 m |
| | G, 14° | 2.29 | 2.29 | 2.29 | 2.29 | 2.29 | 2.29 | 0 |
| Tynamo | B, T | 0.33 | 0.33 | 0.33 | 0.33 | 0.33 | 0.33 | 0 |
| | G, 3° | 1.32 | 1.13 | 1.06 | 0.96 | 0.96 | 0.96 | 0.36 m |
| | G, 14° | 1.37 | 1.37 | 1.37 | 1.37 | 1.37 | 1.37 | 0 |
| Diglett | B, T | 0.36 | 0.36 | 0.36 | 0.36 | 0.36 | 0.36 | 0 |
| | G, 3° | 1.58 | 1.36 | 1.27 | 1.15 | 1.15 | 1.15 | 0.43 m |
| | G, 14° | 1.62 | 1.62 | 1.62 | 1.62 | 1.62 | 1.62 | 0 |
| Azurill | B, T | 0.42 | 0.42 | 0.42 | 0.42 | 0.42 | 0.42 | 0 |
| | G, 3° | 1.56 | 1.34 | 1.26 | 1.14 | 1.14 | 1.14 | 0.42 m |
| | G, 14° | 1.61 | 1.61 | 1.61 | 1.61 | 1.61 | 1.61 | 0 |

At its start (3°) camera G holds still for any aim at or above level and rises 5 to 7 cm for each degree the aim goes
below it: as much movement as the game's camera A has, above the head instead of toward the ground. At 14° it is as
steady as B, with the lens 40 % higher and 18 to 33 points more of the sprite off the bottom. This is for the owner's hand: `;` and
`'` move between them in play.

### Turn, jump, dash and aim beside a wall, and the lock

`npx tsx scripts/camlab.ts` (class outlines, tile physics; the 3D stack gives the same figures):

| Pokémon | Camera | Lens under the ground | Lens within its clearance (ticks) | Largest camera shift in one tick | Body dissolved (share of ticks) |
|---|---|---|---|---|---|
| Charmander | B / X / T / G | 0 | 2 / 3 / 3 / 3 | 0.37 / 0.31 / 0.36 / 0.99 m | 6.4 / 7.7 / 7.1 / 26.3 % |
| Tynamo | B / X / T / G | 0 | 0 | 0.17 / 0.24 / 0.24 / 0.42 m | 28.9 / 35.6 / 33.0 / 32.2 % |
| Diglett | B / X / T / G | 0 | 0 | 0.20 / 0.26 / 0.21 / 0.47 m | 28.3 / 33.7 / 31.7 / 31.5 % |
| Azurill | B / X / T / G | 0 | 0 / 1 / 0 / 0 | 0.23 / 0.26 / 0.22 / 0.54 m | 28.2 / 33.8 / 31.7 / 31.5 % |
| Hariyama | B / X / T / G | 0 | 0 | 7.18 / 3.08 / 3.87 / 0.08 m | 4.0 / 3.8 / 3.7 / 0 % |
| Wailord | B / X / T / G | 0 | 0 | 6.65 / 3.12 / 3.70 / 0.30 m | 4.4 / 4.8 / 4.7 / 0 % |

- Camera T behaves as old B closest does. Camera G moves a small body's lens further in one tick when a wall cuts its
  arm (the arm comes down from over the head), and dissolves Charmander four times as often with its back to the wall.
  A big body's lens in G is above the 2 m wall and is not cut at all.
- Locked: for every camera and the four named sprites, over a scripted 1.8 m jump, its landing and a 0.5 m shove in
  one frame, the lens keeps its place against the feet on every frame, and the view stays the player's
  (`tests/riglab.test.ts`).
- A change of camera in place eases over the rig's settle time: from `X` to `G` and back the lens moves at most 6 cm
  in a frame and returns to where it was.

### Aim

`tests/riglab-aim.test.ts` now runs all six cameras: four bodies, both launch modes, five distances, two sides, 480
shots with the crosshair on a small target; every one lands. T and G put their first hit no farther out than B does:
their side offsets are smaller (Charmander 0.87 m and 0.56 m against 1.27 m), so F132's blind band is narrower.

### The reference, measured

The video played in the capture browser; six stills between 3:19 and 3:49 (not kept in the repo). Chomper standing
and walking, the camera looking a little down: its centre 38 to 39 % across, its top 6 to 7 % of the frame's height
(about 4°) under the crosshair, its right edge 2.5 % of the width (about 3°) left of it, its feet off the bottom. The
Marvel Rivals screenshot: the centre about 15 % of the width left of the reticle, the top 18 % of the height under it,
the lower body off the bottom.

Both are camera G's arrangement: a lens over the head, the character down and to the left of the crosshair, its
bottom cropped. Two things differ here. Those characters are narrow for their distance (Chomper's head is 18 % of the
frame's width; Charmander's walk frames at 60 % are 34 %), and they come within 3° of the crosshair where this game
keeps 7°. And they are 3D models: nothing is stretched when the lens is above them (F134).

### What this leaves for the owner

1. **T or G**, by hand, on the four named Pokémon and the ladder.
2. If G's look is the one wanted: the stretch (F134) is what makes it crop three times what the references do. Trying
   G without it is a change to how sprites are drawn from above; it needs the owner's word.
3. If T's look is the one wanted but further in: the remaining room is the 7° the Pokémon keeps from the crosshair.
   At 3° (the references' gap) Charmander would stand 34 % across. The 7° is a recorded camera number; trying 3° also
   moves the game's own dissolve rule, so it needs the owner's word too.

Not decided here: the terrain-peeking cost of a lens over the head (it sees over cover the eye cannot; step 6), and
the generator's ceiling rule, which a lens over the head outgrows (today the tallest eye + 0.45 m; G's lens is 1.7 to
2.7 body heights up; step 8).

## The owner's choice of T, and the follow-through (2026-11-28)

The owner chose camera T: "Keep T. Whole Pokémon, clear reticle, steady camera, about 30 % across for narrow Pokémon."
It is the lab's pick for the closer framing, not yet a camera rule: permanent rules are approved separately (step 9).
The owner's next step, named earlier: "a follow-through toggle that starts off. I want to compare a subtle camera
catch-up on big jumps, hard landings, and strong shoves, with a quick settle and responsive aim."

### What was built

Key `U` turns the follow-through on and off, with any camera; it starts off. Off, the camera is locked to the Pokémon,
as the game's is. On:

- **What starts a catch-up:** a sudden change of the Pokémon's speed that is not its own walking. A take-off or a
  landing (its vertical speed steps by more than 6 m/s: a full jump is 10.5, a landing from 0.6 m is 6), or a shove (its
  knockback steps by more than 4 m/s: a hit's is 9, and 7.9 by the time it is drawn). The figures come from the sim
  (`Player.vy`, `Player.kx`, `Player.kz`), so a strafe, a stop or a dash never starts one.
- **What it does:** for that instant the lens keeps 90 % of the speed the Pokémon had beyond the threshold, so it
  trails; then it closes on its place as a critically damped spring with a 0.15 s time constant. It does not
  overshoot. While the Pokémon moves steadily there is no lag at all.
- **What it never does:** change where the player looks, the distance or the side offset. The trail is added to the
  camera's arm, so the rig's own sweep keeps the trailing lens out of the ground and the walls, and the point the rig
  stands on stays the Pokémon's eye.
- **Its limits:** the lens trails at most 0.3 of the eye's height up or down (Tynamo: 0.10 m) and 0.12 of the follow
  distance sideways.

`LabRig.follow` (`src/render/lab/rig.ts LabFollow`), values in `src/ui/camlab.ts LAB_FOLLOW`.

### Measured

| Event (Charmander, camera T) | The lens trails by, at most | Deepest after | Within 1 cm again after |
|---|---|---|---|
| Take-off of a full jump (10.5 m/s) | 0.11 m, under its place | 0.08 s | 0.4 s |
| Its landing | 0.11 m, a dip | 0.08 s | 0.4 s |
| A hit's shove (9 m/s) | 0.10 m, behind the Pokémon | 0.08 s | 0.4 s |
| A drop of 0.4 m, a push of 3.5 m/s, walking, strafing, stopping | 0 | | |

- In the running game (capture, Charmander, camera T): a jump of 1.75 m with `U` off leaves the lens exactly locked;
  with it on the lens is at most 0.099 m under its place, never above it, the view does not move, and it ends within
  1 mm.
- The wall exercise with the follow-through on (`npx tsx scripts/camlab.ts --follow`; cameras B and T; Charmander,
  Tynamo, Diglett, Azurill, Hariyama; both physics settings): the lens is under the ground on no tick, and the ticks
  within the clearance, the largest shifts and the hops are the locked camera's. The largest trail is 0.10 to 0.16 m
  (0.16 where two events overlap).
- `tests/riglab.test.ts`: off, every path leaves the rig locked; on, walking, a small drop and a light push do
  nothing; the jump and the shove trail and return as in the table; the view, the distance and the side offset are
  the locked rig's on every frame; the rig stands on the body throughout; switching it off lets a catch-up finish.

A first version moved the point the rig stands on, not the lens. On a landing that put the point under the ground for
28 ticks of the wall exercise (the rig's overhang probe started inside the floor). The exercise caught it; the trail
now rides on the arm, which the rig already sweeps.

### Shooting a close target near cover during the catch-up (owner, 2026-11-28)

The owner keeps the follow-through off by default, on key `U`, and will compare it on camera T with a tiny Pokémon and
a large one, "including shooting a close target near cover during the catch-up".

- **A start point for it.** `H` now steps through three: the field, the terrace edge, and **Rock cover**: the Pokémon
  looks north with a rock 3.5 m ahead and 2.2 m to the right, so the rock is at or right of the crosshair's line for
  every body and never behind the sprite. The patrolling Rattata walks north past that rock; the strafing Gastly is
  behind to the left, and its hits are the shoves. Keys `1` and `3` are Tynamo and Hariyama.
- **Is the reticle still true during a catch-up?** `tests/riglab-aim.test.ts`, camera T, Tynamo and Hariyama, both
  launch modes: the crosshair is put on a Rattata 2 m past the nearest reachable distance; then a shove to either side,
  a take-off or a landing happens and the view is not corrected; the shot is fired 1, 3, 5, 8, 12 or 20 frames into
  the catch-up; in the open, and with a wall tile straight ahead of the body. 192 shots:

| What the reticle showed | Shots | What happened |
|---|---|---|
| On the target, clear | 96 | all 96 landed |
| On the target, blocked by the cover (Hariyama: the lens sees past the wall, the muzzle cannot) | 48 | none landed: the shot stopped on the wall |
| On the wall itself (Tynamo: the wall is in the crosshair's own way) | 48 | not a claim about the target |

  The lens trailed by at most 0.111 m in the sample. In the open the reticle stayed on the Rattata in every one of
  the 96: at this distance the trail is smaller than the target.
- **What only play can say:** whether the trail disturbs tracking a target that moves, and whether it feels different
  on a tiny body (its trail is capped at 0.10 m, a fifth of its height) than on a large one (0.11 m, a twentieth).

### The owner's verdict on the follow-through (2026-11-28)

The owner played it on camera T with a tiny and a large Pokémon: "I didn't really feel difference." It stays as it
is: off by default, on key `U`, in the lab only. No more work goes into it unless the owner asks. It is not a
candidate for the game's camera.

### For the owner's hand

Whether it is wanted at all, and its size: both are feel. One key flips it in the same fight. Its two numbers (how
much the lens keeps, how fast it closes) are in `LAB_FOLLOW`.

## Camera T is the 3D game's camera (owner, 2026-11-28)

*(Superseded the same day by "The owner's decision" below: T is no longer a switch on the lab's rig, it is the rig's
law, and `?cam3=law` is gone.)*

"I want camera T." So the 3D game now starts in camera T, with or without the lab.

| Address | Camera |
|---|---|
| `?render=three` | T (`src/ui/camlab.ts GAME_CAMERA`): no lab keys, no readout |
| `?render=three&camlab` | T, with the lab's keys and readout; `&camlab=a` (or `b`, `c`, `x`, `g`) starts in another |
| `?render=three&cam3=law` | the recorded law (CL; the lab's camera A) on the plain rig |
| no `render=three` (the tile game) | unchanged |

**What this is, and what it is not.** It is which camera the game puts on its rig at the start: one switch in
`src/main.ts`, undone by one line. It is **not** the amendment of the recorded camera rules. CL-Q4, CL-Q5 and CL-Q8,
`tests/rig3d.test.ts`, the framing source (`src/rules/framing.ts`), the generator's clearances and the replays are as
they were; `Rig3D` is untouched and camera T is still the lab's rig with T's switches on. Writing T into the rules is
the review's step 9 and needs its own approval, with the doorway, corridor and low-room test (step 8) before it.

**Is it safe for the maps meanwhile?** `tests/riglab.test.ts`: for all seventeen ladder bodies (class outlines) and
the four sprites measured in the browser, at eleven view pitches from 60° up to 85° down, camera T's distance, its
side offset and its lens's reach from the body are never more than the recorded law's, and its lens is never higher
than the law's family puts it (the higher of camera A and camera B). So rooms sized for the law hold T. This is the
rig's arithmetic, not yet a body walked through a built doorway.

**What follows it by default.** Captures and tools that open the 3D game without `cam3=law` now frame with T
(`tools/three-actors.mjs`, `tools/looksheet.ts`, `tools/three-signal.mjs`; the signal check passes).
`scripts/rigstats.ts` and the replay scenarios drive `Rig3D` themselves and still measure the recorded law.

## The owner's decision: camera T is the game's camera, permanently (2026-11-28)

"I don't want follow-through actually, and this camera system, as long as it is adaptive, universal, capable of being
data driven, I want this to be our game's camera system permanently." The owner also asked for the clean-up that
follows from it. This is the approval the review's step 9 waited for; the record below is what was done with it.

### What changed

| Thing | Before | Now |
|---|---|---|
| The game's 3D rig (`src/render/rig3d.ts`) | the first law; camera T was the lab's rig with switches on | camera T is the rig's own law (`rigLaw`, `armFor`) |
| The rule's numbers | in the lab (`src/ui/camlab.ts`) | `FRAMING.law` in `src/rules/framing.ts`: `share` 0.6, `wide` 0.9, `shoulderMax` 0.75, beside the far bound's `k`, `min`, `max` |
| One Pokémon's own numbers | not possible | a row of `FRAMING.lawOf` (species id → `share`, `wide`, `shoulderMax`); empty today; the renderer passes it to the rig (`lawFor`) |
| Follow-through | a lab toggle, off | deleted |
| The lab's other cameras (A, B, B close, B closest, G), their tuning keys, `?cam3=law`, `?camlab=<id>` | selectable | deleted (`src/render/lab/rig.ts` is gone) |
| The camera lab (`?camlab`) | cameras, tuning, follow-through, restart keys, readout | restart keys, the Pokémon keys, the size ladder and a readout of the game's camera |
| The recorded rules | CL-Q4, CL-Q8 as first answered | amended, dated, in docs/WORLDGEN3D.md and docs/CAMERA.md ("The game's camera") |

**The condition, and how it is met.**

- *Adaptive:* the rule reads each Pokémon's own height and eye (the anatomy table) and its sprite's outline as drawn.
  A wide sprite is held farther back by the rule itself.
- *Universal:* one rule, no per-Pokémon code. A test frames every species in the game (244) and the four sprites
  measured in the browser at eleven view pitches: finite, inside its bounds, the lens at the eye when aiming level.
- *Driven by data:* every number is in `FRAMING.law`. Other numbers give another camera (a test changes them and reads
  the camera move). One Pokémon can be given its own numbers by one row of data, and no row can ask for more room than
  the maps have.

**The rewritten rig is the camera the owner played.** Before the lab's rig was deleted, the new `Rig3D` and the lab's
rig with camera T's switches were run side by side: every species and the four measured sprites at eleven pitches, in
the open and against a wall; a 600-frame walk with turns, a jump, a step, a wall and two changes of body; and the wall
exercise for all seventeen ladder bodies on both stacks. Identical on all 35,636 frames (every figure of the rig's
state compared exactly).
After that run the distance rule moved into `src/rules/`, where the determinism rule asks for the project's own cosine
and sine; that changes one term of a wide body's distance in the sixteenth digit (under a millionth of a millimetre).

### Specification tests amended by this decision

The owner's approval changes the rule these state, so they were edited to state the new rule. Nothing else in them
moved.

| Test | What it stated | What it states now |
|---|---|---|
| `tests/rig3d.test.ts` "CL-Q4, CL-Q8: at the neutral pitch the lens is at the eye's height, D = 3.5 × height back along the arm" | D = 3.5 × height | D = 60 % of 3.5 × height (title and one figure) |
| `tests/rig3d.test.ts` "CL-Q4: looking down orbits the lens up by D × (sin e − sin e0), 40° at the cap" | the same, with D = 3.5 × height | the same, with D = 60 % of it (one figure) |
| `tests/rig3d.test.ts` "pull-in eases back out only after RIG3D.hold s of room, over about RIG3D.out s" | it returns to 3.5 × height | it returns to 60 % of it (one figure) |
| `tests/camlaw.test.ts` "CL-Q8: the 3D distance D = 3.5 × the anatomy table's height inside 1.8–9.0 m…" | `FRAMING.law` is exactly `{ k, min, max }` | `k`, `min`, `max` are 3.5, 1.8, 9.0 (the law has three more fields); titled "the far bound" |

Added to `tests/rig3d.test.ts` (the amended rule, from the lab's tests of camera T): aiming level does not lower the
lens; the distance is 60 % of the far bound, more for a wide sprite, never past it; attack frames are not reserved; the
ordinary outline is outside the keep-out for the four measured sprites; the lens is locked through a jump, a hard
landing and a shove; every species is framed and none asks for more room than the first law; the camera is its data.
`tests/rig3d-aim.test.ts` (from `tests/riglab-aim.test.ts`): with the crosshair on a small target the shot lands, near
and far, from the muzzle and from the eye, for four body sizes. `tests/camlab.test.ts`: the ladder and the lab's keys.
Deleted with the lab: `tests/riglab.test.ts`, `tests/riglab-aim.test.ts` (the tests of cameras A, B, C, X and G, of
the tuning keys and of the follow-through).

### F130, found again and fixed

I2b's own test "a composed lens keeps its clearance" (unedited) failed under the new distance: 1 of 200 samples, on both
stacks. It was not the distance. It was F130: after a pull-in the arm eases back out, and the point it had eased to was
never tested against the world, so the lens could rest beside a rock's corner with the corner inside its near plane.
The first law met such a spot on other samples (the range's grid, and the tracks below). Fixed in the rig
(`Share.set`): held in or on its way out, a lens whose point is within the clearance goes on out to the first clear
point.

| Check | Before the fix | After |
|---|---|---|
| I2b's test (meadow, 200 samples) | 1 within the clearance (new distance) | 0 |
| The range and the meadow, nine bodies, four pitches, both stacks (34,560 samples) | 1 to 3 per body on the meadow | 0 |
| The wall exercise, seventeen bodies | 6 ticks (tiles), 8 (3D stack) | 0; shifts and hops unchanged |
| The sixteen replay tracks (57,616 ticks) | the first law: 2 on each River Gorge and Cinder Crater track, 35 on Shoal Grotto | 0 |

Two tests hold it: a corner beside the arm that the lens must pass over, and the range and meadow grids on both stacks.

### What the change costs, measured

`npx tsx scripts/rigstats.ts` on the 3D stack's tracks (in brackets: the first law):

| Track | Body | Dissolved while moving | Pulled in |
|---|---|---|---|
| The range | Charmander | 1.2 % (0.0) | 14.9 % (19.0) |
| The range | Tynamo | 2.6 % (2.2) | 4.8 % (7.7) |
| The range | Hariyama | 3.2 % (4.0) | 17.4 % (18.0) |
| River Gorge Hold | Tauros | 5.1 % (3.8) | 93.3 % (97.3) |
| River Gorge Hold | Tynamo | 63.5 % (56.8) | 97.1 % (96.7) |
| River Gorge Hold | Hariyama | 0.0 % (0.0) | 9.3 % (10.1) |

A closer camera is cut by walls less often and dissolves a small Pokémon a little more often in a tight place (F121).

### The final check on the map kept unseen

Spear Sanctuary, seed 4, was not opened, captured or measured before this point. The criteria were fixed first.

- **Gate:** on the walk from the spawn to the Hold's point, by the direct and the flanking route, the lens never rests
  within its clearance of a solid.
- **Diagnostics, no pass mark:** pull-in, dissolving, hops, beside the first law on the same walks and beside a map
  seen before.
- **Frames:** looked at, for the Pokémon whole and left of the crosshair in the open, and for geometry cut open by the
  lens in a tight place.

`npx tsx scripts/rigstats.ts --approach spear-sanctuary:4 --species tynamo,charmander,tauros,hariyama,wailord --gate`:
**PASS**, 0 of 11,685 ticks, five bodies, both routes.

| Map (four bodies, both routes) | | Lens within its clearance | Dissolved | Pulled in |
|---|---|---|---|---|
| Spear Sanctuary seed 4 (unseen), 9,282 ticks | the first law | 34 ticks | 27.5 % | 65.1 % |
| | the game's camera | 0 | 29.6 % | 55.9 % |
| River Gorge seed 1 (seen), 7,410 ticks | the first law | 13 ticks | 11.2 % | 42.6 % |
| | the game's camera | 0 | 11.5 % | 35.7 % |

The unseen map behaves as the seen one does: no fault that tuning on the seen maps had hidden. It dissolves the
Pokémon more than River Gorge under either camera (it is a tight map; both are tile maps that were not sized for this
camera, F100). Frames (1280 × 720, level aim unless named; `docs/tasks/camera-review/`): `holdout-charmander-open.jpg`
(whole, left of the crosshair, nothing in the middle), `holdout-charmander-wall.jpg` (a wall on the lens's side: the
side offset comes in and Charmander dissolves; the wall is not cut open), `holdout-tynamo-wall.jpg` (the same spot for
Tynamo: the lens comes in to its eye and it is all but gone, F121), `holdout-hariyama-down.jpg` (looking 34° down: the
sprite leans, F134).

### Not done, and why

- **The doorway, corridor and low-room test (step 8).** No generator dimension is recommended or changed here: the
  clearances stay sized for the far bound, and a test holds that the camera never asks for more. Whether rooms may be
  smaller for this camera is a map rule, approved separately, and the test belongs with it (ROADMAP F138).
- **The aim bot's lens** (`scripts/lib/aimbot.ts`, the replay tracks' stand-in for a player's camera) still stands at
  the far bound. Moving it would move the `-viewsight` and `-3d` replay hashes, a named re-record (F137). All sixteen
  hashes are as recorded.
- **Step 6's open checks** (fainting bodies and the gate; the aim marker on a gated enemy) and the airborne preview
  were not taken up. They do not depend on which camera was chosen.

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
  Update, 2026-11-28: stills taken from the owner's reference video are measured in "The reference, measured".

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
- Camera keys Z, B, C, X: one each, none a default binding. B no longer toggles; it selects camera B.
- `rise` 0 for the closer cameras: the owner asked to carry over B's camera height, and the head shows higher on
  screen from the distance alone (3 to 9 % of the frame's height). The control stays for a later nudge.
- `side` 9° (B: 7°), `shoulderMax` 0.75, `wide` 0.9, chosen on the ladder's frames so that no frame of the fifteen
  bodies comes within 9° of the crosshair and none dissolves. Alternatives measured: `shoulderMax` 0.9 with no `wide`
  (Dugtrio half off the frame at closest); the game's rule for attack frames (Charmander dissolves 66 to 75 %).
- A wide body is given room by distance, not by a larger side offset: at 50 % a 3.3 m wide sprite cannot be both clear
  of the centre and on screen.
- The aim test places targets only where a crosshair can reach them, and holds the closer cameras to B's first hit
  distance, not to a fixed one (F132).
- Camera G's start is the owner's 60 % and 37.5 %, with the sprite's top 3° under the crosshair: the least lowering
  that clears it. Alternatives measured on the four named sprites: 6° (steady through level from 3° down upward; 5 to
  9 points more of the sprite off the bottom) and 14° (as steady as B; the lens 40 % higher, 18 to 33 points more off
  the bottom). Both are a few key presses away.
- The crop guide is reported and flagged, not enforced: enforcing it puts camera G at 71 to 100 % of B's distance
  (Diglett, Azurill, Dugtrio, Eternatus at B's own), against the owner's "start at 60 %" said three times. The
  enforcing rule is on a key, off to start. The plan the owner approved had it on; the sprites' real heights (the
  estimate before building was 5 % off-screen for Charmander, the measurement 35 %) are why it changed.
- Camera T was not asked for. It is the answer to "try the inward shift first": how far in a whole sprite can stand
  with the crosshair clear. It reuses the closer cameras' rule with one switch (attack frames not reserved).
- "Lower only if it crowds" is the rule's own test per sprite (its widest frame, attack frames included, against the
  game's keep-out), not a per-Pokémon list. At 37.5 % it lowers all seventeen.
- A lowered sprite's pivot is on the game's own corner (the ordinary outline's top; taller attack frames are not
  reserved, the game's `rise: 0`). Reserving them was measured: Charmander's lens 0.3 m higher and about ten points
  more off the bottom.
- "Across the screen" uses the window's real shape and field of view. "The largest" for the 15 % guide is the Extra
  Large size class.
- Keys T and G for the cameras; `,` `.` `;` `'` `-` `=` `\` `/` for G's tuning; 4 and 5 for Diglett and Azurill. None
  is a default binding (V is the game's descend key).
- The lab's camera-list test and its closer-camera loops were edited for the two new cameras (they are lab tests of
  the lab's own list, not specification tests).
- The follow-through reads the sim's own figures for a jump and a shove, not the body's movement on screen: read from
  movement, every strafe reversal and stop would start a catch-up, and the owner asked for it on big jumps, hard
  landings and strong shoves only. A dash is the player's own movement and starts none.
- Its start values (90 % kept, 0.15 s, thresholds 6 and 4 m/s) give a trail of about a tenth of a metre that is gone
  in 0.4 s. Alternative tried: 65 % and 0.2 s, the same size of trail but 2 cm still left after 0.4 s.
- Key U for it: not a default binding.
- With the owner's decision (2026-11-28): the far bound keeps the names `FRAMING.law.k`, `min`, `max` and
  `cameraDistance`, and the camera's distance is a `share` of it. Alternative: rewrite `k` to 2.1; refused, since the
  generator's clearances and the aim bot read the far bound and would have moved (map numbers, replay hashes).
- The "hold the lens" and "attack frames are not reserved" parts of camera T are the rule itself, not switches: an
  accepted rule keeps no off path.
- A per-Pokémon row (`FRAMING.lawOf`) may change `share`, `wide` and `shoulderMax` only, and the rule stops at the far
  bound whatever a row says. Alternative: no per-Pokémon data until one is needed; refused, since "capable of being
  data driven" was the owner's condition and F136 already names two candidates.
- The lab's other cameras, their keys and the follow-through were deleted, not kept behind a parameter. The lab keeps
  the restart keys, the Pokémon keys, the size ladder and a readout.
- F130's fix moves a resting lens outward to the first clear point, never inward. Alternative: hold the lens where it
  was; refused, since a lens held short of a corner it cannot ease past would stay pulled in until the Pokémon moved.
- The wall exercise and the track measurement gained `--gate` (a lens within its clearance: exit 1), and the track
  measurement an `--approach habitat:seed` option, used for the final check.

## Found, not fixed

- F130: the game's rig ends within its lens clearance on one grid sample beside a range rock (ROADMAP). **Fixed
  2026-11-28** ("The owner's decision").
- F125 shows on the terrace start for Charmander (the x-ray's stipple over the body); I2c's.
- F131: the game's camera and camera B dissolve a Pokémon while it attacks (five of the fifteen ladder bodies).
- F132: nothing nearer than the side offset can be under the reticle (0.7 to 4.6 m by body).
- F133: beside a wall a big body's camera jumps by metres in one tick (up to 7.2 m).
- F131, again: a hurt frame dissolves five of the seventeen where the ordinary outline is 7° from the crosshair.
- F134: a sprite is drawn too tall under a raised lens that aims level (Charmander 1.27 × in camera G).
- F135: the move buttons cover 0 to 23 % of the player's own Pokémon in the closer cameras (the table above).
- Camera T leaves Eternatus 0.5° from the frame's left edge and Diglett 2.5° (the `wide` room rule was tuned at 50 %):
  F136.
- F137: the aim bot's lens still stands at the far bound. F138: whether rooms may be smaller for this camera.
- On Spear Sanctuary seed 4 the replay tracks' straight-line Hold walker stops against the scenery 58 m from the
  point (10 m walked in 60 s); the final check used the routed walk instead (`--approach`).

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
