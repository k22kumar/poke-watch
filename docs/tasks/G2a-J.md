# G2a-J: River Gorge, the first generated match map: the judges and the repairs

*2027-01-01 (D85): **stale, and the row is on hold** until stage 6, after G2a.*

**Type:** production implementation (foundation).

**Written:** 2026-12-06, main 1af5acd (`/design G2a brief`, the owner's answers recorded as D48).

**Assumes:**
- D48: the second of two tasks. It starts after the owner's walk of River Gorge (G2a). A layout problem found in that
  walk is fixed first.
- D13 as amended by D48, D31 (items 2 and 3).
- docs/WORLDGEN3D.md Q1(e), Q11 (3) to (5), Q12 (classes B, D and E, items 4 to 10), Q13 (items 2 to 10).
- G2a merged: the recipe, the template, `plan`, `check`, `embed`, the ladder without repairs, classes A and C, the
  curated seeds.
- docs/DESIGN.md rows "Hold" and "World generation".

## Goal

The generator judges each River Gorge layout and repairs what it can, so no side, perch, lane or route wins every time,
and fights have cover. The owner's words (2026-12-06): "Two tasks, walk after first". This is the second.

## Scope

1. **Sampling** (Q12.7), with no RNG: navmesh positions on a 1.0 m grid; viewer eye heights from the framing source
   (Q15(g)); the target end is the body; rays read `blocksShots`. Define "covered" and "exposed" once, and use them in
   every gate. Each gate is a pure function in `src/world` over (WorldModel, GenReport, `Probe`) (Q12.2).
2. **Class B, fairness** (hard; Q12.4). Under half-turn symmetry these are assertions:
   - the per-side walk time within 2 %;
   - equal item candidates, features and exposure to lethal liquid (the river counts).
3. **Class D, engagement and cover** (repair, then fail; Q12.5, with its starting values):
   - perch dominance, the counter position, the exposure rule, watch;
   - the longest lane (18.0 m), the exposed run, the chokepoint width;
   - spawn safety: spawns out of each other's sight;
   - the exclusive-access share: size-exclusive passages are reported, never capped (D31 item 3); the tertiaries' caps
     apply to capability routes, which are empty in layer 1;
   - the soil share and the overlay gain: reported (layer 1 has neither);
   - the unexpected-link rule (Q1(e)): a link the plan did not make fails when it bypasses a chokepoint or breaks
     fairness.
4. **Class E, design quality** (Q12.6).
   - On from the first map: strict dominance within one side's route set (Q12.6(b)), no strictly dominant route in the
     payoff proxy, no articulation node, at least 2 loops per side.
   - Report the distributions of the Pareto margins and the betweenness share over a seed batch. Their values and the
     switching-on of those gates are G2b's calibration (D13).
5. **The repairs** (Q13.3 to Q13.7):
   - The catalogue v1: `occlude`, `open`, `counter`, `prune` (prune cascades: Q13.4(b)).
   - A repair patches the IR, never the emitted model. It patches side A and derives side B.
   - Classes A, B and C are never repaired. The protected items of Q13.6 are never touched.
   - Use a fixed order and no RNG. A round must lower the failing-gate count, or the attempt ends. A repair that breaks
     a higher class ends the attempt at once. Layer 1 has one state, so the state matrix is that state.
   - Add up to 3 repair rounds per attempt to G2a's ladder.
6. **Curated seeds re-validated** with every gate (Q13.8). Replace a curated seed that now fails with one from the seed
   search. Its golden moves as a planned change, and the commit gives the reason (`gameplayHash: <reason>`,
   `scripts/hashrule.ts`).
7. **Reports** (Q12.10, Q13.10). A seed-batch harness writes one baseline JSON per recipe with the failures per gate,
   the repairs per seed, the first-attempt pass rate, the mean attempts and the fallback rate. G2b calibrates the CI
   thresholds; until then the harness reports.
8. **The plan picture** (G2a's) marks each class D finding and each repair on the seed it shows.

## Out of scope

- The calibrations of "Numbers that G2 measures or calibrates": G2b.
- The unclear-cover measure and class A's fit agreement: the map checker's step after SH4 (G0b N3; its brief comes from
  `/design`).
- States and features (layer 5), item candidates (no item system), the Hold's rules on a mesh map: later tasks.
- Any change to G2a's layout rules other than a fix the owner's walk asked for.

## Records to read

- docs/WORLDGEN3D.md Q1(e), Q11 (3) to (8), Q12, Q13; "Open items" ("Numbers that G2 measures or calibrates").
- docs/NATURAL_ENVIRONMENTS.md part 8 "The validation strategy".
- G2a's record (its D10 choices, the template, the ladder, the reports) and the owner's walk notes in docs/DESIGN.md.
- `src/world/gen/gates.ts`, `src/world/probe.ts`, `scripts/worldcheck.ts`.

## Open questions

- **Decide now:** none.
- **Can wait:**
  - A class D starting value that fails most seeds. Report the distribution, keep the starting value, and ask at the
    end with the numbers. G2b calibrates (D13).
  - A fallback rate above Q13.10's starting 5 % after the repairs. Report it with the failing gates. G2b calibrates the
    threshold.
- **Needs play:** none required. The Hold's play at G2b judges fairness with opponents. An optional walk: is there a
  spot that sees everything, or a long open lane with no cover?

## Gate profile

`world`. Every replay scenario prints "as recorded". A curated seed's golden moves only as named in scope item 6.

## Stop conditions

As CLAUDE.md. Also stop and report when:
- a gate passes only if a requirement is relaxed (Q1(c), Q13.2);
- a repair would have to touch a protected item (Q13.6) to pass a gate.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md).

Set the row to its end state on the branch.
