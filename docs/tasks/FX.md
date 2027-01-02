# FX: the aiming repairs

- **Type:** production implementation (sim).
- **Written:** 2027-01-01, main df6a4b1.
- **Assumes:** D66, D70, D80, D81, D85; docs/THIRD_PERSON.md "Aiming and attacks"; HB2 is merged, and the owner has checked it in HB-V part B.
- **Model:** Opus 5.6 at effort high. **Second reader:** before the merge, Sonnet 5.6 also reviews the branch. It lists only faults that a player would notice, also small ones.

**Do not start before** the owner's verdict on HB2 (HB-V part B). That verdict can change the code that this task repairs.

## Goal

The crosshair tells the truth, and a shot goes to the crosshair, also with an enemy close beside you. Every later fight is judged through this crosshair.

## What is known

The strategy report found five aiming faults. HB2 then rewrote the aiming code. All five recipes ran again on df6a4b1: [docs/research/fault-recipes.md](../research/fault-recipes.md).

| Fault | On df6a4b1 |
|---|---|
| 1. Red for a far enemy when something nearer stops a charge | gone |
| 2. "Blocked" on a ramp, but the charge hits | gone |
| 3. Homing and draining moves over a low wall | gone in all 72 cases; the opposite case with a low kerb did not run |
| 4. "Blocked" at empty sky near the edge of the map | still there |
| 5. An enemy close beside you throws the shot 12 to 46° up | still there |

## Scope

1. **First step:** run `node --import tsx docs/research/prototypes/aim-fault-recipes.mjs` on the current `main`, and the kerb case of fault 3. Write down the results and the places in the code.
2. **Repair 4.** Empty space shows the plain crosshair. The edge of the map is not an obstacle that a player sees.
3. **Repair 5.** An enemy beside the Pokémon, and not under the crosshair, does not throw the shot up. The launch stays within TW4's marks: at most 3° for a turn of 1°, and no step. A close attack of a big Pokémon still
   hits the enemy next to it.
4. **A test for each of the five.** The tests for 4 and 5 fail before the repair. The tests for 1, 2 and 3 pass on today's code and guard HB2's repair.
5. If the first step finds one of 1 to 3 again, repair it too.

## Out of scope

The width of Water Gun (F375). The cost of predicting a charge (F378). The look of the crosshair (TW7). Any pull of a shot toward an enemy. Hit shapes. The two drawing faults (DF).

## Data

- Repair 5 may need a distance or an angle under which a near enemy no longer sets the aim distance. It belongs to `rules.aim`, beside the values of the distance rule.
- Nothing else.

## Records to read

- docs/research/fault-recipes.md sections 1 to 5.
- docs/tasks/TW4.md "Pass marks", "The pass marks", "Where it departs from the brief"; docs/tasks/HB2.md "Record".
- ROADMAP D66, D70, D80, D81; F355, F356, F378, F379.
- `src/sim/aim.ts` (`aimDistance`, `consider`), `src/sim/attacktrace.ts`, `src/sim/attackcheck.ts`, `tests/attackaim.test.ts`, `tests/aimdistance.test.ts`.

## Open questions

None that the owner must answer before the start.

## Done when

1. All five recipes give the right answer, and each has a test.
2. The crosshair and the attack agree in every recorded case, and TW4's marks hold as they do today.
3. Every replay prints "as recorded", or only repair 5 moved one. Then the commit names the replay and the reason.

A feel check in the report: an enemy close beside you, and the crosshair on the ground.

## Gate profile

`movement`.

## Stop conditions

- A repair contradicts one of the owner's aiming answers (D66, D70, D81).
- A replay moves that repair 5 does not explain.
- Repair 5 cannot hold TW4's marks and the distance rule of D66 together.

**A safe place to stop:** after any one fault, with its test and its repair.

F- and D-numbers: take the next free ones across `main` and the branches in flight.

Set the row to its end state on the branch.
