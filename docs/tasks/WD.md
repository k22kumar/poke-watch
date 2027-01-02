# WD: water depth, movement in water and pushes into it

- **Type:** gameplay experiment.
- **Written:** 2027-01-01, main c65b659.
- **Assumes:** D79, D58, D72, D15, D20, D22; WORLDGEN3D Q9 (1, 2, 3, 4, 5) and Q21.6; the `docs/DESIGN.md` rows "Water" and "Hazards".

**Do not start before the sparring partner is done** (the owner, 2027-01-01: "Follow the established development order and complete the sparring partner first").
It is in the strategy plan approved on 2026-12-31 and had no ROADMAP row when this brief was written.
*2027-01-01 (D85): the sparring partner is row SP. WD comes in stage 3, after MK, which gives every push its maker.*

## Goal

Water of different depth changes how each body moves, and a push into deep water is a strong play that the other side can answer.

The owner (2027-01-01): "prototype water depth, immersion, locomotion transitions and displacement into water using the training range.
Implement these behaviours through the intended long-term water and locomotion architecture rather than pond-specific logic."

## Scope

1. **The water query.** One question to the world for a point: the depth, the surface, the bed and the liquid. It answers from the map's liquid
   volumes now. Ground cells (W3) can answer it later with no change for its callers. No rule of this task reads a pond.
2. **Wading.** In water where a body still has its footing, it stands on the bed, not on the surface.
3. **The movement penalty** of W5: none in shallow water, then a smooth, bounded factor from immersion and the body's capabilities.
4. **Floating.** Out of its depth, a body floats at the surface. Going from wading to floating and back is smooth, with no jump in height or
   speed.
5. **Deep-water health loss** by depth, for a body that does not survive there. Who is slowed and who loses health: the table of
   docs/elements/WATER.md section 4.
6. **Pushes.** A push carries a body into the water by the force rules of today. The sim records who pushed.
7. **Getting out.** A body can leave by every bank the map allows. An enemy or the sparring partner heads for an exit.
8. **Cues.** Placeholder cues for: wading, floating, losing health, safe.
9. Everything applies the same way to the player, the targets and the sparring partner.

## Out of scope

- Puddles, flow, changing levels, wetness, rain, fire, electricity, ice (docs/elements/WATER.md section 6).
- Diving and breath. Currents. Lava's rules, except that they must keep working.
- Splashes, ripples and wakes (WR). What a push into water scores.

## Data

Extend these tables. Names are proposals.

| Value | Table | Start |
|---|---|---|
| The switch | `rules.hazards` | off |
| Immersion where the penalty starts; where a body floats | `rules.hazards`, the water row | leg height; 0.5 of the body height (Q9.1) |
| The penalty's curve and its bound | the same | tuned in the task; today's factor is 0.75 |
| The health loss by depth; the time to a knock-out at full rate | the same | 8 s, provisional (owner, 2027-01-01) |
| The factors of each movement capability | `src/rules/traversal.ts` | none for a full swimmer |
| Who swims by its body | `src/rules/profiles.ts` (species rows; the default from the Water type goes) | the 24 Water types of today |
| Which moves lend it, and how much (no slow; no health loss) | `rules.hazards.water`, in place of `safeMoves` | Surf, Dive: both; Waterfall, Whirlpool: no health loss only |

## Records to read

docs/elements/WATER.md sections 3 (W3, W4, W5), 4, 5 and 8. docs/ELEMENTS.md "Where properties come from". docs/WORLDGEN3D.md Q9 and Q21.
docs/HAZARDS.md "Liquids". docs/LOCOMOTION.md "Capabilities" and the resolvers. docs/COLLISION.md. ROADMAP F25, F290, F294.

## Open questions

- **Decide now:** none. The owner answered who can swim on 2027-01-01 ("b": the body, and a move can lend it).
- **Can wait:** what a push into water scores. The sim records the pusher, so both answers stay open.
- **Note (2027-01-01, D82):** EP1 stands on this task and needs a wading body that can jump. Today no exposed body in a liquid can
  (`rules.hazards.water.jump`). Record what this task makes of the jump.
- **Needs play:** the four questions below.

## Hypothesis, variants, flag

- **Hypothesis:** depth is easy to read, each body's limits make sense, and a push into deep water feels strong and fair.
- **Flag:** the switch above, off by default. Off is today's rule (docs/HAZARDS.md).
- **Variants:** today; on; on with half the health loss.
- **Faked:** the cues, and no water drawn on the body.

**What to look for:**
1. Can you tell before you step in whether your Pokémon will wade or float? Try Caterpie, Charmander and Tauros.
2. Does the slow grow in a way that feels natural, with no sudden change?
3. After a push into deep water, do you have a real chance to get out?
4. Do you use the pond on purpose against the sparring partner?

## Checks

- Switch off: every replay "as recorded".
- One new replay scenario with the switch on: wade, float, leave, and a push into deep water. The same input gives the same hash twice.
- Tests hold relations, not tuned values (D22): more immersion never makes a body faster; water below the legs changes nothing; a taller body
  keeps its footing deeper; a hovering body is not affected; the speed has no step at the float threshold; a body that survives loses nothing;
  a body with only a partial move is slowed and loses nothing; a lent capability ends when the move leaves the move set.
- The pond's three depths on the range (0.30 m, 0.95 m, 3.00 m), with a body of every size class.
- No code of the rule names a map, a pond, a species or a move.

## Gate profile

`movement`.

## Stop conditions

- A replay moves with the switch off.
- Wading needs a change of `MODEL_VERSION` or of a map's `gameplayHash`.
- The water query cannot serve ground cells later without changing its callers.
- `perf-sim-mesh-50` fails with the switch on.

F- and D-numbers: take the next free ones across `main` and the branches in flight. Last seen: F374 and D79.

Set the row to its end state on the branch.
