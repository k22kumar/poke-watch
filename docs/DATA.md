# Data standard

How this project holds its rules, values and content. The owner chose it on 2026-12-31 (ROADMAP D72). The audit behind
it, with every finding and the reasons: docs/research/data-architecture.md.

It applies to every feature, fix and refactor. Parts marked *(DA…)* are not built yet; the task that builds them is
named.

## 1. What is data

Put a value in data when the owner could want a different value and the code would do the same thing with it. This
covers:
- numbers and switches of a gameplay rule, and balance values;
- content: a Pokémon, a move, an ability, a status, a target set, a map;
- the conditions under which a rule applies;
- the look, the sound, the HUD and the feel of the controls.

Keep a value in code when it is one of these:
- mathematics, a unit conversion, a tolerance such as `1e-6`;
- a buffer size, a bit code, a hash constant, a shader index, a file layout;
- the working of a solver or a generator, where a gate proves the result and a player sees no difference.

If you cannot decide, give the value a name in code and leave it there. Move it when a second user or a wish to tune
it appears.

**New mechanics are code.** Data creates and changes Pokémon, moves, abilities and statuses that use existing
mechanics. Write a new mechanic in code first, then give it parameters. Do not force complex behaviour into
configuration.

**Small steps.** Prefer a small improvement of an existing table to a new abstraction or a large move. Add no
database, no general rule engine and no other storage without a demonstrated need (section 9).

## 2. The four shapes

| Shape | Use it for | Example |
|---|---|---|
| 1. Value | One number, switch or name | `rules.player.stepHeight` |
| 2. Table of rows with stable ids | Content of one kind | species, moves, targets, reactions |
| 3. List of typed effects | What a thing does: a kind that code owns, plus its parameters | none yet; abilities *(DA4b)* |
| 4. Conditional modifier | Change a value when a condition holds | the balance rules (docs/BALANCE_RULES.md) |

Start with these four. Add another only for a concrete requirement that none of them meets, and record why here.

Do not compare a content name in the simulation (`element === 'blaze'`). Put the trait on that content's row, and read
the trait.

## 3. Where data lives

Every rule and every piece of content has one authoritative source. Find it here first and extend it. Do not make a
second source. *(DA2 turns this table into a list in code and adds a search command.)*

| Domain | Source | Changes play | Its doc |
|---|---|---|---|
| Rule numbers, one block per subject (34 blocks) | `src/rules/defaults.ts` | yes | the comment beside each value |
| Balance per Pokémon | `content/balance.txt` | yes | docs/BALANCE_RULES.md |
| Pokémon: who is in the game | `content/roster.json`, read by the generator | yes | docs/SPECIES.md, docs/PIPELINE.md |
| Pokémon: preferences, restrictions, size pins | `src/rules/profiles.ts` | yes | docs/SIZING.md, docs/LOCOMOTION.md |
| Pokémon: kits, the hero pick | `src/rules/heroes.ts` | yes | docs/HEROES.md |
| Pokémon: body, sight and attack origins | `src/rules/anatomy.ts`, `extent.ts` | yes | docs/WORLDGEN3D.md Q15c |
| Pokémon: what an attack meets (the trial, its setting, the corrections by hand, how the art is drawn) | `rules.hitBody`, `src/rules/hitbodies.ts`; the pieces and the pictures' times: generated, `src/content/hitbodies.ts` | yes | docs/SIZING.md "The hit body", docs/PIPELINE.md |
| Types and their chart | `src/rules/elements.ts` | yes | docs/SPECIES.md |
| Moves by kind | `rules.archetypes`, `src/rules/moves.ts` | yes | docs/HEROES.md |
| Aiming, and what a move needs (its origin, its room, a target, whether walls stop it) | `rules.aim`, read through `src/rules/moveneeds.ts` | yes | docs/THIRD_PERSON.md "Aiming and attacks" |
| The crosshair's states: shape, colour, hold | `src/ui/reticle.ts` | no | docs/THIRD_PERSON.md "Aiming and attacks" |
| Abilities | `src/rules/abilities.ts` (text only today; the numbers are in code) *(DA4b)* | yes | none yet |
| Tag Actions, coats, reactions | `src/rules/tags.ts`, `reactions.ts` | yes | docs/SQUAD.md |
| Capabilities, bodies, materials | `src/rules/capabilities.ts`, `materials.ts` | yes | docs/SYSTEMIC.md |
| Collision responses | `src/rules/collision.ts` | yes | docs/COLLISION.md |
| Traversal | `src/rules/traversal.ts` | yes | docs/LOCOMOTION.md |
| Target sets | `src/rules/targets.ts` | yes | docs/RANGE.md |
| Statuses | `rules.damage`, and code *(ST)* | yes | docs/STATUS.md |
| Maps, map envelope, shapes | `src/rules/maps/`, `envelope.ts`, `archetypes.ts`, `worldshapes.ts` | yes | docs/WORLDGEN3D.md, docs/SHAPES.md |
| Modes | `src/mods/index.ts` | yes | docs/RANGE.md |
| Camera and framing | `src/rules/camera.ts`, `framing.ts` | picture and aim | docs/CAMERA.md |
| Look of the world | `src/rules/styles/`, `envart.ts`, `envwater.ts`, `shadows.ts`, `actorlight.ts` | no | docs/RENDER3D.md |
| Picture rules, visibility, signals, colours | `src/rules/picture.ts`, `visibility.ts`, `signals.ts`, `teamcolours.ts` | no | docs/VISIBILITY.md, docs/RENDER3D.md |
| Hit effects | code *(TW6)* | no | none yet |
| HUD values: the low-health limits, and the HUD's sizes, times, colours, switches and status rows | `src/rules/hud.ts` | no | docs/COMBAT_HUD.md |
| Sound and input feel | code, moved when touched | no | docs/AUDIO.md, docs/CONTROLS.md |
| Key bindings, player settings | `src/input/bindings.ts`, `src/ui/settings.ts` | only through a run's rules | docs/CONTROLS.md |
| The move lab's opponents and ready tries: a tool of `npm run dev`, never in the page for players | `src/lab/data.ts` | no | docs/LAB.md |
| Generated content | `src/content/` | never edit it by hand | docs/PIPELINE.md |

Facts about one Pokémon sit in several tables, each keyed by its id. That is on purpose: each table has its own
subject. *(DA2 adds a command that shows every fact of one Pokémon.)*

## 4. How to write data

- **Format: typed TypeScript tables that hold only JSON-compatible values.** A table must survive a trip through JSON
  unchanged. Do not use `Infinity`, `NaN`, `undefined`, a Set, a Map, a regular expression, a date or a function.
  *(DA2 changes the few that do, and adds the test and a JSON export.)*
- **Ids are permanent.** Refer to a row by its id, never by its position. The species list is append-only: replay
  hashes hold its positions.
- **State the order when order matters.** Where the first match wins, use a list or an `order` number. Never rely on
  the order of an object's keys: a database may not keep it.
- **Describe each value beside it:** what it does, its unit, its limits, what it depends on, and why it has this
  value. Leave out what the name already says.
- **Write derived values as code**, not as a second number. Examples are a damage per second from a damage and a tick,
  or a colour in CSS from a colour in the rules.
- **Text for the player takes its numbers from the rules.** Do not type a rule's number in a sentence.
- **Keep five things apart:** source tables, generated data, resolved rules, derived values and the state of a run.
  Never write a run's state back to a source.

Derive the tuning panel, the checks and the search from the tables wherever practical. A value that the panel shows
has one metadata row: its path, label, unit, limits, step, help and when a change applies. Do not write the same
limits in two places. *(DA3a)*

## 5. From the source to the game

There is one fixed order. A later layer wins.

1. **Defaults**: the source tables.
2. **Mode.**
3. **Mods**, in the order the mode lists them.
4. **Tuning profile** *(DA3a)*. Tests, scripts and the page's own run overrides (`ruleOverrides`) enter here too. A
   profile wins over them.
5. **Balance rules** (`content/balance.txt`), per Pokémon: set, then add, then multiply, then limits
   (docs/BALANCE_RULES.md).

Rules for the layers:
- Objects merge by key. A list is replaced as a whole.
- A layer may change a value only where the defaults have one, except in the tables that accept new ids. A name that
  does not exist is an error that gives the name. *(DA2; today a misspelt name is accepted in silence.)*
- The result is one resolved object per run. Systems read `ctx.rules`, never the defaults.
- Do not change the resolved rules in place. A change during a run goes through one function that applies it between
  two ticks and records the tick. `setBalance` does this for the balance rules; *(DA2)* adds it for the other rules.

## 6. Tuning profiles *(DA3a, DA3b)*

A tuning profile is a **named draft that holds only changed values**. It is never a second source of defaults, and it
never ships: no profile is in the repository or in a build.

```json
{ "schema": 1, "name": "Snappier dash", "rules": { "player": { "coyote": 0.12 } } }
```

- For each value the panel shows the **default**, the **override** and the **value the game uses now**. When a balance
  rule changes a tuned value, the panel names the rule.
- The owner can reset one value or all of them, copy the changes, and import, export or share them as a link.
- **Promote** means: the owner approves the changes, and Claude Code puts them in the defaults in a commit. The commit
  gives the reason, and it records the replays again when they move. Nothing is promoted without the owner's word.
- `content/balance.txt` stays (D28). It is the last layer.

## 7. Checks

Check data where it enters: when the generator reads authored content, when a run is made, when a profile is imported,
when a player's settings load. Check:
- **types**: the same type as the default, and finite numbers;
- **values**: inside the stated limits;
- **references**: every id exists;
- **limits across fields**: for example a minimum that is not above its maximum.

An error gives the name and the line or path, in plain words. `src/rules/balancefile.ts` is the model.

What runs in `npm test` *(DA2)*: the JSON round trip, the domain of every rule file, the names in overrides and panel
rows, the references, the values that nothing reads, and the count of content-name comparisons in `src/sim/` (65 on
2026-12-31; it may only fall).

What a person decides: whether a new number in code is a rule. `scripts/prereview.ts` lists new numbers in changed
code *(DA2)*. It never fails, because most numbers in code are correct where they are.

## 8. Tests and replays

- **A valid balance change must not break a test without need.** Test behaviour and invariants apart from tunable
  values: "a dash costs one charge", not "a dash recharges in 1.8 s". Tests that need values bring their own fixture.
  No test reads a live tuning file, except to check that it has no error.
- **Keep an exact-value test where the value is an intentional requirement**: a contract with the maps, a budget, a
  canon fact, a value the owner fixed. Say so in the test. docs/PROCESS.md "Tests" has the three kinds (D22).
- **Record a baseline before you migrate behaviour.** Where no test or replay plays a branch, write its test on the
  old code first.
- **A move to data changes nothing in play.** Prove it in this order:
  1. the resolved rules before and after differ only in the names the task means to change;
  2. `npx tsx scripts/checksum.ts all` prints every scenario "as recorded", and the fixture is not updated;
  3. no `gameplayHash` moves;
  4. `perf-sim-mesh-50` passes.
- **Keep the arithmetic.** `x / 3` and `x * (1/3)` differ for some values. A value that divides stays a divisor.
- **Keep every random draw, in the same order**, also a draw that only decides a cosmetic popup.
- **When a setting and the game differ, do not repair it in the move.** Record an F-row in docs/ROADMAP.md, and name
  the task that asks the owner. Each difference is a separate decision.
- **A tuned value may move a replay.** That is correct. The commit that promotes it records the replays again and
  gives the reason.

## 9. Versions, player replays and a database

- Data in the repository needs no version: the data and the code travel in one commit.
- Data that outlives a build carries a `schema` number and a list of retired names: tuning profiles and links, player
  settings, and later player replays.
- A run has a fingerprint of all data the simulation reads. `checksum.ts` prints it, so a moved hash says whether the
  data or the code changed. It is not part of the replay hash. *(DA2)*
- A player replay will store the build, the data fingerprint, the map's hash, the mode, the profile, the log of
  changes, the seed and the inputs. The game will refuse one from another build. An old configuration alone cannot
  play an old replay, because the code changes too.
- A database, if one is ever needed, is a place to edit. It exports a checked snapshot when the game is built. The
  game never reads it during play. Reasons to start: someone other than the owner edits content, values must change
  without a deploy, or players make content.

## 10. Steps for every task

1. List the values, content and conditions that the task adds or touches. The brief has a "Data" part for this
   (docs/tasks/README.md).
2. Find the table for each one in section 3. Extend it.
3. If the task edits an area whose numbers are still in code, move the numbers it touches first, in their own commit,
   with every replay "as recorded".
4. Change the data, its checks, its doc and its tests in one commit.
5. Name each value that you left in code and that a reviewer could question, with the reason.
