# Data-driven architecture: the audit and the plan (2026-12-31)

The record behind the data standard (docs/DATA.md) and the tasks DA0 to DA5 (docs/ROADMAP.md, D72). `/design`; docs
only.

- **What the owner asked** (2026-12-31): "Establish a consistent, extensible data-driven architecture across this
  project." The aim is "the simplest architecture that provides sufficient flexibility, extensibility,
  discoverability, consistency, and maintainability as the project grows", not the most configurable one.
- **What the owner decided** the same day: section 7.
- **Which text holds.** docs/DATA.md is the rule. Sections 2 and 5 here are the proposal and its reasons. The briefs
  in docs/tasks/ hold each task's scope.
- **Basis:** `main` at 024f9ab. The commits up to 6ccf1a6 (the HUD's decision D73, the dev server) change no line
  named here. TW4 was in progress and will move some line numbers. Paths are relative to the repository root.
- **Confirmed** means that the line was read or the check was run. Counts marked "estimate" are a reader's judgement.

**Corrected before this was saved:**

| # | The first version said | Now | Source |
|---|---|---|---|
| 1 | TW4, DA2, TW5 | TW4, HB (combat hurtboxes, D70), DA2, DA3a beside DA4a, TW5 | the owner; HB and D70 are on `feat/tw4-aiming` (5e18a22) until TW4 merges |
| 2 | One task DA4 for moves and abilities | DA4a (move numbers) before TW5; DA4b (abilities) after ST | the owner |
| 3 | Abilities have almost no tests | 5 of the 16 abilities with code are protected, 11 are not (6.2) | the owner named `tests/identity.test.ts`; a check of the whole suite found `tests/squad.test.ts` too |
| 4 | DA1: tests and sliders | Also names every active balance rule in the merge report and before a push | the owner |
| 5 | The `basin` place has the wrong fog distance | Only the developer's art bench uses `basin`; the shipped range does not | read again |
| 6 | The dash divides its damage by 2.2 | Added why: a dash could hit several times until Pokémon collision came on for everyone (PC-P, 2026-12-07) | `git show 6a62cec` |
| 7 | The screen shake values "appear" to do nothing | They are leftovers: the fixed cameras and their shake retired at X1a (D4) | read again |
| 8 | DA3 records changes made during a run | That part is simulation code, so DA2 builds it. DA3a stays interface work and can run beside DA4a | review of the order |
| 9 | Five differences between abilities and their text or between sides | Nine, each a finding of its own (3.5) | read again |
| 10 | Two sliders wait for a restart | They act only after an evolution or a balance reload. A restart loses the edit | read again |

---

## 1. Assessment of the current architecture

The project is already mostly data-driven. It does not need a new architecture. It needs one standard, a few checks
and the removal of four pockets of rules that still live in code.

### What works and stays

| System | Why it is good |
|---|---|
| Rules tree, `src/rules/defaults.ts` | 34 blocks, 764 values, one place. Merge order is fixed in `src/sim/run.ts`: defaults, mode, mods, run overrides |
| Balance rules, `content/balance.txt`, `src/rules/balance.ts` | The best model in the project: named parameters with units and ranges, typed conditions, a fixed stacking order, a fingerprint, a log of changes by tick, a "why" view, errors in plain words |
| Camera rows, `src/rules/camera.ts:128-269` | Every setting has a label, help and range. Changes can be shared as a link and reset |
| Looks, `src/rules/styles/` | Layered styles with limits |
| Reactions, collision responses, targets, sizing, maps | Tables read by general code |
| Generated content, `src/content/` | Kept apart from authored content |

### What is missing

| Gap | Evidence (confirmed unless marked) |
|---|---|
| **Settings are hard to find.** | No index. 57 files in `src/rules/`, each with its own pattern. The tuning panel shows 14 of 764 rule values; 3 of the 14 crash, 2 do nothing, and 2 act only after an evolution or a balance reload. A restart loses every edit |
| **Nothing checks an edit.** | A misspelt rule path is accepted in silence (`deepMerge`). A misspelt field in `content/roster.json` is dropped in silence |
| **Some settings lie.** | 23 values in the rules tree have no reader (A5). Burn is 10 times its setting. Dash damage is its setting divided by 2.2 |
| **Rules are hidden in code.** | About 340 tunable numbers in `src/sim` (estimate), and 65 places that compare a content name such as `'blaze'` |
| **Tests block tuning.** | The owner's stamina trial in `content/balance.txt` (dash count 3, dash recharge 10) made 3 tests red on 2026-12-30. The file is back to its committed text now. A committed trial would block the deploy |
| **A moved replay hash does not say why.** | No fingerprint of the rules is recorded, so a data change and a code change look the same |

---

## 2. Recommended architecture

The owner accepted this section with the changes of section 7. docs/DATA.md is the rule in force.

### 2.1 What is data

Put a value in data when the owner could want a different value and the code would do the same thing with it. This
covers numbers, content, and the conditions of a rule.

Keep a value in code when it is one of these:
- mathematics, unit conversions, tolerances such as `1e-6`;
- buffer sizes, bit codes, hash constants, shader indexes, file layouts;
- the working of a solver or a generator, where a gate proves the result and a player sees no difference.

If you cannot decide, give the value a name in code and leave it there. Move it when a second user or a tuning wish
appears.

### 2.2 Four shapes, and no fifth

| Shape | Use it for | Example today |
|---|---|---|
| 1. Value | One number, switch or name | `player.stepHeight` |
| 2. Table of rows with stable ids | Content of one kind | species, moves, targets, reactions |
| 3. List of typed effects | "What this thing does": a kind that code owns, plus parameters | none yet; abilities need it |
| 4. Conditional modifier | "Change a value when a condition holds" | balance rules |

A general rule engine is not justified. Shapes 3 and 4 cover every case the audit found. The balance conditions
(`all`, `any`, `not`, comparisons) are JSON already. Move them to a shared module only when a second system needs
nested conditions.

### 2.3 Where the data lives

| Kind | Home | Enters the simulation |
|---|---|---|
| Rule numbers | `src/rules/defaults.ts`, one block per domain | yes |
| Content rows | `src/rules/<domain>.ts`, keyed by id | yes |
| Balance per Pokémon | `content/balance.txt` | yes |
| Imported content | `content/roster.json`, `content/catalogue.json` | yes, through the generator |
| Look, HUD, sound, input feel | `src/rules/<domain>.ts`, outside the rules tree | no |
| Player settings | `src/ui/settings.ts` | only through a run override |
| Generated | `src/content/` | never edited by hand |

**Source format: typed TypeScript tables that hold only JSON-compatible values.** Each table must survive a trip
through JSON unchanged, and a test proves it.

| | Typed tables (recommended) | JSON files | JSON with comments |
|---|---|---|---|
| The reasons beside each number (73 % of `defaults.ts` is comments) | kept | lost, or moved to a second file | kept |
| A misspelt name | the editor and the type check find it | needs a schema for each table | needs a schema for each table |
| Files that import the tables (109 import the defaults alone) | unchanged | a typed front needed for each | a typed front and a parser needed |
| A tool or a database writes it directly | no; it writes a tuning profile (2.5) | yes | yes, but comments are easily lost |
| Migration cost | small | large | large |

TypeScript also widens imported JSON to plain strings, so checks on names such as element ids are lost ([TypeScript
#32063](https://github.com/microsoft/TypeScript/issues/32063)).

### 2.4 One path from source to play

1. **Source**: the tables.
2. **Check**: names exist, types match, numbers are finite and in range, references resolve.
3. **Resolve**, in this fixed order. Later wins: defaults, mode, mods, tuning profile, balance rules (set, add,
   multiply, limits, bounds). Tests and scripts pass their run overrides in the profile's place.
4. **Run data**: one resolved object per run, with a fingerprint.
5. **Runtime state**: positions, health, timers. Never written back to 1 to 4.

Conflict rules:
- Objects merge by key. Lists are replaced whole. This is today's behaviour.
- When the first match wins, the order must be explicit: a list, or an `order` number. `collision.exceptions` relies
  on key order today. The database type Postgres `jsonb` does not keep key order ([Postgres
  documentation](https://www.postgresql.org/docs/current/datatype-json.html)).
- Ids are permanent. Positions in a list are not ids. The species list stays append-only, because replay hashes hold
  its positions.

### 2.5 The tuning profile: the bridge to the panel and to a database

A tuning profile is a small, named JSON object with only the changed values:

```json
{ "schema": 1, "name": "Snappier dash", "rules": { "player": { "coyote": 0.12 } } }
```

- The tuning panel exports it and loads it. A link can carry it.
- It enters where run overrides enter today.
- It is a draft. "Promote" means: the owner approves the changes, and they go into the source table in a commit. So
  each value keeps one source.
- It is never in the repository or in a build.
- An unknown name is refused, with the name in the message.

### 2.6 The database, later

Do not build a loader now. The database becomes an **editing** store: it exports a checked snapshot at build time, and
the page ships that snapshot. The game never asks a database for a value during play. This keeps the static site, the
offline start and determinism. Tables that survive JSON, checks that accept plain JSON, and stable ids are the only
preparation needed.

Start this work when one of these is true: someone other than the owner edits content; values must change without a
deploy; players make content.

### 2.7 Versions

- Data in the repository needs no version. Data and code travel in one commit.
- Data that outlives a build needs a `schema` number and a list of retired names: tuning profiles and links, player
  settings and, later, replays.

### 2.8 Finding a setting

- `docs/DATA.md`: the standard, plus one table of domains (purpose, source, how to edit, when a change applies). About
  27 rows.
- `npx tsx scripts/data.ts find guard`: searches every value and prints its path, value, unit, comment and file line.
- `npx tsx scripts/data.ts species charizard`: every fact about one Pokémon, and where each one lives.
- `npx tsx scripts/data.ts export`: all tables as JSON.

The field list is made on demand and not committed. A committed list of about 800 fields would go stale or conflict on
parallel branches.

---

## 3. Audit

### 3.1 Already data-driven: leave as is

Rules tree, balance rules, collision responses, reactions, targets, sizes, traversal, camera, picture, styles, water,
shadows, signals, station cues, key bindings, navigation and physics settings, gate profiles.

**Maps stay in TypeScript.** They hold only plain data once built, and a test hashes them. Their source uses loops and
unit helpers that JSON would lose, and `build()` does not check `role`, `surface` or `tags`, so the type check is the
only check they have.

### 3.2 Findings to migrate

Every row must keep play the same. "Replays" means that `checksum.ts all` prints every scenario "as recorded".

| # | Finding | Now | Move to | Affects | Benefit | Cost, risk | Proof |
|---|---|---|---|---|---|---|---|
| A1 | **Tests pin the live balance file** | `tests/balance.test.ts:42` and two more read `content/balance.txt` and expect no active rule | A test fixture. One test only checks that the shipped file has no error | deploy | A trial never turns the tests red | small, low | Suite green with a trial rule on, and with none. DA1 also names every active rule in the merge report and before a push, because the red test is the only guard today |
| A2 | **Broken sliders** | `src/ui/ui.ts:985-990`: `xp.*` crash; `player.dashCooldown`, `camera.lead` do nothing; `hero.topSpeed`, `damage.critChance` act only when something else makes the game work out the Pokémon again | Remove 5 and repair 2 now (DA1). Panel made from metadata later (A6) | tuning panel | The panel tells the truth | small, low | A test: every row's path exists |
| A3 | **No check on overrides** | `deepMerge` in `src/sim/run.ts` accepts any key | `src/rules/validate.ts`, used by `createRun`, the panel and tests. A short list names the blocks that accept new ids | all modes, mods, scenarios | A typing error is named | medium, low | Replays; a test with a misspelt path |
| A4 | **Values that JSON cannot hold** | `Infinity` at `defaults.ts:384` and `materials.ts:26,30,34` (JSON turns it into `null`); 18 regular expressions in `src/rules/moves.ts`; Sets in capabilities, tags, station cues, environment art; get and set functions in the camera and picture rows | "No limit" as an absent value; pattern text and lists; rows with a path in place of functions | sizing, bodies, tuning panel | Export, link and database become possible | small, low | JSON round-trip test; replays |
| A5 | **Rule names with no reader** | `player.radius`, `dashCooldown`, `pickupRadius`, `moveSlots`, `moveSlotsLate`, `lateSlotLevel`; all of `camera`; `sim.maxFrameDt`; `size.wideSeed`; `damage.weatherNerf`; `moves.autoAimRange`; `squad.max`; `hazards.recover`; `feel.damageNumbers`; three `gen.budgets` names; `gen.widths.fight`. `feel.shakePlayerHurt` and `feel.shakeNova` are read, but nothing draws the shake (X1a, D4) | Delete | none | No setting that does nothing | small, low | Type check; replays; the check of 5.1 |
| A6 | **Hand-written tuning panel** | 14 rows typed by hand; edits are not saved, not exported and not recorded in the run | One metadata row per exposed value: path, label, unit, range, step, help, when it applies. The camera's link and reset code, made general | tuning panel, camera tab, balance parameters | Every exposed value can be tuned, copied and shared | medium, low | Panel test; a mid-run change appears in the run's log |
| A7 | **Ability rules in code** | `src/rules/abilities.ts` holds names and text only. The numbers are branches in `src/sim/combat.ts:30-43, 94-117, 173, 210-221` and `src/sim/enemies.ts:207, 365`, written twice (player, enemy) | Typed effects on the ability's row: `boost`, `immune`, `absorb`, `takes`, `onContact`, `resist`, `statusTime`, `speed`, `endure`, with a side where the sides differ. Text filled in from the numbers | combat, enemies, HUD text, balance `ability` selector | A new ability of a known kind needs a row only. Flame Body becomes possible without code | medium, **medium**: 11 of 16 abilities have no test (6.2). Six read statuses that ST replaces | DA4b, after ST. Tests written on the old code first; replays |
| A8 | **Move numbers in code** | About 60 in `src/sim/moves.ts` and 40 in `effects.ts` (estimate): dash damage divided by `2.2` (`:397`), every buff +30 % and +20 % (`:736`), lob, homing, boomerang, chain and barrage shapes | Fields on `rules.archetypes.<id>`, with an optional value per move | all moves, bot, TW5 | Moves can differ by data | medium, medium | DA4a. Tests on the old code first; replays; same arithmetic (6.3) |
| A9 | **Statuses in code** | `combat.ts:131-178`, `enemies.ts:162-208, 246`; the player's paralysis time is typed in four places with values from 1 to 1.8 s | One status table for both sides | ST | One home for each status | none now | ST replaces it: amend ST |
| A10 | **Ground states and element links in code** | `cells.ts:97-138`; wet ground after ice lasts 10 s (`:104`) or 6 s (`:246`); element to reaction agent three times (`reactions.ts`, `cells.ts:78`, `rules/capabilities.ts`); liquids twice (`physics/world.ts:160`, `sim/hazards.ts:24`); wet time tied to the id `badlands` (`meshworld.ts:30`) | Fields on the element row; a ground-state table; a field on the biome | I4 | New ground effects are rows | none now | I4 replaces it: amend I4 |
| A11 | **Enemy behaviour numbers in code** | About 48 in `src/sim/enemies.ts` (estimate): speeds at `:54-56`, ranges at `:270-285` | `rules.enemy.behaviours.<id>`. Movement patterns stay code | T1, T2 | Waves can be tuned | medium, medium | Amend T1; replays |
| A12 | **Raid party in simulation code** | `src/sim/modes/hold.ts:39-42` | A table in `src/rules/` with role names | G2b | Parties are content | small, low | Amend G2b |
| A13 | **Combat feedback in code** | `src/render/renderer.ts:354-560, 755-763, 947-999`: effects per event, status tints, number styles. The hurt and heal colours have a row (`signals.ts:172`) that nothing reads | `src/rules/effects.ts`: a row per event with ring, burst, ribbon and label parts | TW6 | Hit feedback can be tuned | medium, low | Amend TW6; compare the drawn lists |
| A14 | **HUD numbers and colours in code** | Four low-health rules: 20 % (`hudmodel.ts:44`), 20 % and 50 % (`ui.ts:647`), 50 % (`hudconsole.ts:59`), 30 % for music (`adaptive.ts:28`). Two low-health reds in `style.css` | `src/rules/hud.ts`; CSS colours written from it | HC, STM | One place for the HUD | small, low | Amend HC |
| A15 | **Marker sizes and copied colours** | `signalfill.ts:88-123`; own and neutral colours retyped in `ui.ts`, `tuning.ts`, `style.css` | `SIGNAL_LOOK`, `teamcolours.ts` | TW7 | One place for the markers | small, low | Amend TW7 |
| A16 | **Content input is not checked** | `scripts/build-content.mjs`: a misspelt field in the roster is ignored. Curation is typed in `import-pack.mjs:70-80, 186-194, 377-451` | A field check that names the line; `content/curation.json` | roster, generator | A typing error is named; curation is visible | medium, low | The generated files are identical, byte for byte |
| A17 | **Body and push numbers** | About 59 in `bodies.ts` and `capabilities.ts` (estimate). The push-speed formula is typed four times (`bodies.ts:160, 219`; `capabilities.ts:138, 253`) | `rules.bodies`, `rules.caps`, one function | physics feel | One change moves every push | medium, medium | When touched; replays |
| A18 | **Sound and input feel** | Music rules `adaptive.ts:23-35`, mix `audio.ts:75-178`, cries `cries.ts:26-28`, dead zone typed twice (`stick.ts:5`, `input.ts:325`), look speed `hostframe.ts:25` | `src/rules/audio.ts`, `src/rules/inputfeel.ts` | none queued | Tunable sound and look speed | small, low | When touched |
| A19 | **Player settings** | 12 settings load without a check (`src/ui/settings.ts:29-57`); a bad saved `combat` value reaches the rules (`main.ts:165`); options are typed in the interface code | One table: default, options, label, check. `picture.ts:13-36` is the model | settings page | A bad save cannot reach play | small, low | When touched |
| A20 | **Rule numbers retyped in text** | Help says "30 s" (`ui.ts:932`), "two Reflex charges" (`:930`); recaps say "0.15 s" (`caplog.ts:94`) | Text filled in from the rules | help, recap | Text stays true after tuning | small, low | When touched |
| A21 | **Address parameters** | About 110 in about 11 parsers (estimate) | One list, on the model of `actorlight.ts:54-84` | tools, docs | Names can be found | medium, low | Low value: when touched |

### 3.3 Per-Pokémon facts: do not merge

Facts about one Pokémon sit in about ten tables: roster, kits, sizes, anatomy, traits, tags. Each table is keyed by
the species id and has its own domain, which is also how a database would hold them. Most rows are optional
exceptions. Merging them would touch many files for no new ability. The real problem is finding them, and `data.ts
species <id>` solves it. A test checks that every id exists.

### 3.4 What stays in code

- **Enemy movement patterns, cast shapes, flood and fire spread, pathfinding.** These are algorithms. Their numbers
  are data.
- **Solvers**: camera, dynamic resolution, collision, controller tolerances.
- **Shape recipes for rocks and trees.** Their main values are data already. The rest is hand-made form.
- **Shader mathematics, colour science, buffer layouts.**
- **Order lists that are shader or hash indexes** (`SHAPES`, `PATTERNS`). Data refers to their names.
- **Test bot tuning** (about 30 numbers). It is a tool. Move it last, or never.

### 3.5 Differences between a setting or a text and the game

The migration keeps each of these as it plays today. Each one is a finding in docs/ROADMAP.md and a separate decision
of the owner. The task named asks.

| Finding | Difference | Where | Asked by |
|---|---|---|---|
| F360 | Burn and poison deal 10 times their setting. A 3 s burn deals about 1.8 times the hit, on top of it | `defaults.ts:437`, `combat.ts:171-172` | ST |
| F361 | A dash attack lands its setting divided by 2.2 (30 becomes about 13.6). The divisor is from the first commit, when a dash hit again every 0.08 s while it touched. With Pokémon collision (PC-R, on for everyone since PC-P, 2026-12-07) it hits each Pokémon once per charge | `moves.ts:397`, `effects.ts:405-411` | DA4a |
| F362 | Pressure is marked as working ("your cooldowns recover 15% slower") and has no code. It is the ability in use of 12 Pokémon | `abilities.ts:32` | DA4b |
| F363 | Water Absorb and Dry Skin heal an enemy by a quarter of its health. They heal the player by that or by half the hit, whichever is smaller. The text gives the first only | `combat.ts:108, 218` | DA4b |
| F364 | Swarm boosts Bug moves for a player, and every contact hit for an enemy | `combat.ts:19, 41, 94` | DA4b |
| F365 | Ground stays wet 10 s after heat melts its ice, and 6 s after the ice runs out | `cells.ts:104, 246` | I4 |
| F366 | The `basin` look has its own fog distance (240 m) in the style table. The old sky table has no `basin` row, so the draw distance uses the meadow's (130 m): 199 m instead of 230 m. Only the art bench uses `basin` | `src/render/sky.ts`, `styles/bindings.ts` | TW6 |
| F367 | Guts boosts an enemy that is burned, poisoned, asleep, chilled, confused or stunned. It boosts a player that carries a coat or is paralysed. The text gives the first | `combat.ts:40, 97` | DA4b |
| F368 | Overgrow, Blaze and Torrent boost a player at low health. They do nothing for an enemy that has them | `combat.ts:19, 37-44` | DA4b |
| F369 | Chlorophyll doubles an enemy's speed in Fire weather. It does nothing for the player | `enemies.ts:207` | DA4b |
| F370 | Static and Effect Spore slow the player to half speed for 1.5 s. Used by the player, they stun the enemy for 1.2 s | `combat.ts:114-115`, `enemies.ts:365-366` | DA4b |

The ability texts are not shown in the game today: only an ability's name is.

### 3.6 Needs investigation

- Some biome fields (`props`, `ecology`, `music`) appear to have no reader.
- Nothing appears to create the `hostileSlam` and `heal` zones. Some move flags have no setter.
- Eight drawing functions in `pixelart.ts` and the renderer's old particle list are unused (confirmed). Delete them in
  TW6.
- Only one content source is pinned. The others use the latest version, so the generator's output can change by
  itself.

---

## 4. Migration plan

One permanent rule, a small set of tasks, and additions to queued tasks. Most of the hidden tables (A9 to A15) sit in
systems that queued tasks will rewrite. Moving them first would do the work twice.

### 4.1 Order

*2027-01-01 (D85): the order below is replaced by "The order now" in docs/ROADMAP.md. An opponent and the move lab come first. DA2 and DA3a follow in stage 3, smaller. DA4a joins RW, DA4b joins
UP, and DA5 is parked.*

| Step | When |
|---|---|
| DA0 | 2026-12-31 |
| DA1 | Any time now. It shares at most `src/main.ts` with TW4, and `scripts/gates.ts` with QM4: the one that merges second merges `main` first |
| TW4, then HB | As planned (D70 item 1: "Own task, right after"). HB changes what attacks hit, so it moves every replay. DA2 starts from the baseline after it |
| DA2 | After HB is merged. TW4 and HB change the main rules file |
| DA3a beside DA4a | After DA2, before TW5. DA3a is interface work, DA4a is simulation work. Never two simulation tasks side by side |
| TW5 | After DA3a and DA4a |
| DA3b | After TW5 |
| DA4b | After ST |
| DA5 | Any time after DA2. It touches scripts and content only |

### 4.2 Tasks

Scope, acceptance criteria and gates of the tasks up to TW5, and of DA5: docs/tasks/DA1.md, DA2.md, DA3a.md, DA4a.md,
DA5.md. DA3b and DA4b get their briefs from `/design` when their turn comes.

| Task | Objective | Findings | Needs | Impact | Effort | Risk |
|---|---|---|---|---|---|---|
| **DA0** The data standard | The owner never repeats the brief | none | the owner's approval | high | small | very low |
| **DA1** Tuning never breaks the build | A trial keeps the tests green; the panel tells the truth; no forgotten trial goes live unnamed | A1, A2 | none | high for its size | small | low |
| **DA2** The foundation | Names are checked, tables survive JSON, settings can be found, a moved hash names its cause, a change during a run is recorded | A3, A4, A5 | HB merged | high | medium | low |
| **DA3a** The tuning panel, first step | Search, changed values, reset, copy, import, export, share link; default, override and value in use side by side | A6 | DA2 | high for the owner | medium | low |
| **DA3b** The tuning panel, second step | A saved list of named profiles, and compare | A6 | DA3a, TW5 | medium | small | low |
| **DA4a** Move numbers as rows | TW5 and the owner can tune every shot, dash and buff | A8 | DA2; no other simulation task beside it | high | medium | medium |
| **DA4b** Abilities as rows | A new ability of a known kind needs a row only | A7 | DA2, ST | high | medium | medium |
| **DA5** Checked content input | A typing error in the roster is named | A16 | DA2 | medium, higher as the roster grows | medium | low |

**The split of DA4 is worth its cost.** The two halves touch different files: moves are in `moves.ts` and
`effects.ts`, abilities in `combat.ts`, `enemies.ts` and `abilities.ts`. So the split adds one more branch, gate run
and review, and no double work. It saves writing six abilities twice (Guts, Static, Effect Spore, Early Bird, Vital
Spirit and Magma Armor read statuses that ST replaces). The price is time: until ST, a new ability still needs code,
and the owner cannot tune abilities from the panel. If the owner wants that sooner, the other ten abilities do not
need ST.

### 4.3 Additions to queued tasks

| Task | Add |
|---|---|
| STM | It already asks for prices as data. Its values go on the tuning panel as metadata rows |
| HC | A14. Its brief (rewritten on 2026-12-31, D73) already asks for every size, time and switch as data and on the panel. Add: the four low-health limits stand together in that table, each with its value of today |
| TW5 | Uses DA4a's rows. No new shot number in code |
| TW6 | A13: a table of effects per event. Deletes the unused drawing code first. Asks F366 |
| TW7 | A15: marker sizes and colours from their tables |
| ST | A9: one status table for both sides. Asks F360 |
| I4 | A10: ground states, element links, liquids and weather as rows. Asks F365 |
| T1 | A11: enemy behaviour numbers as rows |
| G2b | A12: the Raid party as a table |
| X1c | Rewrites `docs/CUSTOMISING.md` from `docs/DATA.md`. Its sections 5, 6, 8 and 9 describe deleted systems. The note at the top of `content/roster.json` is out of date |

### 4.4 When touched

A17 to A21 get no task. A task that edits one of those areas moves the values it touches, in its own commit, before
its other changes.

---

## 5. Making it permanent

### 5.1 Automatic checks (`tests/data.test.ts`, in `npm test`)

| Check | False alarms |
|---|---|
| Every registered table survives JSON unchanged | none expected |
| Every data file in `src/rules/` belongs to a listed domain | rare: helpers are listed as helpers |
| Overrides, profiles and panel rows name existing values of the same type | none, with the list of open blocks |
| Every reference by id resolves | none expected |
| Every value in the rules tree has a reader | some. Values read in a loop need an exception list. My trial run took 4 s |
| Comparisons with a content name in `src/sim`: 65 today, and the number may only fall | low. `tests/determinism.test.ts` uses the same method |

### 5.2 Judgement, helped by a tool

- `scripts/prereview.ts` lists new numbers in the changed lines of `src/sim`, `src/render` and `src/ui`. It never
  fails.
- The reviewer decides. A hard rule would be wrong too often: `src/sim` has 569 non-trivial numbers and the audit
  judged about 340 tunable. In `src/render` it is a few hundred of 3,296.
- The brief has a "Data" part: "the values, content and conditions this task adds or touches, and the table for each".
  "None" is a valid answer.

### 5.3 The text in CLAUDE.md

Six lines, approved by the owner, under "Data first": what goes in data, find its home first, what stays in code, no
content names in the simulation, one commit with its checks and tests, and no change in play. They link to
docs/DATA.md. DA2 adds the search command to the second line when the tool exists.

`AGENTS.md` does not exist here. `CLAUDE.md` has its role. A second file would be a second source, so do not add one.
If another tool needs it, make it one line that points to `CLAUDE.md`.

### 5.4 Considered and not recommended

| Mechanism | Why not |
|---|---|
| ESLint with a "no magic numbers" rule | Mostly false alarms here, and a new toolchain |
| A schema library (Zod, TypeBox) | The types and one small checker cover data we write ourselves. Reconsider when data comes from outside: a database or players |
| A generated index in the repository | Goes stale and conflicts between branches. Search on demand |
| A general rule engine | No case needs it. The "configuration complexity clock" describes how such engines become a worse programming language ([Hadlow](https://gwern.net/doc/www/mikehadlow.blogspot.com/9f8cf24f7d2f4a1723bb65c140e0e360adc35ae9.html)) |

---

## 6. Verification

### 6.1 Four levels for each migration

1. **Same data.** Export the resolved rules and tables before and after. The difference holds only the names the task
   meant to change.
2. **Same behaviour.** `npx tsx scripts/checksum.ts all` prints every scenario "as recorded". The fixture is never
   updated in a migration task.
3. **Same maps.** `gameplayHash` is unchanged. No `WORLD_VERSION` or `MODEL_VERSION` bump.
4. **Same speed.** `perf-sim-mesh-50` passes.

For drawing code, compare the filled draw lists on a fixed seed, then captures.

### 6.2 Replays prove only what they play

Six species are played in the scenario tracks. To see what the suite protects, a copy of the code at 024f9ab ran the
whole suite with these switched off: 11 abilities on both sides, the player's side of Flash Fire, Levitate, Water
Absorb and Sturdy, and the boost of an enemy's Flash Fire. Two tests noticed, both in `tests/squad.test.ts`, and no
replay did.

| Protected | By |
|---|---|
| Flash Fire, Levitate, Water Absorb, Sturdy on a wild Pokémon | `tests/identity.test.ts:38` |
| The same four on the player | `tests/squad.test.ts:136, 147` |
| Blaze on the player | `tests/identity.test.ts:57` |
| **Not protected:** Overgrow, Torrent, Swarm, Dry Skin, Magma Armor, Early Bird, Vital Spirit, Guts, Static, Effect Spore, Chlorophyll | nothing |

So a task first adds a test on the old code for each branch it moves, and then moves it. DA4b writes the tests of
these eleven.

### 6.3 Two traps

- **Keep the same arithmetic.** `x / 3` and `x * (1/3)` differ for 133 of the first 400 whole numbers. A value that
  divides today stays a divisor.
- **Keep every random draw, in the same order.** Even a cosmetic popup at `combat.ts:109` draws from the combat
  stream.

### 6.4 Replays and versions

- **Now:** no player replays exist. The recorded ones hold a seed, inputs and hashes. No old configuration needs to be
  kept.
- **Add in DA2:** a fingerprint of all data the simulation reads, printed by `checksum.ts` beside each result and
  never part of the replay hash. A moved hash then says "the data changed" or "the code changed".
- **When a value is tuned on purpose,** replays move. That is correct. The commit re-records them and gives the
  reason, as today.
- **Alternative: replays on frozen rules.** Tuning would then never move a hash, but the recorded runs would no longer
  test the shipped game. Not recommended.
- **When player replays exist:** store the build, the data fingerprint, the map hash and versions, the mode, the
  tuning profile, the balance and tuning log, the seed and the inputs. Refuse a replay from another build. Factorio
  does this ([forum](https://forums.factorio.com/viewtopic.php?p=608172)). To play old replays, keep the whole old
  build. An old configuration alone is not enough, because the code changes too.

---

## 7. The owner's decisions (2026-12-31, D72)

| # | Question | Offered | The owner's choice |
|---|---|---|---|
| 1 | How tuned values are saved | (a) a panel with "Copy changes" and a link, recommended; (b) a live file for all rules; (c) as now | (a), "with import and export", in two steps: the first before TW5, saved profiles and compare after it. A profile "is never a second source of defaults, and it never ships" |
| 2 | Timing | (a) between aiming and projectiles, recommended; (b) only DA2 there; (c) all after TW7 | (a), in the corrected order of 4.1. "Where a planned task already replaces a system, put the migration in that task" |
| 3 | Source format | (a) typed tables that survive JSON, recommended; (b) JSON files | (a). "Do not add a database, a generic rule engine or another storage architecture without a demonstrated need" |
| 4 | The differences of 3.5 | (a) keep all and decide each later, recommended; (b) fix some now | (a). "Each one is a separate decision for me" |

**Open, each asked by the task that needs it:** the differences of 3.5; whether a share link also works on the live
site (DA3a); whether the live site shows that a balance rule is on (DA1).

## Sources

- [Factorio: data lifecycle](https://lua-api.factorio.com/latest/auxiliary/data-lifecycle.html): game data is loaded
  and checked first, then fixed for play.
- [Factorio forum: replays from another version](https://forums.factorio.com/viewtopic.php?p=608172)
- [StarCraft II forum: replays of an earlier
  version](https://us.forums.blizzard.com/en/sc2/t/previous-version-of-the-game-replay-cannot-be-watched/28344)
- [The Configuration Complexity Clock, Mike
  Hadlow](https://gwern.net/doc/www/mikehadlow.blogspot.com/9f8cf24f7d2f4a1723bb65c140e0e360adc35ae9.html)
- [Google SRE workbook: configuration](https://sre.google/workbook/configuration-specifics/)
- [TypeScript issue 32063: literal types of imported JSON](https://github.com/microsoft/TypeScript/issues/32063)
- [PostgreSQL: JSON types](https://www.postgresql.org/docs/current/datatype-json.html)
- [Valibot: comparison of schema libraries](https://valibot.dev/guides/comparison)
