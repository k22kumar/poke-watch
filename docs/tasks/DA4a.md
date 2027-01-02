# DA4a: move numbers as rows

*2027-01-01 (D85): **stale, and the row is on hold.** RW takes the parts that it needs: the ten unused fields and the numbers of each move. Other numbers move when a row uses them. Read this file as input for RW's
brief.*

**Type:** engineering refactor. Every scenario prints "as recorded".
**Written:** 2026-12-31, main 6ccf1a6.
**Assumes:** D72, D22, D66, D70; docs/DATA.md; DA2 is merged.

## Goal

Every number that shapes a move is a value the owner can find and tune, so TW5 can work on how shots feel without
editing code.

## Scope

1. **First commit: tests on the old code** of each move kind that the replays do not play. Count what the scenarios
   cover before you write them (`tests/fixtures/scenarios.ts`, the coverage counters).
2. **Then one commit per kind.** Move the numbers of `src/sim/moves.ts` and `src/sim/effects.ts` that a player can
   feel to fields of `rules.archetypes.<kind>`: about 100 (estimate; the list is A8 in
   docs/research/data-architecture.md). TW4 and HB change these files first: read them again. Examples: the dash's
   divisor `2.2` and its tick `0.08`; a buff's +30 % and +20 %; the lob's arc and scatter; the homing turn; the
   boomerang's return; the chain's falloff; the spreads.
3. **A move may differ from its kind** by data: an optional value per move that wins over the kind's value. Put it
   where a tuning profile can reach it (the rules tree).
4. **One name per fact.** Where a literal repeats a rule (`spawnGuard`, the shot's reach, the snap distance), read the
   rule. Only where the two are equal today.
5. Units, limits and reasons beside each new value. docs/HEROES.md and docs/DATA.md follow.

## Out of scope

- Any change in play. F361 (the dash's divisor) stays as it is and is asked in the report.
- Abilities (DA4b), statuses, coats and reactions (ST), ground states (I4), pushes and bodies.
- New behaviour of shots, and the landing outline (TW5).

## Data

About 100 values, all in `rules.archetypes`.

## Records to read

docs/DATA.md section 8; docs/research/data-architecture.md A8, 3.5 and 6; docs/tasks/TW4.md; docs/HEROES.md; the brief
of TW5 if it exists.

## Acceptance

- The report lists each number left in `moves.ts` and `effects.ts`, with the reason.
- The tests of the first commit pass on the old code and, unchanged, on the new code.
- A test gives one move its own value and leaves the other moves of its kind alone.
- The count of content-name comparisons in `src/sim/` does not rise.

## Open questions

- Decide now: none.
- For the owner, in the report: F361. A dash attack deals less than half of its number since it hits only once. Keep
  the damage as it plays, or give it back?

## Gate profile

`movement`.

## Stop conditions

- A replay moves. Keep the arithmetic: a value that divides stays a divisor. Keep every random draw and its order.
- `perf-sim-mesh-50` fails.

## Order

After DA2, beside DA3a, before TW5. Simulation lane: not beside another simulation task.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state on the
branch.
