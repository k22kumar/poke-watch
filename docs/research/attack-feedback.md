# Attack feedback: the owner's design context (2026-12-30)

The owner gave this text to `/design TW4` on 2026-12-30. It describes how the game shows where an attack goes, whether
it gets there and what blocks it. The text after the line is unchanged. It is context, not a brief: TW4 to TW7 read the
part that is theirs.

**A recorded decision wins over the text.** The differences found on 2026-12-30 (D66, docs/tasks/TW4.md):

| The text | What holds instead |
|---|---|
| The Pokémon stands beside the camera; the estimate is 0.75 m sideways and a 0.56 m miss | The chosen camera (TW3-P) is centred. The side miss is 0 and the miss is in height: docs/tasks/TW4.md "Measured" |
| The crosshair has no shape for "on a target" | The owner wants one, with red (D66 item 1) |
| "The camera must not reveal an enemy that the Pokémon can't see" | Not a drawing rule: natural hiding draws what the camera sees (D26). It holds for the crosshair and the aim (D66 item 1) |
| The aim distance rule averages every enemy near the crosshair | An enemy under the crosshair decides alone. Averaged with a nearer enemy, a direct aim at a far enemy would miss |
| "A shot aimed at a wall close to an enemy lands slightly beside the crosshair" | With the enemy at 10 m and the wall at 40 m it lands 2.2 m (a 0.55 m Pokémon) to 4.4 m (1.58 m) too high |
| A thrown move's arc stops on what it hits | Thrown moves pass through walls today (F342). TW5 owns it |
| Q and E arm a move; Focus shows the arc | Today Q is the Signature and E is Guard, and Focus is not built (docs/DESIGN.md "Controls") |
| Open question 4, a big Pokémon hiding its target | Closed: the chosen camera's soft circle already clears the picture round the crosshair (docs/tasks/TW3.md "Lower, and a soft circle"). *2026-12-30 (D69): that reason is gone, the owner turned the circle down in play. The whole Pokémon fades where its typical head comes near the crosshair, and a pose can cover it for a moment (ROADMAP F349). Read the question as open* |
| The examples Rock Throw, Pin Missile, Stealth Rock | In the move data Rock Throw is a melee strike and Pin Missile a random volley. Stealth Rock is not in it |

Open question 1 is answered by D66 item 2, and questions 2 and 3 are TW5's to ask again (D66 item 3).

---

# Attack feedback: context for Claude Code

Written: 2026-12-30. Type: design context, not a task brief.

This file describes how the game should show where an attack goes, whether it gets there, and what blocks it. It is self-contained.

## How to use this file

1. Read this file, then the repo's own records. If they disagree, the repo wins. Report the difference.
2. Work on one part only: the part that matches the current task (see "Order of work").
3. Check every statement about the current code before you rely on it. They come from project notes, not from the code.
4. Ask the owner the open questions that belong to the current part. Use the wording below.
5. Build it as a switchable tryout first. Make it permanent only when the owner says "keep".

Repo records that the notes point to:

- `docs/ROADMAP.md`: rows TW4 to TW7.
- `docs/playtests/2026-12-17-test-ground.md`: the owner's walk behind those rows.
- `docs/WORLDGEN3D.md` (Q15c and the CL answers) and `docs/CAMERA.md`: sight, launch point and camera.
- `docs/VISIBILITY.md` and `docs/COMBAT_PRESENTATION_PROPOSAL.md`.
- `src/sim/aim.ts`: the crosshair ray, the launch point and the current blocked result.

## Decisions this must respect

These are recorded owner decisions, as the notes give them.

- An attack launches from the Pokémon, not from the camera. TW4 reworks the launch points.
- A blocked attack still fires. The cover takes the hit. The game never bends aim.
- The blocked indicator uses the same swept volume as the attack.
- The camera must not reveal an enemy that the Pokémon can't see.
- Q and E are never held. The same key cancels. Holding right click is Focus.
- Every signal is recognisable without colour. It has a dark and a light edge. Motion never carries meaning on its own.

**One refinement to the blocked indicator:** keep the volume, launch point and path identical to the attack. Leave out the enemies the Pokémon can't see. Otherwise the indicator gives away hidden enemies.

## The design

- **Crosshair:** always visible. It never moves and never dims. It changes shape when something is wrong.
- **Blocked ring:** marks the surface that takes the hit. It shows only when cover stops the attack before the point under the crosshair.
- **Move outline:** the area a move covers. It shows only while the player aims a lobbed or area move.

The game never shows where an enemy will move, whether a homing move will land, or how a random spread will fall.

### Shapes

All shapes are white with a dark edge. The final artwork waits for the owner's reticle design.

| Shape | How it looks |
| --- | --- |
| Normal | Four short arms and a centre dot |
| Blocked | Normal, plus one solid bar under the bottom arm |
| Partly blocked | Normal, plus the same bar broken into three pieces |
| Out of range | Arms spread outward, hollow centre dot |
| Homing ready | Normal, plus four corner brackets around it |
| Blocked ring | A ring with an X inside, on the surface that takes the hit |
| Move outline | A dashed outline on the ground. Lobbed moves add faint dots along the arc |
| Can't go there | The same outline with a shorter dash, filled with diagonal stripes |

### What the player sees in each case

| Situation | Crosshair | Blocked ring | Move outline |
| --- | --- | --- | --- |
| Clear attack | Normal | Hidden | Hidden |
| Cover in the way | Small bar under it | On the surface that takes the hit | Hidden |
| Pressed against a wall | Small bar under it | Hidden, because it would sit on the player's own Pokémon | Hidden |
| Aiming at a wall on purpose | Normal | Hidden, because the wall is the target | Hidden |
| Spread or cone move, partly blocked | Broken bar under it | On the cover, if at least half is blocked | A cone is cut off where the wall stops it |
| Lobbed move, while aiming | Normal, or the bar if the arc hits something early | Where the arc stops early | Landing area and faint dots |
| Area move, after pressing Q or E | Normal | Hidden | The area it covers, or stripes if it can't go there |
| Beyond the move's range | Arms spread apart | Hidden | An area move stops at its longest reach |
| Homing move with a visible target in reach | Small corner brackets | Same as any other move | Hidden |
| Beam or stream, while firing | Normal | Hidden, because the beam shows where it stops | Hidden |

## Rules the system must follow

**Fairness**

- Ignore every enemy the Pokémon can't see. If a hidden enemy would take the hit, show the same feedback as if no one were there.
- Treat a normal crosshair as "nothing the player can see is in the way". It is not a promise of a hit.
- Never count, colour or highlight the enemies inside a move outline.
- Let settings reduce the feedback. Never let a setting add information.

**Stability**

- Never move or smooth the crosshair.
- Show a warning at once. Remove it after a short delay, so it doesn't flicker as the player passes a thin pole.
- Make the ring jump between separate surfaces. If it glides, it points at places the attack won't hit.
- Show feedback for one move only: the one the player is about to use.

**Wind-up moves**

- Keep the feedback on until the attack leaves the Pokémon.
- If the move still follows the crosshair during its wind-up, make the feedback follow too.
- If the direction locks when the button is pressed, keep the feedback at the locked direction.
- Remove the feedback at once if the move is cancelled.

## Why the aim distance rule comes first

The Pokémon stands beside the camera, so its attacks can meet the crosshair at one distance only. The notes say that distance comes from whatever is under the crosshair. When the player aims ahead of a running enemy, the crosshair sits on the background. The attack then heads for the background and can pass behind the enemy.

Measure this first. For a 0.52 m, a 1.44 m and a 3.8 m Pokémon, report:

- the sideways distance between the launch point and the crosshair line;
- the miss for an enemy at 10 m with a wall at 40 m.

The estimate for the 1.44 m Pokémon is 0.75 m sideways and a 0.56 m miss. If the real miss is smaller than an enemy's body, tell the owner before you build the rule.

## Build specification

### Order of work

Build this in four parts, one task each. Do not build it in one go.

1. **TW4, aiming and attack origins:** the aim distance rule, the shared attack check, the filter for hidden enemies.
2. **TW5, projectiles and ground effects:** the move fields, move outlines and arc dots.
3. **TW6, hit feedback:** the ring holds its state while a hit marker shows.
4. **TW7, the reticle:** the crosshair shapes and the ring artwork.

### Aim distance rule

This rule changes the simulation, so it goes behind a flag that defaults off. It moves the aim point along the crosshair line only.

```text
background = distance to the first solid on the crosshair line, or the move's range
for each enemy the Pokemon can see, nearer than background:
    gap   = sideways distance from the crosshair line to the enemy's body
    lead  = top run speed * (enemy distance / projectile speed)
    w     = 1 if gap <= lead, falling smoothly to 0 at 1.5 * lead + 1 m
W = largest w
if W == 0: aim distance = background
else:
    near = (sum of w / enemy distance) / (sum of w)
    aim distance = 1 / ( (1 - W) / background + W * near )
```

Blend one divided by the distance, not the distance. The firing angle is then almost proportional to the blend, so the shot turns evenly. In a quick calculation, a one-pixel aim change turned the shot by at most 0.06°. Switching distances suddenly turned it by 3.2°. For instant attacks, `lead` is 0.

Check two costs before turning it on:

- The rule needs the visibility check inside the simulation tick. Today that check is meant to run only in the renderer.
- A shot aimed at a wall close to an enemy lands slightly beside the crosshair.

### Shared attack check

Run one pure function on each drawn frame for the move in use. Use the same origin, size, path and range as the real attack. Never write to the simulation.

- **Include:** the world, allies and ally shields that stop attacks, and enemies and enemy shields the Pokémon can see.
- **Exclude:** the Pokémon's own body and every enemy it can't see.
- **Blocked:** the attack stops short of the aim point by more than the limit below, and a solid, an ally or a shield stops it. A visible enemy's body is never an obstruction.
- **Ring hidden:** the stop point is off screen, hidden from the camera, on the player's own Pokémon, or almost under the crosshair. The bar under the crosshair still shows.
- **Out of range:** show it only when the crosshair is on a visible enemy, or a chosen spot, beyond the move's reach. Otherwise melee moves would show it all the time.

### Move fields

Every signal comes from these ten fields. No move gets its own interface.

| Field | Values | What it drives |
| --- | --- | --- |
| `origin` | Body part and offset | Where the check starts |
| `travel` | Instant, straight, lobbed, homing, beam, contact, none | Which path to check |
| `size` | Radius or box | The volume swept along the path |
| `range` | Metres | Out of range, and the farthest outline position |
| `spread` | Count, angle, fixed or random | The broken bar |
| `pierce` | Count, and what it passes through | Whether the check continues after a hit |
| `bounce` | Count | Whether to show the first bounce |
| `area` | Shape, size, placed at self, impact or a chosen spot | The move outline |
| `cast` | At once, or arm first | How Q and E behave |
| `aimLock` | On press, or on release | Feedback during the wind-up |

### Feedback by kind of move

Every kind gets the crosshair states and the blocked ring. The last column lists what it adds.

| Kind of move | Example | Check | Adds |
| --- | --- | --- | --- |
| Instant | Thunderbolt | One thin sweep | Nothing |
| Straight projectile | Water Gun | One sweep at real size | Nothing |
| Large projectile | Energy Ball | One sweep at full size | Nothing. The ring sits on the edge it clips |
| Lobbed | Rock Throw | 12–24 short sweeps along the arc | Landing area and dots, while aiming |
| Spread | Bullet Seed | Centre plus up to 8 sweeps | Broken bar |
| Homing | Swift | One sweep, plus a lock test on visible enemies | Corner brackets. No predicted path |
| Piercing | Pin Missile | Continue through enemies, stop at the world | Nothing |
| Bouncing | Any move with `bounce` above 0 | First stretch plus one bounce | First bounce point, in Focus only |
| Beam or stream | Hydro Pump | One sweep per frame | Nothing. Hide the ring while firing |
| Melee | Scratch | One short sweep | Nothing |
| Dash attack | Quick Attack | One sweep along the dash | A lane outline, only if the move arms first |
| Cone or sweep | Flamethrower | Cone cut by the world | Wedge outline, in Focus only |
| Area around self | Earthquake | None | Ring outline around the body, while armed |
| Placed area | Stealth Rock | Ground and reach test | Outline, striped if it can't go there |
| Movement | Dig, Fly | Landing spot test | Landing outline, while armed |

### Q and E flow

1. Q or E arms the move and shows its outline.
2. Left click uses the move. That click must not also fire the basic attack.
3. The same key cancels. Stun, defeat or switching moves also cancels.
4. Moves with `cast` set to at once skip all of this.

For a lobbed basic attack, show the outline and dots while Focus is held, if that Pokémon's Focus is Aim or Charge. If its Focus is Guard or Alternate, show the crosshair states and the ring only.

### Starting numbers

All of these are guesses to tune in play.

| Item | Start with |
| --- | --- |
| Warning appears | On the next drawn frame |
| Warning leaves | After 60 ms clear. Test 30–80 ms |
| More than 3 changes in a second | Keep the warning until clear for 200 ms |
| Blocked limit | 0.3 m or 5% of the aim distance, whichever is larger |
| Ring close to the crosshair | Show above 0.6°, hide below 0.3° |
| Ring size | 16–20 px at 1080p |
| Arc dots | 12–20 dots at 20–40% opacity |
| Outline fill | 15–20% opacity |
| Fades | 60 ms in, 100 ms out. None with reduced motion |
| Body fade for big Pokémon | Within 6° of the crosshair, down to 35% opacity |
| Cost limit | 40 sweeps per frame and 0.3 ms on the fast Mac |

### Occlusion and layers

The crosshair is always visible. The ring and the dots are hidden by the world. The outline shows as a silhouette through cover. Draw the outline first, then the ring, then the crosshair, all after grading, fog and bloom.

## Open questions for the owner

The owner has not answered these. The first option is the one recommended.

**1. Aiming ahead of a running enemy (ask in TW4).** A Rapidash runs across an open field and you aim just in front of it with Water Gun.

1. The shot uses the Rapidash's distance when your crosshair is close to it. Leading works the same in a field or a cave. It costs some tuning time, and some recorded test matches must be redone.
2. The shot always meets the crosshair at one set distance for each move. This is the simplest to build, but attacks land slightly off at every other distance.
3. Leave it as it is. It costs nothing now, but shots miss more on open maps.

**2. Lobbed and area moves on Q and E (ask in TW5).** You want to drop Stealth Rock in a doorway.

1. Press Q to see the area, left click to use it, Q again to cancel. A setting lets experts skip straight to using the move. It costs one more setting to build and test.
2. The same, without the setting. It costs every player one extra click per use.
3. Q uses the move at once, with no preview. It is the fastest, but new players will waste moves.

**3. The arc of a lobbed move (ask in TW5).** You throw a rock over a wall.

1. Landing area plus faint dots while aiming. You can see whether the rock clears the wall. Players need a little less practice to master lobs.
2. Landing area only. It keeps more skill, but clipping the wall is a guess.
3. Dots in the practice range only. It costs a separate rule for the practice range.

**4. A big Pokémon hiding its own target (ask in TW7).** You play a 4 m Pokémon and its body covers the enemy you are aiming at.

1. Fade the part of its body near the crosshair. The camera stays the same. It costs a visual effect to approve.
2. Move the camera further to the side for big Pokémon. No fading, but the framing differs by size.
3. Do both. It costs the most time.

## Automated checks

- The feedback and the real attack agree on every recorded shot with no hidden enemy involved.
- Replay a match with the hidden enemies removed. The feedback is identical on every frame.
- Sweep the crosshair slowly past an enemy. The firing angle never jumps.
- Strafe past a pole, a fence and a doorway. The warning never flickers.
- Every signal is recognisable in greyscale and with reduced motion.

## Versions to compare

Build these as switchable versions on the same map. The owner plays them and chooses.

1. Crosshair only.
2. Crosshair with the bar.
3. Crosshair with the ring.
4. A permanent path line.
5. The full design.

## What is proven and what is not

- **Well supported by other games and player complaints:** warn when cover blocks the attack, match the real attack exactly, keep the crosshair still, avoid a second marker that is always on.
- **Certain by geometry, but the fix needs tuning:** the aim distance rule.
- **Not proven:** the ring as an addition to the bar. Remove it if the owner doesn't miss it.
- **Guesses:** every shape, size, colour strength and timing.
