# Task DL: fill the design ledger

Type: docs only. Written: 2026-11-28, main 02291ca (with AU's records: D17 to D24, docs/PROCESS.md, the DESIGN
skeleton). Assumes: D8 to D24; docs/DESIGN.md's status key.

## Goal

Fill `docs/DESIGN.md` from the records that exist today, so `/design` and `/next-task` can tell what the game is meant
to be and where each mechanic stands. The owner gives the vision lines and says what they have played and want to
keep.

## Scope

1. Fill "Systems" with one row per system of the hero shooter and the 3D overhaul (heroes and kits, stats and growth,
   evolution, controls, aim, movement, the camera, the HUD, the range, the Hold, enemies and targets, world generation,
   rendering and look, audio, hazards). Each row gives its status, what it rests on, its code, the tests that pin it,
   the records that decided it, and its open questions. Point to records; copy no numbers (the DESIGN rules).
2. Give each row a status from the key. A mechanic the owner has not played in its present form is hypothesis or
   built-unplayed, never validated. The owner's recorded verdicts count as play: the camera (CR, "this camera system
   ... permanently", 2026-11-28) and the HUD (HU, "We will keep the new HUD UI/UX", 2026-11-28).
3. Fill "Rejected and superseded" from the records: one line of why, dated, and what replaced it (for example the
   survivor loop, the spawn pools, the fixed views at X1a).
4. Fill "Parked ideas" from rows and records marked parked (for example mouse-look smoothing, F14).
5. Ask the owner in one batch (AskUserQuestion, game terms, `docs/PROCESS.md` "Asking the owner"):
   - the vision: two to four lines in the owner's words (what a player should feel in a match);
   - for each mechanic that has been playable: have they played it in its present form, and do they want to keep it.
   Record the answers verbatim with the date.
6. Tag each queued ROADMAP row "foundation" or "bet". A bet names the assumption it rests on (for example "the 3D range
   plays better than the tile range", until the owner plays it).

## Out of scope

- No decision changes. Where two records disagree, list it as an open question in the row.
- No code, no tests, no ROADMAP status changes other than the tags.
- `docs/OWNER_PATHS` and the guards.

## Records to read

- `docs/hero-shooter-pivot.md` §10 (decisions) and Q1 to Q51.
- `docs/STATS_GROWTH_TARGET.md`, `docs/CONTROL_SCHEME_TARGET.md`.
- `docs/ROADMAP.md` "Owner decisions" (D1 to D24) and the overhaul table.
- `docs/WORLDGEN3D.md` "Q-index".
- `docs/tasks/camera-review.md` ("The owner's decision"), `docs/CAMERA.md` "The game's camera".
- `docs/tasks/hud-redesign.md`, `docs/tasks/hud-console.md`.
- The subsystem docs CLAUDE.md lists, for each system's code and pins.

## Open questions

- Decide now: none for the task to start; the vision and play questions are the task's own batch (scope 5).
- Can wait: none.
- Needs play: none.

## Gate profile

`base`. No gate may be skipped. Keep `docs/DESIGN.md` at about 300 lines.

## Stop conditions

- A record contradicts a decision in a way the task cannot list as an open question.
- The ledger cannot fit about 300 lines without copying numbers.

F-numbers: take the next free number across `main` and the branches in flight at the time of writing.

Set the row to its end state on the branch.
