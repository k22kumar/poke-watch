# The camera

## The game's camera (owner, 2026-12-30)

The owner chose this camera by play on 2026-12-30: "this is it lets do it". The feel to keep, in the owner's words: "a
centered, immersive, near-first-person perspective that retains sufficient character visibility for movement,
platforming, and competitive combat". It was preset 9 of the camera experiment (task TW3) and became the game's camera
with task TW3-P (ROADMAP D69). The code is `src/render/rig3d.ts`, the numbers are `CAMERA` in `src/rules/camera.ts`, and
docs/CAMERA_GUIDE.md explains every number in plain language.

**One rule frames every Pokémon, from its own data.** No Pokémon has numbers of its own.

| What the rule reads | Where it comes from |
|---|---|
| The body's height and the height of its eye | the anatomy table (`src/rules/anatomy.ts`) |
| Its size, typical head and highest pose, seen from behind | measured from its idle and walk frames when its art loads (`src/assets/measure.ts`); an outline by size class until then |
| The camera's numbers | `CAMERA` in `src/rules/camera.ts` |

**The rule on open ground.**

- **Place.** The lens is directly behind the Pokémon, on its axis. There is no shoulder.
- **Size.** `S = H × (W / H / 0.925) ^ 0.25`: `H` and `W` are the medians of the drawn height and width.
- **Distance.** 3.15 × `S`. A body bigger than Charmander is seen from nearer: the distance is divided by
  (`S` / 1.038) ^ 0.32. A body is never seen from nearer than 0.9 × its drawn width, and never from farther than 9 m, the
  distance the maps are sized for (`FRAMING.farMax`).
- **Height.** The typical head stands 5° under the crosshair at the starting angle, less for a bigger body and never
  under 1.5°. The lens's height over a big head grows more slowly than the distance does.
- **View.** 63° from top to bottom. A match starts looking 4° down. The view turns up to 72° above the horizon and 73°
  below it.
- **Response.** The view is exactly the mouse or the stick. The lens is locked to the body: no lag, no follow-through.
  The own Pokémon and the camera are drawn at the frame's own moment, and the mouse is read raw.
- **See-through.** The whole Pokémon goes see-through, never a part of it: where its typical head comes within about 1.2° of
  the crosshair (1.5° less a slack of 0.3°; 40 to 60 %), and where the lens is pressed against it (up to 95 %). It eases in and out over 0.15 s. A pose never
  starts it: not a step, an attack or a flinch, so a pose can cover the crosshair for a moment (F349; the switches of "The clear
  crosshair" below change that). On open ground at the starting angle every Pokémon is solid.
- **Edges, falls and landings.** Walking off an edge lifts neither the picture nor the lens. The lens slows before a
  landing.

How each rule was found and measured: docs/tasks/TW3.md "The camera that fits every Pokémon", "Edges, falls and landings"
and "Lower, and a soft circle".

**What stops the lens** (D61 item 2). What a piece of geometry does in play decides, never its material or its name
(`obstructionOf`):

| The geometry stops | The camera |
|---|---|
| Shots: walls, terrain, solid cover, logs, trunks | The lens stops in front of it. It never fades |
| Sight and no shots: leaves, tall grass | The lens passes it. It fades near the lens and in front of the Pokémon |
| Neither: a railing, a grate, dressing | The lens passes it. It fades where it stands in the way |

The rule is the same for a thing that stands still, moves, breaks or is made by a Pokémon. The fade's drawing is in
docs/RENDER3D.md "The fade between the lens and the Pokémon".

**Tight spaces** (the owner, 2026-12-30: "When space gets tight, ease the camera in before it would jump and ease it back
out once there's room. Keep the Pokémon readable and the crosshair clear. Avoid automatic turns, aim lag, and revealing
opponents through cover").

- **Look ahead.** The rig looks 0.4 s along the body's way and the view's turn. It is in place before a wall, a corner
  or a roof would cut the arm. In the air it looks along the fall and along turns of the view only.
- **Under a roof** the lens goes down and keeps its distance. It does not come in close.
- **Out again.** The lens waits 0.25 s after there is room, then eases out over 0.45 s.
- **The view is never touched**: not its direction, not its field of view, not the aim.
- **Nothing new is shown.** The lens takes no place behind something that stops a shot, as the Pokémon's eye sees it. In the 300
  measured runs it stood behind a solid in 1 frame (18 before the tight-space rules).
- The rules in detail, what still jumps and the measurements: docs/RENDER3D.md "Tight spaces (task TW3-P)".

**Your Pokémon stays in view** (D57 item 2). The rig tests nine points on the body. When solids hide over 15 % of them for
0.1 s, the lens moves to the nearest place that sees the body: in, then up, then toward the middle. It never turns the
view. The coloured outline shows only what stays hidden after that, and its fill and dark edge fade together.

**The clear crosshair** (task CC, D78): an experiment, off until the owner has played it. Three switches in the testing panel's group "Clear
crosshair (on trial)" and in the link: `?cam=clear.on:1,clear.every:1,clear.attacks:1`. The rules are in `src/render/clearview.ts`, the numbers in
`CAMERA.clear`. No rule names a Pokémon, a move or a type.

- **The body profile.** The camera knows how a character moves by one record: for each motion (stand, move, attack, shoot, charge, hurt) and each
  of eight sides, how high the middle of the body reaches and for what share of the time. It is in metres and seconds, as seen from the follow
  camera. Whoever draws the character measures it. A sprite is measured when its art loads (`posesOf` in `src/assets/measure.ts`,
  `spriteProfile` in `src/render/framing.ts`). A 3D model will need a measurer of its own (F374).
- **Covered** means that over half of the crosshair's ring (0.81° in radius) is behind the body.
- **"Keep the crosshair clear"** (`clear.on`). Where standing or moving covers the crosshair for over `share` (0.1) of its time, the lens rises: the
  least that leaves the whole ring clear for the rest of the time, and at most `most` (0.5 m). Every other Pokémon keeps today's camera.
  - The rise is one fixed height per body. A pose, an attack, a start or a stop does not change it.
  - A body that still covers the crosshair at the limit stays see-through as a whole while it stands, or while it moves. No playable Pokémon does.
  - In the air the rise stays on top of the lift of "Edges, falls and landings".
- **"Count every side"** (`clear.every`). Off: the three views from behind count. On: all eight, so strafing and backing off stay clear too. It does
  nothing while the switch above is off.
- **"Fade during quick attacks"** (`clear.attacks`). The whole Pokémon goes see-through by `fade.strength` and `fade.ease`, when both are true: the
  attack's pose covers the crosshair for over `pose` (0.25) of the time it is shown, and the attack comes again before the fade would end. The fade
  holds `hold` (0.6 s) after the end of each pose, so it does not pulse. An attack is judged from behind, because a Pokémon that attacks turns to
  the aim. It works with the other two switches off.
- **Not covered by it:** the 0.17 s of being hit, and a gap. Where a raised part stands over the crosshair with a gap under it, the gap
  counts as body (F377).
- **Tests:** `tests/clearview.test.ts`, on every measured Pokémon and on made-up shapes, with the drawn pictures as the judge.

**What no number may change** (`tests/camera-rules.test.ts`, `tests/rig3d.test.ts`, `tests/rig3d-aim.test.ts`,
`tests/camshape.test.ts`, on every measured body and on made-up shapes):

- The view's direction is the player's input alone, unless "Turn smoothing" is on.
- The crosshair's ray is the drawn view.
- Every offset is applied after the arm and cut, so a lens at rest keeps its clearance from a solid and does not stand
  behind one.
- No body's camera is farther than the far bound. The generator's rooms did not move (ROADMAP F138).

**The aim.** The crosshair's ray is the lens and the view's axis, nothing more (TW4 removed the camera's lens rule from it, F330).
What the crosshair rests on starts at the Pokémon: nothing between the lens and the Pokémon stops it. Where attacks go:
docs/THIRD_PERSON.md "Aiming and attacks".

**Changing it.** The testing panel's "Camera" rows change `CAMERA` live. The address bar holds the changes
(`?cam=<path>:<value>,…`), so a reload keeps them and a link shares them. `camx` and `campreset` are retired: a link with
one opens the game's camera and prints a warning. Changes shared on top of preset 9 still apply. Changes shared on top of
another preset are ignored, because they would mean something else here.

**Measuring** (diagnostics; only the first is a gate):

- `npx tsx scripts/rigstats.ts --gate` (gate `rigstats`): the camera rides every replay track; the lens never rests within
  its clearance of a solid.
- `npx tsx scripts/camtight.ts --enclosed`: tight spaces, walked, turned, flicked, dashed, jumped and with the crosshair kept
  on a moving target.
- `npx tsx scripts/camfall.ts`: edges, falls and landings on the 58 playable bodies, and how long the crosshair is covered in them.
- `npx tsx scripts/camcover.ts`: how long every body covers the crosshair in each motion and attack, what the clear crosshair does about it, what
  the camera sees over 0.9 m and 1.2 m cover, and a strafe of one Pokémon (`--strafe <id>`; Graveler by default). `--cam` compares your own values.

**Known costs.**

- A strip of ground straight ahead is behind the body, and an enemy close in front of a big Pokémon can be hidden.
- The feet of the biggest bodies go off the bottom of the screen.
- Fast flicks and dashes of big bodies in tight spaces can still jump (ROADMAP F348).

### What it replaced

The camera of 2026-11-28 (the camera review's "camera T", docs/tasks/camera-review.md) stood over the right shoulder, at
the height of the Pokémon's eye, at 60 % of the far bound. Props never stopped its lens (owner, 2026-11-18). The owner's
choice of 2026-12-30 supersedes all three (D69), and the look limits of ±89° with them. Still in force from it: one rule
for every body from data, the lens locked to the Pokémon, "I don't want follow-through", and the far bound.

## Direction for the 3D camera (owner, 2026-11-25)

> A record. "The game's camera" above is the rule as it stands: since 2026-12-30 (D69) the lens stands over the head, not at
> the eye (CL-Q4, CL-Q5), and the distance comes from the body's size inside the far bound (CL-Q8). The sight origin, the
> camera peek and the shot answers below are still in force.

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
  (CL-Q12, ROADMAP F275).* *Both rules are gone (TW4, 2026-12-31; D53, D66, D70): attacks leave the Pokémon from their own origin
  and fly to the point under the crosshair (docs/THIRD_PERSON.md "Aiming and attacks").*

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
