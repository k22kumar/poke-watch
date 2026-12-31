# TW3-P: preset 9 becomes the game's camera

**Type:** production implementation. The promotion brief of TW3 (docs/PROCESS.md "Experiments": keep). A player feels the
change, so the report carries a feel check.
**Written:** 2026-12-30, main 996b2f9.
**Assumes:** D53 item 4, D54 item 6, D57 items 2 and 3, D61, D51 (a shot flies along the crosshair's line); the owner's
verdict in `docs/DESIGN.md` "Active experiments" row TW3.

## Goal

The game opens with the camera the owner chose, with no link parameter. The owner (2026-12-30), after playing
`?camx=1&campreset=9`: "this is it lets do it".

The feel to keep (the owner, 2026-12-30): "a centered, immersive, near-first-person perspective that retains sufficient
character visibility for movement, platforming, and competitive combat"; one rule for every body, no adjustment per Pokémon.

## Measured for this brief

Preset 9 switched on by default in a throwaway edit of 996b2f9:
- Every replay prints "as recorded". The scripted aim (`scripts/lib/aimbot.ts`) has its own copy of the old camera's distance and
  height, so the replays do not follow the new camera until that file does.
- `npm test`: 37 of 987 fail. They test the old camera (`tests/rig3d.test.ts`: the shoulder, the lens at the eye's height, 60 % of the
  far bound, the lock), the enclosed cases CT and CE, or the experiment's switch (`tests/camx.test.ts`, `tests/tuning.test.ts`). Which
  of the CT and CE cases show a real fault of preset 9 on stairs and in the tunnel is not known.
- Graphics time with 54 Pokémon at 1920 × 1080: WebGL p95 2.62 ms (budget 4.0).

## Scope

1. Preset 9's values become the camera's own data. The flag goes, and so does the old camera's path in `src/render/`, `src/ui/` and
   `src/main.ts`. A link that still carries `camx` or `campreset` opens the game's camera and prints a warning.
2. For each of the 37 tests, name in the report: retired (its subject is gone), retargeted (its subject still ships) or a
   fault that is fixed. The stairs, the tunnel, the rock's edge and the pond (CT, CE) are retargeted, never retired.
3. Preset 9's behaviour is pinned (D22): the rules of docs/tasks/TW3.md, on every body and the made-up shapes.
4. The world's materials for the obstruction fade are built with the world (F329). The outline's dark edge fades with it
   everywhere (F335). An object that is moved or changed takes its fade class from what it is now (F332).
5. The far bound still holds for every body: the maps are sized for it. Bodies whose measurement is not there yet have a
   camera too.
6. `scripts/lib/aimbot.ts` follows the shipped camera. The replays are recorded again once, and the commit says why (D8).
7. The gates `rigstats-camx`, `camx-conceal` and `gpu-release-camx` go, and the shipped ones cover their subjects.
8. `docs/CAMERA.md` describes the new camera first. A new D-number records what the verdict supersedes: the 2026-11-28 shoulder
   camera and its lens height, and the 2026-11-18 rule that props never stop the lens (D61 left both to the verdict).

## Out of scope

New camera values. Where attacks start and what the aim reads (TW4; F330). How the other Pokémon are drawn between ticks (F333):
bring it as a question if play shows it. The hero bots' camera (F137).

## Records to read

docs/tasks/TW3.md ("The camera that fits every Pokémon" to the end), docs/CAMERA.md, docs/tasks/camera-review.md, docs/RENDER3D.md
"The picture rule", ROADMAP F329–F335.

## Open questions

- Decide now: do the other saved cameras (0 to 8) stay in the testing panel? **Answered (owner, 2026-12-30): "Your camera's
  sliders only".** The offered text of that answer: the nine other saved cameras go; every slider that changes this camera
  stays (distance, height, field of view, soft circle, smoothing, landings, walls); sliders that only work on an
  over-the-shoulder camera go.
- Needs play: the tunnel, the stairs and narrow places with big Pokémon. Is the camera calm there?
- Found in the build (a stop condition): preset 9 itself jumps in one frame walking into the test ground's tunnel (3.97 m,
  Croconaw), turning in it (4.43 m) and turning down the range's stairs (3.39 m). The limit of CE is 0.5 m. **Answered (owner,
  2026-12-30):** "I approve changing how preset 9 handles obstructions in tight spaces. Keep its usual framing, field of view, and
  immediate, precise aiming. When space gets tight, ease the camera in before it would jump and ease it back out once there's
  room. Keep the Pokémon readable and the crosshair clear. Avoid automatic turns, aim lag, and revealing opponents through
  cover.

  Keep the 0.5 m per-frame limit for both tests. Verify the fix while tracking a moving target through the tunnel and turning
  down the stairs. Check that I can follow the target without fighting the camera, and that the routes that already passed
  still feel calm. Show me the before-and-after clips before making it the default."

  So the merge waited for the owner's answer on the clips. **Answered (owner, 2026-12-30):** "Yes, I approve making the new camera
  the default. Please re-record the replays, update the docs, and run the full checks and review. Before merging, include a quick
  human playtest with Croconaw: follow the target into the tunnel, then try a dash and a fast turn there. If the player can pick
  the target back up comfortably and the checks and review pass, go ahead and merge into local main. If they keep losing the
  target, hold the merge and tell me where it happens."
- **The playtest (owner, 2026-12-30; Croconaw, the test ground's tunnel).**
  - On the tunnel: "This tunnel doesnt looks like im supposed to be able to go through it, it feels like im too tall and should get
    stuck", with the instruction to look for the architecture's cause first and not to fix this place alone. The cause is not the camera:
    ROADMAP F91, note of 2026-12-30.
  - On the see-through: "i dont like the see through effect it looks like just burning a hole through the pokemon, if pokemon need to
    become see through should be whole thing". This replaces the soft circle the owner chose with preset 9. Their earlier words still
    count: "The current flashing effect when camera obstruction occurs is distracting, particularly during fast-paced combat."
  - After playing a copy where the whole Pokémon fades softly: "this is alot better thanks i like it".
  - On the target, asked "When you dashed and turned fast inside the tunnel, could you find the Rattata again comfortably?": "yep
    could find great!" The merge's condition is met. The owner played the copy with the eased fade by each drawn frame; the rule as
    built came after it ("The see-through after the playtest").

## Gate profile

`render`, and `movement` for the replays.

## Stop conditions

A replay moves for any reason other than scope 6. A rule of preset 9 must change to pass a CT or CE case: bring the case to the
owner. A map rule would have to change.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state on the branch.

## Record (2026-12-30)

Branch `feat/tw3-p-camera`. The camera: docs/CAMERA.md "The game's camera". Its tight spaces, with the numbers before and after:
docs/RENDER3D.md "Tight spaces (task TW3-P)". The fade: docs/RENDER3D.md "The fade between the lens and the Pokémon". The decision
and what it supersedes: ROADMAP D69.

### Scope, item by item

1. **The camera's data** is `CAMERA` in `src/rules/camera.ts` (it was `camx.ts`). Its values are preset 9's, as the owner chose them,
   but for the tight-space values (the look ahead, and going down under a roof, `under`) and the soft circle, which is off since the
   playtest (`fade.zone`). The flag, presets 0 to 8, the shoulder and its swap, the old law (`FRAMING.law`, `lawOf`) and their rows are
   gone. A link with `camx` or `campreset` opens the game's camera and prints a warning.
2. **The 37 tests**: the next section.
3. **Pinned**: `tests/camera-rules.test.ts` (it was `camx.test.ts`) and `tests/camshape.test.ts` hold the rules of docs/tasks/TW3.md on every
   measured body and on made-up shapes. They hold rules, not feel values (D22).
4. **F329, F332, F335**: done. The fade's materials are built with the world. `ObstructionIndex.sync` classes a moved object by its
   colliders now. The outline's dark edge takes the fill's strength.
5. **The far bound**: `FRAMING.farMax`, 9 m, for every species (`tests/rig3d.test.ts`, `tests/camlaw.test.ts`). A body with no measurement yet
   is framed by its size class's outline.
6. **The scripted aim** rides the shipped rig (`scripts/lib/aimbot.ts`). Five replays moved: `range-charmander`, `range-mewtwo`,
   `range-swap`, `shapes-change`, `range-mewtwo-eye`. The proof that only the aim moved them: this branch with main's script in a scratch
   copy prints all seven "as recorded".
7. **The gates** `rigstats-camx`, `camx-conceal` and `gpu-release-camx` are gone. `rigstats` and `gpu-release` ride the game's camera, which is now this
   one. `vis-3d` took over "solid cover never fades".
8. **The records**: docs/CAMERA.md, docs/CAMERA_GUIDE.md, docs/RENDER3D.md, docs/DESIGN.md, ROADMAP D69.

### The see-through after the playtest

The whole Pokémon fades, softly both ways (`OwnFade`); the soft circle is off (`CAMERA.fade.zone`). Measured before it was built in:

| | As the older switch | Eased, by each drawn frame (the copy the owner played) | As built: eased, by the typical head |
|---|---|---|---|
| Playable bodies that flash, in 18 scenes (`scripts/camfall.ts`) | 7 to 33 | 0 | 0 |
| Playable bodies at least half see-through, the most in a scene | 15 | 6 | 3 |
| Of 240, walking on open ground: the fade pulses with the steps | not measured | 48 | 0 |
| Of 240, standing on open ground: the same | not measured | 74 | 0 |
| Playable bodies over a fifth see-through when hit; attacking | not measured | 42; 20 | 0; 0 |

The owner's copy did not show the pulsing: Croconaw and Charmander do not have it. In the tunnel Croconaw fades by the same 60 % in
both.

What it costs: a pose can cover the crosshair while the picture is solid, also standing and walking. The copy the owner played faded a
Pokémon then. Of the 58 playable bodies, seen straight from behind at the starting angle on open ground, those with an opaque texel over
the crosshair in the middle three columns at some moment, and the longest per run of the clip:

| Clip | Bodies | Longest |
|---|---|---|
| Standing | 5 | Avalugg 0.60 s |
| Walking | 4 | Salamence 0.80 s |
| Attack | 15 | Quilava 0.32 s |
| Shoot | 11 | Rookidee 0.45 s |
| Charge | 3 | 0.33 s |
| Hit | 18 | 0.17 s |

The review measured the same within 1° of the crosshair: 6, 4, 15, 11, 3 and 15 bodies. Follow-up: F349.

### The 37 tests

Made again on main 2ce722d with preset 9 forced on: the same 37 fail.

| Test on `main` | Now |
|---|---|
| **camx.test.ts** (11) | |
| the panel: every row in a Camera group, the flag off by default | retargeted: no flag, and no row of the shoulder cameras |
| a sudden sideways jolt, today's lens against the experiment's | retargeted: as shipped the lens moves with the body in one frame; the dial spreads it |
| the view stays the player's input | retargeted |
| flag off: the sample carries no lens rule | retired: there is no flag. The shipped side is "the crosshair's ray carries the camera's rule" |
| keep in view | retargeted |
| near a wall on the right: move in or swap | retired: no shoulder |
| presets: values and flag | retired: one camera |
| the vertical gap | retired: a row of the shoulder view |
| the rigid rows: field of view, size law, pull-in | retargeted |
| the lift grows with size; the picture rides its feet on steps | retargeted |
| every other camera number is a row | retargeted |
| **chase.test.ts** (1): pitch is clamped to the view limits | retargeted to `CAMERA.look` |
| **freelook.test.ts** (3): pitch never tilts ground movement; the off-frame cue; the envelope is ±89° | retargeted; the third to the limits of 72° up and 73° down |
| **rig3d-enclosed.test.ts** (2): CE's tunnel walk and its turns | **a fault, fixed**: the tight-space rules. The assertions did not change |
| **rig3d-tight.test.ts** (6) | |
| CT cases 1, 2 and 4 (stairs up, down, dashing; the pond), case 3 (the rock's edge) | **a fault, fixed**, and retargeted: the limit of a move in one frame is 0.5 m; it was the old shoulder's width |
| a law with no shoulder still probes the arm | retargeted: the arm is probed on the axis |
| **rig3d.test.ts** (13) | |
| the lens at the eye's height (CL-Q4, CL-Q8); aiming level does not lower it; the floor of 0.60 m (CL-Q5) | retired: the lens stands over the head. "At the starting angle the lens stands behind the body on its axis" holds the new rule |
| looking down orbits the lens up | retargeted |
| pull-in: a wall behind; the speed; the hold and the way out | retargeted (3) |
| the distance is 60 % of the far bound | retired: the distance comes from the body's size. The far bound is held by "one rule frames every species" |
| the shoulder's keep-out | retired: no shoulder |
| locked to the Pokémon | retargeted |
| one rule frames every species | retargeted to the distance and the maps' clearances. Its check that the lens is no higher than CL-Q4 put it is retired: the lens stands over the head, above the 3.66 m ceiling figure for 25 of 240 measured bodies (docs/WORLDGEN3D.md CL-Q4) |
| the camera is its data | retargeted: other values, another camera; no row per Pokémon |
| F130: the lens never rests within a solid's clearance | retargeted |
| **tuning.test.ts** (1): the comparison returns to each preset | retired: one camera |

Also changed, though green with preset 9 on: the tests of the presets, the shortcuts and the flag that remained (`camx`, `camshape`,
`tuning`, `rig3d-aim`), `camlaw` (its old-renderer inputs), `shapeground` and `shapechange` (their prop stops no shot, because solid cover
stops the lens now), `shipped` (the order of the ignored parameters, and a new test of the retired ones), `viewsample` (the lens is on the
body's axis, no shoulder) and `camvalues` (the names of what sets the distance).

Changed with the see-through after the playtest: in `tests/camshape.test.ts` "a pose or a wall that comes and goes every few frames never
flashes the picture" now covers the whole picture too; "as shipped the whole picture goes see-through over the crosshair, softly both
ways" replaces the test of the switch at once and the way back over a quarter of a second; "no pose makes a Pokémon see-through" is new;
the circle's own test turns the circle on. In `tests/camera-rules.test.ts` the test of the see-through rows turns the circle on for its
rows and reads the whole picture's rule as shipped.

### Decided without asking (D10)

- **Going down under a roof, and the longer look ahead**, are how the lens "eases in before it would jump". Compared: a longer look ahead
  alone brought the lens in close in the tunnel and faded the Pokémon there. Test: `tests/rig3d-enclosed.test.ts`.
- **No pose starts the see-through**; the typical head decides, the one the camera stands over. Compared: each drawn frame (it pulses),
  and a hold after each frame (it needs 1.5 s to stop the pulsing, so the picture stays faded long after it is clear). Test:
  `tests/camshape.test.ts` "no pose makes a Pokémon see-through".
- **The outline behind walls eases out with the see-through**; without the soft circle it went at once.
- **The soft circle stays a row of the panel, off**: the owner's answer on the panel names it. Its values are preset 9's.
- **Rows that change this camera stay in the panel**, also where they are off today (the smoothing springs). The rows of the shoulder
  cameras went, the number keys and `C` with them. Test: `tests/tuning.test.ts`.
- **A link made on top of preset 9 keeps its changes**; one on top of another preset opens the game's camera with a warning.
- **The replays' aim is rounded to 10 µm**, so a machine's last bits of a sine do not reach the hashes. It settles in 7 passes with a step ahead;
  4 plain passes left Hariyama's lens 0.15 m off. Test: `tests/rig3d-aim.test.ts`.
- **The concealment gate became a part of `vis-3d`.** It compared the flag off and on. Now it compares the see-through on and off, and
  judges solid cover.
- **Three measuring scripts of the experiment are deleted**: `scripts/camxframing.ts`, `scripts/camxprobe.ts`, `scripts/camxlatency.ts`. Their
  numbers are in docs/tasks/TW3.md.
- **The combat-frame allowance is gone** (`src/assets/measure.ts`): only the shoulder read it.
- **The signal check's stand-in wall** (`?sigwall=`) is a picture with no collider, so the new camera did not count the Pokémon behind it as hidden
  and showed no outline. The outline is at full strength with that dev wall. Gate: `three-signal`.
- **A track with a moving target** (`track`) joined `scripts/camtight.ts --enclosed`, 60 runs beside the 300.

### What a player notices beyond the framing

The mouse is read raw (no operating-system speed-up). The view stops at 72° up and 73° down; it was 89° both ways. Cover rungs and trunks stop
the camera; it used to pass through them and fade them.

### What to look for in play

- The tunnel, with Croconaw, following a target: does the crosshair stay on it, and is it easy to pick up again after a dash or a fast turn?
- Stairs, the arch and the bridge with Tauros, Hariyama or Wailord: is the camera calm (F348)?
- Tall grass: is what shows through it near the camera fair (F328)?

### Found not fixed

F348 (what still jumps). F349 (a pose over the crosshair). F333 stays open: the other Pokémon are drawn up to one tick late beside the own one.
