# STM: stamina, one pool of 12 for the dash and the Guard

*2027-01-01 (D85 item 3): **stale.** STM moves to stage 4. It waits for the sparring partner (SP) and for longer fights (FLN). The order in the note of 2026-12-31 below no longer holds. Refresh this brief with D84 and the
record of SP0 before the task starts.*

**Type:** gameplay experiment.
**Written:** 2026-12-30, main 2ce722d.
*2026-12-31 (D77): the owner's verdict on HC is keep, so this task's condition is met. It runs after HC-P (both change
`src/ui/splitmodel.ts`) and HB, before DA2 (the owner: "Right after those two"), on the split HUD without a flag for the HUD. The owner on the maximum: "stamina i hope is data driven so I can adjust if
needed the max amount of the bar". The first row of the table below is that number: any value, not only a multiple of a dash.*
*2027-01-01 (D84): one shared bar or separate charges is open again until the owner has played. Re-check this brief before it starts: it may
also need the setting "shots cannot use the last dodge's worth of stamina" and a block that covers the front only (docs/COMBAT_RULES.md).*
**Assumes:** D65, D68; docs/COMBAT_RESOURCES.md 3.4 and 3.8; HC is built and the owner has judged it.

## Goal

Stamina with real prices, each one a number the owner can change, on the bar that HC built.

The experience: "having to choose between dodging and blocking makes fights better" (D65). The owner (2026-12-30), after the trial
through the rule file: likes that the dash and the Guard share one resource. And: "Keep these mechanics flexible and configurable to
support future experimentation. Do not treat the current design as final."

## Scope

1. **The values**, in `src/rules/` and as balance-rule values (docs/BALANCE_RULES.md), so each can differ per Pokémon and changes in a
   running match:

| Value | Start | From |
|---|---|---|
| Stamina at full | 12 | the owner |
| Price of a dash | 4 | the owner: three dashes |
| Price to start a Guard | 4 | the trial: one charge |
| Price to hold a Guard | 2 per second | the trial: one charge each 2 s |
| Refill | 0.4 per second | the owner: ten seconds for one dash |
| Pause before the refill, after spending | 0 s | the trial |
| Refill while holding a Guard | yes | the trial; the switch is there to try "no" |
| This Pokémon can dash | yes | the owner: "independent Dash and Guard availability for each Pokémon" |
| This Pokémon can guard | yes | the same |

2. **The rules.** A dash or a Guard starts only with its full price. Holding a Guard drains smoothly, and the Guard ends when the bar is
   empty. An empty bar stops only what costs stamina: never a stun, a slow or a weakness. A price of 0 makes an action free.
3. **Moves can carry a stamina price** as data. No move has one yet.
4. **A Pokémon that cannot dash or cannot guard:** its button does nothing, its line does not show on the HUD, and the marks and the
   stripes follow docs/COMBAT_HUD.md section 4.
5. **The rule file.** With the flag on, `dash count` and `dash recharge` have no effect and print a warning that names the new values.
6. The bots read the same values.
7. docs/COMBAT_RESOURCES.md, docs/BALANCE_RULES.md and docs/CONTROLS.md: what was built.

## Out of scope

The look of the bar (HC). The full charge, Break and evolving (BKT). Which Pokémon lose the dash or the Guard: the owner chooses, in
the rule file. How much damage a Guard stops.

## Records to read

docs/COMBAT_RESOURCES.md. docs/BALANCE_RULES.md. docs/COMBAT_HUD.md section 4. `src/sim/player.ts`. ROADMAP F339.

## Hypothesis, variants, flag

- **Hypothesis:** one bar with separate prices makes the choice between dodging and blocking matter in a fight.
- **Flag:** `?stamina=1`, off by default. **Variants:** the values above, through the rule file.

**What to look for:**
1. Do you ever hold back a dash because you may need to block, or the other way round?
2. Is the wait for one dash too long, right or too short?
3. Does holding a Guard feel worth its price?

## Pass marks

- Flag off: every replay prints "as recorded".
- Flag on, with the start values: in the same scripted input the dashes happen on the same ticks as with the trial's rule
  (`dash count` 3, `dash recharge` 10). The report gives the difference for a held Guard, which now drains smoothly instead of in steps.
- A held Guard ends (closes F339 under the flag). Each value has a test that changes it. A new replay scenario covers the flag.

## Open questions

- Decide now: none.
- Needs play: every number; whether the refill should stop during a Guard; which Pokémon lose an action.

## Gate profile

`movement`.

## Stop conditions

A flag-off replay moves. The start values cannot give the trial's dashes.

## Order

Sim lane. After the owner's verdict on HC. Not beside another sim task.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state on the branch.
