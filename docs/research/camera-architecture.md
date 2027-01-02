# Camera architecture: a clear crosshair for any character

**Written:** 2026-12-31, `main` 761cb5a (`/design`). The owner asked for this review before task CC is built (ROADMAP D78). It is a
review and a proposal. **The owner agreed it on 2027-01-01** (D78 item 6): A2 from behind, with a switch for every side; B for quick, repeated
attacks only; the shared body measurement. *2027-01-01: task CC built A2, B and the sprite's body profile, all switched off until the owner has
played them (docs/CAMERA.md "The clear crosshair", docs/tasks/CC.md "Record").* The rest is not built.

**The question.** Salamence and others cover the crosshair while they move (ROADMAP F349). Can one camera rule keep the crosshair clear
for every character, now and later, also for 3D models, with no setting per character?

## 1. Conclusion

- The camera already has no rule for a single Pokémon. Its weak part is the **measurement** it reads: one blended pose, with no
  knowledge of movement or time.
- Give the camera a better measurement, and a rule that aims at the result itself: *the crosshair is clear for at least 90 % of the time
  a character stands or moves*.
- **Candidate A fits, in a better form.** "Raise the camera only as far as needed" clears more than A as first proposed. It moves 12 of
  58 cameras, not 42. Salamence rises 0.28 m, not 0.49 m. Graveler rises 0.16 m, not 0.41 m.
- **Candidate B fits as the second step**, for repeated attacks only. Alone it would make a walking Salamence see-through all the time.
- 3D models need one agreed measurement, made by each renderer. They do not need a second camera.

## 2. What the camera does today

| Step | Where | Knows about sprites? |
|---|---|---|
| Measure the picture at load: size, "typical head", highest pose | `src/assets/measure.ts`, `src/render/framing.ts` `outlineOf` | yes, and it must |
| Hand the camera one record in metres (`Outline`) | `src/render/renderer.ts` → `Rig3D.update` | no: metres only |
| Place the lens: distance from the size, height over the typical head | `src/render/rig3d.ts` `law`, `armFor` | **partly**: it corrects for a flat card's stretch |
| Keep clear of walls, roofs and ledges; follow falls and steps | `src/render/rig3d.ts` | no, except the lift of a card in the air (0 for a body with nothing under its feet) |
| Fade the own Pokémon near the crosshair | `src/render/renderer.ts`, `OwnFade`, `fadeCard` | **yes**: it reads the drawn frame |

**What it supports already**
- One set of numbers for every character (`src/rules/camera.ts`). No species name in the camera's code. The table for exceptions
  (`ANATOMY_OVERRIDES`) is empty.
- A new sprite is measured when it loads. Nobody tunes a camera for it.
- The rules are tested on 240 Pokémon and on 13 made-up shapes that no Pokémon has.
- The camera never moves with a pose, so the view is steady.

**Where it falls short**
1. **It blends standing and moving.** All poses go into one list, and the "typical head" is one height from it. Salamence stands low and
   flies high. The blend lies between the two, so the flying head covers the crosshair.
2. **It aims at a stand-in, not at the result.** "Typical head" says nothing about how long the crosshair is covered. No test asks that
   question, so 58 Pokémon passed every test while 9 of them cover it for over a tenth of standing or walking.
3. **An attack pose is never answered.** A rule made in TW3-P (a D10 choice, not the owner's) lets no pose start the see-through,
   because a fade per frame flickered.
4. **The camera's own maths assumes a flat card** (the stretch in `armFor`, `airNeed`, `overHead` and `law`). See section 5.

**What is not a cause.** The camera is locked to the body, so jumps, steps and dashes do not push the body over the crosshair. In a flat
jump the same three Pokémon cover it as on the ground (Salamence, Avalugg, Corviknight). High falls add a few, for about 0.1 s. Aiming
is not affected: the aim starts at the Pokémon, and the crosshair is drawn over everything.

## 3. Approaches compared

Measured on open ground at the starting angle. "Covered" means at least half of the crosshair's ring, for over 10 % of the standing or
walking animation. "Any side" adds the views while strafing and backing off. A character faces the aim while it attacks.

| | Today | A1: separate heads | **A2: only as needed** | A2, any side | Above the highest pose |
|---|---|---|---|---|---|
| Playable (58): covered standing / walking, from behind | 6 / 5 | 4 / 1 | **0 / 0** | 0 / 0 | 0 / 0 |
| Playable: covered from any side | 21 | 11 | 13 | **0** | 2 |
| All 240: covered standing / walking, from behind | 24 / 19 | 10 / 7 | **0 / 0** | 0 / 0 | 0 / 0 |
| Playable cameras that move (over 0.25 m) | – | 42 (3) | **12 (4)** | 22 (8) | 56 (25) |
| Salamence rises | – | 0.49 m | **0.28 m** | 0.28 m | 0.74 m |
| Graveler rises | – | 0.41 m | **0.16 m** | 0.41 m | 0.50 m |
| Most, playable | – | Salamence 0.49 | **Tauros 0.41** | Avalugg 0.44 | Corviknight 0.83 |
| See an enemy over 0.9 m cover / 1.2 m cover | 45 / 14 | 47 / 20 | **45 / 15** | 46 / 16 | 49 / 24 |
| Real movement: runs (of 1,044) covered over 0.25 s | 45 | 5 | **7** | not measured | not measured |
| Real movement: runs with a fade | 73 | 124 | **81** | not measured | not measured |

The cover row counts playable Pokémon that see the middle of a 1 m enemy, 10 m away, over cover halfway. The real movement is 18
scenes of `scripts/camfall.ts` (edges, jumps, steps, dashes, turns, a tunnel) for each playable Pokémon.

- **A1, separate heads** (candidate A as first proposed). Measure the typical head for standing and for moving, and use the higher one.
  Simple. It lifts 42 cameras a little, most of them for no gain, and still leaves gaps, because it aims at the stand-in too.
- **A2, raise only as far as needed.** Keep today's framing. Raise the lens only where a standing or moving animation covers the crosshair
  for over 10 % of its time, and only until it does not. Charmander and Croconaw do not move at all. It raises some Pokémon that A1
  leaves alone: Tauros 0.41 m, Feraligatr 0.30 m, Corviknight 0.26 m, Mewtwo 0.22 m.
- **A2 for every side.** It also clears strafing and backing off. It costs more height: Graveler, Avalugg and Typhlosion rise by 0.34 to
  0.44 m. It is one switch of the same rule.
- **B, a steady fade during attacks.** See section 4.
- **B alone, for every animation.** The camera stays where it is. Salamence, Graveler and Avalugg are see-through whenever they walk.
- **Above the highest pose.** The owner found that height "slightly too high on taller Pokémon" (preset 8). It also sees most over cover.
- **React to the drawn picture in each frame.** It needs no measurement at all. It flickers (48 of 240 walking Pokémon pulsed in TW3-P) or
  it moves the lens, and with it the aim. Rejected.
- **Use the hit shapes of task HB.** They are 3D and need no sprite. But they average the animation too, 6 are set by hand, and a change
  of a hit shape would move the camera. D61 item 2 keeps the two apart. Rejected.
- **A shoulder view.** It would clear most bodies. The owner chose the centred view (D69). Not reopened.

## 4. Attack fading (B)

Counted with each Pokémon's own moves, for as long as the game shows the pose (0.2 to 0.4 s). *This corrects the first report of this
talk, which counted whole animations, also unused ones.*

- With A2, four playable Pokémon still cover the crosshair for over a quarter of their basic attack: **Quilava, Typhlosion, Azurill and
  Litwick**. They attack every 0.6 to 0.85 s. Quilava covers it for 1.05 s of every 3 s of held fire.
- With B that falls to 0.03 s. The fade is 60 % and stays until 0.6 s after the last shot, so it does not pulse while the button is held.
  A hold of 0.4 s pulses for Azurill. With no hold, B does nothing: each pose is over before the fade is there.
- **Slow attacks get no fade** (Rookidee, Golem, Avalugg, Dugtrio: about 0.1 s covered, every 1.6 s or more). The fade would arrive
  late and come and go with each attack.
- The rule reads two measured facts and no name: the share of the pose that covers the crosshair (over 25 %) and the time between
  attacks (short enough for the fade to stay on).
- A single tap still gives one soft fade in and out, for about a second.
- B changes the rule "no pose makes a Pokémon see-through" for attacks. Its test (`tests/camshape.test.ts`) holds while B is off, and
  changes only if the owner keeps B.
- Being hit stays as it is: 0.17 s at most (the owner, 2026-12-31: acceptable for this test).

## 5. Proposed architecture

**One measurement, one contract, two users.**

```
 picture or model ──► measurer ──► body profile (metres, seconds) ──► camera: distance and height
                     (one per renderer)                          └──► own Pokémon's fade
```

**The body profile** holds only what the camera needs:

| Value | Why |
|---|---|
| Typical height and width as seen | the distance (as today) |
| For each motion (stand, move, each attack pose) and each side: how high the middle of the body reaches, and for what share of the time | the lens height, and which attacks fade |
| How far the picture reaches below the feet | the lift in the air; 0 for a model |

"How high" is measured **as seen from the follow camera, at the body's axis**. That one choice hides the difference between a card and a
model. A test with six mock 3D bodies shows why:

| Mock 3D body (gap wanted) | Blended poses | Per motion, plain height | Per motion, as seen from the camera | Today's lens is too high by |
|---|---|---|---|---|
| Upright, 2.4 m (2.4°) | 1.6° | 2.3° | 2.4° | 0.49 m |
| Four legs, 3.5 m long, head ahead (2.8°) | 0.6° | 1.4° | 2.8° | 0.37 m |
| Flyer, 1.2 m standing, 2.0 m flying (2.3°) | **−1.1°** (covered) | 2.2° | 2.3° | 0.41 m |

- The blend fails for a 3D flyer in the same way as for Salamence. So the fault is not in the sprites.
- Plain height is not enough for a long body: a head far ahead stands nearer the crosshair.
- The last column is the flat card's stretch inside the camera. It must move to the sprite's measurer before the first 3D character.

**What a new character must bring** (standard metadata, the same for a sprite and a model):
- its real size in metres, a ground point and a forward direction;
- named motions: stand, move, attack, shoot, charge, hurt; each with its length, whether it loops, and the hit moment.

The sprite import has all of this today. Everything else is measured. A model's measurer would pose the model about 12 times per motion,
from each side, and read its outline. It can run in the content build, so loading does not get slower.

**What limits the rule**
- *A limit on the rise* (0.5 m). No playable Pokémon reaches it. 8 of 240 do (Stakataka 1.51 m). Past the limit, the camera stops and the
  Pokémon fades steadily while that motion plays. So an extreme body still gets a clear crosshair and never a camera on the ceiling.
- *Motion nobody measured* (physics on a tail, a pose made during play) is not in the profile. Today's fade near the crosshair stays as
  the last line.
- *Art that is still loading* uses the outline of its size class, as today.

**The check that was missing.** One test asks the real question for every character and made-up body: how long is the crosshair covered?
A new character that fails it is named by the test. Nobody has to notice it in play.

## 6. How it meets the goals

| Goal | With A2 + B |
|---|---|
| No species logic, no tuned offsets | Kept. One rule and four numbers for all |
| Stable view | Kept. The lens height is fixed for a character. It never moves with a pose, an attack or a start and stop |
| Clear crosshair | Standing and moving, from behind: 0 of 240 covered over 10 % of the time. With the switch, from any side |
| Visibility over cover | Nearly today's: 45 of 58 over 0.9 m cover, as now; 15 instead of 14 over 1.2 m |
| Fading | Steady, only for quick attacks that need it: 4 of 58 playable Pokémon |
| New sprites | Work without work, as today, and now checked |
| 3D models | Need a measurer, and the card's stretch out of the camera |

**Edge cases that stay:** looking down past about 25° brings the head nearer the crosshair, and today's fade answers it. A wall behind the
Pokémon does the same. Facing the camera or turned sideways, a few small Pokémon (Diglett) cover it unless "every side" is on.

## 7. Size of the work

| Step | What | When |
|---|---|---|
| 1 | The profile for sprites, A2, B, both behind switches that are off; the coverage check as a script | task CC, the experiment |
| 2 | The kept rules become the camera; the coverage check becomes a test; the replays are recorded again once; the card's stretch moves out of the camera, with no visible change | CC's promotion, after the owner has played it |
| 3 | A measurer for models | with the first 3D character (F374) |

Not proposed now: a measurer for models without a model, a fade per body part, or any change to walls, tunnels, falls and aiming.

## 8. How it was measured

Throwaway scripts on the real camera (`Rig3D`), the real pictures (`scripts/lib/silhouette.ts`) and, for movement, the real simulation
at 60 frames a second. The ring's radius is 0.81°. Not measured: narrow places beyond the 18 scenes, a changed field of view, and
whether any of it feels right. Task CC replaces the scripts with a lasting one.
