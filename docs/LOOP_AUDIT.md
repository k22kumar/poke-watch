# The loop audit (2026-12-17)

The owner asked for an audit of the codebase, the automation and the task loop: is it efficient, reliable and right for
its purpose. This file records what was measured, what it showed, and which task takes each finding. The owner's answer
was "fix" (docs/ROADMAP.md D56). Task LE made the first fixes; RL, SS and CX hold the rest.

## How to measure again

```
node tools/loopstats.mjs --until 2026-12-18T04:15:00Z
```

This prints the session and review numbers below. They come from the Claude Code session files of this repository on
this machine (the main checkout and its sibling worktrees), so they are this machine's history and another machine
shows other numbers. Leave out `--until` for today's numbers, or pass `--since <ISO time>` to see only the sessions
after a change.

The other numbers were measured once, on 2026-12-17, on the owner's machine (Apple M3 Max, 16 cores, Node 24.21):
- gate times: the `.gates/*.json` summaries of the main checkout and of the TW1-R worktree (`f5ce8d65495d`);
- the test time: one `npm test` run under `nice -n 10`, with its junit report;
- CI: `gh run list --workflow deploy.yml --limit 60`;
- conflicts and renumbering: the titles in the claude-mem observation log of this machine, 2026-12-02 to 2026-12-17;
- the standing context: the files' sizes, the memory folder of this project, and the skill listing a session records.

## What works and stays

| What | Measured |
|---|---|
| The test suite | 911 tests in 47.3 s of wall time (550 s of CPU over the cores). The slowest single test takes 25 s, so the wall time has little left to gain |
| The build | 0.7 s |
| The base gate profile | median 61.2 s over 48 runs in the main checkout |
| The guard hook | 34 ms per call |
| CI | a deploy takes about 6 minutes; 2 of the last 60 runs failed |
| Scripts and tools | 1 of 88 is named by no other file |
| The fresh reviewer | it finds real faults (two code faults on I2c), and the reviewers read 6% of all cached tokens |

## The findings

1. **A review rarely passes first time.** 109 reviews for 45 tasks: 2.42 rounds a task. Round 1 returned ACCEPT for
   6 of 45, round 2 for 14 of 39, round 3 for 15 of 24. For 13 tasks the last review was not ACCEPT. The reviews took
   27.8 hours. In the FIX reports, 51% of the file references point at records (`docs/`, `CLAUDE.md`, `README.md`)
   and 18% at `src/`. Task LE.
2. **A gate that is not built yet stopped the reuse of gate results.** `holdplay` is "not built yet", so every `full`
   or `hazards` result had `complete: false`, and the reuse rule asked for `complete`. 23 reviewers reran `full`; all
   23 name this cause; those reviews took 8.6 hours. A `full` run takes about 21 minutes (1268 s in one record). Task LE.
3. **The 500-Pokémon benchmark took most of a movement run.** `perf-sim-mesh` took 203.5 s of a 299.5 s `movement`
   run (three repeats). It is never judged (D49). One raw run takes about 66 s. Task LE.
4. **Sessions grow large.** 174 sessions made 20,603 API calls and read 6,596 million cached tokens. 88% of those
   tokens were read while the session held over 200,000 tokens, and 52% over 400,000. A task session peaks at a
   median of 428,000 tokens. A session starts at 57,000 (62,000 for the sessions since 2026-12-07). The owner's Claude
   Code settings summarise a conversation only at 1,000,000 tokens. Task SS.
5. **Shell work fills the context.** 18,304 shell commands returned 38.5 million characters. The commands themselves
   are 12.5 million characters, and 9.2 million of those are long commands or scripts typed inline. Task SS.
6. **The records file conflicts.** `docs/ROADMAP.md` is 421 KB and holds the queue, the decisions (80 KB) and the
   follow-up log. In the 15 days from 2026-12-02 the observation log names a merge conflict in it in 18 sessions, and
   holds 96 entries about renumbering. Every task and every review reads the decisions. Task RL.
7. **A session starts with text it does not need.** `CLAUDE.md` is 21 KB and names 26 times which task retired what.
   The memory index has 102 entries; 58 are merge records. 94 skills are listed. Four rule lists are written in two
   to four files each. Task CX.
8. **Small items** (task CX): `.gates/` held 1.4 GB and is never pruned; `npm run test:quick` equals `npm test`; the
   `checksum` gate repeats `tests/replays.test.ts`; CI uses Node 22 and 24 and this machine 24; the Node Playwright
   install names no version; a run of two profiles repeats the four base gates; a gate result is tied to its commit,
   so a docs-only commit needs a new run.

## What the fixes rest on

- Claude Code's own guidance: a reviewer that is asked to find problems always finds something; ask it for the gaps
  that affect correctness; give the agent a check it can run that passes or fails
  (https://code.claude.com/docs/en/best-practices). A focused context answers better and costs less; clear between
  tasks (the same page, and https://code.claude.com/docs/en/costs).
- The research on long contexts shows less reliable recall as the input grows, on simple tasks and 2025 models
  (https://www.trychroma.com/research/context-rot). It does not measure coding agents at this size. The quality gain
  of smaller sessions is therefore a bet, and task SS measures it.
- One file per entry ends conflicts in a shared log (towncrier: https://towncrier.readthedocs.io/en/stable/; GitLab:
  https://about.gitlab.com/blog/solving-gitlabs-changelog-conflict-crisis/).

## Looked at and left

- A faster type check: it takes 9 to 14 s and runs beside the tests.
- One process for all tests, or Node's own TypeScript support: no measured gain; the second needs every import changed.
- A cheaper model for the reviewer: the reviewers read 6% of the cached tokens and they find real faults.

## What LE changed (2026-12-17)

- `perf-sim-mesh` runs once, without `--repeat` (`scripts/lib/gateprofiles.ts`). It stays in its profiles.
- A recorded gate result is reusable when its only missing gates are "not built yet" and allowed by the brief
  (docs/PROCESS.md "Gates"). `complete` keeps its meaning.
- `scripts/prereview.ts` checks a finished branch before a review (docs/PROCESS.md "Review"). It fails closed: a
  changed owner's path or guard file fails whatever the brief says, and a moved file is checked under its old path.
  With `--reviewed <commit>` it fails when a record fix changed anything but records.
- Review items are blocking or record; only a blocking item needs another round; a later round checks the fixes.
- The ROADMAP row and the records are set before the last gate run and the review, so the reviewed commit merges.

Measure the effect after the next tasks with `node tools/loopstats.mjs --since 2026-12-18T05:00:00Z`: look at the
rounds a task, the round 1 verdicts, and the profiles that reviewers ran.

## What CX changed (2026-12-19)

- `CLAUDE.md` holds rules and commands only: 21.1 KB to 18.5 KB. The history stays in the records it came from.
- The memory index keeps the owner's preferences and feedback and one entry of tool traps; the merge records left it.
- Each of the four rule lists has one home (docs/tasks/CX.md "Record", item 3).
- The skill listing: the 15 document skills are hidden in this project (3,696 of 11,402 tokens). The plugins' skills
  are locked by their plugins (F320).
- The small items of finding 8: `.gates/` keeps the builds of the newest four runs; `test:quick` is gone; `checksum`
  stays beside `tests/replays.test.ts` (it costs no wall time); `.nvmrc` holds Node 24 for CI; the Node Playwright
  install names its version; `--profile a,b` runs each gate once; gate results stay keyed by commit (a docs-only commit
  repeated 7 of 48 runs, 455 s in 20 days).
