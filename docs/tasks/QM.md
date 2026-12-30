# QM: a quieter computer while the project is worked on

**Type:** technical investigation, then an engineering refactor of the tools. No game code.
**Written:** 2026-12-30, main 59700c6.
**Assumes:** D10, D17. `docs/TESTING.md` (what runs when) stays in force: this task changes how checks run, not which.

## Goal

The owner (2026-12-30): "why always fan load? I think thats breaking my computer we need some safety or optimizations or
something as new ticket ... not sure if we need to assess somethings to see if we are missing some optimization or
something in what we are doing or how we are testing or something".

The fan stays quiet in ordinary work, and no check is dropped to get there.

## What is known (measured 2026-12-30 on the owner's M3 Max: 12 fast cores, 4 low-power cores)

- The Mac recorded no thermal or performance warning (`pmset -g therm`) and used no swap.
- `npm test` has no limit: `tsx --test` starts about as many processes as there are cores, at normal priority.
- `scripts/gates.ts` leaves four cores free, so it runs 12 jobs at once. Low priority (`nice`) does not lower heat: it only
  gives way to other programs.
- The limits are per run. Several sessions can each start a gate run or `npm test` at the same time, and nothing adds
  them up.
- `scripts/camfall.ts` on six processes used 119 CPU-seconds in 19 s, and the owner heard it.
- `taskpolicy -b` keeps a run on the four low-power cores. The same run took 30 s instead of 5 s, and one test file 7.7 s
  instead of 1.6 s.
- `npm run dev` (esbuild) used 85 CPU-minutes in 4 h 50 min. Idle, it uses about 3 % of a core, so the rest is rebuilds.
- Not measured: the graphics chip's share (the game's own tab, and the browser gates), and watts.

## Scope

1. Measure where the heat comes from over an ordinary working day: CPU time per kind of work, the game's tab, the browser
   gates. The owner runs any command that needs an administrator password.
2. One limit for the whole machine, shared by every session: `npm test`, `scripts/gates.ts` and the measuring scripts ask it for
   slots.
3. A quiet mode on the low-power cores for long runs nobody waits for, and a way to ask for full speed.
4. Less work for the same proof: find tests that rebuild the same map or art, runs that repeat on an unchanged commit, and
   rebuilds of the dev server that nothing needed.
5. The game's own page: whether it draws faster than the screen shows, and what it costs in a tab left open.

## Out of scope

Dropping, weakening or skipping a check. The game's look. `CLAUDE.md`, unless the owner says so.

## Records to read

`docs/TESTING.md`, `docs/PROCESS.md`, `docs/tasks/GR.md`, `scripts/gates.ts`, `scripts/lib/gaterun.ts`, `scripts/dev.mjs`.

## Open questions

- Needs the owner: how much slower may a full gate run be for a quiet fan? Bring measured choices, for example 4, 6 and 12
  jobs with their times.

## Gate profile

`base`. Every gate gives the same verdicts before and after.

## Stop conditions

A gate's result depends on the number of jobs. A limit can leave a run waiting for ever.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state on the branch.
