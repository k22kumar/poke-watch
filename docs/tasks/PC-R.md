# PC-R: Pokémon collision, the real-life push (variant C)

**Type:** gameplay experiment. It merges behind PC's flag, `rules.collision.actors`, which stays off by default. It ends
"ready to play" (D20).

**Written:** 2026-12-03, main d39f60e.

**Assumes:** D34; D27; D20; task PC merged (094eb07; docs/tasks/PC.md, docs/COLLISION.md); D28 and task BR (`mass` and
`resistance` are balance values); `docs/DESIGN.md` "Active experiments" row PC.

## Goal

The owner's words (2026-12-03, `/design`, after reading how variants A and B treat weight):

> I want weight and amount of force applied to be accounted together similar to real life

The owner's answers of the same day (D34):
1. Approach: "Add a third version". Variant C is added beside A and B and played against A.
2. A charger that hits something much heavier: "Bounce back". Example: Charmander's Tackle into Snorlax bounces
   Charmander back. This amends the second half of PC's answer "Shove front one, stop".
3. What counts toward the push: "Weight, speed and move". The attacker's weight, the attacker's speed and the move's own
   strength all count, and the target's weight sets how much of that it takes.

Today: variant A shoves only a lighter target and stops dead against a heavier one. Variant B shoves every target by the
move's force alone and ignores weight. Both clamp light targets at the same `maxShove`.

## Hypothesis

In the owner's words: weight and force "accounted together similar to real life" make a hit feel physical.

## Scope

1. **A momentum response.** Add a drive to `CollisionResponse` that conserves momentum. The name is a D10 choice. It
   works as follows:
   - The attacker's momentum is its mass × (its speed into the contact + `k` × the move's knockback). `k` is a tunable.
     When the move has no knockback, only the speed counts.
   - The target's shove speed = (1 + `e`) × that momentum ÷ (attacker mass + target mass), ÷ the target's resistance,
     at most `maxShove`. `e` is the bounciness, a tunable between 0 and 1.
   - The attacker's speed along the contact afterwards = its speed × (attacker mass − `e` × target mass) ÷ (attacker mass
     + target mass). When this is negative, the attacker bounces back at that speed.
   - All numbers live in `rules.collision` (`src/rules/collision.ts`). The sim reads them, never literals.
2. **The bounce.** The attacker's bounce is knockback on the attacker, through the same path a shove uses on the
   target. It moves through walls and the navmesh like any knockback. A bouncing body that meets another body blocks
   there (the `knock` context), so nothing chains. It applies to the player and to enemy chargers.
3. **Preset C, `real`.** Add a third preset beside `mass` and `shove`. Its `dash` context uses the momentum response.
   Its `move`, `knock` and `other` contexts block and slide, as in A and B.
4. **The page.** `?collide=real` turns the flag on with preset C (`src/main.ts`). Add `real` to the `--collide` option
   of `scripts/stuckwatch.ts` and `scripts/perf-sim.ts`.
5. **Starting values.** Choose `e`, `k` and `maxShove` so that Tauros' Tackle, at its dash speed, gives these
   results (the owner's example, 2026-12-03):
   - Rattata (3.5 kg) is shoved fastest.
   - Geodude (20 kg) is shoved slower than Rattata.
   - Snorlax (460 kg) is shoved, slower than Geodude and faster than zero.
   - Charmander's Tackle into Snorlax bounces Charmander back, and Snorlax moves less than with Tauros' Tackle.
   Record the values and why under "Decided without asking" (D10).
6. **Probes** in `tests/collision.test.ts`, experiment probes only (PROCESS "Tests"):
   - Preset C runs when the flag is on with `preset: 'real'`, and it is deterministic.
   - The shove speed falls as the target's mass rises, with the attacker fixed.
   - A stronger move knockback gives a faster shove, with the masses fixed.
   - A much heavier target gives a negative attacker speed (a bounce), and a much lighter one does not.
   - No body ends inside another body or inside geometry after a shove or a bounce.
   - The probes pin the formula's direction (which way each value moves). They do not pin feel values.
7. **Records.** Update docs/COLLISION.md: the preset table gets C, and the responses table gets the new drive and its
   fields. Update "Play it" with `?collide=real`.

## Out of scope

- Variants A and B. Their behaviour does not change, and their probes still pass.
- Walking into a Pokémon. Ordinary movement blocks and slides in every preset.
- The exceptions (teammates, overlap, queue, flyers).
- An animation for the bounce.
- F199 (the crowd cost), F200, F201.
- The tile game (D8).

## Records to read

- docs/tasks/PC.md (all), docs/COLLISION.md (all).
- `src/rules/collision.ts` (`CollisionResponse`, `COLLISION_PRESETS`, `shoveSpeed`), `src/sim/contacts.ts`
  (`collidePlayer`, `collideEnemy`, how a shove becomes knockback), `src/sim/moves.ts` (`dashKnock`).
- docs/BALANCE_RULES.md (`mass`, `resistance`).
- ROADMAP D27 and D34.

## Open questions

- **Decide now:** none. The owner answered three questions on 2026-12-03 (D34).
- **Can wait:** the values of `e`, `k` and `maxShove`. The owner tunes them in the rule file after playing.
- **Needs play:** the three lines under "What to look for".

## Variants

- **C "real-life push"** (new): the momentum response, with the bounce.
- **A "mass decides"** (PC): the comparison variant.
- B "attacks shove" stays available.

## Flag

`rules.collision.actors`, off by default (PC's flag). `?mesh=range&collide=real` plays C. No new flag.

## What to look for

1. Tackle Rattata, Geodude and Snorlax. Does each push match how heavy the target looks?
2. Charmander's Tackle into Snorlax. Does the bounce-back feel right, or annoying?
3. Overall, which feels more like a real hit: C or A?

## Gate profile

`full`. Every flag-off hash stays as recorded. Run these flag-on gates by hand, as PC did (PC's D10 item 9), and give
their commands and results in the report:
- stuckwatch with both 3D flags on and `--collide real`: no new TRAPPED against the known list;
- navwalk with both 3D flags on and the flag on with preset C: passes on its known list.

Allowed missing gate: `holdplay` is "not built yet" (G2b writes it).

## Stop conditions

- A flag-off hash moves.
- A, B or any probe of PC changes behaviour.
- A new TRAPPED appears with the flag on.
- The bounce needs a change to a contract outside `src/rules/collision.ts`, `src/sim/contacts.ts` and the knockback
  path PC already uses.
- The starting values cannot meet the order in Scope item 5 with any `e` between 0 and 1.

## Lanes

Sim lane. Never run it beside another sim task.

## F-number note

Take the next free numbers across `main` and the branches in flight. On 2026-12-03 D34 was taken by this brief.

Set the row to its end state on the branch.

## The owner's answers during the build (2026-12-03, `/next-task`)

Two problems were found while measuring variant C on the 3D range. Both also affect variant A.

1. **A charge's hit misses a shoved Pokémon.** The dash's hit zone checks for targets 0.08 s after the dash starts, then
   every 0.3 s. With bodies solid, a shoved Pokémon has often left the zone before that first check. Measured: Tauros'
   Tackle into Rattata takes 0 health in A and C (47.6 with the flag off). The owner's answer: **"Hit at contact, all"**.
   The charge deals its damage once, at the moment it touches, in every variant (A, B and C). Nothing changes with the
   flag off. This amends "Out of scope: Variants A and B" for this one point.
2. **The hit's fixed push ignores weight.** The dash hit's own knockback is the same for every target, so in A Snorlax
   slides about 2.7 m from Tauros' Tackle although A does not shove it. The owner's answer for C: **"Weight push
   replaces it"**. In C, a charge that touches a Pokémon pushes it only by the momentum shove. A and B keep the fixed
   push. It is one value in the response table.
