# AC: aimed attacks land where the camera sees

**Type:** production implementation. A player feels the change, so the report carries a feel check.

**Written:** 2026-12-07, main d123d45 (`/design`, D51).

**Assumes:**
- D51 (2026-12-07): the owner's answers, quoted under "Goal". For the player's aimed attacks only, D51 supersedes
  WORLDGEN3D Q15(g) "What you see is what you can hit" read from the eye, Q15c's camera-peek clauses, CL-Q10, CL-Q11 and
  the shot half of CL-Q13.
- X1a (done, d123d45): `src/rules/shipped.ts` holds the shipped game's rules, `rules.aim.viewSight` among them.
- CL-Q3, CL-Q4 and CL-Q5 (the eye point and the lens at eye height); CL-Q12 (the bots take the eye rule at Stage 7A).
- The camera review (CR, 2026-11-28): the game's camera is permanent, the side offset included.
- D8 (the tile game is frozen and its hashes do not move), D26 (natural hiding), D47 (Chrome only).
- DESIGN "Aim and shooting".

## Goal

When the crosshair is on a target and the camera sees it, the attack lands.

Today an aimed shot leaves the Pokémon's eye. The camera sits behind the Pokémon and to one side: the crosshair's line
passes the Pokémon about 1.3 m to Charmander's side and 3.4 to 4.6 m to the giants' side (F132). So the camera sees past
corners, and over some cover, that the eye cannot. Such a shot hits the cover, and the crosshair turns red.

The owner (2026-12-07): "make a task to make it so that if I can see the target i should be able to shoot from player
perspective? or should we fix now?" The answers (D51):
- "Change it for good, no test". It ships on, with no experiment flag.
- The look: "From the Pokémon, then onto the line". The hit follows the crosshair's line. The drawn shot starts at the
  Pokémon's mouth and eases onto the line within about a metre. Near a corner it can look like it clips the wall's edge.
- The scope: "Every aimed attack". This is the main attack and every extra move that flies to the crosshair, shots and
  beams alike. Lobbed and close-range attacks stay as they are.
- The timing: "Beside the stutter fix". AC runs in its own chat beside SM-D, before X1b.

## Scope

1. **The rule (sim).** For the player's aimed attacks, the crosshair's line decides the hit. An aimed attack is every
   attack that goes through `resolveSpatial` (`src/sim/aim.ts`): the spatial shots (`traj` 1, the bolt and orb
   archetypes, their spread fans included) and the spatial beams (`beam3D`).
   - The shot starts on the crosshair's line where the line passes the eye's plane (today's camera-trace start). It
     flies along the line to the aim point T. A beam casts along the same line.
   - The shot's world radius is 0 (`rules.aim.worldRadius`, `rules.aim.beamWorldRadius`), so the shot meets the world
     where the crosshair's line does.
   - The shot hits what the frame shows at the crosshair, in both directions:
     - A still target that the frame shows at the crosshair, within the move's reach, is hit.
     - A shot never hits anything beyond a solid that the frame shows at the crosshair. Trap: the camera trace keeps
       `QF.skipInitialWorld`, and on Rapier that skips a whole merged box that contains the trace's start (I1a D6,
       F59). Today that moves only T. Under D51 it would let a shot pass through a rock that the player sees. Decide
       how a solid between the lens and the eye's plane counts (props that dissolve do not count), record the choice
       (D10), and test it.
   - Put the rule in `src/rules` as a value in `rules.aim` that `SHIPPED_RULES` sets. The default stays as today, so
     the tile game and every scenario without the shipped rules print "as recorded". Keep the eye path: the hero bots
     take it at Stage 7A (CL-Q12, F275).
2. **The look (render).** The drawn shot starts at the Pokémon's mouth (the anatomy table's `mouth` origin,
   `src/rules/anatomy.ts`). It eases onto the sim's path over the first 1 m of flight. Put that distance in
   `src/rules` (presentation only). After that distance, the drawn shot is where the sim's shot is. A beam is drawn
   from the mouth and joins the sim's line over the same distance.
   - Near a corner the drawn shot can cross the wall's edge. The owner accepted this.
   - Update every reader that draws from the cast event's origin or the HUD's aim data.
3. **The red crosshair.** Under the new rule, cover that the crosshair's line passes never blocks an aimed attack.
   The `blocked` indicator then shows only what still stops the shot before T: another body that the shot's volume
   meets. The indicator and the shot never disagree: rewrite CL-Q11's test pair for the new rule, as new tests.
4. **Replays.** Re-record the five `-mesh` scenarios once, with the reason in the commit (a planned move, D51). Every
   other scenario prints "as recorded". This includes `range-mewtwo-viewsight`, which keeps the eye rule's coverage for
   the bots.
   - The `-mesh` tracks that fire spatial shots must show that the line path ran. Add a coverage counter for it and
     require it where the `-mesh` scenarios require `eyeCasts` today. If `eyeCasts` no longer counts on those tracks,
     the change to their `needs` is D51's named change: name it in the report and in the commit.
5. **Tests.** Pin the rule on Rapier, the shipped engine:
   - The corner: the Pokémon is behind a wall's corner, and the crosshair's line is clear past the corner to a target.
     The shot lands. Under the eye rule, the same shot hits the corner.
   - A high target over a wall that is taller than the eye: the shot lands when the line is clear.
   - The reverse: the crosshair rests on a solid between the lens and the eye's plane, or the trace starts inside a
     merged box. The shot does not pass that solid.
   - Every aimed attack: a bolt, an orb, a spread fan and a beam.
   - The drawn shot: at the mouth on its first frame, and on the sim's path after the blend distance.
   - The HUD and the shot never disagree.
   - The tests that pin the eye rule (`tests/viewsight.test.ts` and the others) pass unedited. They run under
     `rules.aim.viewSight` without the new value.
6. **Records.** Update:
   - docs/CAMERA.md "Direction for the 3D camera" (the Shots line), docs/THIRD_PERSON.md (the attack-origin
     paragraph), docs/RENDER3D.md (the drawn shot), and the header of `src/sim/aim.ts`.
   - DESIGN "Aim and shooting".
   - ROADMAP: the AC row; F51; F59; F88 (the mouth is now a presentation origin); F132 (report whether the 0.1 to 0.3 m
     band where a shot beside the muzzle misses has closed).

## Out of scope

- The camera: the side offset, the distance law, the pull-in and the fade (CR).
- The bots, the enemies, melee, lobs, orbit, boomerang and every planar cast.
- The information gate (`?vis=eye`) and natural hiding (D26).
- The tile game (D8): its hashes do not move.
- Aim assist, magnetism and lead.
- `src/main.ts` and the three view's boot (SM-D's).

## Records to read

- docs/ROADMAP.md: D51, F51, F59, F88, F132, F275, the X1b row.
- docs/WORLDGEN3D.md: Q15(g), Q15c, CL-Q3, CL-Q4, CL-Q10, CL-Q11, CL-Q12 and CL-Q13, with their D51 notes.
- docs/CAMERA.md "Direction for the 3D camera"; docs/THIRD_PERSON.md (the attack origin); docs/RENDER3D.md "The 3D rig"
  and "Actors and effects".
- `src/sim/aim.ts` (the header and `resolveSpatial`); `src/sim/moves.ts` (`spawnShot3D`, `beam3D`, the spread fan);
  `src/rules/shipped.ts`; `src/rules/anatomy.ts`; `tests/fixtures/scenarios.ts` (`MESH`, `EYE`, the `-mesh` tracks).
- docs/TESTING.md.

## Open questions

- Decide now: none. D51 answers them.
- Can wait: the blend distance. It is a tunable in `src/rules`, 1 m to start.
- Needs play:
  1. Do the shots that you expect to land, land?
  2. Does shooting round a corner while hidden feel fair?
  3. How does the shot leave a big Pokémon? Its crosshair line passes 3.4 to 4.6 m to its side, so a 1 m blend is a
     sharp swerve.

## Feel check (in the report)

Under `## For you to do`: serve the built site and pick Charmander. Stand behind the corner of a wall, with a target
past the corner on the camera's side, and fire. Do the same with Mewtwo. Then pick a hero whose kit has a beam (Solar
Beam, Hydro Pump or Bubble Beam; the report names the hero and the key) and fire the beam the same way. Charmander's
and Mewtwo's kits have no beam.

## Gate profile

`full`. The `holdplay` gate may be "not built yet" (G2b writes it). Nothing else may be skipped.

## Stop conditions

Stop and report if:
- a test that pins the eye rule must change to pass;
- a replay hash other than the five `-mesh` scenarios moves;
- a shot can hit something beyond a solid that the frame shows at the crosshair, and no rule in the aim fixes it
  without changing the camera;
- `perf-sim-mesh-50` goes over its line;
- anything on the docs/PROCESS.md stop list happens.

## Lanes

Sim (the aim) and render (the drawn shot). It may run beside SM-D (D51: "Beside the stutter fix"). SM-D changes the
three view's boot and pipeline preparation; AC changes the aim and how shots are drawn. Do not change `src/main.ts` or
the three view's boot. If both tasks change `src/render/renderer.ts` or the three host, the second to merge rebases and
reruns its gates. AC merges before X1b starts.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight when the task writes rows
(docs/PROCESS.md "F-numbers and D-numbers"). D51 and F275 are taken.

Set the row to its end state on the branch.
