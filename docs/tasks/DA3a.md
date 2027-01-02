# DA3a: the tuning panel from the data, first step

*2027-01-01 (D85): **stale.** DA3a moves to stage 3, after DA2, and is built on top of the move lab (ML). It becomes smaller: search, changed values, reset and a share link. Refresh this brief before the
task starts.*

**Type:** production implementation (a tool for the owner). No rule of the game changes.
**Written:** 2026-12-31, main 6ccf1a6.
**Assumes:** D72, D28, D58 item 18, D65, D69; docs/DATA.md sections 5 and 6; DA2 is merged.

## Goal

The owner's words (2026-12-31): "I want to tune values during play, see which values I changed, and reset one value or
all of them." The panel shows "the default, the override and the value the game uses now."

## Scope

1. **One metadata row per value** that the panel shows: path, label, unit, limits, step, help, group, when it applies
   (now, or next match). Start with movement, dash, Guard, damage, moves by kind, enemies and feel. A value that is
   also a balance parameter (`BALANCE_PARAMS`) takes its unit and limits from one place. The moves by kind get their
   new rows from DA4a: the task that merges second adds them.
2. **The Run tab is made from the rows**, with search. No row is typed in the interface code. The camera and picture
   tabs use the same code: their rows name a path instead of a get and a set function.
3. **Each row shows** the default, the override and the value in use. The value in use is the one of the Pokémon that
   the owner plays, after the balance rules. When a balance rule changes a tuned value, the row names the rule. A
   value that applies at the next match says so.
4. **Changes**: a list of the changed values; reset one; reset all.
5. **The tuning profile** (docs/DATA.md section 6): one draft with a name. Copy the changes, import, export, and a
   share link. An unknown name or a value outside its limits is refused and named; the other values still load. The
   camera's own link (`?cam=`) keeps working.
6. **The draft stays** through a restart and a reload of the page, in the browser's storage, until the owner resets
   it. The page shows a small mark while a draft is on.
7. **A change during a run** goes through DA2's function, so the run records it.
8. docs/DATA.md section 6, docs/CUSTOMISING.md (one section: how to tune, how to hand over changes, what "promote"
   means).

## Out of scope

- A saved list of profiles, and compare (DA3b).
- Promoting: that is a separate commit on the owner's word.
- Writing to a file in the repository. A profile is never in the repository or in a build.
- Editing rows of content (one ability, one Pokémon's kit). The rules tree only.

## Data

The metadata rows. Every limit and unit in one place.

## Records to read

docs/DATA.md; docs/research/data-architecture.md A6; `src/rules/camera.ts:120-269` (the model for links and reset);
`src/ui/tuning.ts`; docs/BALANCE_RULES.md (the "why" view).

## Acceptance

- Changes copied from one page and imported in another give the same data fingerprint.
- A change during a run is in the run's log with its tick. The same input and log give the same hash.
- With no draft, every replay prints "as recorded" and the page plays as before.
- With a balance rule on `run speed` and a tuned top speed, the panel shows the default, the override, the value in
  use and the rule's name.
- A build holds no profile.

## Open questions

- Decide now: whether a share link also works on the live site, or only on the owner's own copy. The camera's link
  works on both today. Ask with an example.
- Needs play: which values the owner looks for and does not find.

## Gate profile

`base`. Also the browser gate `range-3d`.

## Stop conditions

- The work needs a change in `src/sim/` beyond a call of DA2's function: DA4a is the simulation task beside it.
- A replay moves.

## Order

After DA2, beside DA4a, before TW5. Interface lane. Preview the conflicts with DA4a before the merge.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state on the
branch.
