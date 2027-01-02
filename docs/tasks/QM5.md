# QM5: the same proof for less work in the suite

- **Type:** engineering refactor (tests, fixtures and check scripts only). Every scenario prints "as recorded".
- **Written:** 2027-01-01, main df6a4b1.
- **Assumes:** D63, D75, D22, D85; docs/LOAD_AUDIT.md findings 11 and 12; QM1, QM2, QM6 and QM7 are done.
- **Model:** Sonnet 5.6 at effort high.

## Goal

One run of the test suite does about a sixth less work and proves the same. Every task runs the suite many times.

## The one rule

**Every test, every case and every assertion stays.** Only the setup changes: what is read, built, parsed or freed, and how often.

## Scope

Measured or estimated by the load audit. Take them in this order, one commit each, with the CPU-seconds before and after:

| # | What repeats | Where | Estimate |
|---|---|---|---|
| 1 | An 80 m map for scenes of 13 to 30 m. Give each scene a map that fits it | `tests/fixtures/testmaps.ts` and its callers | 35 s |
| 2 | The camouflage lint makes one helper function again for every pixel | `labLin` in `scripts/lib/rangelint.ts` | 5.2 s of one file's 8.1 s, measured; 30 s over the suite, with the repeats for each tone |
| 3 | One mesh built 900 times | `tests/rig3d-aim.test.ts` | 22 s |
| 4 | Three files of 1 MB read and parsed 3,267 times | `tests/envplants.test.ts` | 19 s |
| 5 | Seven replay scenarios that run 28 times, where 13 runs carry every assertion | the replay tests | 14 s |
| 6 | 33 of the 64 test files that build a run never free it. Use `disposeRun(ctx)` | the files that the count names | memory, not time |

- The estimates overlap. The audit expects 90 to 110 of 579 CPU-seconds in all.
- HB2 and CC added tests after the audit. Count again first.
- A smaller map must not change what a test sees: the same distances to walls and edges, and the same result.

## Out of scope

Product code: `src/` stays as it is. Navigation meshes kept for the life of a process (QM9). The number of workers. Fewer or weaker tests. The gate runner.

## Data

None.

## Records to read

- docs/LOAD_AUDIT.md "How to measure again", findings 11 and 12, "Navigation builds (S2)", "The camouflage lint (finding 11)".
- docs/TESTING.md.

## Open questions

None.

## Done when

1. The list of tests, by name, is the same before and after, and every one passes. The report shows the comparison.
2. For each changed file, a deliberate fault in the code still turns the same tests red. One fault for each of the items 1 to 5 is enough. Do not commit it.
3. The camouflage lint gives the same numbers to the last digit.
4. The report gives the CPU-seconds, the wall time and the peak memory of a whole run before and after, measured the same way, in three runs each.
5. Every replay prints "as recorded".

If the saving is under 60 CPU-seconds, say why. Do not force it.

## Gate profile

`base`. If a changed script belongs to a gate of another profile, run that gate once too.

## Stop conditions

- A saving would need a removed case, a weaker assertion or a change in `src/`.
- A test gives another result on a smaller map. Put its old map back and name the test.
- A test looks wrong. Tests are the spec.

**A safe place to stop:** after any one item.

F- and D-numbers: take the next free ones across `main` and the branches in flight.

Set the row to its end state on the branch.
