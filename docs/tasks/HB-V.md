# HB-V: The owner's check of HB (hit shapes)

- **Type:** docs only (a guided check with the owner). No game code, no test and no shape changes in this task.
- **Written:** 2026-12-31, `main` 9fc0b7e, on the owner's request. HB stands at c9e18cf on `feat/hb-hurtboxes` (worktree
  `../poke-watch-hb`, held by its own chat).
- **Assumes:** D74, D70 item 1, D26, D61 item 2, D18, D20; `docs/PROCESS.md` "Asking the owner".
- **Checks:** task HB (docs/tasks/HB.md).

## Goal

The owner can decide about HB from what they see and play, without knowing how it is built. The owner (2026-12-31): "I need some
help to review the hb to make informed decision while I test." The aim is the most reliable decision for the least effort of the
owner. Do not aim for many tests or long records.

**HB closes only with the owner's approval, given in this task** ("Obtain my approval before closing the original task or
proceeding with further design changes").

## How this task runs

- Start it only when the owner types `/next-task HB-V`. A bare `/next-task` skips it.
- It has two parts, because HB is half built. **Part A** runs now. **Part B** runs when the game uses the new shapes. Each part can
  have its own chat.
- It has no branch, worktree, gate profile or reviewer. It may run while HB, or any other task, is in progress. Its records are docs
  commits on `main`, by explicit path, under the merge lock.
- Never edit, commit in, or switch the HB worktree. Read it, and run its read-only scripts there.
- Be a playtest facilitator with the eye of a game designer, a UX researcher and a tester. Give one test per message. Wait for the
  answer before the next one.

## Where HB stands

| | State on 2026-12-31 |
|---|---|
| A hit shape for each of the 240 Pokémon, and the page to review them | built (c9e18cf) |
| Attacks, enemy shots and the crosshair use the shapes | **not built**: the game plays as before |
| The testing panel's old/new switch and the view that draws the shapes | not built |
| Type check and HB's three tests | pass |
| Full tests, gates, speed, replays, review | not run |
| The owner's approval of the shapes and the marks | **open**: HB waits for it (its step 2) |
| The owner has played TW4's aiming | **open**: HB may be built before it, not merged |

Read the state again when you start: `git log main..feat/hb-hurtboxes`, HB's row, and any later record in docs/tasks/HB.md.

## The change, for the player

**Before:** an attack hits every Pokémon as an upright round post, sized by its size class. A shot at Avalugg's side can pass through
the picture. A shot at the air beside Charmander can hit.

**Intended:** each Pokémon has one to three rounded shapes that follow its own body and turn with it. What looks like a hit hits. What
looks like a miss misses.

**What the player should notice**
- Wide Pokémon are easier to hit and thin ones harder. Estimated target size for a Water Gun, before the final fit: about 30 % smaller
  for Eelektrik, about 47 % bigger for Venusaur.
- The same shape counts when the owner plays that Pokémon.

**What must stay the same:** walking, walls, pushing, touch damage, carrying, the camera, the pictures, and each Pokémon's health,
damage and speed.

**The owner's decisions so far** (D74; the full words: docs/tasks/TW4.md "The owner's answers" 1)
- "True shape for all": no minimum size for the smallest, and no limit for the owner's own Pokémon.
- "Where wings mostly are": what is there in at least half of the animation counts.
- "Fit the main visible body reasonably closely, without making every animation change what can be hit."
- "Include substantial physical body parts. Exclude decorative effects and minor details where appropriate."

## Measured, so do not ask the owner to check it

From `scripts/hurtfit.ts` in HB's worktree, on the standing and walking pictures together:

| 58 playable Pokémon | Before | New shape |
|---|---|---|
| Picture outside the shape, median | 19.5 % | 9.2 % |
| Empty space inside the shape, median | 24.1 % | 11.0 % |
| Picture that a Water Gun misses, worst Pokémon | 18.5 % (Avalugg) | 0.8 % |

- The page shows 89 Pokémon: the 58 playable ones and the 31 widest others. 22 miss a mark and give a reason; 8 of these are
  playable (Diglett, Dugtrio, Azurill, Tynamo, Eelektrik, Eelektross, Chandelure, Salamence).
- 6 shapes are set by hand: Azurill, Marill, Azumarill, Salamence, Chandelure, Guzzlord.

## Two findings that the approval must take into account

Found while this brief was written. HB's chat did not report them.

**1. The marks hold on the standing and walking pictures together, not on each one.** An enemy is always drawn walking, also when it
stands (docs/tasks/HB.md "Measured"). On the walking picture alone, much more lies outside for the winged Pokémon:

| Picture outside the new shape | Together (the page) | Walking alone (every enemy) | Standing alone |
|---|---|---|---|
| Corviknight | 11 % | **30 %** | 17 % |
| Corvisquire | 9 % | **31 %** | 16 % |
| Murkrow | 10 % | **29 %** | 9 % |
| Salamence | 8 % | **30 %** | 8 % |
| Charmeleon (the top of its head) | 8 % | 9 % | **35 %** |
| Eelektrik (its fins) | 16 % | 18 % | **28 %** |

- A Water Gun misses 11.4 % of a walking Corviknight, 3.5 % of Salamence, 2.4 % of Dugtrio, 2.1 % of Mewtwo, 1.5 % of Corvisquire
  and 1.2 % of Diglett. The mark is 1 %. Of the standing pictures: Charmeleon 5.8 %, Mewtwo 2.2 %, Corviknight 2.1 %.
- So Corviknight's wings **are** there in at least half of an enemy's animation, and the shape leaves them out. HB's chat told the
  owner that they are there in less than half. That is true only for both pictures together. D74 item 2 does not say which is meant.
- This is a question for the owner (test A1), not a fault that is already decided.
- To repeat it: `pictureOf(id, ['walk'])` with `measure`, and `pictureOf(id, ['walk'], false)` with `shotMisses(…, 0.4)`, from
  `scripts/lib/hurtfit.ts`.

**2. The page calls Water Gun "a shot 0.4 m wide". It reaches 0.4 m to each side of its middle, so it hits as if 0.8 m wide.** The
numbers are right and the words are wrong. Tell the owner in plain words. A thinner attack would miss more than the page shows.

## Known limits and risks

- One still shape cannot follow an animation. The shape and a moving wing, tail or head will differ at times, by design.
- The page shows level views. How well shapes and pictures agree from above, from below and between the eight drawn sides is not
  measured.
- Small Pokémon may become too hard to hit and big ones too easy. HB changes no health or speed to make up for it.
- A Pokémon's facing decides hits after HB. The picture and the shape must turn together.
- HB's attack code does not exist yet, so nothing about its feel is known.

## Part A: before the game changes

**Decisions it must give:** are the shapes and marks approved, and which Pokémon need a correction? Is TW4's aiming good enough to
build on?

**Prepare it yourself first.** Do not ask the owner to set anything up.
- The page: in `../poke-watch-hb`, `npx tsx tools/hurtsheet.ts --out <scratchpad>/sheet.html`. It holds game sprites: never commit or
  publish it.
- For A1, a small page of your own in the scratchpad: the pictures of its Pokémon **without** shapes, walking and standing apart,
  moving if you can; and the same page with the shapes.
- For A3, a private copy of `main` in the scratchpad (`git archive`), with its own targets in `RANGE_MESH_TARGETS`
  (`src/rules/targets.ts`). Never change the targets in the repository. A `dummy` turns to face the player, so use a `patrol` for a
  side view. Useful targets: Avalugg on patrol, Venusaur, Corviknight, Charmander, Eelektrik. Test the page headless before you give
  the owner its address.

| Test | Time | What the owner does | What it decides |
|---|---|---|---|
| **A1. What should count?** | 5 min | Sees each picture **without** a shape and says which parts a shot should hit. Then sees the shape and says what surprises them | Wings of a walking Corviknight; a standing Charmeleon's head (only the owner's own); Eelektrik's fins; Azurill's tail ball; Chandelure's flames |
| **A2. The whole page** | 3 min | Skims the page and names any shape that looks wrong | Faults that nobody asked about |
| **A3. Today's game** | 10 min | Fires at edges and just beside each target, then fights freely | The "before" impression for part B, and TW4's open questions (docs/tasks/TW4.md "Needs play") |

- A1 and A2 unblock HB's build. If the owner has little time, stop there: A3 is needed only before HB merges, and before B1.
- A1's answers are rules for all Pokémon (wings, soft parts, flames, poses), not for the five examples. Say the rule back in one
  sentence and ask if it is right.
- If the owner wants walking wings to count, say what it costs: the shape is then larger than the picture when the wings are down.
  The same shape serves the owner's own Pokémon, which also stands still.
- For A3, ask about the aim and about what got hit as two separate things. A shot that lands beside the crosshair is TW4's. A shot that
  meets the crosshair and passes through the picture is HB's.

**Then ask for the verdict:** approve the shapes and marks; approve with named corrections; or change a rule and see the page again.

## Part B: when the game uses the new shapes

**Start it when** HB's branch has passed its gates and its review. It can run on the branch or on `main` after the merge.

**First check that HB's report shows these as passed.** They are for machines, not for the owner: the crosshair and the attack agree;
nothing moves differently; a hit counts once; the marks; the speed check. If one is missing, stop and tell the owner.

*2027-01-01 (HB2): the two pages are the fixed and the moving body: the same build with `?hits=1` and `?hits=2`. `src/rules/hittrial.ts` says which is which.
After B2, `npx tsx scripts/hitshots.ts` gives the measured answer; its numbers were held back until then. B3 plays `?hits=moving`.*

*2027-01-02 (D87): part B starts again at B1 after HF, with the signals that the owner chose on both pages. Give B1 a test shot thinner than Water Gun (F394), and tell the owner that it is staging.*

**Prepare:** two private pages with the staged targets of A3, one with the old shapes and one with the new. Call them 1 and 2. Do not
tell the owner which is which until B1 and B2 are answered. If the owner asks, say that you will tell them after B2.

| Test | Time | What the owner does | What it decides |
|---|---|---|---|
| **B1. Edges** | 8 min | On 1, then on 2: fires at the edges of a wide, a thin and a winged target, and just beside them | Do hits and misses match what is seen? |
| **B2. Being hit** | 6 min | On each page, plays one small and one big Pokémon against a target that shoots | Do enemy shots hit where the owner expects? Is it fair at both sizes? |
| **B3. A free fight** | 10 min | On the new shapes, known as such: fights as usual, with a Pokémon of their choice | Satisfaction, small against big, anything unexpected |

Add a test only when an answer is unclear or two answers disagree: from high ground, in the air, up close with a strike, or a Pokémon
that the owner names.

## How to guide each test

1. Say what it tests and why it matters, in one or two sentences.
2. Give the link or the command, the Pokémon, and the exact actions.
3. Say what to watch, and what would count as a problem in general ("a shot that looks like a hit does nothing"). Do not say what you
   expect to happen or what you think.
4. Take the owner's first impression in their own words. Then ask at most three neutral questions. Examples:
   - "Tell me about a shot that surprised you. What did you see?"
   - "Did it happen once, or could you make it happen again?"
   - "Which Pokémon, which side of it, and how far away?"
   - "Is it wrong, or only not what you prefer?"
5. When something is unclear, make it happen again in a smaller test before you name a cause. Draw the shapes or read the state
   yourself; do not ask the owner to find the cause.
6. Say the finding back in one sentence and ask if it is what the owner means. Keep the owner's words beside it.

Sort each finding, and say so when you are not sure: what was seen or what it was taken to mean; a fault in the build or the design; a
preference or something any player would trip over; one case or a rule for many Pokémon; a loss or a trade for something better. An
example Pokémon stands for a kind of Pokémon: look for the others like it.

## The verdict

At the end of each part, show the owner on one screen: what was tested; what passed and failed; their observations and preferences;
the problems, with severity (blocks approval, should be fixed, can wait); likely causes and the evidence, with confirmed findings apart
from guesses; what got better and what it costs; what is still unknown.

Then recommend one, with the reason. The owner decides.
- **Accept**: HB closes (part B), or HB builds on (part A).
- **Accept with small changes**: name them.
- **Revise and test again**: name the tests to repeat.
- **Reconsider or revert**: through `/design`.
- **Investigate**: name the question.

## Records

- The owner's words, the findings and the verdict: `docs/playtests/<date>-hit-shapes.md`. Both parts use the one file.
- A new rule from the owner (for example, whether walking wings count): a D-entry in `docs/ROADMAP.md`, with a dated line at D74.
- A dated line at the top of docs/tasks/HB.md that says what the owner approved and what HB must change. HB's chat reads it there.
- A fault that HB will not fix: an F-row. A wish that changes the design: `/design`, not this task.
- TW4's answers from A3: a dated line in TW4's row.
- After part A, the HB-V row says "queued; part A done, part B waits for HB". After part B with the owner's approval, set HB's row and
  the HB-V row to done. The old/new switch and the old path go only after that approval.
- Then give the owner the exact line to paste into HB's chat. HB's chat must hear the approval from the owner. It is the chat whose last
  message starts with "HB has reached its planned stop".

## Out of scope

- A change to a shape, a mark, an attack or a number. HB makes it after the owner's approval.
- Weak points, damage by body part, and room for a shot at corners (D70 item 2).

## Data

None.

## Records to read

docs/tasks/HB.md; docs/tasks/TW4.md "The owner's answers" 1 and "Needs play"; ROADMAP D70, D74, F355, F356; docs/THIRD_PERSON.md
"Aiming and attacks"; `docs/PROCESS.md` "Asking the owner". In HB's worktree: `src/rules/hurtboxes.ts` (the corrections),
`scripts/lib/hurtfit.ts` (`MARKS`, `REASONS`).

## Open questions

- **Decide now:** none before the test starts.
- **Needs play:** all of parts A and B.

## Gate profile

None: docs only.

## Stop conditions

- HB's branch has moved on past what "Where HB stands" describes, and no record says why.
- The owner asks for a design change: record it, and offer `/design`.
- A private page does not show what the test needs. Say so. Do not replace the test with your own opinion.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state in the last docs commit.
