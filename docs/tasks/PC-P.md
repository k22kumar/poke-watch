# PC-P: Pokémon collision, variant C becomes the default

**Type:** production implementation. It is the promotion brief of PC and PC-R (docs/PROCESS.md "Experiments": keep).
A player feels the change on the 3D stack, so the report carries a feel check.

**Written:** 2026-12-07, main 5a21aa0 (`/design`). The measurements ran on main 5e3676a. Main 5a21aa0 adds SF, which
changes only render code, its style rules, a capture tool, a render test and docs: no sim code.

**Assumes:**
- D27 (Pokémon collision: solid by default, responses as data; "by default" is the promotion's target).
- D34 (variant C, the real-life push), and the owner's answers during PC and PC-R (docs/tasks/PC.md "The owner's
  answers", docs/tasks/PC-R.md "The owner's answers during the build").
- The owner's verdict on PC and PC-R (2026-12-03, after playing): keep C, "settle on c"; A and B: "Remove them"
  (`docs/DESIGN.md` "Active experiments" row PC; ROADMAP rows PC, PC-R).
- D46 answer 2 ("Collision first": PC-P merges before X1a).
- D49 (2026-12-06 and 2026-12-07, this brief's owner answers: Tackle's strength; collision performance).
- D8 (the tile game is frozen until X1b), D20 (two acceptances), D28 (`mass` and `resistance` are balance values).
- `docs/DESIGN.md` Systems row "Pokémon collision" (validated: variant C).

## Goal

The owner's words (2026-12-02, D27): "I want all Pokémon, including player-controlled and AI-controlled Pokémon, to have
physical collision by default."

The verdict (2026-12-03, after playing C against A): "settle on c". A and B: "Remove them".

The cutover (2026-12-06, D46 answer 2): "Collision first". Pokémon are solid from the 3D game's first day.

Performance (2026-12-07, D49 item 2, in full there): "Preserve solid-body collision and establish a scalable collision
architecture now." "Ensure that collision performance meets the existing budget under realistic gameplay conditions.
Retain the 500-Pokémon stress test as a scalability benchmark." "Do not sacrifice collision accuracy, gameplay
consistency, physical presence, or competitive fairness for performance."

## Today

On main 5a21aa0:
- Collision runs only with `rules.collision.actors` on (off by default), and only on the 3D stack (`collisionOn` in
  `src/sim/contacts.ts`: the flag, `is3D`, and the navigation bridge's `full`).
- The default preset is A (`mass`). The page turns collision on with `?collide=mass|shove|real`. `scripts/stuckwatch.ts`
  and `scripts/perf-sim.ts` take `--collide`.

## Measured for this brief

`/design`, 2026-12-06 and 2026-12-07. A throwaway copy of main 5e3676a, with `actors: true` and `preset: 'real'` as
the defaults and no other change:
- `scripts/checksum.ts all`: `range-charmander-3d` and `gorge-hold-3d` move. The other 14 scenarios print "as recorded".
  The two moved scenarios still meet their `needs`.
- `npm test`: 5 reds, all named in Scope item 10. Two are in `tests/collision.test.ts`, one in
  `tests/meshrange.test.ts`, and two are the moved replays in `tests/replays.test.ts`.
- `tests/meshrange.test.ts` "spawn, walk, jump, hit a dummy, hold and throw a loose object" fails with "holds 0,
  throws 0". Tauros' basic move is Tackle. With bodies solid, its eight Tackles shove the Geodude dummy 7.8 m (3.0 m
  without collision), and Tauros ends 8.8 m from the nearest throwable (0.3 m without collision). Wrap then reaches
  nothing. The test's subject still ships. Its input track assumed that Tauros passes through the dummy.
- The crowd cost. Command: `npx tsx scripts/perf-sim.ts <bodies> --repeat 3 --gate --physics rapier --nav navmesh`,
  hazards on. Values are the min of 3, p95 / p99, in ms. Both columns ran on the same machine in the same session:

  | Bodies | Without collision (main) | With C |
  |---|---|---|
  | 50 | 0.369 / 0.535 | the run ended at 55.2 s: the bot was knocked out in a hazard |
  | 100 | 0.518 / 0.682 | the run ended at 84.4 s, the same way |
  | 200 | 0.772 / 0.943 | 1.131 / 1.372 |
  | 500 | 1.546 / 1.870 | 7.608 / 8.661 (gate FAIL) |

  - C at 500 with hazards off: 7.760 / 8.826. A at 500 with hazards on (`--collide mass`): 4.655 / 7.164. F199
    recorded A at 2.61 / 2.73 with hazards off (2026-12-03).
  - Collision's added p95 is 0.36 ms at 200 bodies and 6.06 ms at 500. That is 1.8 µs per body at 200 and 12 µs per body
    at 500: the work per body grows 6.7 times while the crowd grows 2.5 times.

## Scope

1. **Investigate the cost first, while the flag still exists.** Run the investigation on the branch's base, or on its
   first commits, before you remove `actors`. Find where collision's added time goes at 50, 100, 200, 300 and 500
   bodies, with collision on and off. Break it down by part:
   - the detection: grid candidates, sweeps, the slide's second query;
   - the exceptions;
   - the response: shoves, bounces, and the moves of knocked bodies;
   - the enemies' soft spacing;
   - navigation re-plans;
   - anything else the profile shows.

   Count the candidates and the queries per body per tick at each size. Explain why the work per body grows between 200
   and 500 bodies. Write the result in docs/COLLISION.md "Cost", with the numbers.
2. **On by default.** Remove `rules.collision.actors`. Collision runs on every run on the 3D stack (`is3D` and the
   navigation bridge's `full`). Off the 3D stack (the tile game, or one flag alone) nothing changes: no contact runs, and
   every tile scenario stays as recorded.
3. **One response table: C's.** Remove presets A (`mass`) and B (`shove`) and the preset switch. The table holds C's four
   context responses directly. Every value C has on main 5a21aa0 stays unchanged (`COLLISION_PRESETS.real` in
   `src/rules/collision.ts`). Keep `byMove`, the four exceptions with their on and off states, `defaultMass`, `knockMin`,
   `touchPad` and `skin`.
4. **Remove what only A and B used:** the `momentum` and `force` drives, and the response fields that only they read
   (`scale`, `massExp`, `minMassRatio`). If C or the code still needs one of them, keep it and say why in the report.
   The reason: the owner said "Remove them". C's `conserve` drive already reads every property D27 names (mass, size
   through the radii, speed, momentum, applied force, resistance), and `byMove` keeps one response per attack.
5. **The flag-off side of each branch stays.** Each `collisionOn` branch in `src/sim/effects.ts`, `src/sim/enemies.ts`
   and `src/sim/player.ts` keeps its other side, because the tile game still runs it until X1b (D8). Name each such
   branch in X1b's ROADMAP row, so that X1b deletes it with the tile stack.
6. **The page and the tools.**
   - Remove `?collide=` (`src/main.ts`). `?mesh=range` plays with collision. An old link that still carries
     `&collide=...` opens normally and ignores it.
   - Remove `--collide` from `scripts/stuckwatch.ts` and `scripts/perf-sim.ts`. Their both-flags runs now include
     collision. `scripts/navwalk.ts` (`NAVWALK_RULES`) follows the default.
7. **A scalable collision architecture** (D49 item 2).
   - **One seam for the broad phase.** Put the question "which bodies can this move touch" behind one module. A later
     finer grid, hierarchy or batching then changes only that module, and the callers (`src/sim/player.ts`,
     `src/sim/enemies.ts`, `src/sim/effects.ts`) stay as they are.
   - **A reference pin.** Add a test that compares the detection with a brute-force reference (every body against every
     body) on seeded crowd scenes. For every move, both must find the same first contact. It is an invariant (PROCESS
     "Tests"): no speed-up may change who touches whom, when, or where.
   - **Classify every cause that the investigation finds.** Use these rules:
     - **Fundamental: fix it now.** The work per body grows with the crowd's size or density (more candidates or queries
       per body as the crowd grows, a pass over every body for each body, a rebuild for each query). Also fundamental: a
       structure that the callers depend on would have to change to fix it later (the detection's interface, where the
       broad phase lives, the per-tick data layout).
     - **Specialised: defer it to co-op waves (T1) as an F-row with its numbers.** A constant-factor gain inside the
       detection that later work can make without changing its callers. Examples: finer cells, tighter loops, sleeping
       or idle bodies, spreading work over ticks, workers.
     - **Never.** Anything that changes an outcome: skipped contacts, a coarser step for crowds, soft bodies in crowds,
       approximate distances, a cap on the bodies that collide.
   - **Make each fix after the promotion commit.** Each fix must keep every replay scenario "as recorded" (the two `-3d`
     scenarios now run collision, so they show it), keep C's pins and pass the reference pin.
   - **Acceptance.** Report collision's added cost per body at 50, 100, 200 and 500 bodies, before and after the fixes.
     The added cost is the branch's tick cost less the base commit's cost without collision. The target is an added cost
     per body at 500 bodies of at most 1.5 times its value at 200 (today 6.7 times). If the target is not met, the report
     shows what causes the remaining growth, with numbers, and why it is not fundamental. A remaining fundamental cause
     is a stop.
8. **The budget under realistic conditions, and the benchmark** (D49 item 2).
   - **A realistic gate.** Add a gate that holds the existing budget (p95 ≤ 2 ms, p99 ≤ 3 ms, min of 3) on the 3D stack
     with collision on and hazards on, for a crowd of 50 Pokémon. Put it in every profile that has `perf-sim-3d`
     (`movement`, `nav`, `world`, and so `full`). Its name and its command are D10 choices.
     Why 50 (this brief's choice, `/design` 2026-12-07): today's largest fight is the Hold's raid party of 5 with the
     player, and the range has 4 targets. A 3v3 with raid parties stays under 20. 50 leaves more than twice that as
     headroom and stays well below the crowd sizes the owner deferred to co-op waves. The rejected alternatives: the real
     scenes alone (6 bodies or fewer: too small to show a cost); 100 or 200 (closer to co-op wave sizes, which D49
     defers).
   - **The benchmark.** `perf-sim-3d` (500 bodies, both flags, now with collision) stays in the same profiles as a
     benchmark. The gate runner prints its numbers and never passes or fails it (`scripts/lib/gateprofiles.ts`,
     `scripts/lib/gaterun.ts`). Record its numbers after the work in docs/COLLISION.md "Cost".
   - **F200.** The realistic gate's runs and the benchmark's runs must complete with hazards on. Today a shove or a
     bounce knocks the tool's bot into a lethal hazard at 50 and 100 bodies, and the run ends. Fix it in the tool, not in
     the sim. For example, keep the tool's bot out of hazard knockouts.
   - Update every record that states the 3D perf gate: CLAUDE.md "Commands" (the performance line), docs/TESTING.md if it
     names the gate, and the gate runner's own docs.
9. **One hit per charge (F231).** One hit per Pokémon per charge becomes the 3D game's rule. Dash damage does not change.
   The owner, 2026-12-06 (D49 item 1): "Keep as played".
10. **Tests.** The experiment probes become behaviour pins of C, because the owner played C and kept it (docs/PROCESS.md
    "Tests"). The pins name behaviour, never a feel value:
    - walking blocks and slides;
    - a charge shoves the front Pokémon and stops;
    - a packed line does not chain;
    - heavier targets are shoved slower (Rattata, then Geodude, then Snorlax, still above zero);
    - a light charger bounces back off a heavy one;
    - an enemy charger bounces off a heavy player;
    - one hit per Pokémon per charge;
    - C's charge has no fixed push on a Pokémon it strikes, unless the move's own entry keeps it;
    - a crowd reaches the player and never enters it;
    - the queue exception;
    - determinism;
    - no body ends inside another body or inside geometry.

    The changes below are the only assertion changes allowed. Name each changed line in the report.
    - `tests/collision.test.ts`:
      1. "off by default" (`defaultRules.collision.actors === false`) becomes "on by default on the 3D stack": the
         default table is C's. This is a structural assert.
      2. In the first test, the A and B asserts (`COLLISION_PRESETS.mass` and `.shove` with `shoveSpeed`) go with A and
         B. "ordinary movement blocks" stays, on C's `move` response.
      3. "walking into a Pokémon ... with the flag off": the on half stays, with no override. The off half moves to a run
         off the 3D stack (physics alone), where the body passes through and no contact runs. It pins "collision runs
         only on the 3D stack" until X1b.
      4. "A mass decides" and "B attacks shove" go with A and B. C's pins cover their safety asserts.
      5. "a dash into a packed line" (preset `shove`) and the first determinism test (preset `mass`) run on the default
         table. Their asserts stay.
      6. The crowd test and the queue test drop the `{ actors: true }` override. Their asserts stay.
      7. In C's formula test, "A and B keep the hit's fixed push", "A never bounces" and "B never bounces" go. "C's move,
         knock and other responses equal A's" becomes a structural assert of C's own: `move` and `other` block and slide,
         `knock` blocks and stops.
      8. "One hit per Pokémon ... in every variant" runs on the default table only.
      9. Every other C test drops its `{ actors: true, preset: 'real' }` override. Its asserts stay.
    - `tests/shapeground.test.ts` (`MESH(map, shapes, collide)` and "the shape switch ... all four combinations with
      PC's switch run"): the `collide` dimension goes, because the switch it toggled goes. The asserts stay once, with
      collision on: the test ground refuses to load without the shape switch and loads with it, and the range plays the
      same with the shape switch on and off.
    - `tests/meshrange.test.ts` "spawn, walk, jump, hit a dummy, hold and throw a loose object": every assertion stays.
      Its input track may change so that Tauros reaches a throwable before the hold loop. For example, walk to the
      nearest throwable first, or hold and throw before the Tackles at the dummy. Give the reason in the commit.
    - `tests/fixtures/replays.json`: re-record `range-charmander-3d` and `gorge-hold-3d` only. Do it once, in its own
      commit, with the reason in the message: "PC-P: Pokémon collision on by default on the 3D stack (D27, D46)". Every
      other scenario stays as recorded.
    - Add a coverage counter of contacts, and a need of at least one contact for the two `-3d` scenarios
      (`tests/fixtures/scenarios.ts` `needs`), so that the replays prove that collision ran. This change is additive.
    - Add the reference pin of Scope item 7. This change is additive.
11. **Records.**
    - `docs/COLLISION.md`: change it from an experiment to production. Describe one response table (C), how to tune it,
      "Play it" (`?mesh=range`), the broad-phase seam, the cost (Scope items 1, 7 and 8), and the tests as behaviour
      pins. Remove A and B from its tables.
    - `docs/BALANCE_RULES.md` (`mass`, `resistance`): "Read only while Pokémon collision is on" becomes "Read on the 3D
      stack".
    - `docs/DESIGN.md`: the Systems row "Pokémon collision" becomes **production** (the flag is gone, and tests pin C).
      Remove the PC row from "Active experiments". Add to "Rejected and superseded": variants A "mass decides" and B
      "attacks shove", rejected 2026-12-03 ("settle on c"; "Remove them"), removed by PC-P.
    - `docs/ROADMAP.md`: set the PC-P row's end state. Close or update F199, F200 and F231 with what PC-P did. Add the
      F-rows for deferred causes (Scope item 7). Name the tile-only collision branches in X1b's row (Scope item 5). Note
      in the CM row that PC-P is done.
    - Leave dated records as they stand: docs/tasks/PC.md, docs/tasks/PC-R.md, and docs/SHAPES.md's measurements.

## Commit order

1. The investigation's record (Scope item 1).
2. The promotion (Scope items 2 to 6, 9, and the test changes of item 10).
3. The two re-recorded replays, in their own commit.
4. Each fix of Scope item 7, each one hash-invariant.
5. The gates and the records (Scope items 8 and 11).

## Out of scope

- C's values, contexts, exceptions and bounce. The owner tunes them in the rule file later.
- The tile game (D8). It has no collision, and the flag-off branches stay until X1b.
- Specialised large-crowd optimisations (D49 item 2). They wait for co-op waves (T1) as F-rows.
- F201 (the exceptions are cached per run). It stays open, because nothing flips a switch during a match.
- Thrown props (`caps.bodyCollisions`), an animation for a shove or a bounce, charged moves (CM), and X1a's re-scripted
  range replays.

## Records to read

- docs/tasks/PC.md (all), docs/tasks/PC-R.md (all), docs/COLLISION.md (all).
- ROADMAP D27, D34, D46, D49; rows PC, PC-R, PC-P, X1a, X1b, CM; F199, F200, F201, F231, F232.
- `src/rules/collision.ts`; `src/sim/contacts.ts` (`firstContact`, `settle`, the grid query); the `collisionOn` call
  sites (`src/sim/effects.ts`, `src/sim/enemies.ts`, `src/sim/player.ts`); `src/main.ts` (`collideParam`);
  `scripts/stuckwatch.ts`, `scripts/perf-sim.ts`, `scripts/navwalk.ts`, `scripts/lib/crowd.ts`;
  `scripts/lib/gateprofiles.ts`, `scripts/lib/gaterun.ts`.
- `tests/collision.test.ts`, `tests/shapeground.test.ts`, `tests/meshrange.test.ts`, `tests/replays.test.ts`,
  `tests/fixtures/scenarios.ts`, `tests/gates.test.ts` (if it pins the profiles).
- docs/PROCESS.md "Tests", "Experiments" and "Gates"; docs/TESTING.md; docs/BALANCE_RULES.md (`mass`, `resistance`);
  docs/tasks/GR.md (the gate runner).

## Open questions

- **Decide now:** none. The owner answered both questions of this brief (D49).
- **Can wait:** C's values. The owner tunes them after the cutover.
- **Needs play:** none. The owner played C and kept it. The feel check below confirms that the default plays as C did.

## Feel check (in the report)

Open the 3D range with no `collide` in the address. Check these against C as the owner played it with `&collide=real`:
- Tauros' Tackle into Rattata, Geodude and Snorlax shoves each one by its weight.
- Squirtle's Tackle into Snorlax bounces Squirtle back.
- Walking into a Pokémon stops at its body.

## Gate profile

`full`. Allowed:
- `holdplay` is "not built yet" (G2b writes it).
- `perf-sim-3d` misses its old bar (p95 ≤ 2 ms, p99 ≤ 3 ms) until Scope item 8 makes it a benchmark. After that, it is
  reported and never judged.

Every other gate must pass, the new realistic gate included. With collision on by default, `navwalk-3d`,
`stuckwatch-3d`, `stuckwatch-shapes` and `range-3d` run with it, so PC's and PC-R's hand-run flag-on gates become the
profile's own. Their known lists stay as they are.

## Stop conditions

- A scenario other than `range-charmander-3d` and `gorge-hold-3d` moves, or either of them stops meeting its `needs`.
- A fix of Scope item 7 moves a replay hash, breaks one of C's pins or fails the reference pin.
- A test fails that Scope item 10 does not name, or a named test needs an assertion change that Scope item 10 does not
  list.
- A tile-stack result changes (any flag-off scenario, or a flag-off reference).
- `stuckwatch-3d` or `stuckwatch-shapes` shows a new TRAPPED, or `navwalk-3d` fails off its known list.
- The realistic gate fails after the work.
- A fundamental cause remains (Scope item 7), or its fix needs a contract change outside `src/sim/contacts.ts`,
  `src/rules/collision.ts`, the enemy pool's grid and the enemies' move loop.
- A value of C changes, or one of C's behaviours on main changes.

## Lanes

Sim lane, before X1a (D46). Never run it beside another sim task: JL is one. Render tasks may run beside it.

## F-number note

Take the next free numbers across `main` and the branches in flight. On 2026-12-07 they were F268 and D50 (main
5a21aa0, after SF took F266 and F267, and this brief took D49). `feat/vs-vegetation-shadows` may also take numbers
from F268 on. The task that merges second renumbers its own.

Set the row to its end state on the branch.

## Record (2026-12-07)

Branch `feat/pc-p-collision-default`, from main `4c41318` (JL merged). How it works, its cost and how to tune it:
`docs/COLLISION.md`. Commits in the brief's order: the counters and the cost tool (`d44ea5e`), the investigation's record
(`8db6505`), the promotion (`47bdbc3`), the two replays (`ec21465`), the fixes (`b3cc926`), the gates and the records.

### Decided without asking (D10)

1. **The realistic gate:** `perf-sim-3d-50`, `npx tsx scripts/perf-sim.ts 50 --repeat 3 --gate --physics rapier --nav
   navmesh`, in `movement`, `nav` and `world` (so `full`), before `perf-sim-3d`. The crowd is `REALISTIC_CROWD` (50) in
   `scripts/lib/gateprofiles.ts`, one constant perf-sim and the profiles read. Measured: p95 0.317, p99 0.415 ms.
2. **How the benchmark is never judged:** on the 3D stack perf-sim's `--gate` judges the bar only up to
   `REALISTIC_CROWD`; above it the line reads `benchmark ...` and the run exits 0 unless it fails to finish. The runner
   prints "reported" for a gate marked `benchmark` (its JSON status stays `pass`: it ran to the end). The tile stack's
   `--gate` is unchanged. Alternatives: a new runner status (changes the `gates/1` summary schema and its counts
   assertion in `tests/gates.test.ts`); dropping `--gate` from the benchmark's command (fails the gates test's rule that
   every perf-sim gate carries `--gate`). Neither assertion is in the brief's list. Covered by `tests/gates.test.ts`
   ("the 3D budget holds at the realistic crowd; the 500 run is a benchmark beside it", added in review round 1: the
   benchmark mark, `REALISTIC_CROWD` in the realistic gate's command, both gates in `movement`, `nav` and `world`);
   measured: the benchmark's line at 500 and the gate run's "reported".
3. **F200 in the tools:** `scripts/lib/crowd.ts` `keepBotAlive` refills the bot's health and holds its liquid clock
   (`hzT`) at 0 before each step, so a shove into a lethal liquid drains it but never ends the run; perf-sim and
   contactcost use it. The clock decides only the knockout's deadline; flag-off runs, which never reached it, are
   unchanged. Alternatives: a respawn rule (the bot leaves the scene for seconds), hazards off (not the realistic scene).
4. **The teammate shortcut reads the table:** a move takes it when `exceptionFor` lets a teammate contact through with
   its per-contact facts (overlapping, flying against walking) false: such an exception matches whatever those facts are.
   Nothing names the queue exception. Alternative: a test on `blockT` against the queue's `blockedFor` (breaks when the
   table changes). Covered by `tests/contactref.test.ts`.
5. **The broad phase's shape:** a cursor over the existing grid (`NearCursor`, no copy, early stop), in the grid's own
   order; the reference (`NEAR_REFERENCE.on`, every slot, and no shortcut in `settle`) for the pin only. Alternatives: keep
   `Grid.query`'s copy (no early stop); a finer contact grid now (specialised by the brief, F271).
6. **The detection's counters** in `ctx.contactStats` (`moves`, `queries`, `candidates`, `sweeps`, `shortcuts`,
   `scanCandidates`, `playerCandidates`) and the `ContactClock`, never read by the sim; `scripts/contactcost.ts` kept as
   the tool that reads them (`--collide` works only on a commit before the promotion: since it the tool refuses it, as
   item 9's tools do; `--save` and `--against` compare with a base run).
7. **The `drive` field stays with its one value `conserve`:** C's formula test asserts it, and a later drive is a data
   change.
8. **A zero-mass guard** in `shoveSpeed` and `afterSpeed`: with A's ratio test gone, two bodies of 0 kg would divide 0
   by 0; the guard returns 0, as the ratio test did. 0 kg comes only from `rules.collision.defaultMass` set to 0, for
   Pokémon with no canonical weight (a balance rule's `mass` is clamped to at least 0.1 kg). Covered by the first test of
   `tests/collision.test.ts` (0 kg against 0 kg: no shove, no bounce; added in review round 1).
9. **The tools refuse `--collide`** with a message (perf-sim, stuckwatch, and contactcost since review round 1), so an
   old command does not run a different scene silently. The page ignores `&collide=`, as the brief says.
10. **The off half of the walking test** runs the tile range on the physics flag alone: a mesh world refuses to load
    without both flags.
11. **The meshrange track:** after the Tackles, Tauros walks to the nearest throwable until within 1.2 m (the replay
    tracks' hold reach, `tests/fixtures/scenarios.ts`), then holds and throws as before.
12. **A slide pin** (`collision (PC-P): walking into a Pokémon off its centre slides along its side ...`): the brief lists
    "walking blocks and slides" among C's pins and no test pinned the slide. Additive.

### Changed test lines (Scope item 10)

- `tests/collision.test.ts`: the header comment; the import of `COLLISION_RESPONSES` for `COLLISION_PRESETS`. 1: the
  first test's title, and "off by default" became "the default table is C's" (`responses === COLLISION_RESPONSES`, no
  `actors` or `preset` key). 2: the four A and B `shoveSpeed` asserts went; "ordinary movement blocks" reads
  `COLLISION_RESPONSES.move`. 3: the walking test's title, its off half on a run off the 3D stack (the tile range, physics
  alone) and its two messages. 4: the tests "collision A ..." and "collision B ..." went. 5: the packed line and the
  first determinism test run on the default table. 6: the crowd and queue tests drop `{ actors: true }`. 7: in C's
  formula test `COLLISION_PRESETS.real.dash` reads `COLLISION_RESPONSES.dash`; "A and B keep the hit's fixed push", "A
  never bounces" and "B never bounces" went; "C's move, knock and other responses equal A's" became C's own: `move` and
  `other` block and slide, `knock` blocks and stops. 8: one hit per charge runs on the default table only (its loop over
  presets went). 9: every other C test drops its override; the bystander test keeps `{ byMove }` and reads
  `COLLISION_RESPONSES.dash`. Added: the slide pin.
- `tests/shapeground.test.ts`: `MESH` and `run` lose `collide`; the switch test asserts once, with collision on, under
  a new title; the validation-set test's `MESH` call.
- `tests/meshrange.test.ts`: the input track only (decision 11); every assertion stays.
- `tests/fixtures/scenarios.ts`: the `contacts` counter (a `contact` event), a need of 1 on the two `-3d` scenarios, and
  their `covers` text.
- `tests/fixtures/replays.json`: `range-charmander-3d` and `gorge-hold-3d` re-recorded, in their own commit.
- `tests/contactref.test.ts`: new, the reference pin.

### Feel check (for the owner)

Collision on the 3D range is C as the owner played it with `&collide=real`: the same table, the same values, and the
probes that pinned C's behaviour pass unchanged in substance. The owner's feel check is in the report.
