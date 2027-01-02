# Visibility

What decides whether a Pokémon is seen, sensed, targetable and hittable. Task VR (2026-12-02) wrote this record for the
owner's decision D26 (docs/ROADMAP.md "Owner decisions"):

> Keep visual rendering, Pokémon sensory detection, targeting eligibility and attack obstruction separate. Seeing a
> Pokémon through the third-person camera should not automatically mean that it can be targeted or hit.

The four layers below are separate concerns. VR made the rendering layer's rule data and changed nothing in the other
three. Where two layers share one rule today, the F-row is named.

## The layers

| Layer | The question | What decides it today | Where its rule and data live | What reads it |
|---|---|---|---|---|
| Rendering | What does the camera draw? | The body policy (below). Default `camera`: the depth buffer hides only what the world covers from the lens. | `src/rules/visibility.ts` `VISIBILITY` (the policy, the eye gate's rays, rate and fade, natural hiding's mark samples); `src/render/gate.ts` (`InfoGate`, `CameraGate`, `Visibility`) | `src/render/renderer.ts` (bodies, blob shadows, DOM marks, hit feedback, faints, reactions), `src/render/signalfill.ts` (the "hidden by the world" signals) |
| Sensing | What does a Pokémon or the AI detect? | Nothing tests it. Enemies always know where the player is: they follow the flow field toward the player at any range. A ranged enemy holds fire when the world blocks the line from 0.9 m on it to 0.6 m on the player. | No rule of its own; the ranged check is `src/sim/enemies.ts` (`W.sight`, the world's sight with foliage solid) | `src/sim/enemies.ts` |
| Targeting eligibility | What may a move or an assist pick as its target? | Aimed attacks: an enemy that counts (`enemyCounts`, TW4): the Pokémon's eye sees a point of its body past what blocks sight, leaves included, and the picture shows one. It decides the crosshair's state and the aim distance, never what an attack hits. Auto and assist casts: the nearest live enemy in reach (`nearestEnemy`), with no sight test. Device assist (magnetism): enemies near the aim line, and with the device's `los` policy only those that count (`assistSees`). | `src/sim/moves.ts` (`nearestEnemy`, the magnetism loop), `src/sim/aim.ts` (`enemyCounts`, `assistSees`); tunables `rules.aim.sight`, `rules.aim.assist`, `rules.aim.deviceAssist`, `rules.combat.mode` | `src/sim/moves.ts`, `src/sim/bot.ts` |
| Attack obstruction | What stops a shot? | The world along the attack's own way from its origin on the Pokémon (docs/THIRD_PERSON.md "Aiming and attacks"), under the attack cover policy (`combatFlags`: foliage is open unless `rules.aim.foliageCover`; wall props solid to their tops). `needs.room` is the clearance a move wants, 0 today. | `src/sim/aim.ts` (`combatFlags`, `resolveSpatial`, `originPoint`), `src/sim/attacktrace.ts` (the paths), `src/sim/attackcheck.ts` (the crosshair's check), `src/sim/moves.ts`, `src/sim/effects.ts` (projectile sweeps) | the sim |

None of these layers reads another's answer. A Pokémon the camera draws may still be out of a move's reach or behind
the shot's cover, and a Pokémon behind a rock may still be hit by an area move.

## The rendering layer

### The body policies

| Policy | The body | Its blob shadow | Its marks |
|---|---|---|---|
| `camera` (natural hiding, the default, D26) | Always drawn whole. The card is depth-tested against the world in the scene pass, so a rock hides exactly the part behind it. No fade. | Always drawn (a ground decal, depth-tested). | Shown while any part of the body is in view from the lens; hidden when all of it is behind the world (owner, 2026-12-02, VR answer 1). |
| `eye` (anti-peek, optional) | Drawn only while the player's eye sees it (CL-Q7's two thin rays from the eye, the top then the centre); a hidden body fades out and back in over 0.1 s (D16). | Fades with the body. | Fade with the body. |

The marks are the I2c kinds whose occlusion rule is "hidden by the world" (the Raider tag, an enemy's status), the hit
sparks and damage numbers, and the faint, callout, reaction and ring effects on enemies (docs/RENDER3D.md "Signals
(I2c)"). Attack warnings and attacks aimed at the player are always visible under both policies (CL-Q7).

**Picking a policy.** The dev parameter `?vis=eye` picks the anti-peek gate for a playtest; `?vis=camera` or no
parameter is natural hiding. The default is `VISIBILITY.body`. Which policy human matches use (T2) is open; the table
keeps both.

### Natural hiding's mark test

The marks need a yes or no per enemy that matches what the depth buffer draws. `CameraGate` casts segments from the lens
(the camera's position this frame) to sample points on the enemy's camera-facing card, in order, and stops at the first
clear one. The samples are `VISIBILITY.camera.samples`: across as a fraction of the body radius along the view's right,
up as a fraction of the body height. The segments use the world's line-of-sight kinds with foliage open and wall props
solid to their tops (the leaves of a bush or the tall grass show a mark through them). The rate (each in-view enemy every
4th frame, one coming into view on its first frame) and the 0.1 s ease are the eye gate's.

Measured on the 3D range (`tools/vischeck.mjs`): the range's Snorlax slid out from behind the 3.70 m rung of the cover
ladder in 0.25 m steps. With the first five samples (centre, top, ±0.9 radius, near the feet) and the partner 8.5 m
from the rung, the marks stayed hidden at steps where 2.6 % and 8.6 % of the open body drew (the sprite is wider than
the radius). With the samples at ±0.6, ±1.2 and ±1.5 radius and the sides at 0.2 and 0.8 of the height added (13 in
all), they show from 2.6 % there, and in the gate's pose (the partner 4.5 m from the rung) at every step where any of
the body draws (the least, 254 pixels, 1.4 % of the open body); they hide at the three steps where none draws. A hidden
enemy costs all 13 segments each time it is tested; a seen one stops at the first clear sample.

### The card against a wall

A camera-facing card stands at the body's centre, and the sprite can be wider than the body radius, so its edge could
cut into a wall the Pokémon stands against. Checked on the 3D range with Snorlax (radius 0.83 m) touching the 3.70 m
rung's east face, from the front, the side and a grazing angle (`tools/vischeck.mjs wall`): the card draws whole in
every view, and no part is cut. No fix was needed.

### The check

`tools/vischeck.mjs` (headless Chrome on the real GPU, as `tools/range3d.mjs`):
- `check` (the `vis-3d` gate in the `render` profile): under natural hiding, at every step where the wall hides 15 % to
  85 % of Snorlax, the visible part draws at full opacity (the share of 4 × 4 blocks it fills whole is at least 0.6 of
  the open body's; a dissolving body discards a pixel of every 4 × 4 block at any fade), and its marks show; behind the
  wall's middle nothing draws and the marks hide. `--eye` also prints the sweep under `?vis=eye`.
- `same --ref <index.html>`: the sweep's frames under `?vis=eye` against the same frames on another build with no
  parameter: every byte equal. Run on VR against `main` at `c43b8d1`: 4 of 4 frames identical.
- `wall`: the frames of the card against a wall.

Measured on VR's build (2026-12-02), in the gate's pose: under natural hiding the visible part of Snorlax draws from the
first step it clears the wall (1.4 % of the body) onward. Under the anti-peek gate nothing of it draws until the step at
x −43.25, including the step before it, where the camera sees all of Snorlax: the eye's
rays start from the partner, not from the lens, and still meet the rung. That is the owner's Snorlax report (docs/tasks/VR.md "Goal").

## Shared rules (found by VR)

- **F191.** Targeting and obstruction share the attack cover policy: device assist's `los` (`assistSees`) uses
  `combatFlags`, the shot's own rule. Auto and assist casts pick the nearest enemy with no sight rule at all.
- **F192.** Sensing and obstruction are one test: a ranged enemy's "can I see the player" is its line of fire
  (`W.sight`, foliage solid), and nothing else senses.
- **F193.** Under the `eye` policy, rendering uses the shot's sight test (`eyeSeesPoint`: `MASK.los` under
  `combatFlags`), as CL-Q7 designed it. With `rules.aim.foliageCover` on, foliage would hide a body as it stops a shot.

## Status plates and the dream view (D60, 2026-12-21)

- Status plates and their badges hide with the body (docs/STATUS.md R40).
- The dream view of a sleeping or resting Pokémon shows a disturbance only with a valid sensory basis. It is not a
  wallhack, and a bot receives the same information as a player (R34, R36).
- The sleeper's sensing model would be the game's first sensing model (F192). It goes through `/grilling` before it is
  built (R37).

## Perception and knowledge (D83, 2027-01-01; parked, not built)

- docs/PERCEPTION.md is the direction for the sensing layer. The table above still says what the game does today.
- The four layers stay separate. What only the camera shows makes no detection, no map information, no targeting assistance
  and no shared knowledge. The camera and natural hiding do not change.
- It would replace what F192 describes, and it needs an answer to F191 first. Whether the sleeper's sensing (D60) uses it
  is open.

## Decided without asking (D10)

Each is undoable without moving a recorded decision, a contract or a shipped baseline, is covered by a test or gate,
and has a measurable result.

1. **The dev parameter is `?vis=camera|eye`.** Anything else gives the default. Alternatives: `?visibility=` (long for
   a playtest URL), `?peek=` (names only the optional rule). Test: `tests/visibility.test.ts` (the parsing).
2. **The table is a standalone constant, `VISIBILITY` in `src/rules/visibility.ts`**, as `SIGNALS` is, not a field of
   `ctx.rules`. Why: it is render only, so it cannot reach the sim or a replay hash. Alternative:
   `rules.render.visibility` in `defaults.ts`, inside the sim's rules object that the hashed configs carry. Gate: the
   replay checksum (16 of 16 as recorded).
3. **Natural hiding's marks are decided by 13 segments from the lens** to points on the card (`VISIBILITY.camera.samples`),
   foliage open, wall props solid to their tops. Numbers: 5 samples missed slivers of 2.6 % and 8.6 % of the body; 11
   missed 2.6 %; 13 show the marks at every measured step where the body draws (the least, 254 pixels, 1.4 %) and hide
   them at every step where none draws. Alternatives: a GPU occlusion query per enemy (exact, but asynchronous, a frame
   late and different per backend); a depth-buffer readback (a GPU stall every frame). Gate: `vis-3d`.
4. **The marks keep the eye gate's rate (every 4th frame) and its 0.1 s ease.** Why: a sample that flickers at a cover's
   edge then eases instead of popping, and the cost per frame stays a quarter pass, as the eye gate's measured cost.
   Alternative: test every frame with no ease (4× the segments, and a pop at every flicker). Test:
   `tests/visibility.test.ts` (the staggered tests, the ease).
5. **The pixel check is a gate** (`vis-3d` in the `render` profile, judged by its `ok` lines), not a one-off capture.
   Why: the default stays checked by every render task. Alternative: a capture in the report only. Cost: about 3 s on the
   render profile's wall time.
