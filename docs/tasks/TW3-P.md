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

  So the merge waits for the owner's answer on the clips.

## Gate profile

`render`, and `movement` for the replays.

## Stop conditions

A replay moves for any reason other than scope 6. A rule of preset 9 must change to pass a CT or CE case: bring the case to the
owner. A map rule would have to change.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state on the branch.
