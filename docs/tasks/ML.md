# ML: the move lab

- **Type:** production implementation (a tool for the owner). No rule of the game changes, and nothing in `src/sim/` changes.
- **Written:** 2027-01-01, main df6a4b1.
- **Assumes:** D85 items 1 and 5, D72, D17, D21, D28; docs/DATA.md.
- **Model:** Opus 5.6 at effort high; medium is enough for the clear parts.

## Goal

A combat idea goes from one sentence of the owner to play on the same evening.

The owner does not edit files. The owner writes "Lab: make Ember slower but bigger, and let version B fire three". Claude writes the try file and nothing else.

## Scope

1. **A picker** that gives any of the 399 moves to any slot of the Pokémon that is played. It belongs in the testing panel (`src/ui/tuning.ts`).
2. **A try file**, ignored by git. It holds versions A and B of a move: changed numbers, or a small piece of quick code for a new kind of move. The dev server watches it and the page reads it again, the
   way `content/balance.txt` works (`scripts/dev.mjs`, `src/rules/balancefile.ts`). A mistake in the file shows its message on the page, and the last good version keeps running.
3. **One key that restarts the same fight with the other version.** The same seed, the same place, the same targets. The page shows A or B. Use the restart of the camera lab (`labRestart` in `src/main.ts`).
4. **Opponents that hit back:** shooters and chargers, added after the start with the game's own function `spawnEnemy` (`src/sim/enemies.ts`). The list of training targets stays as it is.
5. **A report without the page:** one script that plays both versions against the same targets and compares hits, damage and the time to a knock-out. It fires along the real crosshair with `tests/fixtures/aimscene.ts`. Do not
   use `scripts/firetiming.ts`: it measures the old flat aim.
6. **The rule for lab tries**, written into three files. The owner approved these edits (D85 item 5). The text is below.
7. **First content:** the five old upgrades that do what they promise: Pressure Jet, Scatter, Searing, Ram, Burrow.
8. A page `docs/LAB.md`: what the lab does, the commands, and how a try becomes an idea for `/design`.

### The rule, word for word

In `docs/PROCESS.md`, after "Work types", and in the same style:

> ## Lab tries
>
> A message of the owner that starts with "Lab:" is a quick try in the move lab (docs/LAB.md). It is the one exception to D17 and D21 (D85 item 5).
> - It needs no branch, no brief, no review and no design talk.
> - Claude writes the try file and nothing else: no tracked file, no test, no doc, no commit.
> - Nothing of a try is kept. The next try may overwrite it.
> - An idea that the owner wants to keep goes to `/design`.

In `CLAUDE.md`, "Working with the owner", after the line about D21:

> - A message that starts with "Lab:" is a quick try (docs/PROCESS.md "Lab tries"): write the lab's try file, and nothing else.

In `.claude/skills/design/SKILL.md`, in "Rules for every talk":

> - A message that starts with "Lab:" is not a design talk. Follow `docs/PROCESS.md` "Lab tries".

Add no other process rule.

## Out of scope

Changes in `src/sim/`. A visual editor. Saved profiles, search and a share link (DA3a). Video. Moves as rows (RW). A new kind of training target.

## Data

- The try file is not a source of the game's data. It is ignored by git, and the production build never reads it.
- What the lab's opponents are (species, kind, count, distance): one table beside the lab's code.
- No value of the game moves.

## Records to read

- docs/DATA.md; docs/BALANCE_RULES.md (the live file).
- docs/research/strategy-report.md section 1; docs/research/prototypes/moves-as-code.mjs (six moves as quick code, which the try file must be able to hold).
- `src/main.ts` (`startRun`, `labRestart`), `src/ui/tuning.ts`, `tests/fixtures/aimscene.ts`.

## Open questions

- **Decide now:** none.
- **Can wait:** the key for A and B. Pick one that `src/input/bindings.ts` leaves free.
- **Needs play:** is the way from a sentence to play short enough to use on a normal evening?

## Done when

1. A changed number is in play within a minute.
2. One idea of the owner goes from a sentence to play in one evening.
3. A and B start from the same state: a test compares the two starts, and two runs of the same version give the same result.
4. Without the try file, the page and every replay are as before.
5. The production build holds no quick code and no try file: a test or the build check proves it.

## Gate profile

`render`. Every replay prints "as recorded".

## Stop conditions

- A part needs a change in `src/sim/`. Leave that part out and report it.
- Another open branch changes the testing panel. Agree on the order first.
- The rule for lab tries would need more than the three edits above.

F- and D-numbers: take the next free ones across `main` and the branches in flight.

Set the row to its end state on the branch.
