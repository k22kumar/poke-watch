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

## Record (2026-12-01)

Branch `docs/dl-design-ledger`, off `main` `518081b` (G1a merged), rebased onto `45a4faa` (the owner's vision). The brief was current at the start and again after
G1a merged: G1a's records add F141 and F145 to F149 and amend no decision DL assumes.

### The owner's answers (asked 2026-11-28, answered 2026-12-01)

The play verdicts are in `docs/DESIGN.md` "The owner's play verdicts".

Which planned work waits for the owner's go: "Only the 3D switch (Recommended)": switching to 3D and deleting the old
game wait for the owner's go after they play the 3D range. ROADMAP tags X1a and X1b "bet"; every other queued row
"foundation".

Played, keep: shooting, evolving, the training range, the Hold, sound. Played, want changes: moving, and how different
Pokémon differ. What to change was not asked (an idea goes through `/design`, D21).

**The vision lines (2026-12-01).** The owner chose all four drafts and wrote four lines of their own. Their own lines,
verbatim:

- **Embodiment and identity:** Feel like you are the Pokémon, with its unique anatomy, capabilities, strengths,
  weaknesses and relationship with the world.
- **Freedom and creativity:** Feel empowered to solve problems in your own way. Combine abilities, movement,
  environmental interactions, wild Pokémon and teamwork to discover opportunities and unexpected solutions.
- **Mastery and outplay:** Feel that knowledge, mechanical skill, positioning, strategy and adaptation can overcome
  seemingly unfavorable situations, even against intrinsically stronger opponents.
- **Discovery and emergence:** Experience a living, reactive world where understandable rules interact to create
  unexpected but logical situations, making each match feel different and rewarding experimentation.

The four drafts (Claude's words, from the records, chosen by the owner):

- "Be that Pokémon": you are one Pokémon and it feels like that Pokémon: its size, speed and moves change how you
  fight, but every button means the same for every Pokémon.
- "Fast, readable fights": a duel lasts seconds. You always see your Pokémon and the enemy clearly, and you win by aim
  and position.
- "Grow during the match": you earn Candy and choose when to evolve. A stronger Pokémon is a bigger prize for the other
  side, so power has a cost.
- "A living world": the map takes part: Fire burns grass, water slows you, you can climb, swim or fly where your
  Pokémon can.

**Settling them against `docs/VISION.md` (2026-12-01).** The owner confirmed the full statement (`main` `45a4faa`)
after answering DL; the reviewer found the two texts in one section. Asked which to keep, the owner said "lets settle
the differences now". The answers:

| Difference | The owner's answer |
|---|---|
| "You win by aim and position" against VISION.md 5.5 and 12 (aim alone is not the whole challenge) | "Full statement (Recommended)" |
| "A duel lasts seconds" against VISION.md 12 (fight lengths are hypotheses) | "Test in play (Recommended)" |
| "Earn Candy and choose when to evolve" against VISION.md 5.7 and 13 (kit and growth open) | "Candy + evolve is settled" |
| "A stronger Pokémon is a bigger prize" (VISION.md does not name it) | "One possible tool (Recommended)" |
| May the statement say Candy and evolve are settled? | "Yes, add it (Recommended)": VISION.md 5.7, 13 and 15 amended |
| Where the owner's own four lines live | "Task notes only (Recommended)": here; the ledger's Vision is the full statement's |

The owner's own four lines match VISION.md's pillars 1, 3, 4 and 2. "Be that Pokémon" and "A living world" match
pillars 1 and 2 and section 5.4 and needed no answer.

### Deviations from the brief

1. A status `played-changes` was added to the key. The key had no state for "played in its present form, not kept",
   which two of the owner's answers gave; `built-unplayed` and `hypothesis` would be false. Undo: one key row and two
   cells.
2. A section "The owner's play verdicts" holds the answers as asked, so each status cites its evidence.
3. Two rows carry two states in one cell, each named: Controls (the target scheme is hypothesis; today's bindings were
   played with no verdict asked) and Hazards (the tile hazards built-unplayed; the 3D rules hypothesis). Rows were
   added beyond the brief's list where the records hold a system the list did not name: traversal in 3D, matches (T1,
   T2), actors on the 3D stack, signals and team colours, systemic combat, carrying, swap.
4. Rendering and look is `built-unplayed`, though the owner saw the 3D view in play during the camera review: no verdict
   on the look was asked or given. The row says so.
5. The verdicts cover the build the owner played; the answers did not say whether that was the site or the 3D view. The
   Movement row lists it as an open question.
6. After the rebase onto `45a4faa` the ledger's Vision is `main`'s text unchanged, with one pointer line to this
   record; the rows that cited the drafts cite VISION.md's sections instead. `docs/VISION.md` is changed (outside the
   brief's list) on the owner's approval for that file, 2026-12-01.

### Decided without asking

None. The choices above are about the ledger's form, not engineering choices under D10, so they are listed as
deviations for the reviewer.

### Found not fixed

- F150: docs/HEROES.md still offers the habitat version bump that D7 and D8 rule out (out of scope: DL edits no
  subsystem doc).
- For `/design` (the owner's ideas and open answers, not acted on): what to change in moving; what to change in how
  Pokémon differ; the keys of the target control scheme against today's; the records VISION.md 14 puts in tension.
