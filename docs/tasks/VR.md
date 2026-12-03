# VR: Visibility rules: natural hiding by default

**Type:** production implementation. The owner set the default on 2026-12-02 (D26). It shows in the 3D view, which is
behind `?mesh=range` until X1a.

**Written:** 2026-12-02, main 1ad9277.

**Assumes:**
- D26.
- WORLDGEN3D CL-Q7, as amended by D26: the information gate becomes an optional rule.
- D16: the gate's fade stays for the optional rule.
- I2c owner answer 1 (2026-12-02): marks on an enemy hide with its body.
- `docs/DESIGN.md` Visibility row.

## Goal

The owner's words (2026-12-02, after playing `?mesh=range`):

> When slowly moving behind a rock, the target sometimes disappears completely even though part of its body should
> still be visible. For example, when observing Snorlax from a short distance, I slowly moved to the left of a rock.
> When approximately half of Snorlax's body became obstructed, its entire model appeared to fade out and disappear.
>
> - Obstacles should obscure only the portions of the target that are physically behind them.
> - Any unobstructed portion of the target should remain visible, even if it is only a small sliver of its body.
> - The target should not fade out or disappear entirely because it is partially obstructed.

The owner's decision (2026-12-02):

> Use natural hiding as the default. Environmental geometry should physically obscure only the parts of a Pokémon that
> it obstructs from the camera's perspective. Pokémon should not artificially disappear because the player's Pokémon
> cannot see them.
>
> Retain anti-peek as an optional, configurable rule so I can test different visibility behaviours during PvP
> playtesting.
>
> Keep visual rendering, Pokémon sensory detection, targeting eligibility and attack obstruction separate. Seeing a
> Pokémon through the third-person camera should not automatically mean that it can be targeted or hit.
>
> Make the visibility rules data-driven and configurable rather than hardcoding a permanent design decision.

**The cause today:** `src/render/gate.ts` (I2b, CL-Q7) draws an enemy only while two thin rays from the player's eye
reach it, one to the top and one to the centre. When both are blocked, the whole body fades out over `GATE.fade`. Half a
Snorlax behind a rock blocks both rays.

## Scope

1. **A visibility table in `src/rules/`.** It holds the body-drawing policy:
   - `camera`, the default: the depth buffer hides only what is behind geometry from the lens.
   - `eye`, today's anti-peek gate. Its rays, rate and fade move from `GATE` into the table.

   A dev URL parameter selects the policy for playtests. Its name is a D10 choice.
2. **Natural hiding.** The enemy's card is depth-tested against the world, so only the hidden part is hidden. No body
   fades because it is partly hidden. Check the card against geometry right behind or beside the enemy: a camera-facing
   card can cut into a wall it stands against. Record the fix if one is needed.
3. **Signals.** The "hidden by the world" marks follow their body's visibility under the active policy (I2c answer 1).
   Under `camera`, how a mark hides is an owner question (below).
4. **Four separate layers, recorded.** Write `docs/VISIBILITY.md`. For each layer, name what decides it today, where its
   rule and data live, and what reads it:
   - rendering: what the camera draws;
   - sensing: what a Pokémon or the AI detects;
   - targeting eligibility: what a move or an assist may target;
   - attack obstruction: what stops a shot (the eye check, F51, turns on at X1a).

   Make the rendering layer's rule data. Do not change sensing, targeting or obstruction behaviour. Name any place where
   two layers share one rule today as an F-row.
5. **The check.** In the Snorlax pose, with half the body behind a rock, the visible half draws at full opacity. Prove it
   with a pixel check in the `range-3d` style. Under the `eye` policy, frames stay byte-identical to today's.

## Out of scope

- Behaviour changes to sensing, targeting or attack obstruction.
- The camera (task CT).
- The ground aim circle (task AR).
- The tile game (frozen, D8).

## Records to read

- docs/WORLDGEN3D.md CL-Q7 (as amended) and Q23.
- docs/CAMERA.md "Camera peek".
- `src/render/gate.ts`.
- docs/RENDER3D.md "Signals (I2c)".
- docs/tasks/I2c.md (owner answer 1).
- `src/render/three/passes.ts` (how the signal scene draws).
- `src/render/three/billboard.ts`.

## Open questions

- **Decide now (ask the owner in one batch, before code, with frames):** under natural hiding, how does a mark on a
  partly hidden enemy (its outline or tag) behave? The recommended answer: it shows while any part of the body is
  visible from the camera, and hides when all of the body is hidden. The other answer: the mark is cut by the rock
  exactly like the body.
- **Can wait:** the anti-peek default for human matches (T2). The table keeps both policies.
- **Needs play:** the owner repeats the Snorlax walk. Look for: the visible part of the body always shows, and nothing
  fades out unless it is fully behind something.

## Gate profile

`render`. Every replay and golden stays as recorded (render-only).

## Stop conditions

- Any replay hash moves.
- Natural hiding needs a change to sensing, targeting or obstruction.

## Lanes

Render lane. It edits `src/render/signalfill.ts`, so run it before or after AR, never beside it.

## F-number note

Take the next free numbers across `main` and the branches in flight. On 2026-12-02 they were F176 and D29.

Set the row to its end state on the branch.

## The owner's answers (2026-12-02)

1. **Marks on a partly hidden enemy, under natural hiding:** "Show while any part shows". The damage numbers, hit
   sparks, status icons and Raider tag over an enemy show as long as any part of its body is in view from the camera,
   and hide when all of it is behind the world. (Asked with the example of Snorlax half behind a rock, hit on its visible
   half for 42; the other answer, "cut by the rock", was not chosen.)
