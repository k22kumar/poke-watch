# RL: the records' layout

*2027-01-01 (D85): **stale, and the row is on hold.** Only the one-line index of the decisions is made now, in FU.*

1. **Type**: docs only (and the two skills and the reviewer that read the records).
2. **Written**: 2026-12-17, main c37e8d5.
3. **Assumes**: D17, D19, D21, D24, D56.
4. **Goal**: two tasks that run side by side never conflict in the records, no task renumbers its follow-ups, and a
   task reads a short list of decisions, not the whole history.

## Why (the audit of 2026-12-17, `docs/LOOP_AUDIT.md`)

- `docs/ROADMAP.md` is 421 KB. It holds the queue, the decisions and the follow-up log.
- 18 task sessions in 15 days met a merge conflict in it. The session log holds 96 renumbering steps.
- Every task and every review reads "Owner decisions" (80 KB).

## Scope (a proposal: the owner approves the layout before any file moves)

1. **Follow-ups.** A new follow-up gets an id from its task, `<TASK>.<n>` (`TW2.1`), so no task needs the next free
   number. A task writes its follow-ups in its own file, `docs/followups/<TASK>.md`. F1 to the last F-number keep
   their numbers and stay where they are, as the archive. A script lists the open follow-ups.
2. **Decisions.** `docs/DECISIONS.md` holds one line per decision: the id, the date, the rule in force, and "in
   force" or "replaced by". The full text of each decision moves, word for word, to `docs/decisions/D<nn>.md`. New
   decisions get the next D-number on `main`, under the merge lock, as today.
3. **The queue and the task table** stay in `docs/ROADMAP.md`.
4. `/next-task`, `/design` and the reviewer read the index, then the decisions that a brief's Assumes line names.
5. `docs/PROCESS.md` "F-numbers and D-numbers" and the brief format (`docs/tasks/README.md`) follow the new layout.

## Out of scope

- The words of any decision. The numbers of existing F-rows and D-numbers.
- Game code, tests of the game, the guards.

## Records to read

`docs/LOOP_AUDIT.md`; `docs/PROCESS.md` "F-numbers and D-numbers", "Rebase"; `.claude/skills/next-task/SKILL.md` step 0
and step 1.4; `.claude/agents/task-reviewer.md` "Read first".

## Open questions

- **Decide now** (the owner): the layout above changes where the owner reads decisions and follow-ups. Ask in plain
  terms, with one example of each file, before any file moves.

## Gate profile

`base`.

## Stop conditions

- Another task is in flight with changes to `docs/ROADMAP.md`: wait for its merge.
- A test reads the old layout and only a change to it would pass it: name the assertions and ask.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight.

Set the row to its end state on the branch.
