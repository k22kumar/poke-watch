# Task briefs

One file per task, `docs/tasks/<ID>.md`. The claude.ai project (the planner) writes briefs here directly (D19), and so
does `/design` (D21). The next `/next-task` run commits a brief that is not committed yet. `/next-task` refuses a task
whose brief is missing or stale (D24). The rules for each work type are in `docs/PROCESS.md`.

## What a brief holds

Write the parts in this order:

1. **Type**: design hypothesis, technical investigation, gameplay experiment, production implementation, engineering
   refactor, or docs only (`docs/PROCESS.md` "Work types").
2. **Written**: the date and the `main` commit the brief was written against (`2026-11-28, main 02291ca`).
3. **Assumes**: the decision ids (D-numbers, WORLDGEN3D or pivot Q-numbers) and `docs/DESIGN.md` entries the brief
   rests on. `/next-task` and the reviewer check that each is still in force.
4. **Goal**. For gameplay work, add the experience goal in the owner's words.
5. **Scope**: what the task builds or changes.
6. **Out of scope**: what it must not touch.
7. **Data**: the values, content and conditions this task adds or touches, and the table for each (`docs/DATA.md`
   section 3). "None" is an answer. A brief written before 2026-12-31 has no such part: the task lists them when it
   starts.
8. **Records to read**, with section numbers.
9. **Open questions**, sorted as in `/next-task` step 2: decide now, can wait (how the work keeps both answers open),
   needs play (a "what to look for" line).
10. For an experiment: the **hypothesis**, the **variants**, the **flag** (off by default) and **what to look for**.
11. **Gate profile**: the `scripts/gates.ts` profile, and any gate the brief allows to be skipped or not built yet.
12. **Stop conditions**: what makes the task stop and report.
13. **F-number note**: take the next free F- and D-numbers across `main` and the branches in flight at the time of
    writing (`docs/PROCESS.md` "F-numbers and D-numbers").
14. The line "Set the row to its end state on the branch."

## When a brief goes

The task that completes or drops a brief deletes it. Its ROADMAP row then points to the record (a subsystem doc, a
DESIGN entry, a decision).

These files stay, as their tasks' records:
- `GR.md` (the gate runner);
- `camera-review.md` and its folder `camera-review/`;
- `hud-redesign.md` and its folder `hud-redesign/`;
- `hud-console.md` and its folder `hud-console/`;
- the folder `combat-hud/` (the mockup of `docs/COMBAT_HUD.md`);
- `pointerlock-red-tests.md`;
- `AU.md` (the task loop and the guards).
