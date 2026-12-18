# SS: smaller sessions for a task

1. **Type**: technical investigation (a measured trial of the task loop on three tasks; the working rules change only
   after the owner's verdict).
2. **Written**: 2026-12-17, main c37e8d5.
3. **Assumes**: D17, D18, D20, D56. **Bet**: the records of a task (its brief, its record, the ROADMAP row, git) are
   enough to go on with fresh context. The reviewer already works this way.
4. **Goal**: a task costs fewer tokens and keeps its quality, with no extra step for the owner.

## Why (the audit of 2026-12-17, `docs/LOOP_AUDIT.md`)

- 88% of all tokens were read while a session held over 200,000 tokens; 52% over 400,000.
- A task session peaks at a median of 428,000 tokens. A session starts at 62,000.
- The owner's Claude Code settings hold conversations up to 1,000,000 tokens before they are summarised.
- About half of a session's growth is shell output and one-off scripts typed into commands.

## Scope

Run the next three tasks, one per variant, and measure each with `tools/loopstats.mjs`:

1. **One chat, a builder.** The conductor keeps the owner's questions, the review and the merge. A subagent in the
   task's worktree builds, runs the gates and writes the draft report. The conductor continues the same subagent for
   the fixes.
2. **Three chats.** Plan (pick, brief check, the owner's questions, the answers recorded); build (code and gates);
   close (pre-review check, review, merge, report). Each chat starts from the records.
3. **One chat, earlier summaries.** The loop as it is, with the summarising limit at Claude Code's default.

Record for each: tokens read, the peak context, review rounds, the owner's steps, and what went wrong. Write the
record to `docs/LOOP_AUDIT.md`. Recommend one variant. The owner picks.

## Out of scope

Any change to `docs/PROCESS.md` or `/next-task` before the owner's verdict. The owner's own Claude Code settings: give
the owner the step, do not change them.

## Records to read

`docs/LOOP_AUDIT.md`; `.claude/skills/next-task/SKILL.md`; `docs/PROCESS.md` "Tasks and worktrees", "Review".

## Open questions

- **Decide now** (the owner): the go for the trial (a bet), and whether variant 2's two extra chats per task are
  acceptable to try.
- **Needs use**: which variant keeps quality. Look for: a missed rule, a repeated question, a wrong record.

## Gate profile

Each trial task runs its own brief's profile. This task adds no code.

## Stop conditions

A trial task loses work or breaks a rule of `docs/PROCESS.md` because of the variant: stop the trial and report.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight.

Set the row to its end state on the branch.
