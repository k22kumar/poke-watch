# Camera comparison

## The game's camera (owner, 2026-11-28)

The camera of the 3D game. The owner chose it by play in the camera review (docs/tasks/camera-review.md, where it is
"camera T") and made it permanent on 2026-11-28: "I want this to be our game's camera system permanently", as long as
it is adaptive, universal and able to be driven by data. It is CL's law (the next section) with CL-Q4 and CL-Q8
amended. The code is `src/render/rig3d.ts`; the tests are `tests/rig3d.test.ts` and `tests/rig3d-aim.test.ts`.

**One rule frames every Pokémon, from data.** No Pokémon is tuned in code.

| What the rule reads | Where it comes from |
|---|---|
| The body's height and the height of its eye | the anatomy table (`src/rules/anatomy.ts`) |
| The sprite's outline as drawn (its idle and walk frames) | measured from its art when it loads; an outline by size class while there is none |
| The rule's numbers | `FRAMING.law` in `src/rules/framing.ts` |
| One Pokémon's own numbers, where the rule frames it badly | a row of `FRAMING.lawOf` (species id → `share`, `wide`, `shoulderMax`). No row today |

**The rule.**

- **Lens height.** At the height of the Pokémon's eye for every view at or above the no-input pitch (11° down).
  Aiming level or up does not lower the lens (this amends CL-Q4). Looking further down, the lens rises as before. No
  cap, and never above the eye there.
- **Distance.** 60 % (`share`) of the far bound. The far bound is 3.5 × the body's height inside 1.8–9.0 m (CL-Q8 as
  first recorded). A wide sprite is held farther back: no closer than 0.9 × (`wide`) its full drawn width, and no
  closer than lets its right edge clear the crosshair. Never past the far bound.
- **Side offset.** The ordinary outline's right edge stands 7° left of the crosshair. The offset is at most 0.75 ×
  (`shoulderMax`) the distance. Attack, shoot and hurt frames are not reserved: one that reaches into the 7° dissolves
  while it lasts (ROADMAP F131).
- **Lock.** The lens is locked to the Pokémon. No lag and no follow-through (owner, 2026-11-28: "I don't want
  follow-through").
- **As CL set it:** the field of view, the no-input pitch, the orbit when looking down, the pull-in around walls, the
  fade, the stair smoothing, the information gate, the sight origin.

**Maps.** The generator's clearances did not move. They are sized for the far bound, and this camera never asks for
more: its distance, side offset, reach and lens height are inside the first law's for every species at eleven view
pitches (`tests/rig3d.test.ts`), and a row of `FRAMING.lawOf` cannot pass the far bound either. Whether rooms may now
be smaller is a map rule for G1a, approved separately (ROADMAP F138).

**Known costs** (measured; docs/tasks/camera-review.md): a Tiny Pokémon dissolves a little more often in tight places
(F121); a very wide sprite stands close to the frame's left edge (F136); nothing nearer than the side offset can be
under the crosshair (F132).

## The experiment camera (TW3)

A plain-language guide to every setting, for tuning by hand: docs/CAMERA_GUIDE.md.

An experiment behind one flag, off by default (task TW3; D53 item 4, D57 items 2 and 3, D61; brief docs/tasks/TW3.md).
With the flag off the game draws "The game's camera" above exactly. Turn it on with `?camx=1` or open the tuning
panel with backquote and pick a preset in **Camera**. The switch beside the name returns to the normal game camera.
The rows are defined in `src/rules/camx.ts` (`CAMX`). Edits apply immediately. The address bar holds the preset in
use and its changed values (`?cam=<path>:<value>,…`), so a reload keeps them and the address opens the same camera;
**Share** copies a tester's report with that link and loads one (docs/CAMERA_GUIDE.md "Send your camera, or load a
friend's"). The
verdict on it decides whether the 2026-11-28 "no follow-through" and lock, and the 2026-11-18 "props never stop the
lens", are superseded (D61).

**The six dials** (the owner's names, D53 item 4). Each has an on/off row and a strength row. Off is today's behaviour for
that dial.

| Dial | What it does | Off (today) | Starting value |
|---|---|---|---|
| Horizontal movement smoothing | the lens's anchor follows the feet across the ground through a critically damped spring | 1:1 | 0.06 s |
| Vertical movement smoothing | the anchor follows the feet up and down on the ground | today's step smoothing (`CHASE_CONFIG.step`) | 0.10 s |
| Smoothing during jumps, falls and landings | the anchor's height in the air, and the catch after landing (for up to 4 × its time) | 1:1 in the air | air 0.08 s, landing 0.15 s |
| Camera displacement and recovery near obstacles | how fast the lens comes in, how long it holds once there is room, how long it takes to go back out | `RIG3D.in`, `hold`, `out` | 15 m/s, 0.25 s, 0.45 s (today's) |
| Positional follow-through during normal movement | a slower spring the lens trails behind the body by, held within its most | none | at most 0.25 m, settling over 0.3 s |
| Camera rotation and aiming responsiveness | the view's turn follows the mouse or stick through a spring | instant | 0 s (instant) |

**The other rows.**

- **Distance:** the follow distance as a share of the far bound (today 0.6). Starting value 0.8: Pichu about 1.4 m,
  Charmander about 2.7 m. `followDistance` never goes past the far bound, so no map changes.
- **Height:** the lens's offset from the eye, from half the eye's height down to 0.3 m up. Starting value 0.
- **Near a wall on the right** (D57 item 3, "Try both live"): "move in" (0, the starting value) brings the right shoulder
  in smoothly at the obstacle dial's speed, as today; "swap" (1) crosses to the left shoulder (its outline mirrored, so
  the Pokémon stands right of the crosshair) when the right shoulder has less than `swapRoom` (0.4) of its room and the
  left more, and back once the right has `backRoom` (0.8); each swap waits for the room to hold `hold` (0.3 s) and
  crosses over `transition` (0.35 s).
- **Keep your Pokémon in view** (D57 item 2): the share of the body's nine sample points (`CAMX.samples`, on its front
  toward the lens) that a solid hides from the wanted lens. Over `threshold` (0.35) for `hold` (0.1 s), the lens goes to
  the nearest point that sees the body: in along the arm (never nearer the body than where it starts to fade), then up
  (at most `up`, 1.2 m), then toward the middle. It moves at the obstacle dial's speed and never turns the view. It comes
  back once no more than `threshold − release` (0.2) is hidden for `hold`.
- **Leaves and grass fade (1) / never (0):** concealment (geometry that stops sight but not shots) fades as today (1,
  the starting value) or never (0, and the silhouette shows the own Pokémon).
- **Silhouette:** it shows once more than `threshold` (0.05) of the body's sample points stay hidden after the camera has
  moved, goes once no more than `threshold − release` (0.01) is, and fades in and out at `speed` (6 a second). Its colour
  and opacity are TW2's "Own silhouette" rows.

**The rigid rows** (the owner, 2026-12-21: "I want a rigid shoulder camera with a stable offset relative to the player";
docs/tasks/TW3.md "The rigid camera"):

| Row | What it does | Off or 0 (today) |
|---|---|---|
| Field of view (°, 0 = game's) | the vertical field of view; the player's Settings offset adds to it | 0: the game's 64° |
| Size exponent, Size reference (m) | the follow distance is `distance` × the far bound of a body `reference` m tall × (height / reference)^exponent, never past the body's own far bound | exponent 1: today's proportional law |
| Height grows with size | the height row is for the reference body and grows by the same law, so the camera looks down on every body at the same angle | off: the same metres over every eye |
| Height (m) | now reaches up to 2 m over the eye (`HEIGHT_MAX`; it stopped at 0.3 m) | 0 |
| Pull in at once | the lens moves in at once when something is in the way, not at "Coming in (m/s)" | off |
| Look ahead | the lens starts coming in where the view's turn or the body's move is about to cut the arm (a move by velocity) | on (today's) |
| Draw at the frame's moment | the own Pokémon and the camera drawn at the latest sim tick carried forward by its velocity, not between the last two ticks; a fall carried forward never goes under the ground | off |
| Raw mouse | the next pointer lock asks for the mouse's raw movement (no operating-system acceleration) | off |

With the vertical dial on at 0 s the Pokémon's picture rides its feet on steps too (no step smoothing of the picture).

**Presets** (the owner, 2026-12-21, from measurements of Plants vs. Zombies: Garden Warfare 2's camera; values as
given): the panel's preset buttons or `?campreset=<index>` select 0 the starting values, 1 "GW2
tight", 2 "GW2 soft", 3 "GW2 tight + swap", 4 "Sticky at eye height", 5 "Balanced at eye height", 6
"Balanced centred", 7 "Fit every Pokémon", 8 "Fit, smooth falls" and 9 "Fit, low and clear" (`CAMX_PRESETS`).
"GW2 tight" is the rigid camera the owner decided after
the measurements (2026-12-21): no smoothing on any axis, no follow-through, no turn smoothing, no look ahead, pulled in at
once, 70°, the size exponent 0.7 with the height growing by it, distance 0.57 and height 1.2 m (the calibration in
docs/tasks/TW3.md "The rigid camera"), drawn at the frame's moment, raw mouse. "GW2 soft" keeps the first "GW2 tight" as
its base; "GW2 tight + swap" follows the new one. Each applies over the starting values. The URL index alone
leaves the flag as it is. A click in the panel enables the experiment. During play, 0–9 select and C swaps the
last two presets. The panel restores edits for each preset without rebuilding the controls.
What they give at our lens and framing law:
docs/tasks/TW3.md "Presets and the GW2 measurements" (`npx tsx scripts/camxframing.ts static|scenes`).

Presets 4 and 5 keep the lens at the Pokémon's eye at the starting angle and at level aim. Preset 5 uses a
proportional distance and allows more room for wide sprites. It starts 3° down and allows a glide when retracting
near cover. See [the tuning guide](CAMERA_GUIDE.md#try-preset-5) and [the comparison across sizes](tasks/TW3.md#balanced-at-eye-height).

Preset 6 keeps preset 5's response and field of view. With **Centre behind Pokémon** on, the shoulder is zero
unless **Side offset when centred** is set, and the gap is measured below the crosshair. The camera looks over the
top of the idle/walk outline (of the standing pose with **Line up the standing pose** on), accounting for the
sprite's vertical stretch. Distance must accommodate both the width and the full drawn height (scaled by the size
exponent), subject to the far limit. Height adds a trim to the automatic lift. The collision probe still starts at the anatomical
eye. See [how to compare the two](CAMERA_GUIDE.md#compare-presets-5-and-6) and [the measurements](tasks/TW3.md#balanced-centred).

Preset 7 turns on **Fit every Pokémon** (`frame.fit`): every length comes from the body as seen from behind
(`render/framing.ts` `SeenBody`). The rule and its measurements: docs/tasks/TW3.md "The camera that fits every Pokémon".

Preset 8 is preset 7 with **Smooth falls and landings** (`CAMX.fall`): over an edge neither the picture nor the lens goes
up, the lens slows before a landing instead of stopping dead, and a ledge or wall behind the body pushes the lens in along
a curve while it stays over the head. At rest and on level ground the two presets are the same. The rules, what they were
chosen over and the measurements (`npx tsx scripts/camfall.ts`): docs/tasks/TW3.md "Edges, falls and landings".

Preset 9 is preset 8 with the lens over the typical head (`CAMX.frame.crown`, `frame.level`) instead of the highest pose, so big
bodies are seen from lower, and with a soft circle round the crosshair (`CAMX.fade.zone`) instead of a whole see-through
Pokémon: docs/tasks/TW3.md "Lower, and a soft circle".

**Vertical gap** (shoulder view only) swings the arm up about the eye at the same distance, to at most 85°. Near the
crosshair the own Pokémon goes see-through by `Rig3D.keepOut`: **See-through near the crosshair** (3°) and **Crosshair
see-through strength** (1), in both views; the limit to the side stays 7°. With the flag off it is `FRAMING.reticle`.

**What smoothing never does** (the brief's rules, each tested in `tests/camx.test.ts` and `tests/rig3d-aim.test.ts`):
the view's yaw and pitch are exactly the player's input unless the rotation dial is above 0, and nothing else turns the
view; the crosshair's ray is the drawn view (the sample's lens and direction); every offset (the springs, the
follow-through, the keep-in-view rise) is applied after the arm and cut, every frame, so the lens never comes within its
clearance of a solid nor stands behind one as the eye sees it; the springs act on the lens, never on the input.

**What stops the lens** (D61 item 2): the probe passes a collider by its gameplay properties alone
(`rules/camx.ts obstructionOf`; `render/rigworld.ts` `PropIndex(model, 'tactical')`): geometry that stops shots stops
the lens (walls, terrain, solid cover, logs, trunks: on the range today the cover rungs and the trunks, which today's
camera passes); concealment and geometry that stops neither are passed and fade. The fade by the same rule is in
docs/RENDER3D.md "The experiment camera's fade (TW3)".

**The aim.** The experiment's crosshair ray carries `lensPass: 0` (`src/sim/types.ts` AimRay), and the aim then passes
no prop on the lens's side (`src/sim/aim.ts` `lensSideSolid`): its lens passes no solid a shot meets, so the crosshair
rests on what the frame draws. This keeps the aim's coupling to the camera's lens rule (D61's "Coupling found"); TW4
removes it with D51's launch.

**Measuring** (diagnostics, never gates): `npx tsx scripts/rigstats.ts --camx`, `npx tsx scripts/camtight.ts --enclosed
--camx [--camx-set wall.swap=1]`, `npx tsx scripts/camxprobe.ts f316|f318`. The numbers of the first build:
docs/tasks/TW3.md "Record".

## Direction for the 3D camera (owner, 2026-11-25)

> Amended on 2026-11-28 in two places, marked below: the lens height when aiming level (CL-Q4) and the distance
> (CL-Q8). "The game's camera" above is the rule as it stands.

Recorded in the CL grilling (task CL, "Camera law"); the full text is docs/WORLDGEN3D.md Q15c, which amends Q15b and
Q15(g). For the camera:

- The presentation camera, the gameplay sight origin and line of sight, visual concealment, physical cover, the attack
  origin and trajectory, and body and collision geometry are separate systems kept geometrically consistent.
- The 0.60–1.35 m view band is **not** a gameplay visibility constraint. Gameplay sight origins come from each
  Pokémon's anatomy, orientation and posture (a per-species measurement table, defaults by size class, overridable).
  Larger Pokémon may naturally see over what blocks smaller ones.
- The camera may keep presentation rules (a height band among them), but it must give no information advantage:
  it must not show enemies through or over obstacles that conceal them from the gameplay sight origin. Camera peek
  is to be prevented.
- The band and the 1.45 m cover rung are provisional values, under review.

What CL settled (2026-11-25; answers CL-Q2 to CL-Q13 and their measurements are in docs/WORLDGEN3D.md, under Q15c):

- **Sight origin.** Every body has an anatomical eye from `src/rules/anatomy.ts` (defaults by official shape, as
  fractions of the sim height; species overrides are reviewed data). The sim never reads the art. It rides the feet,
  sits ahead along the crosshair's heading (capped at the footprint radius) and is pulled back to the axis by a wall
  and down under an overhang (CL-Q3, CL-Q6).
- **Lens height.** At the neutral pitch the lens is at the eye's height, with no cap; the floor is min(0.60, eye), so
  the lens is never above the eye. The band (0.60 / 1.35 m) stays only as rules values in its clamp function's test
  (CL-Q4, CL-Q5). *Amended 2026-11-28: the lens also stays at the eye's height for every view above the neutral pitch.*
- **Distance.** D = 3.5 × the anatomy table's height inside 1.8–9.0 m, in the single framing source in `src/rules`
  (CL-Q8). *Amended 2026-11-28: this is the far bound; the camera follows at 60 % of it, more for a wide sprite.*
  Giants above 2.57 m have a far bound of 9.0 m and lean on pull-in and fade. The generator reads the same source:
  `camera-clearance` ceiling 3.66 m, short side 10.18 m, tall-dressing keep-out 9.30 m.
- **Camera peek.** *Amended by D26 (2026-12-02, task VR): the information gate below is an optional rule (`?vis=eye`);
  the default is natural hiding, where the world hides only the part of a body it covers from the lens
  (docs/VISIBILITY.md).* The shoulder offset and the orbit stay as today; an information gate draws enemy bodies and the
  signals declared "hidden by the world" only when the player's eye sees them (`eyeSees`, two thin rays, top and
  centre). Telegraphs and attacks aimed at the player, teammates and the player's own partner are never gated
  (CL-Q7). The eye is computed once per frame (`frameEye`), by the shot's own heading rule. Cost at about 500 enemies,
  a full pass: p95 0.70 ms on tiles, 1.09 ms on Rapier (`scripts/eyecost.ts`, every query counted); the proposed rate
  for I2b is in-view enemies only, staggered over 4 frames (a quarter pass p95 0.18 ms on tiles, 0.28 ms on Rapier).
- **Pull-in and fade.** I2b's. The generator leaves no room beyond the `camera-clearance` spaces and the transit rule;
  I2b reports the fade rate on G2's map (CL-Q9). *(Built by I2b, 2026-11-27: `src/render/rig3d.ts`, the game's camera
  since X1a.) The lens comes in along the arm toward the eye at most 15 m/s, hopping only where it would
  clip its near plane, and goes back out after a hold; props never stop it, they dissolve; the body fades by today's
  thresholds; an enemy the eye does not see fades out over 0.1 s (owner, D16). Numbers: docs/RENDER3D.md "The 3D rig";
  the fade-rate report on the 3D range is X1a's, F100: docs/RENDER3D.md "The 3D rig".)*
- **Shots** (`rules.aim.viewSight`, on in the shipped game since X1a, F51): spatial shots and beams launch from the eye and are checked
  by their own sweep from it to the crosshair's point; a blocked shot fires and is shown blocked (CL-Q10, CL-Q11,
  CL-Q13). *Superseded for the player's aimed attacks by D51 (owner, 2026-12-07: "if I can see the target i should be
  able to shoot from player perspective"), built by task AC (`rules.aim.crosshairLine`, on in the shipped game):
  they fly along the crosshair's line from where it passes the eye's plane, so they land where the camera sees, past a
  corner on the camera's side included. A solid the frame shows on the line before the eye's plane stops them (a prop
  the camera dissolves there does not), and so does a solid the line is inside at the eye's plane. The crosshair turns
  red only for what still stops the shot before what it rests on: another body that the shot's volume meets. They are
  drawn from the mouth, easing onto the line (docs/RENDER3D.md "The drawn shot"). The eye rule stays for the hero bots
  (CL-Q12, ROADMAP F275).*

The sections below describe the fixed views (the old renderer). They retired at the cutover (X1a, D4): Settings no longer
offers them and a saved one moves to the third-person camera. Their code, the tile chase rig and `tools/camscenes.json`
went at X1b-2 (2026-12-09); the sections are a record. X1c rewrites or removes them.

## The fixed views

These are the fixed views (Classic, Overhead, Wide), selectable in Settings → Camera until the cutover (X1a, D4). The
camera is the third-person rig: `docs/THIRD_PERSON.md`.

Three presets were compared in the same seeded scenes (`tools/camscenes.json`, captured with `tools/cap.mjs`): a stage-1 swarm at 3:50, a jump next to a tree line, the Sudowoodo fight, and a forest-edge run. All presets keep the fixed north-up yaw, 16 px per metre and integer upscaling, so pixels stay stable.

| Preset | Pitch | Internal lines (720p) | Pixel scale (720p) | Visible metres N / S / E / W | Effective N / S (minus HUD bands) | Enemies on screen (same swarm) | 1 m jump on screen | Charmander height on screen | Ground hidden behind canopies |
|---|---|---|---|---|---|---|---|---|---|
| Classic (old default) | 47° | 240 | 3× | 15.3 / 7.5 / 13 / 14 | 10.8 / **6.0** | 28 | 32 px | 51 px | 5.2 % |
| Overhead | 56° | 240 | 3× | 12.5 / 7.0 / 13 / 14.3 | 9.0 / 5.5 | 27 | 26 px | 51 px | 5.2 % |
| **Wide (new default)** | 49° | 360 | 2× | 18.8 / 13.3 / 20.3 / 21.5 | 12.5 / **11.3** | 67 | 21 px | 34 px | 5.2 % |

Hidden-ground is the share of walkable tiles in the central 64 × 64 area that sit within a tree billboard's line-of-sight shadow (depth = canopy height / sin(pitch): 3.6 m, 3.2 m, 3.5 m). At tile granularity the steeper pitch doesn't change it.

## Observations

- **Warning distance.** Classic gave only 6 m of usable view to the south once the move bar is subtracted, about 1.3 s for an enemy at 4.5 m/s. Wide, with the look-at shifted 2 m toward the camera, gives 11 m south and 12.5 m north, and about 50 % more to each side.
- **Swarms.** In the same 3:50 swarm, Wide shows the whole Ledyba/Rattata front and the path around it; Classic shows the nearest third of it.
- **Legibility.** Wide draws Pokémon at 2× instead of 3× on a 720p window (3× instead of 4× at 1080p). All 32 species remain identifiable in the swarm and boss frames, but small ones (Zubat, Ledyba) lose some detail.
- **Jumps.** Steeper pitch shrinks the on-screen height of a jump (26 px per metre against 32 px). Wide is 21 px per metre because of the smaller pixel scale; the shadow staying on the ground keeps height readable.
- **Occlusion and comfort.** Pitch made little difference to occlusion. None of the presets rotate or zoom automatically; camera shake now has a Reduced/Off setting.

Prop heights (R1b, 2026-11-17): the comparison above predates wall tops. A wall prop now blocks bodies and the player's
shots up to its measured height (docs/SIZING.md "Wall tops"). The chase lens passes every prop, which dissolves around it
(the camera's second pass, 2026-11-18: docs/THIRD_PERSON.md "Clearance").
Billboard stretch and lean at steep views are presentation only: from above a canopy is drawn taller than the height that
blocks, and collision is never enlarged to match it.

## Decision

Default to **Wide** (49°, ~330 target lines, framed 2 m south). Classic and Overhead remain selectable in Settings for players who prefer bigger sprites, and `?cam=classic|steep|wide` selects one for testing. This choice comes from the measurements and seeded frames above, not from long playtests by players. Testing on real hardware with real players is still worth doing.
