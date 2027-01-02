# The strategy report (2026-12-31): the technical material

An audit of the whole project, and a proposal for the order of the work. The owner answered its five questions on 2026-12-31. The answers and the new
order are in docs/ROADMAP.md D85. **This file is input, not a decision.** Where it differs from a newer record, the newer record wins.

Parts in other files:
- the move words, the test ideas and the owner's moves: [move-words-draft.md](move-words-draft.md);
- the seven faults: [fault-recipes.md](fault-recipes.md);
- the prototypes: [prototypes/](prototypes/README.md).

Places in code are those of 2026-12-31. HB2 and CC merged later and moved some of them.

## 1. The main finding

Two things are missing: a place to try a combat idea quickly, and an opponent that shows whether the idea is good.

- Of 28 varied move ideas, one can be made from data today. Every other idea needs code, a branch, a review and a merge before it can be played.
- A target that stands still cannot show whether a dodge, a slow or a burning floor matters. So an opponent is a measuring tool, and it is needed now. It is not a match mode: no score, no team, no match map.

**Keep:** the layering, the fixed time steps, the seeded randomness and the replay checks; movement, collision and maps on the 3D stack; the balance rules (`src/rules/balance.ts`), which are typed, flat and
checked, and so the model for move rows; docs/VISION.md; small experiments behind switches.

**Expand:** the attack checks; the table that decides what an element does to the ground (`src/sim/capabilities.ts`); the restart and the file watch, which become the lab.

**Redesign, one piece at a time:** how an attack is cast (with a recovery), how a hit lands (it must know its maker), how opponents attack (the same way as the player), how attacks are drawn. The 23 attack
kinds stay until a row replaces them.

## 2. What limits progress

"Checked" means that it was run or read again in the code. "Judged" means an opinion based on the records.

| Finding | Where | Status |
|---|---|---|
| A move can only pick one of 23 fixed attack kinds. Ten extra move fields exist that no data can set | `src/sim/moves.ts:27-70`, `src/sim/types.ts:81-105` | checked |
| A shot or an area does not know which move made it. Nothing says when an attack has ended, or whom it struck | `src/sim/effects.ts:77-96` | checked |
| An opponent has one plain shot, a touch and a charge. It never uses a real move | `src/sim/enemies.ts:113` | checked |
| Fights have no rhythm. A warning lasts 0.06 to 0.14 s. Three attacks can start in the same instant, also while guarding, and no attack has a recovery. The fastest knock-out takes 0.2 s | `src/rules/defaults.ts` `rules.feel.windup`, `src/sim/moves.ts:951-1014`, docs/COMBAT_RESOURCES.md | checked |
| The two sides follow different rules. The player cannot be hurt for 0.55 s after a hit, and opponents can. Static stuns an opponent that touches the player, but only slows the player | `src/sim/combat.ts:114`, `:205`, `src/sim/enemies.ts:365` | checked |
| Pictures do not match hits. A close attack reaches up to 5.6 m while the attacker stands still, and it draws a small ring. Opponents show almost no attack picture | `src/rules/defaults.ts:510`, `src/render/renderer.ts:521` | checked |
| The reactive world exists, but no hero can reach it. None of the 58 heroes carries two elements that react. Fire lights no grass on the range, electricity does nothing to the pond, and Thunder Shock never charges wet ground | `src/rules/reactions.ts:16`, `src/sim/cells.ts` | checked |
| The designs for heat and nine statuses (D58 to D60) are complete on paper, and nothing of them is built | docs/ELEMENTS.md, docs/STATUS.md | checked |
| The checks prove that the game is exact. Nothing tests whether it is fun. About 7 of the 17 merges from 30 December on changed something that a player can see | docs/ROADMAP.md | judged |

## 3. Cards of the tasks that have no brief yet

A card is input for the brief. Each brief is written with `/design` when its turn comes.

### RC: move rules on paper (docs only, one session)

- **Starts** after the owner's ideas talk.
- **Why:** paper is the cheapest place to find the right words.
- **Delivers** `docs/research/move-rules.md`: the word list, about 170 rows and the owner's ideas, in groups of ten. First the 28 test ideas, which prove nothing. Then, mixed by a fixed shuffle: the
  owner's 33 moves, the 74 hero moves, 20 random moves that need a status, five abilities, and the ideas of the talk. The ten ideas that the talk set aside come last, and RC opens them only when the word
  list is written. Statuses use the words of D59 and D60.
- **Its one question:** does the word list stop growing? A new word is an effect, moment, condition, kind of delivery or status that no earlier row used. A new number is not a new word. A row that needs
  a note, an exception or a word with two meanings counts as one.
- **Done when** each of the last three groups needs at most one new word. Then rows are worth building. If one of them needs three or more, they are not. Between the two, show the new words and ask.
- **One check:** a second chat with Sonnet 5.6 writes five of the ideas from the word list alone. If it cannot, the words are not clear enough.
- **If the list keeps growing:** new moves are code, with the lab and the combat signals. Nothing that was built before is lost.
- **Later designs test it again.** Each new status is written with these words too.
- **Optional:** one review by Fable 5.2 in a new chat: "Find the moves that its words cannot express, and the rules that contradict each other. Change no file."

### SP: the sparring partner (two sessions: the rules with their tests, then the page)

- **Needs** SP0 and FX.
- **Delivers** a duel mode. The partner is a second player with its own kit. It comes closer, keeps its distance, shows a warning before it strikes, sometimes guards, and misses like a person. It acts only
  through the same buttons and the same aim as a person, so a friend can take its place later without new fight rules.
- **Where:** a new `src/sim/duel.ts` (about 200 to 250 lines), a mode in `src/mods/index.ts`, one place in `src/sim/combat.ts` where a refused hit leaves nothing behind, and the cache in `src/sim/contacts.ts:59`, which mixes up
  two sides today. On the page: the second side's shots and areas, and a side on every event. A mode is a set of rule changes, so the duel can have its own warning, protection and damage, and today's range stays as it is.
- **Known trap:** if one side always acts first, mirror fights become unfair. Let both sides act before damage lands. See also [prototypes/README.md](prototypes/README.md): the turn order is not the only cause.
- **Done when:** a test shows that all 150 damaging move slots hurt from both sides; the same start gives the same fight; for three Pokémon, each side wins 40 to 60 % of at least 200 decided mirror fights; every replay of
  today's game prints "as recorded"; and the owner has fought three different Pokémon and chosen the strength of damage and the protection after a hit.
- **Leaves out:** score, teams, match screens, use of the ground (GW adds it).
- *D84 (2027-01-01): SP0 tries the five actions first. The brief of SP takes what SP0 showed.*

### FLN: rhythm and length of a fight (one session, then two play sessions)

- **Needs** SP. Before it starts, the owner has settled the damage and the 0.55 s without damage in SP, and has chosen how long a duel should last. These do not change during FLN.
- **Delivers** three settings in the duel, for both sides, changed one at a time: a longer warning, one attack at a time, and weaker abilities. An attack counts as over after a fixed time for each attack kind, because the exact
  signal comes with MK. Weaker abilities come last, and only if fights still end too fast.
- **Done when** the owner has given a verdict on each, within two play sessions or 14 days.

**This is the main decision point: is the duel fun?** If not, the fight changes before world rules or moves are added. MK can go on in any case. If yes, FR runs while MK is built.

### FR: the friends' test (the owner, no model)

Two or three people play for 15 minutes each, without help. The owner explains nothing and writes down where they stop.

### AP2 and AP3: attack pictures for every body

AP1 has a brief (docs/tasks/AP1.md). It holds the rule and the order in which a picture is chosen.

- **AP2** (stage 2; needs ML and the page of SP): bite, claw, punch, whip, slam and shot, on Charmander, Tauros, Diglett, Magnezone, Corviknight and Avalugg. It takes over TW6: a hit and a miss look different at once. The
  report would add the block.
- **AP2 is done when** two people who have not seen the list say which attack it was, who made it and where it came from, in five of six scenes on the worst body. They also tell a hit from a miss every time.
- **AP3** (stage 3; needs MK): exact points of contact for shots and slams, then all moves. A check over 399 moves and 244 Pokémon proves that no picture is missing. It does not prove that the pictures look right, so the owner approves the
  twelve worst pairs. A new Pokémon then needs no work, and a new move needs one word. It takes over the check of TW9.
- **The table of acts:** Sonnet gives each of the 399 moves its act, from two free tables:
  [PMDO](https://raw.githubusercontent.com/audinowho/PMDODump/master/DataGenerator/Data/Skills/SkillsPMD.cs) and
  [Showdown](https://raw.githubusercontent.com/smogon/pokemon-showdown-client/master/play.pokemonshowdown.com/src/battle-animations-moves.ts).

### MK: combat signals (one or two sessions; play does not change)

- **Needs** SP.
- **Delivers** the move and its maker on every hit, shot, area and push, also for burn, reactions, hazards and charged ground; one signal "this attack ended", with whom it struck and where; a shot that can start anywhere; a step of an
  exact length; timed effects that the game itself keeps; a slow with its own strength; one function for the 18 places that deal damage.
- **First commit:** tests on the old code for the eight damage places that no replay reaches, and a list of every hit in every replay.
- **Done when** those tests, the lists and every replay are unchanged. **Stop if** one moves and nobody can say why.
- **Damage outside the 18 places:** `src/sim/enemies.ts:164`, `src/sim/coats.ts:41`, `src/sim/hazards.ts:207`, `src/sim/cells.ts:308`.
- **The eight places that no replay reaches:** `src/sim/bodies.ts:418`; `src/sim/moves.ts:172`, `:593` and `:855`; `src/sim/effects.ts:131`, `:391` and `:402`; `src/sim/enemies.ts:363`.

### GW: the first ground and water rules (on the arena, the same for both sides)

- **Needs** SP, AN, MK.
- **The report's three rules:** (1) a push into deep water counts for the one who pushed. Only the credit is missing. (2) Electricity runs through the pond. (3) A push off the drop costs something.
- *Since the report:* WD (D79) builds depth and the push into water. EP1 (D82) builds rule 2. GW keeps the credit, where WD leaves it open, and rule 3.
- **Done when** the owner has won one fight because of the ground, and the partner has used the ground against the owner or has left dangerous ground by itself. Write down what each rule needs from a map: how near the
  water must be, how large, and where the way out is. These notes are the first rules for later maps.
- **If time runs short:** stop after the first rule and go on with RW.

### DA2, smaller

Only the parts that RW and the tuning panel use: the checks of names and values, one function that changes a value during a run, and the fingerprint of the data. Play does not change. The rest of docs/tasks/DA2.md waits.

### RW: moves from rows (two sessions, and only if RC says yes)

- **Needs** RC's yes, ML, MK, DA2, and the owner's verdict on FLN.
- **Steps:** the blocks as tested functions; the reader for rows, behind one switch; Ember as an exact copy of today's Ember; then U-turn (hit, then hop back), Fury Cutter (stronger with each hit) and a bite with a real step
  forward. Solar Beam follows in the second session.
- **The lab reads rows too.** "Lab: a bite that heals me on every third hit" is played the same evening.
- **Only new moves get new rules,** such as a recovery. Ember keeps everything of today.
- It takes the parts of DA4a that it needs: the ten unused fields and the numbers of each move. Other numbers move when a row uses them.
- **Done when** at least five of ten further ideas need no new block, and one of them went from a sentence to play without a change in code.
- **Stop if** the third new move still needs blocks of its own. Then keep the signals and the lab, and write new moves as code.

### DA3a, smaller (after DA2, on top of the lab)

Search, changed values, reset and a share link. The panel cannot give a move to a Pokémon, and the lab can.

### TW5 (after RW)

The shot that jumps over a ledge; thrown moves through walls (F342); the outline where a thrown move lands; a mark on the ground only where a shot touches it; a picture that matches how a shot passes a corner. The rules for
charged ground are not part of it. Do it earlier if thrown moves through walls spoil the fights.

### STM, then BKT (stage 4)

Change one thing at a time, and judge each against the partner. Then decide the match format and the number of move slots.

### EL: the first part of heat and statuses (stage 5)

Burn from heat on creatures and ground with burning grass, then Root, then a Slow with its own strength: one status from each of the owner's three groups (D58 to D60). It needs MK, AN, and RW if RW was built.
Ice with Freeze, electricity with Paralysis and the other statuses follow one at a time. Build the next one only when its design is done and the one before has been played.

Before the owner designs ice: today's freeze can be seen with Lapras. Hit Snorlax with Water Gun, then within one second with Ice Shard. Does the owner want plays like this in every fight?

### UP: abilities and six upgrades as rows (after EL)

From the same blocks as moves, on both sides. It takes over DA4b. **Done when** two builds of the same Pokémon play differently and the owner can say how.

### QM9: navigation meshes built once per process (after QM5)

It changes the game's navigation code. So it runs while no task on the rules of play runs. The time in which the owner plays FLN fits.

### FU: clean-up of old follow-ups

Each follow-up in docs/ROADMAP.md (371 on 2026-12-31) gets one state: open, closed or dropped. Each decision gets one line in an index, the part of RL that is wanted now: each task reads about 126 KB of decisions. Sonnet reads, and Opus checks
what is closed.

## 4. Portfolio

- **Value:** critical = later work rests on it. High = the owner plays it, or it prevents rework. Medium = useful.
- **Opus advantage:** high = long reasoning across many files, or a design whose mistakes cost weeks. Medium = a strong model helps, and the checks catch most errors. Low = a cheaper model does it equally well.
- **Size:** S, M, L, from small to large. **Confidence:** how sure the report is that it is worth doing at that time.

| ID | Value | Opus advantage | Size | Stage | Confidence | Model and effort |
|---|---|---|---|---|---|---|
| SP0 | critical | high | M | 0 | high | Opus high, on a branch that never merges |
| FX | high | high | M | 1 | high | Opus high; Sonnet as second reader |
| ML | critical | medium | M | 1 | high | Opus medium or high |
| RC | critical | high | M | 1 | high | Opus xhigh; Sonnet for one check; Fable once, optional |
| AP1, AP2, AP3 | critical | high | S to M, L, M | 1, 2, 3 | medium to high | Opus high; Sonnet for the table of acts |
| AN | high | low | S to M | 1 | high | Sonnet high or Opus medium |
| DF | medium | medium | S | 1 | high | Opus medium |
| QM5, QM9 | medium | low; medium | M each | 1, 2 | medium to high | Sonnet high for QM5; Opus high for QM9 |
| SP | critical | high | M, then M | 2 | high | Opus high; Sonnet as second reader |
| FLN | critical | medium | M | 2 | high | Opus high |
| MK | critical | high | M to L | 3 | high | Opus high; Sonnet as second reader |
| GW | high | high | M to L | 3 | medium to high | Opus high |
| DA2 | high | medium | M | 3 | medium to high | Opus medium |
| RW | critical, if RC says yes | high | L, then M | 3 | medium | Opus high, planned at xhigh |
| DA3a | medium | low | M | 3 | medium | Opus medium |
| TW5 | medium | medium | M | 3 | medium | Opus medium |
| FR | high | none | S | 3 | high | the owner |
| STM, BKT | high | medium | M each | 4 | medium to high | Opus high, one switch at a time |
| EL | high | high | L | 5 | medium | Opus high |
| UP | high | medium | M to L | 5 | medium | Opus for the blocks, Sonnet for the rows |
| DEP | medium | low | S | any time | high | Sonnet |
| FU | medium | low | S to M | any time | medium | Sonnet reads, Opus checks |

**ML** has critical value and only a medium model advantage. It needs careful wiring, not deep reasoning. Build it early all the same, because it changes how fast the owner learns.

## 5. Safe places to stop

| Task | After | What stays |
|---|---|---|
| SP0 | the owner's first play session | the impression and the list of what broke |
| RC | any group of ten | every written row |
| ML | the try file and the key for A and B | both; the report can follow |
| FX | any one fault | its test and its repair |
| AP1 to AP3 | the scenes; any act | the style; that act |
| AN | `worldcheck` passes | the map |
| SP | the rules, before the page | the duel for automatic tests |
| FLN | any one setting, if the owner keeps it | that setting |
| MK | each damage place, when all replays agree | that place |
| GW | each rule | the rule and its notes for maps |
| RW | Ember, then each move | every finished row |
| EL, UP | each status, ability or upgrade | that one |

## 6. Which model for what

One task for each model, mostly one run each. The author of the tasks and most judges were Opus 5.6. So the ranking in quality is a first indication only. The difference in cost is solid for the review and the opponent.

| Test | Opus 5.6 | Fable 5.2 | Sonnet 5.6 |
|---|---|---|---|
| Review three finished changes: serious faults found, of the 12 that any model found | 9 | 6 | 6 |
| Of these, still in the game on 2026-12-31 (7) | 5 | 2 | 2 |
| Cost and time of the review, Opus = 1 | 1 | 4.5 times the cost, 4.5 times the time | 0.7 of the cost, 1.3 times the time |
| Design the move system, two designs each, up to 60 points from two judges | Opus judge: 47 and 44. Fable judge: 48 and 49 | Opus judge: 42 and 34. Fable judge: 42 and 41 | not tested |
| Build an opponent | complete, also Guard sending shots back | works, without that; found the unfair turn order | works in part (slightly different task text) |
| Cost and time of the opponent, Opus = 1 | 1 | 2.3 times the cost, 2.1 times the time | 0.5 of the cost, 1.4 times the time |
| Six new moves as quick code | 6 work | not tested | 5 work, 1 in part |
| The same six as rows | 6 work | not tested | 5 work, 1 in part |

- For reviews, Opus and Sonnet together found 11 of the 12 faults. Opus and Fable together also found 11, for 3.3 times the cost. A third reader added one fault of twelve.
- **Rules that follow:**
  1. Opus 5.6 is the everyday model: medium for small clear work, high for normal tasks, reviews and lab tries, xhigh for RC, for the plan of RW and for a hard diagnosis. Not max.
  2. Sonnet 5.6 does work that a checker can judge: rows, the table of acts, clean-ups, simple maps.
  3. Sonnet 5.6 is the second reader for FX, SP and MK. Keep this habit if it finds at least one serious fault that the normal review missed.
  4. Fable 5.2 is the exception: once on RC if the owner likes, then only when Opus at xhigh has failed twice on one clearly written question.
  5. Haiku 5.5 only searches and lists.
  6. No chains in which one model plans and another builds.
- **How to brief Opus 5.6:** name the test that ends the task, the sign that stops it, and what to leave out. Write "add no process rules". For pictures, ask for three clearly different versions, because it is plain by default.

## 7. Work to avoid or defer

| Avoid or defer | Why | What would bring it back |
|---|---|---|
| A visual move editor | [Overwatch's editor](https://www.gameres.com/forum/t/751979) took a large share of an engineer's time. A sentence to Claude is simpler | more than one designer |
| A general rule engine | the owner's limit in D72. Rows cover many ideas, and odd moves stay code | three waiting moves that need the same new word |
| All old numbers into tables first | weeks without a new thing to play | a row that needs them |
| A rewrite of the 23 attack kinds | they work for both sides already | a move that no kind can do |
| Special art for each Pokémon and attack | 399 moves × 58 heroes cannot be drawn by hand | favourites, after AP3 |
| Building all statuses at once | three statuses show whether the system works | stage 5 played |
| The 177 moves that the game lacks | they need words that do not exist yet | RW and EL |
| River Gorge, the Hold, 3v3, network play, environment art | the fight is not proven | the fight is fun |
| More process, check or load tasks after QM5 and QM9 | they bring nothing to play | a check that fails for real |
| More design of the move system on paper after RC | four designs already agree on the main structure, and only play can judge the rest | |
| Another audit before the end of stage 2 | | |

## 8. Questions that stay open until the owner has seen or played the thing

The right column is the report's proposal. **None of it is the owner's decision** (D85 item 4).

| Stage | Question | The report's proposal |
|---|---|---|
| 1 | Which of three picture styles do attacks get? | the owner chooses from silent scenes (AP1) |
| 2 | Are both sides safe from damage for 0.55 s after a hit, or neither? | both sides |
| 2 | How long should a duel last? The owner's notes name two goals: about 3 s with two abilities, and 4 to 9 s for a whole duel. In the test, with all three moves used without a pause, a duel lasted about 3 s with today's damage and about 4.75 s with half of it | play both, then choose before FLN starts. People miss more often than a script, so real duels last longer |
| 2 | How long is the warning before an attack, on both sides? | 0.3 s for strong attacks; the main attack stays quick |
| 2 | Should one attack have to end before the next can start, for all moves? | try it as a switch; it changes the shooting that the owner wanted to keep |
| 3 | Who is hurt when the pond is charged, and what does a fall cost? | everyone in the pond; a fall costs about a third of the health. *Since then: D82 item 3 says everyone who touches the path, the sender included. The cost of a fall is open* |
| 3 | Should the attacker step forward in a close attack? | try one bite with a step of up to 1.5 m and a shorter reach |
| 5 | Which statuses are built first? | Burn, Root and Slow. Seeded, for Leech Seed, is in no design yet |

The camera's two questions (D78) were on this list. They are answered: D78 item 6.

**Open until played, with no proposal:** how upgrades are earned, how strong statuses are, the match format, the number of move slots, charged moves for everyone, wildlife, and how friends play together. Stage 4 should answer the
match format and the slots. Stage 5 should answer the upgrades and the statuses.

## 9. Evidence and limits

- **For rows:** in [Pokémon Showdown](https://github.com/smogon/pokemon-showdown), 286 of this game's 399 moves are plain rows and 113 need a function.
  [Unreal's ability system](https://raw.githubusercontent.com/tranek/GASDocumentation/master/README.md) and [Dota 2](https://moddota.com/abilities/datadriven/datadriven-ability-events-modifiers) use the same split.
  [Riot warns](https://www.riotgames.com/en/news/future-leagues-engine) about tools that make everything possible and nothing simple.
- **For a small first fight:** [Splatoon](https://www.nintendo.com/en-gb/Iwata-Asks/Iwata-Asks-Splatoon/Splatoon/2-Then-Rabbits/2-Then-Rabbits-1021367.html) proved its fight first with something very small.
- **Uncertain:** the opponent and the lab ran without the page. With today's damage a duel lasts about 3 s (1.2 to 7.4), and nobody knows yet whether it is fun at any length. The count "1 of 28", and the estimate that about 170 of
  the 399 moves need a status or a timed change, are the report's own readings.
- **Not checked by the report:** it did not play the game, open the page or run the gates.

## 10. Signs that the plan works

| Sign | On 2026-12-31 | Target |
|---|---|---|
| A new idea, from a sentence to play | a whole task with a review | the same evening, after ML |
| New ideas that need no new block | 1 of 28 | at least 5 of 10, after RW |
| The answer to "is the duel fun?" | cannot be asked | after FLN |
| Merges that change something to see or play | about 7 of 17 | half in stages 0 to 3, then 4 of 5 |
| Replays | as recorded | repair 5 of FX may change one. MK, DA2, RW and QM9 change none |

The report suggested latest dates, not forecasts: the partner playable by 18 January 2027, "is the duel fun?" answered by 31 January, and the first world rule and the first move from a row by 15 February. When a date passes, cut the
scope: SP without guarding, FLN without weaker abilities, GW with its first rule only, RW with Ember and one new move.
