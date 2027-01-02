# Roadmap

The work queue and its status. One task per chat, on a branch off `main` (CLAUDE.md "Working with the owner"); each
task updates this file when it ends. Records of finished work stay in their own docs; this file points to them.

Row states (docs/PROCESS.md "Row states", task AU): **queued** (waiting to start; a task with a branch or a worktree is
held by that session), **decision** (waiting on an owner's answer before code; the row names the branch), **on hold**
(stopped by the owner or by `/design`; nobody starts or merges it), **ready to play** (an experiment merged behind its
flag, waiting for the owner's verdict), **done** (merged to `main`), **parked** (kept for later), **dropped** (will not
be done; the reason is in its notes). A queued row is tagged "foundation" or "bet" (task DL); a bet names the assumption
it rests on and starts only with the owner's go. Tasks run through `/next-task` (D17); "review" (on a branch, waiting
for the owner) and "next" are retired with it.

Started 2026-11-21 from the owner's queue and the open items of `docs/hero-shooter-pivot.md` §11, which is now a closed
record.

## Queue

| # | Task | Status | Notes |
|---|---|---|---|
| 1 | Housekeeping | done | `chore/housekeeping` (`df5c465`, `4571d2d`): this file, CLAUDE.md "Working with the owner", P7, P2(a). |
| 2 | P5: the live stutter and real-GPU frame time | done | `perf/stutter`. **Cause: not our code.** The owner's Chrome trace: every mousedown ran Ghostery's content script `whotracksme.js` for 325–363 ms (4 of 4 clicks); held fire, with no new mousedowns, was smooth. The script listens at window (bubble phase) and serialises the `innerHTML` of the clicked element's three nearest ancestors; on the canvas that reaches `<body>`, which holds the inline 26 MB script, and sends the string to the extension. Fix: while the pointer is locked, game clicks are handled at window in the capture phase and stop there (`e577720`; forced on, Ghostery loaded: 0 ms per click, was 103–132 ms). Unlocked clicks on the canvas (the capturing click, every click in the fixed views) paid it too until F13 (done). Also: the `?perf=1` overlay and `tools/stutter.mjs` (`ddf0b8b`), a session long-task count in the overlay (`cb6cd4e`), no per-prop garbage in `TileStage.draw` (`99d4650`). Mouse-look smoothing parked (F14). `tools/perf.mjs` still has no crowd to time (F8). |
| 3 | A1: Pokémon art outside the HTML | done | `perf/a1-art`: `dist/index.html` 26.7 MB → 1.43 MB. Plan and results: "Item 3: A1 plan" below (it replaces `docs/archive/size-extremes-plan.md` "Proposed stage A1", written for the survivor game). `dist/index.html` was 26.7 MB. **Second reason** (2026-11-21, item 2): an extension that reads the page's HTML pays for its size. Ghostery's per-click cost scaled with it: 26.7 MB → 110–130 ms, 14.6 MB (art.json stubbed) → 61–73 ms, 1.5 MB (art and mp3 stubbed) → 6–9 ms in Playwright Chromium here (about 4.6 ms per MB; the owner's Chrome is about 3× slower), and 25 MB of inert text in `<body>` reproduced it, so it is the DOM text, not the script's parse. |
| 4 | P2b: sim determinism | on hold (D85: stage 6). Was: queued, foundation | Narrowed to the sim code that survives the 3D overhaul (decision D7): the allow-list call sites (`tests/determinism.test.ts`) `Math.hypot` in `sim/bot.ts` and `sim/targets.ts`, `Math.tan` in `sim/moves.ts`, `Math.log` ×2 and a non-literal `**` in `rules/sizing.ts`. `sim/world.ts` and `sim/spatial.ts` are skipped: the overhaul replaces them (deleted at X1b). Also F11: every `x ** 2` (111 sites) becomes `x * x`, and the guard counts `** 2` from then on. Moves replay hashes: a planned re-record. *D85 (2027-01-01): needed when two machines must agree.* |
| 5 | T2 planning: P1 | on hold (D85: stage 6). Was: queued, foundation | After X1c, SB and TD (decisions D6, D7, D13). **P1**: per-player systems, and teams in damage (today one player, one enemy side). **F12** (hero bots must not see through wall corners) folded into I1a and **P6** (spikes and navigation faults on the Hold maps, F1, F2) into I3 (decision D7); I3 (2026-11-25) reproduces neither on the navmesh (F1, F2 notes). *D85 (2027-01-01): the sparring partner (SP) is the first part of P1. The rest waits until a fight of one against one is fun.* |
| 6 | The next `HAB_VERSION` bump | dropped | The habitat generator is replaced by the 3D overhaul (decision D7). Was: two parts in one bump, with `docs/habaudit/baseline.json` regenerated: the navigation profiles (F3), and P2c, the 68 habitat-generator `Math` call sites on the allow-list (`world/habitat/`: landforms 33, dress 9, families 9, sanctuary-checks 5, validate 5, graves 2, index 2, ruins 2, lagoon 1). |
| 7 | T1 co-op wave, T2 3v3, exp → Candy, the dream shop | on hold (D85: stage 6). Was: queued, foundation | After X1c, SB and TD (decisions D6, D13). T1 takes the navigation faults it pays for (F1) and Hold balance (F4); T2 needs item 5 first. *2026-12-31 (D72): T1 moves the enemy behaviour numbers from `src/sim/enemies.ts` to `rules.enemy` (docs/research/data-architecture.md A11).* *D85 (2027-01-01): matches, teams, Candy and the dream shop wait until a fight of one against one is fun.* |

Done before this file: the hero-shooter pivot (`docs/hero-shooter-pivot.md`, merged `ad0cdc7`); pointer-lock request
handling, which unblocked the Pages deploy (`da19699`).

## The 3D overhaul (owner, 2026-11-22)

The tile world is replaced by a fully 3D one: a three.js renderer, a mesh world (WorldModel) and Rapier physics. The
plan, the WorldModel contract, the migration rules and the decisions are in `docs/OVERHAUL_3D.md`. Until the cutover
(X1a), new systems land behind flags that default off. The owner re-planned the rest on 2026-11-25 (D8 to D15 below):
the cutover is the 3D training range (D9), and the tile game is frozen until X1b deletes it (D8), so flag-off
`scripts/checksum.ts all` keeps running and the other flag-off gates are no longer required.
The overhaul's WM and WS were named P1 and P2 before the C0 review.

**The order now (D85, the owner, 2026-12-31; written down 2027-01-01).** This order replaces the order of D13 and the lists of D53, D72 and D77 below, which stay as
records. "First eligible" means the first row in this table whose conditions are met. The reasons and the card of each task: docs/research/strategy-report.md. *(D87, 2027-01-02: CVR, HF and SFX join stage 1, CV joins stage 2, and hit feedback leaves AP2.)*

| Stage | Rules of play (one task at a time) | Pictures (one task at a time) | Maps, tools, docs |
|---|---|---|---|
| 0 | SP0 | | the owner's ideas talk (`/design`) |
| 1 Try | HF (after CVR), then the owner's check of HB2 (HB-V part B), then FX | DF; the owner's play of CC; AP1 after the owner's verdict on HF | ML, RC (after the ideas talk), AN, QM5; CVR; SFX after HF's first stage |
| 2 Fight | SP, then FLN | AP2 | QM9, while the owner plays FLN; CV after the owner's verdict on HF |
| 3 Make | MK, WD, GW, EP1, DA2, RW, TW5 | AP3 | DA3a and DA3b (after DA2); FR (the owner, while MK is built) |
| 4 Tune | STM, then BKT | | |
| 5 Deepen | EL, then UP; then the next status effects, one at a time | their pictures | |
| 6 Widen | the rest of P1, T1 and T2, G2a, G2a-J, G2b, HM, P2b | TW9 with the sign-off of SH2 | X1c |

- **HF comes before the owner's check of HB2 (D87).** It repairs how hits are drawn and puts hit and miss signals on trial. Its first stage changes what the rules of play report, so no other task on the rules of play runs beside it. CVR is docs only and comes before HF. SFX is sound only: after HF's first stage it may run beside any task.
- **DEP and FU** run at any time. **EP2** follows the owner's verdict on EP1.
- **Never two tasks on the rules of play side by side.** SP0 and AP1 are throwaway branches, so they may run beside any task.
- **The main decision point is after FLN: is the duel fun?** If not, the fight changes before rules for the ground or new moves are added. MK can go on in any case.
- WD, GW and EP1 build the first ground and water rules. If time runs short, go on with RW after WD.
- At the end of stage 1, remind the owner of the old docs (row X1c).
- **TW7 with TW8** is one small drawing task. It waits for the owner's design and a frame.

**Order (D13).** *(Replaced by D85, above.)* Lane A: GR → G1a → G1b → G2a (*D48, 2026-12-06: G2a → G2a-J, after SH4's walk 3 and the shape sign-off*). Lane B: I2a → I1c → I2b → I2c (I2c since D16). G1b also needs lane B's I2a. Then X1a → X1b →
I4 → G2b → X1c. *(D50, 2026-12-07: SM-D runs between X1a and X1b: X1a → SM-D → X1b.)* *(D51, 2026-12-07: AC runs beside SM-D, before X1b.)* *(D52, 2026-12-09: X1b runs as X1b-1 → X1b-2 → X1b-3, before SH4.)* After X1c: SB, TD, then queue items 5 and 7 (P1, T1, T2).

**Added by D25 (owner, 2026-12-02).** G1c (the range's concept look, render side) and G0b (natural environments: the
investigation and design) start now and run side by side. G1d (the range as a habitat) is on hold until the owner has
evaluated the 3D range and movement and has reviewed G0b's proposal. The tasks that build G0b's capabilities get their
rows from that review. F157 is carried by these three. G2a: ask the owner before starting it (its row). *(Asked and
answered, D48, 2026-12-06.)*

**Added by D32 (owner, 2026-12-03).** The shape system: SH0 and SH1 start now and run beside PC (sim lane) and EA2's
art work; SH1 stays out of shared movement and collision code. SH2 waits for SH1 and for PC to be merged and technically
validated, then SH3, then SH4, each ending with the owner's walk. Rows for the later shape steps come from `/design`.
G2a still asks the owner first (G0b part 8: after the shapes and stacking). *(D48, 2026-12-06: G2a starts after SH4's walk 3
and the owner's sign-off of the shape test ground; G2a-J follows the owner's walk of G2a.)*

**Added by the owner's play notes (2026-12-02, `/design`; docs/DESIGN.md "The owner's play notes").** The rows are CT,
EG, SM, AR, VR, BR and PC. Lanes:
- render: CT, then AR and VR one after the other (both edit `src/render/signalfill.ts`);
- sim: EG, then BR, then PC (never two sim tasks side by side);
- SM is a spike and can run any time.
- EA1 (D29, the owner's art verdict) is a spike and can run any time. EA2 waits for the owner's review of EA1, and EA3
  waits for the owner's approval of EA2. *(2026-12-03: EA1 reviewed; EA2 is EA2a to EA2f, ordered with the shape system
  in docs/POOL_BASIN.md "What can run now, and what waits"; EA3 waits for EA2f's approval.)*

Whether X1a waits for any of them is the owner's to decide. *(D46, 2026-12-06: the owner's verdict is given, the 3D
range plays better than the tile range; X1a waits only for PC-P.)*

**Added by D72 (owner, 2026-12-31).** *(The order of this list is replaced by D85, above. The data standard stays.)* The data standard (docs/DATA.md) and its tasks:
- DA0 and DA1 are done.
- TW4 → HB → DA2 → DA3a beside DA4a → TW5 → DA3b. HB is the combat hurtboxes (D70).
  *2027-01-01 (D80): HB2 takes HB's place.*
  *2026-12-31 (D77): STM comes between HB and DA2, and after HC-P.*
- DA4b runs after ST. DA5 can run any time after DA2.
- Never two sim tasks side by side: DA2 and DA4a are sim tasks, DA3a is not.
- **TW5 also needs DA3a and DA4a**, beside what its row says. It puts no new number of a shot in code.

A done task's row is one line and a pointer to its record. Each row as it stood before the re-plan, with its gate
results, is in `git show 01c2169:docs/ROADMAP.md`. In follow-ups written before D13, "G1" reads G1a (world side) or
G1b (render side) and "G2" reads G2a (headless) or G2b, by the scopes in the table.

| ID | Task | Status | Notes |
|---|---|---|---|
| C0 | Record this plan | done | `docs/c0-overhaul-plan` (merged `0dec749`). Record: `docs/OVERHAUL_3D.md`. |
| C1 | Cleanup of obsolete code (overworld game, original creatures, classic generator, survivor chests, dead exports, historical docs) | done | `chore/c1-cleanup` (2026-11-23, merged `bb92c11`); the pre-cleanup state is tag `maplebrook-final`. Record: the merge commit, and `docs/archive/` for the historical docs. Follow-ups F20–F23. |
| WM | WorldModel types and the tile adapter | done | `feat/wm-worldmodel-clean` (2026-11-23, merged `e4c7a97`): `src/world/model.ts`, the tile adapter and its conformance gate. Record: docs/OVERHAUL_3D.md "WorldModel". Follow-ups F25–F29. |
| C2 | Layering fix and the import guard test | done | `chore/c2-layering` (2026-11-23, merged `e34952a`): the world-geometry core in `src/world/sight.ts`, and `tests/imports.test.ts`. Record: README §Architecture rule 1. Follow-up F24 (closed). |
| S1 | Rapier spike, record in docs/spikes/S1-physics.md | done | 2026-11-23 (merged `6bbdf73`); spike code on `spike/s1-rapier` (kept, never merged). Record, with the owner's answers O1–O9: docs/spikes/S1-physics.md. Follow-ups F34–F38. |
| S2 | three.js spike, record in docs/spikes/S2-renderer.md | done | 2026-11-23 (merged `583dcea`); spike code on `spike/s2-three` (never merged; I2a ports from it). Record, with the owner's six answers: docs/spikes/S2-renderer.md; decision 1's F39 condition is waived (D14). Follow-ups F39–F44. |
| WS | Sim world seam (hash-invariant refactor) | done | `refactor/ws-world-seam` (2026-11-23, merged `5823e91`): every sim system reads the world through `WorldQuery` and `worldOf(ctx)`, guarded by `tests/worldseam.test.ts`. Record: docs/OVERHAUL_3D.md "World seam". Follow-ups F30–F33. |
| G0 | 3D generator design, docs/WORLDGEN3D.md | done | `docs/g0-worldgen3d` (2026-11-24, merged `5126a3b`), design only. Record: `docs/WORLDGEN3D.md` (Q1–Q23; its Q-index names each decision's task), amended by D9, D11, D12 and D14. Follow-ups F45–F51. |
| WM2 | WorldModel contract v2 | done | `feat/wm2-model-v2` (2026-11-25, merged `cb03810`): the contract table as types, the material roles, the adapter's defaults. Record: docs/OVERHAUL_3D.md "WorldModel" and WORLDGEN3D "WorldModel contract changes". Follow-ups F52–F56. |
| I1a | Physics world and queries | done | `feat/i1a-physics` (2026-11-25, merged `25e20ed`): Rapier answers the sim's world queries behind `rules.physics.engine = 'rapier'`. Record: docs/OVERHAUL_3D.md "Physics (I1a)". Follow-ups F57–F65. |
| I1b | Character movement | done | `feat/i1b-movement` (2026-11-25, merged `01c2169`): on the physics flag the partner moves through Rapier's character controller. Record: docs/LOCOMOTION.md "Resolvers (I1b)" and docs/OVERHAUL_3D.md "Movement (I1b)". Its answers stand as recorded; its stuckwatch identity gate is a diagnostic since D8. Follow-ups F66–F75. |
| I3 | Navigation | done | `feat/i3-nav-mesh` (2026-11-25, merged `a749628`): recast navmeshes answer the seam's navigation behind `rules.nav.engine = 'navmesh'`; P6 folded in (D7). Record: docs/OVERHAUL_3D.md "Navigation (I3)". Follow-ups F76–F85. |
| CL | Camera law | done | `feat/cl-camera-law` (2026-11-25, merged `773c308`): the anatomy table, the single framing source and, behind `rules.aim.viewSight` (on at X1a), the eye check and the eye launch. Record: WORLDGEN3D Q15c and CL-Q2 to CL-Q13; docs/CAMERA.md "Direction for the 3D camera". Follow-ups F45, F51, F86–F99. |
| RP | Record the owner's re-plan of 2026-11-25 | done | `docs/rp-replan` (2026-11-25, merged `20ae318`), docs only; the owner's review answers (D15; F77, F100 and F102 answered; CLAUDE.md's F101 lines) followed on `main` the same day. Record: D8 to D15 below and in docs/OVERHAUL_3D.md. Follow-ups F100–F102. |
| GR | The gate runner | done | `chore/gr-gate-runner` (2026-11-27, merged `ccc0d79` as a fast-forward): `npx tsx scripts/gates.ts --profile <base\|movement\|nav\|world\|render\|hazards\|full>` runs a profile's gates as parallel processes within the CPU count, perf-sim alone at the end; a table, and `.gates/<commit>-<profile>.json`; exit 1 on a failure. Profiles are data (`scripts/lib/gateprofiles.ts`), on both flags (D8); flag-off references (stuckwatch physics off, perf-sim flags off) cached per main commit, as diagnostics. Brief and record (the profile mapping, decided without asking, the numbers): docs/tasks/GR.md. Gates: `npm run check` 739 tests (738 pass, 0 fail, 1 todo; `main` 734); `--profile full` 14 pass, 2 not built yet (worldcheck, holdplay), every gate the same status, exit code and summary line as its run alone; wall 1268 s against 1455 s sequential (navwalk-3d, about 1030 s, is the critical path: F127). Follow-ups F127–F129. |
| AU | The task loop, the design loop and the guards | done | `chore/au-autonomy` (2026-11-28), no game code. The owner's decisions D17 to D24 (below). Built: `docs/PROCESS.md` (the working rules, moved from the claude.ai project), the `/next-task` conductor (`.claude/skills/next-task/`), the `task-reviewer` subagent (`.claude/agents/`), the `/design` partner (`.claude/skills/design/`), the design ledger skeleton `docs/DESIGN.md`, the brief format `docs/tasks/README.md`, `docs/OWNER_PATHS` (the owner's music work), and the guards: permission rules, a PreToolUse hook (`.claude/hooks/guard.mjs`), session-start and pre-merge snapshots (`snapshot.mjs`), the merge lock (`lock.mjs`), `worktree.baseRef` `head`; `tests/guards.test.ts`. The gate runner's checksum judge also needs one row per scenario in `tests/fixtures/replays.json`. Replaces the unmerged `chore/pk-done-gate-skills` (its files were never committed). Record (inventory, decided without asking, the drills): docs/tasks/AU.md. Follow-ups F142–F144 (F141 is taken by G1a on its branch). |
| LE | The loop's efficiency: gates and review | done (2026-12-17) | `chore/le-loop-efficiency`. D56. No game code. **Built:** the 500-Pokémon benchmark runs once (a `movement` run 299.5 s to 172.7 s); a gate result stays reusable when its only missing gates are "not built yet" and allowed by the brief; `scripts/prereview.ts`, the checks a script can make before a review; review items are blocking or record, and only a blocking item needs another round; `tools/loopstats.mjs`. Records: docs/LOOP_AUDIT.md (the audit and "What LE changed"), docs/PROCESS.md "Gates" and "Review", docs/tasks/LE.md "Record". Follow-up F315 (`--reviewed` after a rebase; CX). The audit's other findings are the tasks RL, SS and CX. |
| RL | The records' layout | on hold (D85: only the one-line index of the decisions is made now, in FU). Was: decision | D56. Brief: docs/tasks/RL.md. Docs only. Waits for the owner's approval of the layout (follow-ups by task id in their own files; a one-line index of decisions), and for no task in flight that changes this file. Needs LE. *D85 (2027-01-01): the brief is stale.* |
| SS | Smaller sessions for a task | queued, bet | D56. Brief: docs/tasks/SS.md. A measured trial on three tasks; the bet: a task's records are enough to go on with fresh context. Starts only with the owner's go. Needs LE. |
| CX | Less standing context, and the audit's small items | done (2026-12-19) | `chore/cx-standing-context`. D56. No game code. **Built:** `CLAUDE.md` without the history (21.1 to 18.5 KB; every rule kept, the table in the record); the memory index without the merge records; one home per rule list (the stop list, asking the owner and the merge steps in docs/PROCESS.md, the review checks in the reviewer's file); the 15 document skills hidden from the listing in this project (the owner kept the Blender skills; the plugins' skills cannot be hidden per project: F320); `.gates/` keeps the builds of the newest four runs; `test:quick` removed; `checksum` and `replays.test.ts` both kept; Node 24 in `.nvmrc` for CI (after `npm test` on x64 Node 24); `playwright@1.65.0` named; `--profile a,b` runs each gate once; F315 fixed. Content-keyed gate results measured and not built (7 of 48 runs, 455 s in 20 days). Record: docs/tasks/CX.md "Record". Follow-up F320. |
| DL | Fill the design ledger | done | `docs/dl-design-ledger` (2026-12-01), docs only. `docs/DESIGN.md` filled from the records: its Vision kept as `main`'s (docs/VISION.md), with the owner's earlier lines and their settling against it in the record (2026-12-01: three differences keep VISION.md; "Candy + evolve is settled", added to VISION.md 5.7 and 13 on the owner's approval), their play verdicts of 2026-12-01 (moving and the differences between Pokémon: played, want changes; shooting, evolving, the range, the Hold and sound: played, keep), one row per system with its status, code, pins, records and open questions, the parked, rejected and superseded lists. A status `played-changes` added to the key. Each queued row tagged foundation or bet: only X1a and X1b are bets (owner, 2026-12-01: "Only the 3D switch"). Record: docs/tasks/DL.md "Record". Follow-up F150. |
| HU | HUD redesign: proposal | done: built and kept (the next row) | `docs/hud-redesign` (2026-11-28, merged through `feat/hud-console` at `daa7648`; `main` at `02291ca`). The owner asked for the gameplay HUD to be redesigned as an adaptable system (kits, inputs and modes are not final). Delivered for review, nothing in the game changed: today's HUD measured (10.6 % of the screen, health 21° from the point of gaze, fixed 10 to 12 px letters at any window size, a full-width strip the closer cameras put the Pokémon's feet on); principles with their evidence; an information plan; a module system (regions, seven pieces, a layout table, sizes in shares of the screen's height, three detail levels); four layouts drawn over real captures and compared by measured overlap; the one to try first (layout 2, Right console: 2.4 % of the screen, clear of the Pokémon in nine scenes, health at 13°); a HUD lab and a test plan. Record: docs/tasks/hud-redesign.md; mockups: docs/tasks/hud-redesign/mockups.html. Round 2 (2026-11-28): the owner chose layout 2 and gave notes; drawn as a compact block inset from the bottom-right corner (docs/tasks/hud-redesign/console.html): labelled Reflex with two large pips shared by Dash and Guard, ability states told by face, edge and mark, the Signature in a fixed first place with its charge as a percentage, Evolve as a prompt, a shape change of the reticle for a blocked shot; shown at 1080p on the Range frame and in a Hold fight, with a corner-of-the-eye check. It covers 3.4 % of the screen and none of the Pokémon; health is 22° from the point of gaze again. The owner approved building it; it is on `feat/hud-console` behind `?hud=console` (record there: docs/tasks/hud-console.md). The owner played it (2026-11-28): "Keep for now but not happy with it and will change later", after the main mechanics are right. **Parked: not accepted, no further work until the owner returns to the HUD.** Then, the same day: "keep the updated HUD for now and I change it later": on `feat/hud-console` the console is the HUD the 3D game starts in (`?hud=classic` gives the old one). Then (owner, 2026-11-28): "We will keep the new HUD UI/UX." The built layout is the 3D game's HUD. |
| G1a | Generator core and the 3D range: world side | done | `feat/g1a-generator-core` (2026-11-28; rebased onto `main` `4f95974`; merged `ad56e46` after the owner's review, with the typecheck fix `15414a0`: `scripts/worldhash.ts` no longer needs playwright installed to typecheck). Brief, design questions, the owner's answers 1–7 and the record: docs/tasks/G1a.md. Built: the space IR in 5 cm cells, the envelope (rungs, bands, legal tops, dressing under the lowest eye, the camera numbers), archetypes, `build` and `emit` with their backstops (bands, point-wise clearance, gaps, class C), gate classes A and C through the Probe, the 64-bit gameplayHash (FNV-1a, f64 for plain numbers) with its golden record checked in Node and Chromium and its CI rule, the dressing interface, `endgrain` as a model role (MODEL_VERSION 3), the mesh world (`rules.world.source = 'mesh'` on the 3D stack: a run plays the generated range through createRun), the 3D range (`range`, 128 × 128 m, 37 stations; the future abilities' stations off the practice route), terrain patches, F70 on generated meshes, F120 met (deepest enemy clip 0.025 m), D14 pinned, `scripts/worldcheck.ts`. Measured: controller cost on generated terrain flat in the triangle count (about 96 µs per body-tick at 8.7k, 34k and 82k triangles; 3.5 ms with Rapier's f32 fit), the hybrid beats all-merged trimesh, boxes stay the rock proxy, the crowd on the mesh range p95 1.375 / p99 1.560 ms. The owner's answers to the two questions the first run raised (2026-11-28): the Large rung is 1.60 m (F145 1A; WORLD_VERSION 2, the goldens re-recorded), and the range keeps its 0.45 m step and 1.40 m wall with the exact thresholds in test fixtures (F146 2A). Closing gates, on `main` `4f95974` (`0e0ee75`): `npm run check` 818 tests (817 pass, 0 fail, 1 todo), `dist/index.html` 2,082 KB; `checksum all` 16 of 16 as recorded; `gates.ts --profile world` 9 of 9 pass (worldcheck every map passes; navwalk-3d 2 known, 0 new; stuckwatch-3d 0 TRAPPED; navhash 6 of 6; perf-sim-3d min of 3 p95 1.577 / p99 1.920 ms); `scripts/worldhash.ts` Node and Chromium agree. Follow-ups F141–F149. The brief as it stood: D13 (the world half of WORLDGEN3D Q22.6's G1): the IR types, the kit, `build`, `emit`, gate classes A and C, the 64-bit hash, the dressing interface, the range as authored space IR with its stations, `scripts/worldcheck.ts`, and the "Numbers that G1 measures" (WORLDGEN3D "Open items") that need no renderer, with controller cost on the generated terrain first, before the 80,000-triangle cap is accepted. **Needs WM2, I1b, I3 and CL** (its class A gate needs the navmesh); it stops and reports if it needs any I2a piece. The model types and `MODEL_VERSION` are WM2's; G1a fills them from the generator. D9: it builds the range's liquid, breakable and timed-hazard stations as geometry. D15: its mesh-world seam answers liquid contact from the model's liquid volumes with the tile model's rule (no bed, F25), so the pond's swimming behaves at X1a as it does today; what the range gate lists as inert until I4 is the tall grass's burning, the breakable and timed-hazard stations, and Q9's new liquid rules. D14: the narrow clear-width rung is 1.20 m; it pins it with a test that a 1.20 m neck is open to the 5-cell narrow agent at every plan offset and refused to Large, and recomputes every number derived from the rung (F77). The camera inputs are CL-Q8's: `cameraClearance(rules)` in the framing source gives the `camera-clearance` ceiling (3.66 m), short side (10.18 m) and tall-dressing keep-out (9.30 m); F94, F97, F99. From WORLDGEN3D Q23: hull proxies for rocks (with the Q15.2 measurement), the default exaggeration value and its per-archetype override. Also F70 (64-bit triangle versions of the floor height, contact heights and fit test), F74 (the deck-corner limitation, on its generated decks) and F120 (enemies clip at most 6 cm into walls or ground). From F111 (owner, 2026-11-27): its 3D stumps and logs carry the `endgrain` role on their cut tops (sides `trunk`), added to `MATERIAL_ROLES` (a `MODEL_VERSION` bump), replacing I2a's render-side split. |
| G1b | The 3D range: render side | done | `feat/g1b-range-render` (2026-12-01). The owner's answers 1–3 (2026-12-01): the rocks faceted inside their box (art direction recorded); waiting stations as a ground plate with the ability's icon, muted surfaces and a message when near, as a reusable presentation state; the kit-piece skin list beside the model, never hashed, versioned on its own. Built: `?mesh=range` (F147), the presentation record (`Emitted.skins`, `presentAuthored`), the render-side builders and their registry, front faces on generated maps (F148), the station states (src/rules/stationcues.ts) and the station message, the range's five readability lints (gated), the `range-3d` gate in the `render` profile, the shape sheet (docs/looksheet/2026-12-01-shape, b-neutral ships provisional) and the station set. Goldens and the 16 replays unchanged; flag-off frames byte-identical to `main`. Measured: GPU p95 1.41 ms (WebGL 2) and 1.84 ms (WebGPU) at 1080p with S2's crowd. Record: docs/tasks/G1b.md; docs/RENDER3D.md "The 3D range (G1b)". Follow-ups F151–F157 (F157: the owner's rock redesign, the next task). |
| G1c | The range's concept look: render side | done | `feat/g1c-concept-look` (2026-12-02). Built behind dev parameters, with the default look unchanged (the page with no variant parameter draws byte-identical frames; the range still names `meadow`): the designed binding `basin` (`art=basin`: colours read off the art, violet and green shadow tints, a side fill that leans toward the key light, shallow water, moss as a top treatment), the `concept` shape language (`shapes=concept`: rocks as formations of convex pieces, kit pieces as rows of stone blocks with a grass lip, bark with a root flare, a layered canopy that casts a shadow, wear marks by a wear field, low plants and worn ground, a foam line, and a backdrop of cliffs, trees, the great tree, a waterfall, far mountains, clouds and a handful of ruins), the preset `look=concept`, the lints and tools on the sheet's variants, and the sheet docs/looksheet/2026-12-02-concept (style notes and pass marks committed before any capture; four variants, each passing its nine marks; four contact sheets). Goldens and the 16 replays unchanged. Measured, two runs (the sheet's perf-run1.jsonl, perf-run2.jsonl): GPU p95 on WebGL 2 at 1080p with S2's crowd 1.66 ms on a quiet machine with the build of `876964a` (today's look 1.49) and 2.33 ms with the build of `ec147df` and the machine's screen saver drawing (today's look 2.28); budget 4.0, held in both, the concept look 0.05 to 0.17 ms over today's; world build 224 ms in Chrome, of it the builders 60 (today's look 105; a probe of `main` gave 131); `dist/index.html` +22,766 B. **The owner picks from the sheet (F156).** Record: docs/tasks/G1c.md "Record"; docs/RENDER3D.md "The range's concept look (G1c)". Follow-ups F158–F163. The brief as it stood: D25 (owner, 2026-12-02), workstream 1. Brief: docs/tasks/G1c.md. The owner's concept art (docs/reference/range-concept) as the style reference for the range's colours, light, builders, dressing, backdrop and water, on today's layout and collision: every visual inside its envelope, decoration under the limit in reachable space, 11:00, signals untouched, no fingerprint move. A new colour binding for the range (`meadow` stays). One sheet with the art-following variant and its parts; the owner picks (F156). I2c's contrast lint runs again on the binding the owner picks. |
| G0b | Natural environments: capabilities and restrictions (investigation and design) | done | `docs/g0b-natural-environments` (2026-12-02), docs only; the spike `spike/g0b-shapes` (`4997c50`, pushed, never merged) holds the measuring code, the raw output (`docs/g0b/`) and the playable shape yard (`?mesh=shapeyard` on its build). Record: `docs/NATURAL_ENVIRONMENTS.md`, for the owner's review: 30 use cases; five capabilities (C1 convex parts as the one shape language for solids and volumes, C2 stacked spaces with polygon outlines, C3 regions as convex prisms, C4 measured fit with the game's two judges, C5 properties as data apart from the shape); one record per restriction (R1–R17); the 37 stations as habitat features (30 build only as boxes today); the coordination table; four alternatives (the recommended one is C1–C5); the migration (`MODEL_VERSION` 4, the goldens move once by plan); the validation strategy; steps N1–N7 with costs; 13 WORLDGEN3D amendments, not applied; seven owner questions, three costly to undo (for a `/grilling`). Measured: 212 irregular rocks as hulls cost the crowd's tick 4 % at p95 against boxes (1.274 / 1.223 ms), closed meshes 7 %; the navmesh never routed a group through a gap its body could not take (0 of 198 gaps); enemy clipping 0.000 m; fingerprints equal in Node and Chromium. Brief: docs/tasks/G0b.md. It changes no decision, contract, version, golden or test. Follow-ups F164–F167. Next: the owner's review of the document and a walk in the shape yard; the tasks that build the capabilities get their rows from that review (D25). **The owner's answers 1–7 (2026-12-03, `/design`): D31;** the words in docs/NATURAL_ENVIRONMENTS.md part 9. Question 1 (one shared shape system) goes to a grilling before N1's brief; the N-step rows are written from it. |
| SH0 | Shape system: the architecture design | done (2026-12-03) | D31, D32. Technical investigation; the record is docs/SHAPES.md, measured on `spike/sh0-shapes` (`8911f0b`, pushed, never merged; raw output in its `docs/sh0/`). One shape object per environmental object (id, category, pose, parts); four part forms (axis box, turned box, convex part, exact mesh); the fit measure by function; run-time change with a deterministic navigation tile queue; stacked routes measured on the stack yard; PC compatible with no contract change; no new dependency; the test ground `shapeground` and the shape switch. Every provisional target holds except the run-time change's, which moves with its numbers (SHAPES 9.3). Refined SH1 to SH4. F202–F205 (F205: an EA2d conflict for `/design`). |
| SH1 | Shape system: isolated geometry pieces | done (2026-12-03) | D32. `feat/sh1-shape-geometry`. Brief: docs/tasks/SH1.md. The pure geometry library, new files only, called by nothing in the game yet: `src/world/shapes/` (the part forms with poses by detmath and their world and 64-bit triangles; the exact integer hull with typed failures; the closed-mesh check, the exact-mesh budget and the inside runs; the form choice, the budget report and the small-part rule; the generators `box`, `wedge`, `rock`, `slab`, `chain`, `cluster`, `terrace`; the fit measure by function and the tolerance formula), the tunables `SHAPE_RULES` in `src/rules/worldshapes.ts` (not `src/rules/shapes.ts`, which holds the species body shapes), tests `tests/shapes.test.ts` and `tests/shapefit.test.ts`. No determinism allow-list entry; every replay and golden as recorded. Record: docs/SHAPES.md 3.8 (where the build differs from the design). |
| SH2 | Shape system: the test ground, one level (walk 1) | ready to play (2026-12-03); walked once: refine (SH2-R); walked again after SH2-R (2026-12-03): the ring fixed | D32. `feat/sh2-shape-ground`. Brief: docs/tasks/SH2.md. Behind the shape switch `rules.world.shapes` (off; `?mesh=shapeground&shapes=1`). The contract: `MODEL_VERSION` 4 (hulls, closed meshes, turned boxes, each collider's object, the objects); the goldens `range` and `range-slice` moved once at the bump, `shapeground` recorded. Shape objects through `build`, `emit` (the step band and the clearance over parts), physics (turned cuboids, hulls, closed meshes; F202), navigation (the inside rule, F166), the lens (F165) and the renderer (the part builder, today's plain look); the test ground's west half (the boulder, the turned cover boulder, the overhang, two terraces with a slope and a worn stair, two ledges, the 3.6 m drop into a hollow) with its targets. PC reviewed first: no fault. Fixed on the way: Rapier's turned boxes turned against the model (the spike's quaternion), the enemies' ground-ray reuse over parts. Every replay as recorded. Record: docs/SHAPES.md 3.9 and 9.4. Tests `tests/shapeworld.test.ts`, `tests/shapeground.test.ts`; reports `scripts/shapebench.ts`, `scripts/shapejudges.ts`, `scripts/shapefit.ts`; the watch gate `stuckwatch-shapes`. F210–F214. **Walk 1 (the owner, 2026-12-03):** "I think plays ok"; "sometimes during overhand if i go under it the ring thing on the ground some reason goes on to the ceiling of the over hang"; the camera there "just the ring thing"; moving over the shapes "Only the ring". Verdict: a small fix task first (SH2-R), then walk again; the shape switch stays off ("Keep it off for now") until the owner signs off the shape yard. *D85 (2027-01-01): the sign-off of the shape test ground moves to stage 6, with River Gorge. Nothing before stage 6 waits for it.* |
| SH2-R | Shape system: the ring stays on its ground under overhangs (after walk 1) | done (2026-12-03); the owner walked the test ground again the same day: "I think looks good to me thanks fixed" | `/design` 2026-12-03, from the owner's walk 1 of SH2. Brief: docs/tasks/SH2-R.md. `fix/sh2-r-ring-ground`. Cause confirmed: a mesh world has no deck table, so the marks read the ground from the sky down (under the overhang the ring lay on the slab's top, 2.40 m up; in the 3D range's camera room on the roof, 4.30 m up). Now every mark under a body reads the ground down from that body's feet on every map: the own marker, its pip, coat and guard ring, an enemy's tag, and the blob shadows of the player, the enemies and the bodies (`src/render/signalfill.ts`, `src/render/renderer.ts`). The tile World reads the reference only where it has decks: the tile maps pack what they packed before. Render only: every replay and map fingerprint as recorded. Tests `tests/signalground.test.ts`; record docs/RENDER3D.md "Where a ground mark lies"; frames docs/looksheet/2026-12-03-sh2r/ (the pose tool's new `--ref`). F230. |
| SH3 | Shape system: over and under (walk 2) | done (2026-12-04; walked: "Yes, the rest is fine", with three bugs to fix before SH4: CE, JL, SF) | D32. `feat/sh3-over-under`. Brief: docs/tasks/SH3.md (the owner's answer of 2026-12-03 there: F204's fix, "Keep the fix"). Behind the shape switch (`?mesh=shapeground&shapes=1`). The test ground's east half: the root arch (3.70 m clear, its crest at 4.30 m from the arch terrace), the tunnel (1.4 m wide, 1.45 m clear: Tiny to Medium), the root bridge 2.0 m over the lower path between two terraces, a dummy on it and one under it. Formed spaces stacked by interval in the IR with the minimum solid measured point by point; `layerOf` keeps feet under the bridge off it (F204, F234); a target's reference height; an authored map's requirements stamp beside its golden (the owner's answer 2026-12-04: "Keep the spot record"). Every replay as recorded; the range's fingerprints hold; the test ground's golden moved once (its new half). Record: docs/SHAPES.md 3.10 and 9.5. Follow-ups F234–F239. |
| CE | The camera in enclosed spaces: no jerks | done | `fix/ce-camera-enclosed` (2026-12-06). Record: docs/RENDER3D.md "Enclosed places (task CE)": five rig causes (the shoulder hopped where a wall's face began beside the body; a shoulder on its way in took the jump; the lens glided along behind a solid that cut its arm; the wanted lens and the stair offset could be hidden from the eye; turning and moving cut the arm faster than the glide follows), fixed in `src/render/rig3d.ts` and `rigworld.ts` (the lens as one point, good when clear and seen from the eye, the nearest good point, a look ahead of 0.08 s), pinned by `tests/rig3d-enclosed.test.ts`; 300 runs (ten enclosed places, five ways of moving, six bodies): runs with a move over 0.5 m in a frame against the unblocked camera 126 → 67, frames behind a solid 329 → 0. F133 and F188 fixed. Left: F263–F265. Needs play: the owner walks the test ground again. Was: queued, foundation; render lane; before SH4 (owner, 2026-12-04). `/design` 2026-12-04, from the owner's walk 2. Brief: docs/tasks/CE.md. The lens jumps abruptly at times in enclosed spaces (the tunnel, under the arch and the bridge); measure every abrupt move on scripted walks, find each cause, make the camera smooth and stable. Takes F133, F188. |
| JL | Jumps and landings match what is seen | done (2026-12-07; the owner picked from the frames: the 0.1 m catch and the air-feet cards) | `fix/jl-jumps-landings`. D45. Brief, the owner's answers and the record: docs/tasks/JL.md; frames docs/looksheet/2026-12-06-jumps. Four causes lifted a body onto tops it never reached, all on the character controller: the ledge catch's 0.6 m rise; Rapier's slide lifting a round bottom at an edge (an airborne move now never ends above its own height); the catch and roll on a hull reading the contact's height (the catch now judges the top the body would stand on); Rapier reporting no collision for some moves into the world (now bisected). The rise is 0.1 m (`ledge rise = 0.6` gives back the old). Verified over 25,920 jumps (sizes, run speeds, jump speeds, approach angles): none ends past the rise above its arc; no overlap after a catch. Cards on the 3D view rise in the air by their clip's reach below the anchor (render/airfeet.ts, docs/RENDER3D.md "Pokémon in the air (task JL)"). Replays: `gorge-hold-rapier` and `gorge-hold-3d` re-recorded for the rise; nothing else moved. F268, F269. |
| SF | Joins between shapes flicker when the camera turns | done (2026-12-06) | `fix/sf-shape-joins`. Record: docs/SHAPES.md 3.11; frames docs/looksheet/2026-12-06-sf-joins/. Four joins on the test ground drew two colours at one depth (the bridge's two ends, the arch's crest, the worn stair's top step). Now a part's face inside another part, or under another part's same-facing face, is not drawn; on a shared face the larger part's colour shows (`PART_JOINS.winner`, the brief's "can wait": the owner sees it in the frames); the cuts' T-junctions closed. Changed pixels per frame while the camera turns at each join: 25.7 → 0.3 %, 12.7 → 0.6 %, 25.7 → 0.4 % (main 5e3676a against this build). Drawn form only: every hash as recorded, the range's drawn parts unchanged. F266, F267. Was: `/design` 2026-12-04, from the owner's walk 2. Brief: docs/tasks/SF.md. Where the root bridge meets the terraces, the surfaces flicker and change colour while the camera moves: the deck's top and the terraces' tops are coplanar and overlap (drawn twice at one depth, in two roles). A general fix for overlapping and coplanar parts, since every composed formation meets it. |
| SH4 | Shape system: objects that change (walk 3) | done (2026-12-10; walked: "seems good"; the owner's answer: "Walked it, signed off"). The sign-off of the shape test ground is withdrawn the same day (owner, 2026-12-10: "put it back on hold, id like a new chat to help me test everything i need to check"): it waits for the owner's own check. **The owner's check (2026-12-17): not signed off**: ten points on the camera, aiming, attacks, grounding and the look; River Gorge: "Wait for everything" (docs/playtests/2026-12-17-test-ground.md; docs/DESIGN.md "The owner's play notes (2026-12-17)"). Record docs/SHAPES.md 3.12. Was: ready to play (2026-12-09) | D32 item 2. *SH4 (2026-12-09, `feat/sh4-objects-change`): the change command (src/sim/objects.ts), physics on the change's tick, navigation from a queue (one width group's tile or graph a tick; F203 built), the renderer's node per object, the camera's re-index, the change yard and its keys, the scenario `shapes-change`, the gates `shapechange` and `shapes-3d`; found F299–F302.* Brief: docs/tasks/SH4.md (refined by SH0, 2026-12-03). A few test objects moved, turned, reshaped and removed at run time, with collision, navigation, sight and the drawing in step, deterministic. Ends ready to play: walk 3. After it, part 8's regions (water as a reusable volume, D31 item 6), screens (tall grass hides, D31 item 4, an experiment) and the map checker's fit, cover and access reports get their briefs from `/design`. |
| G1d | The range as a habitat: layout, natural formations and their collision | on hold (owner, 2026-12-02, D25: until the owner has evaluated the 3D range and movement and has reviewed G0b's proposal) | D25, workstream 4. No brief yet: `/design` writes it after the evaluation and the review. "Preserve the functional coverage of all 37 practice stations" and carry their functions in a cohesive habitat (G0b's station study is its input). The owner allowed a layout change, collision that follows the drawn shapes and a re-recorded map fingerprint for it (2026-12-02). G1a answer 1 (the familiar areas) stands until the owner approves the new layout. It takes F157's natural rocks. Timing against X1a (the range's replay baseline is recorded there) is the owner's to decide with the layout. D31 (2026-12-03): the owner's evaluation and the G0b review stay its gates; the cutover does not wait for it (D31 item 7). *D85 (2027-01-01): stays on hold. The fight there is not proven yet.* |
| G2a | River Gorge, the first generated match map: the layout (walk) | on hold (owner, 2026-12-10: "put it back on hold, id like a new chat to help me test everything i need to check"; owner, 2026-12-17, after walking the test ground: "Wait for everything": it waits until every point of docs/playtests/2026-12-17-test-ground.md is fixed and the test ground is walked again and signed off: TW1 to TW9, D53); then starts after SH4's walk 3 (walked 2026-12-10) and the owner's sign-off of the shape test ground (D48: withdrawn 2026-12-10, waits for the owner's check) | Brief: docs/tasks/G2a.md (`/design`, 2026-12-06). D48 (the owner's answers, 2026-12-06) splits D13's G2a in two and answers the ask this row carried since 2026-12-02. G2a: River Gorge's recipe as data (Q14), the Hold template (Q11), `plan`, `check` and `embed`, polygon and stacked spaces for the generator's own spaces (F149), the gorge built from the shape system (D31), the river as real water on today's liquid rule (D48 item 3), the failure ladder without repairs and the curated-seed fallback (Q13), classes A and C on every curated seed, the reports (the embed rate against the staging distance, the yield, the walk times). It ends ready to play: the owner walks each curated seed at its own address (no Hold, no enemies, plain look), with a route plan picture per seed. The camera inputs stay CL-Q8's `cameraClearance(rules)` and CL-Q9, F99; it does not wait for CL-Q9's fade-rate report (F100). Layer 1 needs no cave (F102). F120: its enemies clip at most 6 cm. F149, F167, F234. F30 (D52, 2026-12-09: moved from X1b; a real height at the `GROUND` call sites, once a map stacks spaces). *X1b-1 (2026-12-09): F284 lists the tests and scenarios it left as G2a's named skips (stacked spaces: the giants under a deck); they are on this task's gate list.* *D85 (2027-01-01): stays on hold, until stage 6. A large map is of little use while the fight is not proven. The brief is stale.* |
| G2a-J | River Gorge, the first generated match map: the judges and the repairs | on hold (D85: stage 6). Was: queued, foundation; after G2a and the owner's walk of River Gorge, with any layout problem from that walk fixed first (D48) | Brief: docs/tasks/G2a-J.md (`/design`, 2026-12-06). Classes B, D and E (WORLDGEN3D Q12) with deterministic sampling, the unexpected-link rule (Q1(e)), the repair catalogue v1 and its rounds in the ladder (Q13), the curated seeds re-validated, the seed-batch reports. The calibrations stay G2b's (D13). *D85 (2027-01-01): the brief is stale.* |
| TW1 | The test ground walk 1: movement, collision and grounding | done (2026-12-17); **the owner's check (2026-12-17): not approved**, two points (walking into the log lifts a Pokémon onto it or up its side; feet hang down or cross a raised surface): TW1-R (D55); **TW1 and TW1-R together: approved** (the owner, 2026-12-19, after walking the test ground: "Approve both"; D57) | `fix/tw1-grounding`. Record: docs/tasks/TW1.md "Record" (the jolts by cause and size class before and after, the fixes, the log, the frames, D10 choices). Shared rules: the roll-off by its least shift (a cast back stopped on a wall beside the path: 0.83 m in one tick) and at most `rules.physics.controller.step.rollOff` (0.05 m) a tick (F181); a perched body's walk-down measured from its feet; each card drawn at the depth of its body's front (`FRAMING.cardDepth`). `range-charmander` and `shapes-change` re-recorded once (D8). Harness `scripts/jolts.ts`, `scripts/logrest.ts`, `tools/tw1frames.mjs`. Follow-ups F306–F310. D53. Brief: docs/tasks/TW1.md (`/design`, 2026-12-17). The owner (2026-12-17): "Pokémon should appear physically grounded, and transitions between standing, sliding, and falling should feel natural." Body jolts (the roll-off shove F181, landings, the collision push, knockback, the SH4 put-out) reach the camera 1:1, so this goes before the camera. The card cut by a wall corner, the big Pokémon on the log, the sudden slide off the root. Ends with the owner's check of grounding on the test ground. |
| TW1-R | The test ground walk 1, refined: up only by a step or a slope; feet on the surface | done (2026-12-17); **approved with TW1** (the owner, 2026-12-19: "Approve both"; D57) | `fix/tw1-r-step-feet`. Record: docs/tasks/TW1-R.md "Record". Brief: docs/tasks/TW1-R.md (`/design`, 2026-12-17). D55. The roll leads onto a top within the step or not at all (`leadsOnto`, `step.lead`), and a perched body measures from its feet unless it rests on a top: walking into an obstacle without jumping climbed 204 times on the shape test ground before (F71's chain on rounded parts: Pichu onto the log), 0 after, and 0 on the range before and after (`scripts/climb.ts`). A standing card ends its lowest drawn row at the front edge of the top it stands on, as the camera sees it (`edgeLift`, `FRAMING.airFeet.edge`); open ground pixel-identical (framecheck 10 of 10). No replay moved. Harness `scripts/climb.ts`, `tools/tw1frames.mjs --set feet`, `tests/feetsurface.test.ts`. Follow-ups F311–F314 (F314: a body moving along a low step's flank still rides part way up it, older than TW1-R). Ends with the owner's check of TW1 and TW1-R together. |
| TW2 | The test ground walk 2: a clean picture | done (2026-12-20); **the owner's look (2026-12-20): approved** ("otherwise I think looks good and approve"); the attacks' look to be redone later (F322) | `feat/tw2-clean-picture`. Record: docs/tasks/TW2.md "Record" (the measurements per anti-aliasing and render scale on both backends, the frames, D10 choices); docs/RENDER3D.md "The clean picture (TW2)". Full resolution (device pixel ratio × render scale), Settings → Display: render scale, anti-aliasing (Automatic: MSAA on WebGPU, FXAA on WebGL 2; Off, FXAA, SMAA, MSAA), dynamic resolution (off, 60, 120 fps); every dot pattern in the scene gone (props fade smoothly by a twin mesh, the sky, the vignette, particles, ground overlays, fading Pokémon, the own silhouette a smooth fill); the projectiles and particles redrawn smooth with no border (`render/fxsmooth.ts`); the testing panel's "Testing values" (`src/rules/picture.ts`). F321. Was: queued, foundation; render lane; eligible: the owner approved TW1 and TW1-R (2026-12-19, D57; D53, D54 item 7). D53 item 2 as corrected by D54. Brief: docs/tasks/TW2.md (`/design`, 2026-12-17, written before TW1 merged; its step 0 re-reads it against `main` after TW1). Full resolution on the owner's display, high-DPI included (the renderer draws at pixel ratio 1 today), with the render scale, anti-aliasing (Off, FXAA, SMAA, MSAA) and an optional dynamic resolution as live player settings under Settings → Display; every dot pattern in the scene gone (the lens dissolve becomes smooth partial transparency with a live minimum opacity and fade speed; the sky's bands, the vignette's levels, stippled particle and overlay edges; the own silhouette's checker becomes a smooth semi-transparent fill, its colour and opacity live); projectiles clean and smooth, without the painted dark border or visible pixels, each attack keeping its identity (investigate first; a substantial redesign is shown to the owner before it is built); one live testing panel later tasks extend; within `gpu-release`. The environment's ink lines and crease light stay (D54 item 1). Ends with the owner's look. |
| TW2-P | The test ground walk 2, the picture rule: walls hide only what they would hide of the body | done (2026-12-20); the owner's look approved and the feet shown (2026-12-20, F323) | `feat/tw2-p-picture-rule`. Record: docs/tasks/TW2-P.md "Record"; docs/RENDER3D.md "The picture rule (task TW2-P)". A card texel is hidden exactly when the world hides the body point behind it (inside the body the front of its cylinder, outside it the body's edge or top), read from a depth-only pre-pass of the world; shown texels never sit behind the world at their pixel. Measured on the roster (`scripts/cardclip.ts`): slice above the feet p99 0.0 % at every site and distance (TW1 up to 14.4 %, 21.1 % along a wall), no leak behind cover 0.15 m or thicker (TW1 p99 up to 24.9 %); open ground drawn as before. The release gate's scene against `main`: WebGL 2 p95 2.38 ms (was 2.20), WebGPU 2.60 (2.31); the `gpu-release` gate's runs on this branch 2.39 to 2.63 (WebGPU 2.56 to 2.72); at the owner's display WebGPU 7.19 (6.90). The testing panel's "Picture rule" rows. F323, F324, F325. Follow-up (2026-12-20, `fix/tw2-p-tolerance`, F326): the tolerance 5 cm → 2 cm, after the owner saw a hovering Togetic show through cover; the owner first approved 0, then chose 2 cm (0 cut a body in plain view against a slanted face). The owner's look (2026-12-20): "the picture rule looks right to me"; the feet: "Show the feet (1)", made the default by `fix/tw2-p-feet` with a margin of one pixel of the world's depth change, so the feet do not blend with the ground under MSAA. Was: queued, foundation; after TW2's check (D57 item 4, D53); render lane. Brief: docs/tasks/TW2-P.md (`/design`, 2026-12-20). D57 item 4: the owner chose the picture rule over bodies as wide as their pictures (2026-12-20: "I choose option b"). Ends with the owner's look. |
| FPS | A frame-rate counter for players, on by default | done (2026-12-20) | `feat/fps-counter`. Record: docs/tasks/FPS.md "Record". Brief: docs/tasks/FPS.md (`/design`, 2026-12-20). The owner (2026-12-20, at TW2's look): "if possible can you make permeant option for players to turn on fps count so i can see as i gameplay? (keep on by default)"; answers: "FPS only", "Top-right corner". A small number under the map name panel; Settings → Display → Show FPS, On by default, saved; never in capture mode. |
| TW3 | The test ground walk 3: the camera as dials | done (2026-12-30: the owner chose preset 9, "this is it lets do it"; TW3-P made it the game's camera and removed the flag) | `feat/tw3-camera-dials`. Record: docs/tasks/TW3.md "Record"; docs/CAMERA.md "The game's camera"; docs/RENDER3D.md "The fade between the lens and the Pokémon". Flag off: frames pixel-identical to `main`, every replay as recorded. Gates added to `render`: `rigstats`, `rigstats-camx`, `camx-conceal`, `gpu-release-camx`. F329–F332. *2026-12-21: the owner's three GW2 presets added as preset data (`feat/tw3-presets`; docs/tasks/TW3.md "Presets and the GW2 measurements").* *2026-12-21: "GW2 tight" made the rigid camera the owner decided after the measurements, with the rows it needs (`feat/tw3-rigid`; docs/tasks/TW3.md "The rigid camera"); F333, F334.* *2026-12-21: every camera number a row, plain-language help under each, the guide docs/CAMERA_GUIDE.md, and the preset "Sticky at eye height" (`feat/tw3-tuning`).* *2026-12-29: live camera values on screen, "Values" or `?values=1` (`feat/tw3-values`; docs/tasks/TW3.md "Live values on screen (2026-12-29)").* *2026-12-29: a vertical gap row for the shoulder presets, 0 in every preset (`feat/tw3-vgap`; docs/tasks/TW3.md "The vertical gap (2026-12-29)").* *2026-12-29: centred-view rows (side offset, standing pose, see-through near the crosshair), the size exponent for Room when centred, and two more live values (`feat/tw3-centred`; docs/tasks/TW3.md "More rows for the centred view (2026-12-29)").* *2026-12-29: preset 7 "Fit every Pokémon", the owner's Charmander camera as one rule for every body (`feat/tw3-fit`; docs/tasks/TW3.md "The camera that fits every Pokémon (2026-12-29)").* *Presets [5, "Balanced at eye height"](tasks/TW3.md#balanced-at-eye-height), and [6, "Balanced centred"](tasks/TW3.md#balanced-centred).* *2026-12-22: Share in the camera panel: a tester's report with notes and a link that opens the same camera; the address bar keeps the camera across a reload (`feat/tw3-share`; docs/tasks/TW3.md "Sharing a camera").* **Brief: docs/tasks/TW3.md (`/design`, 2026-12-20; D61: one task; the camera retracts for geometry that stops shots, fades what does not, fades concealment only while it still hides enemies; the silhouette as the fallback). F328.** D53 item 4; the owner's camera notes (docs/playtests/2026-12-17-test-ground.md section 1). A little farther than today (today about 1.1 m behind a small body: `FRAMING.law.share` 0.6 of the far bound), low; the six smoothing dials the owner named, each tunable and switchable live, a first setting from the references (Plants vs. Zombies Garden Warfare 2, Battle for Neighborville); walls, the tunnel and drops; which props dissolve; F263, F265. The own silhouette: when it appears, whether it is needed, and how it works with the props' transparency (TW2) (owner, 2026-12-17, D54 item 6). A gameplay experiment: the owner tunes in play. *Added 2026-12-19 (D57 items 2 and 3, the owner's answers after walking TW1 and TW1-R):* the camera keeps the own Pokémon in view, so nothing solid stands between the lens and its body, the blue silhouette only as the last resort (F318: behind the log and on the stair a solid stood between them); near a wall on the right, two behaviours as a live switch, moving in smoothly and steadily or swapping to the left shoulder, tuned in play (F316: the shoulder's pull-in moves the Pokémon from about 27 % across the screen to 46–50 %, up to 15 % in one frame for Extra Large, and back slowly). *2026-12-30: preset 8 "Fit, smooth falls", for A/B play against preset 7 (`feat/tw3-smooth`; docs/tasks/TW3.md "Edges, falls and landings"). Preset 9 "Fit, low and clear", for A/B play against preset 8 (`feat/tw3-presence`; the same file, "Lower, and a soft circle"). **The owner's verdict (2026-12-30): preset 9, "this is it lets do it".** Merged (996b2f9). Its promotion: TW3-P.* |
| TW3-P | Preset 9 becomes the game's camera | done (2026-12-30) | `feat/tw3-p-camera`. Brief and record: docs/tasks/TW3-P.md; D69. The game opens with the owner's camera; the old camera, the flag and the nine other saved cameras are gone; the panel keeps this camera's sliders. In tight spaces it comes in before it would jump and goes down under roofs (docs/RENDER3D.md "Tight spaces (task TW3-P)"). F329, F332, F335 done; F316, F318, F334 closed; found F348. Five replays recorded again (the scripted aim looks through the game's camera). |
| TW4 | The test ground walk 4: aiming, attack origins and what a move needs | done (2026-12-31); played 2027-01-01 (HB-V test 3): the crosshair stays white on hits at a Pokémon's sides (D81, HB2); no answer yet on low cover, leading and where shots leave | `feat/tw4-aiming`. Record: docs/tasks/TW4.md "Record"; the rules: docs/THIRD_PERSON.md "Aiming and attacks"; D70. Every aimed attack leaves the Pokémon from an origin of its own and flies to a point on the crosshair's line; what is between takes the hit; one check gives the crosshair its state (on target, blocked, out of reach, plain) from the attack's own path; only enemies the Pokémon sees count; an enemy near the crosshair gives the aim point its distance (switch in the testing panel, "Aiming"). Closed F51, F88, F275, F279, F330, F340, F341; F241 waits for playtesting. New: F354 to F358. Was: queued, foundation; not before TW3-P is merged and the owner has checked the new camera (D66); sim lane. Brief: docs/tasks/TW4.md (`/design`, 2026-12-30). D53 items 5 and 6, D66; supersedes D51's launch when it lands. The owner (2026-12-30): "Don't start building until the new camera is merged and I've checked it." D66 adds: the crosshair's on-target and blocked shapes, one attack check for every kind of attack, only enemies the Pokémon sees count, and the aim distance taken from an enemy close to the crosshair. Two questions for the owner before code (the brief): whether attacks hit the picture's width (D57), and a shot's room at corners (F241). F88, F275, F330, F340, F341. Origins as data per Pokémon (the anatomy table's named origins, defaults by body shape) and per move (by kind, overridden by move); the shot flies from its origin to the aim point and a wall between stops it, measured with the shot's real size; the reticle's three states as data (their look is TW7's); every move free to fire without a target unless its design needs one, and moves that pierce, bypass or go round obstacles as declared exceptions; Thunder Shock's `chain` and the other target-only archetypes (`drain`, `barrage`, `vortex`, `strike`) on the 3D path; the hit check matches what the crosshair is on. Ends with the owner's check (AC's "Needs play" is answered by the walk of 2026-12-17). |
| CC | A clear crosshair for every character: the camera measures how a character moves | **ready to play** (2027-01-01); decide by two play sessions or 2027-01-15. Was: queued, bet ("when the camera measures how a character really moves, the crosshair stays clear for every character"); the owner agreed the approach on 2027-01-01, so it may start; before TW7; render lane | D78. Brief: docs/tasks/CC.md (`/design`, 2026-12-31). Gameplay experiment, two switches, off by default: A, the lens rises only as far as a standing or moving animation needs; B, the whole Pokémon fades during quick attacks whose pose covers the crosshair. Drawing only. Found by the owner in play (Salamence); F349. It may run beside HB2 (sim lane). *2027-01-01: A starts with the views from behind, with a switch for every side; the report holds a strafing comparison with Graveler (D78 item 6).* `feat/cc-clear-crosshair`; record: docs/tasks/CC.md "Record"; docs/CAMERA.md "The clear crosshair"; `?cam=clear.on:1,clear.every:1,clear.attacks:1`. Found: F377. |
| HB | Combat hurtboxes: each Pokémon's own body shape for being hit | **on hold** (the owner, 2027-01-01: "Stop further work on HB's fixed shapes"; D80: the shapes follow the animation; HB2 takes its place). Was: queued, foundation; right after TW4 (D70 item 1); sim lane; it stops once for the owner's look at a sheet of the shapes, and merges after the owner has played TW4 | Brief: docs/tasks/HB.md (`/design`, 2026-12-31; the owner's answers D74). D70 item 1, the owner's words in docs/tasks/TW4.md "The owner's answers". Shapes per Pokémon for being hit, apart from the shape it moves with: one primitive where it is accurate enough, several for complex bodies, no shape per sprite frame and no exact mesh; every unusually wide Pokémon checked on its own. Input: docs/research/sprite-body-mismatch.md (stage 2), `scripts/aimmiss.ts width` (a 0.4 m shot misses 0 % of the median hero's picture, 19.8 % of Avalugg's; over all 240 species up to 37.0 %, Guzzlord). The attack check and the crosshair read the same shapes as the attacks. Moves every replay and how easy each Pokémon is to hit. *2026-12-31: the shapes are built (c9e18cf, not merged) and wait for the owner's approval. The owner checks HB in HB-V, and HB is done only with the owner's approval there: at its merge this row says ready to play.* |
| HB2 | Moving hit bodies for five Pokémon, and a crosshair that tells the truth | **ready to play** (2027-01-01); decide by two play sessions or 2027-01-15; the owner's check is HB-V part B. Was: queued, foundation; takes HB's place in the order (before STM and DA2); sim lane | `feat/hb2-moving-hit-bodies`. D80, D81. Brief and record: docs/tasks/HB2.md. Built: the crosshair reads the attack's own outcome; `rules.hitBody.shape` is today (the default), fixed or moving; the panel's "Hit bodies" and `?hits=`. All five got a moving body; Eelektrik and Chandelure miss a mark with a reason. Found: F378, F379. The brief: Stage 1, no flag: the attack and the crosshair read one outcome, so red means "this attack would hit an enemy you can see", grazes included; moves that need a target keep their own rule. Stage 2, a flag that is off by default: one moving 3D body each for Corviknight, Eelektrik, Azurill, Chandelure and Charmeleon (docs/research/hit-shape-architecture.md). Ends ready to play; the owner checks it in HB-V part B. *2027-01-01, the owner: HB's safety checks join the brief; a fixed shape where it works just as well; HB's stricter scores are recorded and not required until both versions are played. So the trial has three settings (today, HB's fixed shape, moving), and part B compares fixed with moving.* |
| HB-V | The owner's check of HB: a guided playtest | on hold (the owner, 2027-01-01, in test B1: effects first, "maybe after that then we come back to test this"); part A done (2027-01-01: fixed shapes not approved, D80; the crosshair, D81; docs/playtests/2027-01-01-hit-shapes.md), part B has no verdict yet: the two pages could not be told apart, because a hit is hard to see. It starts again at B1 when hits are easier to read. Was: queued, foundation; starts only when the owner types `/next-task HB-V`; part A now, part B when the game uses the new shapes; no lane (docs only, beside any task) | Brief: docs/tasks/HB-V.md (2026-12-31, on the owner's request: "I need some help to review the hb to make informed decision while I test"). Part A gives HB the approval of the shapes and marks that it waits for, and covers TW4's playtest. Found while writing it: HB's marks hold on the standing and walking pictures together, but an enemy is always drawn walking, and there 29 to 31 % of Corviknight, Corvisquire, Murkrow and Salamence lies outside the shape. *2027-01-02 (D87): part B starts again at B1 after HF, on pages with the signals that the owner chose. Its staging then gets a test shot thinner than Water Gun (F394).* |
| TW5 | The test ground walk 5: projectiles and their ground effects | queued, foundation; stage 3, after RW (D85). Was: queued, foundation; after TW4's check (D53); sim and render lanes | D53. Brief by `/design` when its turn comes. Water Gun's jump over a ledge (reproduce first: the old flight rule that keeps a shot 0.7 m over the ground, or a presentation step); a shot's ground effect only where it meets or skims the ground, along its path, drawn as a continuous patch, not cell squares. The projectiles' own look (no dark border, no visible pixels) is TW2's (D54 item 5); this task keeps their movement and ground effects. *2026-12-30 (D66 item 3): this task also builds the landing outline for thrown and placed moves, shown only while the player aims one; its brief asks the owner how it appears (docs/research/attack-feedback.md, open questions 2 and 3). It rests on thrown moves that hit walls (F342) and on a way to aim one before it is thrown: today every move fires on its press.* *2026-12-31 (D72): it also needs DA3a and DA4a, and puts no new number of a shot in code.* *2026-12-31 (D70 item 2): "Make the shot's appearance match that behaviour as closely as practical": a shot's middle decides at a corner, so its picture may touch the wall it passes; this task brings the two together.* *D85 (2027-01-01): it no longer waits for DA4a, which is merged into RW. It needs FX. It still puts no new number of a shot in code. The rules for charged ground are EP1's and GW's, not this task's. Do it earlier if thrown moves through walls (F342) spoil the fights. Opus 5.6 at medium. Card: docs/research/strategy-report.md section 3.* *2027-01-02 (D87): HF draws a shot between ticks and repairs the trail (F344). How wide a shot is drawn against how wide it hits stays here (F396).* |
| TW6 | The test ground walk 6: hit feedback | on hold; its work is HF's (D87). Before: merged into AP2 (D85). Was: queued, foundation; after TW5's check (D53); render lane | D53. Brief by `/design` when its turn comes. The owner (2026-12-17): "so players can immediately distinguish between a successful hit and a missed attack." Today a hit shows a floating number and a small spark. *2026-12-31 (D72): hit effects become a table, one row per event; the unused drawing code goes first (docs/research/data-architecture.md A13 and 3.6). Its brief asks the owner about F366.* *D85 (2027-01-01): it is the same drawing code as the attack pictures. The owner's wish stays: a hit and a miss look different at once. AP2 also takes the input of D72 and F366.* *D87 (2027-01-02): HF takes it: the table of D72, and a hit and a miss that look different at once. F366 goes to CV's brief.* |
| TW7 | The test ground walk 7: the owner's reticle and the markers | on hold (D85: one small drawing task with TW8, when the owner brings the design of the reticle and a frame of the rocks). Was: queued, foundation; after TW6's check (D53); render lane (UI) | D53. Brief by `/design` when the owner gives the reticle design. The reticle's three states (TW4) drawn to the owner's design; the ground circle (`own-marker`), the blue team ring, the own silhouette's keyline and the unidentified white element: each named, kept or removed by the owner (I2c's registry). The ring (owner, 2026-12-17, D54 item 2): "Since we've moved to a third-person camera, reassess whether the ring is necessary at all during TW7, including its facing indicator, colour and outline. Remove it entirely if it no longer serves a meaningful gameplay purpose." *2026-12-30 (D66 item 1): on target is a shape and red; blocked is its own shape and not red. Input for the brief: docs/research/attack-feedback.md "Shapes" and "Versions to compare" (the bar and the ring on the surface that is hit, played side by side).* *2026-12-31 (D72): marker sizes and colours come from their tables (docs/research/data-architecture.md A15).* *D85 (2027-01-01): the numbers of D53 no longer set its place.* |
| TW8 | The test ground walk 8: the flat rocks | on hold (D85: one small drawing task with TW7). Was: queued, foundation; after TW7's check (D53); render lane | D53. Brief by `/design` once the owner shows which rocks (a frame or a place); not found in the code on 2026-12-17. |
| TW9 | The test ground walk 9: every Pokémon, and the sign-off | on hold (D85: stage 6). Was: queued, foundation; after TW8 (D53) | D53 item 3: a playtest of every Pokémon that checks the systems together and finds regressions from TW1–TW8, then the owner's walk of the shape test ground and its sign-off, which unblocks G2a. *D85 (2027-01-01): the check of every Pokémon goes to AP3 and to fights with many Pokémon. A fight finds more faults than a walk. The sign-off moves to stage 6, with River Gorge.* |
| I2a | three.js scene | done | `feat/i2a-three-scene` (2026-11-27, merged `3f66724`; the look sheet `feat/i2a-look-sheet` fast-forwarded into it, so the branch carries the owner's look values): the scene behind `?render=three` as the side file `dist/three/scene.<hash>.js`; the material family and the closed profile registry with `lowpoly` alone, the closed pass registry (ink, bloom), the biome bindings transcribed from today's tables, normals and the sky-visibility and lamp bakes at load, the ambient rig, grading in the output step, the signal composite after it (checked: `tools/three-signal.mjs`), all lighting from one time-of-day value (`tests/timeofday.test.ts`, D12), S2's billboard, backend selection and tools ported, the render budgets recalibrated (Q20). Record: docs/RENDER3D.md. The owner's answers of 2026-11-27 are in RENDER3D "Look values"; the neutral values merge as provisional, and the rest is chosen from a look sheet (F111). Follow-ups F103–F112; F40 and F42 closed, F31 and F43 narrowed. Look sheet closed 2026-11-27 (F111): `lowpoly` p1i1 at 11:00 (night 23:00, key 0.55), facet ±0.06 day / ±0.10 caves and night, Chargestone's binding key 0.85 over ambient 0.45, the render-side `endgrain` role (`#d8c09a`, as proposed: the owner's colour line came back unfilled), mark 1 gated on the range, River Gorge, Chargestone Cave and the dusk lagoon. Closing gates: `npm run check` 719 tests (718 pass, 0 fail, 1 todo), `checksum all` 14 as recorded, `tools/three-signal.mjs` 10 of 10, `tests/browser/range.py --query render=three` PASS. Open elsewhere: F103–F108, F110, F113 (parked), F114. |
| I1c | Enemies, bodies and bots on physics and navigation | done | `feat/i1c-actors-on-physics` (2026-11-27, merged `ee6cfd6`): with both flags on (`is3D`), ground enemies walk their group's navmesh with one-way drop links (graph-only, checked on Rapier) and fall under the sim's gravity; off the mesh (a knock past `forcedKnock`, a swim, a landing) they move by a Rapier sweep and rejoin; heights from one Rapier ground ray per moving enemy, reused exactly on the same flat polygon and box (owner's Q2 and ray-budget answers); shots (F65), placement (F83), spawn heights (F30, F75), bodies' walls and the bot's probes and shore search on the 3D stack; no stump collider after a break (WORLDGEN3D Q21.9). Record: docs/OVERHAUL_3D.md "Actors (I1c)"; S1 O2 and WORLDGEN3D's S1 O2 row carry the owner's amendment. The owner's answers of 2026-11-27: Q1–Q5, then the stop (stuckwatch's known-site list, the ray reuse). Gates: perf-sim 500 both flags min of 3 p95 1.552 / p99 1.893 ms (main 0.849 / 1.002; without drop links 1.533 / 1.844, before the sloped-polygon fix); stuckwatch both flags `--known tests/fixtures/stuckwatch-known.json` PASS (0 TRAPPED in the final run; 4 known at River Gorge seed 3's pit in the runs before; 13 player and 86 enemy episodes over 276,478 enemy-seconds, main 11 and 65); navwalk both flags `--known tests/fixtures/navwalk-known.json` PASS (2 known trainer cases, 0 new; every enemy walker arrives; clipping as a diagnostic, F118); checksum all 14 as recorded, the two `-3d` scenarios recorded once; `npm run check` 734 tests (733 pass, 0 fail, 1 todo). Comparison of Q1's designs: F115. Follow-ups F115–F120. |
| I2b | Actors, effects and camera | done | `feat/i2b-actors-effects-camera` (2026-11-27, merged through `feat/cam-lab` and `feat/hud-console`; `main` at `02291ca`). The owner's review point was the camera's height; the camera review (CR, the next row) settled it on 2026-11-28, and I2b reaches `main` inside `feat/hud-console` with CR and HU. Split by the owner (D16): the signal language and team colours are I2c. Built under `?render=three`: the 3D camera rig on CL's law (`src/render/rig3d.ts`: the lens at the eye, D = 3.5 × height, today's orbit and shoulder rule, pull-in toward the eye at most 15 m/s, a near-plane clip test, the near plane scaled for low eyes, props passed and dissolved, the body fade at today's thresholds); the information gate (`src/render/gate.ts`: in-view enemies, every 4th frame, a 0.1 s fade, owner D16); every page effect in the scene from the page's own instance lists (F106); the x-ray without the rows under the feet (F41); blob-shadow decals (F44); the actor tint for local light; dressing near a low lens takes the prop dissolve (F97, I2b's half). Record: docs/RENDER3D.md "The 3D rig" and "Actors and effects", decided without asking 15–22. Gates: `npm run check` 749 tests (748 pass, 0 fail, 1 todo; `main` 734); `checksum all` 16 as recorded; `tools/three-signal.mjs` 10 of 10; `tests/browser/range.py --query render=three` PASS; `tools/s2perf.mjs` 1080p live crowd p95 3.32 ms on WebGL 2 (inside 4.0; `main` 1.93), 4.18 on WebGPU (F123), the gate p95 0.1 ms. CL-Q9's fade-rate report on the 3D range moves to X1a (F100; G1b has not merged); the adapter tracks are in RENDER3D "The 3D rig". Not done: F21 (tile-only benches, D8; `scripts/rigstats.ts` is the 3D rig's bench). Follow-ups F121–F126. The brief as it stood: Lane B, after I1c (D13); targets `lowpoly` (D11). From G0: the owner's camera direction (WORLDGEN3D Q15g) replaces the framing law. CL sets the law and its numbers; the render side stays here (the rig on that law, own-body fade, the pull-in around walls). From the CL grilling (WORLDGEN3D Q15c, CL-Q4 to CL-Q9): the lens at eye height with no cap and the floor min(0.60, eye) (CL-Q4, CL-Q5); the distance law from the framing source (CL-Q8); the information gate against camera peek, wiring CL's gate query into what the rig draws (`frameEye` once per frame, then `eyeSeesEnemy`; CL builds, tests and measures it: a full pass over about 500 enemies p95 0.70 ms on tiles, 1.09 ms on Rapier; the proposed rate, in-view only and staggered over 4 frames, a quarter pass p95 0.18 / 0.28 ms; CL-Q7); pull-in and fade owned here, with the fade rate reported on the 3D range (G1b's), split as CL-Q9 says, and repeated by G2b on River Gorge (F100); I2b needs G1b only for that report, so if G1b has not merged when I2b's other work is done, I2b merges without it and the report moves to X1a; F96, F97, F99. From WORLDGEN3D Q23: the per-instance actor tint for local light; the signal language (keyline, underlay, patterns, a shape and an icon per kind) with one occlusion rule per signal kind and its lint; team colours as a player setting with colour-vision presets; the effect cards (glow sprites, particles), code-made only: shader maths, or small procedurally generated textures made once and shared. |
| CR | Camera review (after I2b, before G1a) | done | `feat/cam-lab` (2026-11-27, off I2b's `9e74824`, merged through `feat/hud-console`; `main` at `02291ca`). The owner found the 3D camera too low and asked for the architecture to be reviewed before G1a sizes rooms from it. Approved so far (owner, 2026-11-27): reversible playable comparisons only; permanent camera rules and map rules are approved separately. Built: the camera lab behind `?camlab` (`src/render/lab/rig.ts`, `src/ui/camlab.ts`), camera A is the game's rig; camera B is the same rig with one change (aiming level does not lower the lens); a restartable exercise; a size ladder of fifteen bodies over every size class. The owner played the first comparison and prefers B (2026-11-28), then asked for a closer over-the-shoulder framing beside it: B close (70 % of B's distance) and B closest (50 %), each on its own key, with room for wide silhouettes and for attack frames; measured on the ladder's real sprites, beside a wall (`scripts/camlab.ts`) and for aim (`tests/riglab-aim.test.ts`). Record, sequence and the owner's amendments: docs/tasks/camera-review.md; docs/RENDER3D.md "Camera lab". The owner played the closer framing (2026-11-28): B closest feels close but the Pokémon sits too far left; asked for it inward (its centre 35 to 40 % across at level aim, 60 % of B's distance), lowered slightly only if it crowds the reticle, at most 10 to 15 % of it off the bottom of the screen. Built and measured on seventeen ladder bodies (Diglett and Azurill added): camera G puts the centre 37.5 % across with the sprite under the crosshair; camera T is the most inward a whole sprite stands beside a clear crosshair (19 to 30 % across). Finding: at 60 % no sprite on the ladder reaches 35 to 40 % across with its whole body and a clear crosshair; under the crosshair 9 to 77 % of it is off the bottom. The owner chose T (2026-11-28). Built next, as the owner had named it: a follow-through toggle, key `U`, off to start: after a full jump's take-off, its landing or a hit's shove the lens trails by about 0.1 m and is back within 1 cm in 0.4 s; walking, a small drop and a light push do nothing; the view is never touched; the wall exercise is unchanged by it. The owner keeps it off by default (2026-11-28) and will compare it on a tiny and a large Pokémon, shooting a close target near cover: a third start point (Rock cover) and an aim check during the catch-up were added (192 shots: every preview that said clear landed, every one that said blocked did not). The owner played it (2026-11-28): no felt difference, so it stays off by default, in the lab only. **Paused: the owner is turning to the main mechanics first.** Where it stands: camera T is the owner's pick for framing and lives only in the lab (`?camlab=t`); it is not the game's camera. Still to do before G1a sizes rooms from the camera, each needing the owner's word: the doorway, corridor and low-room test with the largest body (step 8), and making the chosen camera the game's rule (step 9). "I want camera T" (owner, 2026-11-28): the 3D game now starts in T (`GAME_CAMERA`; `?cam3=law` gives the recorded law); the recorded rules, their tests, the framing source and the generator's clearances are not amended (that is step 9). A test holds that T never needs more room than the recorded law (seventeen bodies, eleven pitches), so map work on today's clearances is not blocked. Follow-ups F130 to F135. **Closed (owner, 2026-11-28): "I don't want follow-through actually, and this camera system, as long as it is adaptive, universal, capable of being data driven, I want this to be our game's camera system permanently."** Done: camera T is the law of the game's rig (`src/render/rig3d.ts rigLaw`), its numbers in the framing source (`FRAMING.law`: `share` 0.6, `wide` 0.9, `shoulderMax` 0.75, beside the far bound's `k`, `min`, `max`), a per-Pokémon row possible (`FRAMING.lawOf`, empty); CL-Q4 and CL-Q8 amended and dated (docs/CAMERA.md "The game's camera", docs/WORLDGEN3D.md); the follow-through, the lab's other five cameras, their tuning keys, `?cam3=law` and `src/render/lab/` deleted; `?camlab` kept as a readout with the restart keys and the size ladder. The rewritten rig equals the camera the owner played on 35,636 frames (every species). Three figures of `tests/rig3d.test.ts` and one of `tests/camlaw.test.ts` that stated the first distance were amended (listed in docs/tasks/camera-review.md "The owner's decision"). F130 found again by I2b's own test and fixed in the rig (0 lenses within the clearance on the wall exercise, both sample grids, all sixteen replay tracks and the unseen map; the first law had 2 to 35 per habitat track). The final check on the map kept unseen (Spear Sanctuary seed 4) passes: 0 of 11,685 ticks. The generator's clearances and all sixteen replay hashes are unchanged. Follow-ups F136 to F138. |
| HU | HUD: the right console as a switchable layout | done: the 3D game's HUD | `feat/hud-console` (2026-11-28, off `feat/cam-lab`; `main` fast-forwarded to it at `02291ca`). The owner reviewed the HUD proposal (branch `docs/hud-redesign`), chose its layout 2 and asked for it as a switchable layout with the low-health cue in the corner, the reticle for aim and blocked-shot feedback, and forced states to judge them in a fight. Built behind `?hud=console` (today's HUD is the default and unchanged): health, Reflex and the kit as one block inset from the bottom-right corner, sized in shares of the view's height (`src/ui/hudconsole.ts`, `src/ui/hudmodel.ts`); a ring reticle that opens when cover blocks the shot (`src/ui/reticle.ts`); a HUD lab behind `?hudlab` (`src/ui/hudlab.ts`): `Y` flips the layout, `I` forces low health, `O` forces one or zero Reflex charges, display only. Checked in the running game at 1920 x 1080, 1280 x 720 and 844 x 390: the block is inside the screen, covers none of the Pokémon, smallest text 18.9 / 12.6 / 10.5 px. Record: docs/tasks/hud-console.md. Not built: detail levels, a Signature tile (no kit has one), a settings entry, the touch layout. The owner played it (2026-11-28): "Keep for now but not happy with it and will change later", after the main mechanics are right. Then (2026-11-28): "keep the updated HUD for now and I change it later": the console is the HUD the 3D game starts in (`?hud=classic` gives the old one; the tile game keeps the old one). **Not accepted as final; no further work until the owner returns to the HUD.** What was disliked was not said. Then (owner, 2026-11-28): "We will keep the new HUD UI/UX." **Kept: the console is the 3D game's HUD.** The old HUD stays for the tile game until X1b (F139). |
| I2c | Signal language and team colours | done | `feat/i2c-signal-language` (2026-12-02). Brief, the owner's answers of 2026-12-02 (marks on an enemy the eye does not see hide with its body; no proximity threat ring, with its history investigated; presets, custom colours with a live preview and warning, a pulse switch following the system's reduced motion; one typed registry) and the record: docs/tasks/I2c.md, docs/RENDER3D.md "Signals (I2c)". Built behind `?render=three`, the page without it unchanged: the registry `src/rules/signals.ts` (13 kinds, each with a shape, an icon, the keyline, the underlay, a pattern, a pulse, a side and one occlusion rule; side traits; `ENV_CUES`), the team colours `src/rules/teamcolours.ts` (Standard, protanopia, deuteranopia, tritanopia, Custom), the treatments in one instanced draw in the signal scene (`src/render/three/signals.ts`, code-made icons), the gate on every renderer of a mark "hidden by the world" (`src/render/signalfill.ts`, the DOM numbers, sparks, the fainting clip, ability callouts, reactions, element rings), the own silhouette composited from the signal pass with the dissolving-prop rule (F125, F160), Settings → Signals in the 3D view, the class F lint (`scripts/signallint.ts`, in `npm test`) and `tools/three-signal.mjs` on every scene kind. The sheet: docs/looksheet/2026-12-02-signals (8 variants, the owner picks; F171). Gates: in the report and RENDER3D. Follow-ups F171–F174. The brief as it stood: `git show 89df470:docs/tasks/I2c.md`. |
| CT | The camera in tight spaces | done | `fix/ct-camera-tight` (2026-12-02). Record: docs/RENDER3D.md "Tight places": three rig causes (the stair offset started the probes in the ground; the shoulder first, then the arm; the hand kept the lens clearance), fixed in `src/render/rig3d.ts` and `rigworld.ts`, pinned by `tests/rig3d-tight.test.ts`; 52 runs: frames faded over half 224 → 0, lens under the ground 83 → 0. No movement cause found for EG. Left: F188, F189. Was: Owner's play notes, 2026-12-02 (docs/DESIGN.md "The owner's play notes"). Brief: docs/tasks/CT.md. Four cases on the 3D range: a first-person moment on stairs between walls (walking and dashing), the lens inside the Pokémon or the ground, jumping onto rock edges, going down into water. Diagnose each first; fix inside the camera law. The no-room-behind behaviour is an owner question before code. **Owner's answer (2026-12-02):** "Fix the camera glitches first. Keep the current fallback behavior so I can evaluate the remaining genuine camera obstruction cases." Later, to explore (not this task): "configurable camera collision resolution strategies rather than commit to a single behavior for all situations. These could include camera retraction, sliding along obstructing geometry, and limited vertical or lateral adjustments." "The objective is to preserve the third-person perspective, aiming consistency, player control and combat visibility whenever possible." "Avoid fading solid walls or introducing camera adjustments that provide unintended visibility advantages." "We should also account for camera clearance during level design." Gate profile `render`. Render lane. |
| EG | Movement on rock edges | done | `fix/eg-rock-edges` (2026-12-02). Two causes, both on the character controller, none in the rock: (1) a body falling flush beside a face (pressing into it, or landing at its foot after a jump that fell short) was carried off by its footprint + 4 cm in one tick (0.44 m Small to 0.89 m Extra Large): the face, within the capsule's skin, was read as a ledge's edge; fixed, no replay moved. (2) A jump that only just failed to clear a top caught the edge with its round bottom and rolled back off, up to 0.16 m, while the player pushed onto it: now the ledge catch, a per-Pokémon rule (D30). Standing on a top and walking along its edge never drifted (0 m). Pins: `tests/rockedges.test.ts`, `tests/traversal.test.ts`. `gorge-hold-rapier` and `gorge-hold-3d` re-recorded (six catches each). Record: docs/LOCOMOTION.md "Resolvers" rule 5. F180–F183. |
| SM | Why the old range felt smoother | done | `docs/sm-smoothness` (2026-12-02), docs only; the spike `spike/sm-smoothness` (`e513cbc`, pushed, never merged) holds the tools (`tools/smooth.mjs`, `tools/smoothtrace.mjs`, `tools/smoothflow.mjs`) and the raw output (`docs/sm/`). Record: docs/spikes/SM-smoothness.md. **The frame pipeline does not explain it on this machine:** both ranges draw between ticks (the drawn clock advances 1.00 frame per frame), cost about 2 ms of main-loop JS a frame (the 3D range's GPU 1.35 ms at 1080p), run 727 (tile) and 775 (3D) frames per second uncapped, present every frame with the same 34 ms compositor latency, and show no body or lens jitter. **What differs is the camera framing:** the 3D lens is 0.81 m over the feet and 2.13 m behind (tile 2.22 m and 3.43 m), so the ground streams about 2.7 times as far per frame, and the own Pokémon is drawn 1.9 times as large (504 px against 265 px) with its 4-frame, 8.6 frames/s walk flipbook; the 3D ground near it is flat colour. That this is the cause is a hypothesis for the owner's two checks (record, "For the owner"). Proposed fix tasks SM-A to SM-F with costs, the owner chooses; SM-A (a camera A/B) goes to `/design` first (the camera law). Follow-ups F184–F187. Brief: docs/tasks/SM.md. |
| AR | Remove the ground aiming circle | done | `feat/ar-aim-circle` (2026-12-02). The 3D view draws no aim preview: the ground circle, the shot-stop marker and their dots are gone, and the `aim` signal kind left the registry (the `reticle` shape and the `cross` and `blocked` icons keep their ids). The crosshair keeps clear, blocked and far. The ground aim point stays: every move that is not a direct shot still aims and lands with it (`aimX/aimZ`). Readers and verdicts: docs/RENDER3D.md "Signals (I2c)" and the task report. Render-only: every replay and golden as recorded. F176, F177. |
| VR | Visibility rules: natural hiding by default | done | `feat/vr-visibility` (2026-12-02). D26. Brief, the owner's answer (2026-12-02: a mark on a partly hidden enemy shows while any part of its body shows) and the record: docs/tasks/VR.md, docs/VISIBILITY.md (the four layers: rendering, sensing, targeting, obstruction). Built: the policy table `src/rules/visibility.ts` (`camera`, natural hiding, the default: the depth buffer hides only what the world covers, no body fades; `eye`, the anti-peek gate, its rays, rate and fade moved from `GATE`; `?vis=eye` for playtests); `render/gate.ts` `CameraGate` (marks: 13 sample segments from the lens) and `Visibility`. Checked on the 3D range by `tools/vischeck.mjs` (the new `vis-3d` gate in the `render` profile): a Snorlax half behind the 3.70 m rung draws its visible half at full opacity and keeps its marks; under `?vis=eye` the frames equal `main`'s byte for byte; its card against a wall is not cut. Render only: every replay and golden as recorded. Follow-ups F191–F194. |
| BR | Balance rules: a rule file over Pokémon attributes | done | `feat/br-balance-rules` (2026-12-03). The owner's answers (2026-12-02): every Pokémon now, enemies included; when a saved change applies, decide later (the file's `reload: now | restart`, shipped `now`). Built: `content/balance.txt` (shipped with no rule on), the engine `src/rules/balance.ts` (22 values, selectors over species, type, stage, family, shape, size, weight, height, baby, fully evolved, legendary, mythical, who and slot, effects with a fixed stacking order, curves), the reader `src/rules/balancefile.ts` (plain-words errors that skip a rule), the run side `src/sim/balance.ts` (an input to the run with its fingerprint and reload log; members and enemies), the lineage table `src/content/lineage.ts` from the pinned snapshot, live reload in `npm run dev`, the "why" view `?balance=why`. Every replay as recorded. How-to: docs/BALANCE_RULES.md. Brief, answers, D10 choices and record: docs/tasks/BR.md. F182 and F183 answered; F195–F197. Needs play: write a "slightly faster" rule and play. |
| PC | Pokémon bodies collide | done: verdict keep C (the owner, 2026-12-03, after playing: "settle on c"; A and B: "Remove them"); promotion: PC-P. Was: ready to play (2026-12-03; D34, 2026-12-03: variant C added by PC-R before play; decide by two play sessions of C against A, or 2026-12-17, or 14 days from PC-R's merge if it is not ready to play by 2026-12-10) | `feat/pc-body-collision` (2026-12-03). D27. Brief, the owner's answers of 2026-12-03 (a dash into a packed crowd: "Shove front one, stop"; teammates: "Solid, pass-through as a switch") and the record: docs/tasks/PC.md; how it works and how to tune it: docs/COLLISION.md. Built behind `rules.collision.actors` (off; `?mesh=range&collide=mass` or `&collide=shove`), on the 3D stack only: detection (`src/sim/contacts.ts`, swept cylinders over the player and the enemy pool, approaches only) apart from the response table (`src/rules/collision.ts`: four contexts, two presets A "mass decides" and B "attacks shove", a move's own entry, four exceptions); `mass` and `resistance` as balance values for every Pokémon. Every replay as recorded. Probes: `tests/collision.test.ts`. F199–F201. PC-R (2026-12-03) changed A and B in one point, by the owner's answer "One hit per Pokémon": with the flag on, a charge strikes each Pokémon once (F231). Was: queued, bet ("solid bodies make physical attacks feel more impactful", the owner's go 2026-12-02). |
| PC-R | Pokémon collision: the real-life push (variant C) | done: kept (the owner, 2026-12-03: "settle on c"); promotion: PC-P. Was: ready to play (2026-12-03) | `feat/pc-r-real-push` (2026-12-03). D34. Brief, the owner's answers during the build and the record: docs/tasks/PC-R.md; how it works: docs/COLLISION.md. Preset `real` behind PC's flag (`?mesh=range&collide=real`): a charge's momentum (weight × (speed + 0.5 × the move's knockback)) shared by the two weights with a bounciness of 0.2, at most 30 m/s; a charger bounces back off a Pokémon more than five times its weight. The owner's answers of 2026-12-03 during the build: with bodies solid, a charge strikes each Pokémon once, in every variant ("One hit per Pokémon"; A and B change in this one point); in C the weight push replaces the hit's fixed knockback ("Weight push replaces it"). Every replay as recorded. Probes: `tests/collision.test.ts`. F231, F232. Was: queued, bet ("weight and force accounted together similar to real life" make a hit feel physical; the owner's go 2026-12-03); sim lane. |
| PC-P | Pokémon collision: promote variant C | done (2026-12-07) | `feat/pc-p-collision-default`. D27, D34, D46, D49. Brief and the owner's answers: docs/tasks/PC-P.md, D49; how it works, its cost and how to tune it: docs/COLLISION.md. Pokémon collision is on by default on the 3D stack with C's one response table (`COLLISION_RESPONSES`, values unchanged); `rules.collision.actors`, presets A and B, the preset switch, the `momentum` and `force` drives and their fields, `?collide=` and the tools' `--collide` are gone. One hit per Pokémon per charge is the 3D game's rule (F231). **The crowd's cost** (docs/COLLISION.md "Cost"): a crowd held up by its own side goes soft on it (the queue exception) and piles onto the solid player; every mover was checked against every teammate in reach, though only the player could stop it. Fixed (hash-invariant): such a move asks the player alone and stops at the first teammate it meets; the broad phase is one module walked without copying (`src/sim/broadphase.ts`). At 500 bodies p95 7.917 → 1.890 ms, the contacts 5.41 → 0.80 µs per body; the brief's ratio target (added p95 per body at 500 ≤ 1.5 × at 200) reads 3.8 × because collision adds almost nothing at 200 (0.036 ms), the contacts' own time per body grows 1.2 ×, the rest is the grid's whole cells (F271). The reference pin `tests/contactref.test.ts`; the realistic gate `perf-sim-3d-50` (p95 0.317 / p99 0.415 ms) and the benchmark `perf-sim-3d` (500, reported, never judged: p95 1.882 / p99 2.100 ms); F200 fixed in the tools. Re-recorded: `range-charmander-3d`, `gorge-hold-3d` (a `contacts` need on both). F199, F200, F231 closed; F270, F271. |
| CM | Charged moves: hold right click, release a heavy attack | parked: hypothesis; waits for PC-P and the owner's go (`/design`, 2026-12-03); sim lane; bet ("winding up a move and letting go makes a heavy attack that rewards skill", the owner's idea 2026-12-03) | The owner's idea and answers: docs/DESIGN.md row "Charged moves". Settled: every Pokémon's chargeable move sits on right click (confirmed by the owner, 2026-12-03); slowed while charging, a full charge holds briefly, then fires by itself. Open ("decide later"): which moves charge, what a charge pays. Why after PC-P: a charged Tackle's push is variant C's momentum, and PC-P makes C the default and settles one hit per charge (F231). *PC-P is done (2026-12-07): C is the 3D default, one hit per charge.* The next step is an experiment brief from `/design`: tap fires as today, hold winds up, behind a default-off flag. *D85 (2027-01-01): stays parked. Solar Beam in RW shows first whether a long wind-up feels good.* |
| EA1 | Environment art: investigation and production proposal | done (2026-12-02; the record awaits the owner's review, which unblocks EA2) | D29 (owner, 2026-12-02). Brief: docs/tasks/EA1.md. A spike (`spike/ea1-environment-art`, never merged) and a record for the owner's review, docs/ENVIRONMENT_ART.md: the gap against the concept art in the owner's ten areas, each discrepancy classed as assets, rendering or composition; the methods and tools sampled (procedural, Blender, shaders, AI generation; prerequisites and permissions listed, nothing paid or external without approval); the sprite-cohesion study; the production approach; EA2's test scene plan and its evaluation method; an outline of the standards. No gate profile. Render lane (spike). **Outcome:** docs/ENVIRONMENT_ART.md and docs/environment-art/ (frames); spike `spike/ea1-environment-art`. The gap is mostly composition, then missing asset families, then ground, AO and the Pokémon's light; code and Blender scripts both reach the shape families (AI tools researched, test pending the owner's download approval); four owner questions in its part 11. Owner answers during the study (Blender installed; AI tools researched first) are in its part 2. F190. **Owner's review (2026-12-03):** all four questions answered A (the pool basin; collision foundation first; sprite-shaped shadows and configurable Pokémon lighting; AI tests deferred to EA2), recorded in its part 11. |
| EA2 | Environment art: the playable test scene (visual benchmark) | dropped: replaced by EA2a to EA2f (2026-12-03, `/design`), coordinated with the shape system in docs/POOL_BASIN.md | D29, D32 item 8. The owner's terms (2026-12-02) and answers (2026-12-03): docs/ENVIRONMENT_ART.md part 11; the coordination, ownership, milestones and acceptance: docs/POOL_BASIN.md. |
| EA2a | Environment art: Pokémon stand in the world | done (2026-12-03; the owner's verdict: keep `shade`, made the default by EA2a-P) | Record: docs/RENDER3D.md "Pokémon in the world's light" (the brief went with EA2a-P). `feat/ea2a-actor-light`. Built behind `?actorlight=today\|cast\|shade\|world` (off by default until EA2a-P; every frame without it byte-identical to `main`'s): the card casts the shadow of its own pixel silhouette from a sun-facing copy, darkens in the sun's shadow (in sun exactly today's light), a soft contact disc under the feet, today's oval only beyond the shadow map's reach. Data and presets in `src/rules/actorlight.ts` with `al*` overrides; record docs/RENDER3D.md "Pokémon in the world's light"; sheet docs/looksheet/2026-12-03-actorlight (marks before capture). Recommended `shade` (a quarter darker in shade, the darkest the camouflage lint allows in full shade, F208); `world` (as dark as the ground) offered for comparison. Tests `tests/actorlight.test.ts`. F206–F209. |
| EA2a-P | Pokémon in the world's light: `shade` becomes the default | done (2026-12-03) | `feat/ea2a-p-shade-default`. Record: docs/RENDER3D.md "Pokémon in the world's light" (decisions 45–47) and docs/looksheet/2026-12-03-actorlight "EA2a-P" (the brief, written by `/design` on `main` e20d215, went with the task). The owner's verdict (2026-12-03), asked which treatment: "the recommended shade one"; asked whether every player sees it by default: "Make it the default". Every 3D view draws `shade` with no parameter (own silhouette shadow, a quarter darker in shade, the contact disc, the oval only beyond the shadow map or with `?shadow=0`); the `today` preset and the unlit card's branches in `view.ts` are gone; `cast`, `world` and the `al*` overrides stay as dev parameters (an override alone moves the default; an unknown name draws the default). `tests/actorlight.test.ts` pins the default (the brief's named assertion changes). Frame check: 20 of 20 frames with no parameter equal `main` 7570199's `actorlight=shade` frames pixel for pixel, the 60 preset frames are unchanged, marks 2 and 3 equal EA2a's, `?shadow=0` leaves the card exactly as before; GPU p95 1.96 ms on the 3D range (1.88 before). F215. Render lane. |
| EA2b | Environment art: the pipeline, materials, light and the art bench | done (2026-12-03; the owner reviewed the first contact sheet the same day: refine, D33, round 2 is EA2b-R) | `feat/ea2b-art-pipeline`. Behind `?envart=1` (the art bench turns it on itself; every frame without it byte-identical to `main`'s, sheet mark 0): asset-family records (`src/rules/envart.ts`), a Blender script pinned to 5.3.0 and the first family, the bench marker, our own EAM1 file (6,956 B against 15,608 B as `.glb`; D10), the build copying `content/env/*.eam` to `dist/art/env/` content-hashed, the loader and instanced draw (`src/render/three/envassets.ts`); the material base on the one family: contact occlusion, the ground's blend of grass, dirt, moss and bank, world-space colour variation, the lit-top tint (`ENV_TERMS`, a dev parameter each); the art bench `?mesh=artbench` (outside `AUTHORED_MAPS`, so no golden or replay moved) with four poses after concept pictures 04, 07 and 09. Marks (docs/looksheet/2026-12-03-envbase, written before any frame): 0, 2, 3, 4, 5 pass; 1 fails as written (two clauses: a term's change at the low pose, and the top rows holding trees and the wall, not sky); 6 not run. Frame cost +0.29 ms at the median (1080p WebGL 2; the first ground spacing, 0.5 m, was +0.47 and failed), world build 145 ms. Record: docs/RENDER3D.md "Environment art (EA2b)". Deviations: the light and atmosphere are only the fixed hour and a fog multiple as data (the sun's height, the sky gradient and aerial perspective are not: F219). F217–F222. |
| EA2b-R | Environment art: the ground and the light, refined (round 2) | done (2026-12-03; the owner approved it provisionally the same day, D35: contact, damp, Pokémon shadows and banks stay open, F224, F233) | `feat/ea2b-r-ground-light`. D33. Record: docs/RENDER3D.md "Environment art (EA2b-R)"; the sheet, its marks (set against the concept pictures' measured values before any frame), the owner's review of round 1 and the results: docs/looksheet/2026-12-03-envbase2. On the bench only, behind `?envart=1`, and the range is byte-identical (mark 0). The ground is painted per pixel from a map-wide field baked at load: paths of exposed soil with sharp, ragged edges and a changing width, grass by moisture, height and closeness, a wall's foot as contact, damp and moss on the ground and on the wall's base, a bank's dry and wet soil. The light is data through the one time-of-day path: a lower sun with long shadows, a warm key and a cool fill, each value apart (presets `today` and `concept`; `envcard=neutral`). Round 1 stays reachable as `envround=1&envlight=today`, byte-identical to EA2b. Marks: 0, 1, 2, 3, 7, 8, 9 and 10 pass; 4 fails as written (its points read no shadow; a corrected point gives 0.519 against 0.55 to 0.75, cool shift 23.2); 5 passes 2 of 4 clauses; 6 passes at the tuning poses and fails at the held-out one (the card covers its rows). Seen in the frames: the paths, the bank's bands, the long cool shadows and the wall's moss read at gameplay distance; the contact and the damp do not (incomplete, F224); the meadow still reads as one field (composition, F229). Frame cost +0.22 ms at the median (round 1 +0.29), triangles 23,301 (round 1 86,153). Deviations from the brief: sheet B takes each term away from the finished look instead of showing each alone (round 2's terms read the field, which replaces round 1's blend); EA2b's mark 1 was not corrected (F217 stays open); the concept light is the bench's default only, and `?envart=1` elsewhere keeps today's light. F223–F229. |
| EA2c | Environment art: trees, plants and the great tree | done (2026-12-03, round 1; the owner reviews the sheet; the AI comparison is dropped, F249) | `feat/ea2c-plants`. D29, D33, D35; brief docs/tasks/EA2c.md. Record: docs/RENDER3D.md "Environment art (EA2c)"; the sheet, its marks (written before its frames) and results: docs/looksheet/2026-12-03-plants. On the art bench and behind `?envart=1`; the range byte-identical (mark 0). One Blender script (5.3.0, seeded, byte-deterministic) writes 14 families as EAM2 files (parts in colour slots, a painted shade per vertex, baked occlusion): broadleaf trees, the berry tree, two bushes, bamboo, tufts, broad-leaf clumps, ferns, daisies, foxgloves, reeds, stumps, logs and the great tree's trunk and canopy (six root sockets recorded for EA2d). Trees and stumps draw gameplay pieces fitted to their archetypes' proxies; low plants gather where two things meet under the decoration limit (placement rules in data, `ENV_PLANTING`); the tall families stand beyond the play edge past the camera keep-out; the great tree beyond the east edge. The cards' light in sun (D35 item 1): neutral, 1.1 brighter, the colour influence its own value (`envcardk`, `envcardsun`). Marks: 0, 1, 2, 7, 8 pass; 3 fails as written (4.84 % for 5 %); 4 fails on its shade ratio (0.527 for 0.55 to 0.75, the concept light's fill: F245); 5 fails (+1.3 L\*, hardly visible: F246); 6 fails on a clause that reads the gain (F247). Frame cost +0.50 ms at the median of three runs (one over the +0.6 limit), p95 3.05 ms (budget 4.0). The AI trial: the report (docs/environment-art/AI_TRIAL.md), the owner's approval ("Yes, try it"), the port built and the weights downloaded outside the repository; nothing run. The owner dropped the comparison on 2026-12-04 after seeing the Blender great tree ("tree fine, drop AI trial"): the great tree's method is the Blender script (F249). Deviation: scope item 3's comparison was dropped on the owner's word. F242–F249. *Corrected by D42 (2026-12-04): the sheet's mark 1 (the vegetation's cost at most +0.6 ms) is **not met**. Its runs used the capped GPU p50, which GT round 5 showed swings by up to ±1 ms between runs of one setup; measured uncapped, the vegetation costs 1.85 ms, 1.54 of it the shadow pass (F253, F255; VS).* |
| GT | The great tree, rounds 2 to 5, by Blender script | done; approved by the owner for this stage (D42, 2026-12-04): round 5's structure and foliage; the wider crown preferred for the future map, subject to gameplay validation; merges after EA2c | `feat/ea2c-great-tree`, on `feat/ea2c-plants` (merges after EA2c). The owner asked to continue the great tree with the Blender script while the AI trial is parked (F249); round 2's verdict: "keep this direction, but do not consider the Great Tree finalized", with the owner's design reference (docs/reference/great-tree: canopy 30–40 m, main crown 15–20 m, buttresses 6–8 m up the trunk, three variation options) and the answer on the ground (D38). Round 3: three tree presets (`great-tree`, `-wide`, `-tall`), a knoll (`gt-knoll`) and boulders (`gt-boulder`), placed as one group (`GREAT_TREE`) at (81, 14); a 30.6 m tree (wide 30.5, tall 33.9; crowns set to start at 18, 16, 20 m, measured lowest leaves 14.3, 12.9, 17.3 m; heights and buttresses inside the reference's ranges), 6.4 m trunk foot, six buttresses from 6.0–7.8 m that split and sink 12.7–14.5 m out with a bell section 0.8 m under the ground, the reference's colours; 15,447 triangles (budget 20,000). Tests: the group's keep-out, no gap under any root, roots buried in the knoll, rocks set in it. +0.05 ms GPU over round 1 at 1080p (paired; absolute limits not judged on a loaded machine, F253). **Deviation from EA2c's brief:** the tree draws its roots (visual, out of reach), where the brief left roots to EA2d; the owner's round-3 answer keeps drawn buttresses and defers solid roots. The sockets moved from round 1's buttress feet (about 4.6 m) to where each buttress meets the ground (12.7–14.5 m on the balanced preset). D38. Round 4 (D39, 2026-12-04): the crown rebuilt as a hierarchy. Round 3's noise was its foliage generation: 1,060 loose leaf plates cutting through each other and their cores (ink and material only amplified it). Now crown volumes per limb are made of closed faceted clusters at the branch tips with a hem of leaves, merged by a boolean union into one shell (1 piece, nothing cutting through anything; a test pins every preset's crown whole). The cluster on each limb sits above it. Crown tops 32.1, 31.1, 38.0 m; crowns start at 16.0, 15.3, 20.0 m. Comparison renders at fixed cameras (colour, neutral, wireframe; front, side, elevated, under, close) by `tools/blender/gt_preview.py` and `tools/gtcompare.ts`. Vegetation cost 0.58 ms at the median, p95 at most 3.29 (F253 closed). D40 (the tree as the future map's central landmark) noted on EA2f. Round 5 (D41): the crown's construction kept; foliage identity added through a reusable foliage system (styles as data: lobed clusters, secondary forms, shingled sprays of folded pointed leaves rooted on the shell by zone, leaf slot `gt-leaves`), demonstrated on a second style (`demo-broadleaf`, not baked); heavier S-bent limbs, three leaders, a central leader under the top volume, a thicker crotch and stronger lean; 22,052 triangles (budget 28,000); EAM `index32` for files over 65,535 vertices; leaf test (every leaf on the shell). The frame-time investigation: the capped GPU p50 swings ±1 ms between runs (the GPU's clock), so EA2c's +0.6 ms mark and round 4's 0.58 were noise; uncapped, round 5 costs +0.02 ms over round 4, the great tree's group 0.135 ms, all vegetation 1.85 ms of which shadows 1.54 (F255); frame p95 3.29 (budget 4.0). Record: docs/RENDER3D.md "The great tree (GT)"; sheet docs/looksheet/2026-12-03-great-tree; tool `tools/gtsheet.ts`. Follow-ups F250–F255. |
| VS | The vegetation's shadow cost (F255) | done (2026-12-10) | `feat/vs-vegetation-shadows`. **Built:** the cause was not the shadow pass's drawing but three 0.187 keeping every vegetation batch's matrices in a uniform buffer (at most 1024 instances fit 64 KB) and comparing the whole array at each draw of each pass; casting doubled the passes. Each batch now gets room for one matrix more than the limit holds, so three reads the matrices as an instanced vertex attribute (`VEG_BATCHING.matrices`, `src/render/world3d/envbatch.ts` `attributeRoom`): no pixel changes (the seven poses identical, the motions' shares equal), the bench's frame 7.0 → 3.2 ms (orbit), the vegetation's GPU cost +1.35 → +0.52 ms (orbit, met) and +1.65 → +0.75 ms (walk, F305), the frame's GPU p95 at most 2.98 ms in every run (its maximum 4.45 ms in one walk round on a loaded machine), the 3D range unchanged. The instruments (class switches, the shadow pass's counts, the walk, `tools/vsperf.mjs`, `tools/vssheet.ts --ui-off`); the cascades evaluated (two, three, four: +0.34 to +0.81 ms; three and four over the 4.0 p95 on the walk; a crisper Pokémon shadow near the camera) and kept as a dev switch on the owner's word. Removed, no gain: the batch cells, their frustum culling, their draw order. Not built (owner): the shadow-only caster proxies. Record: docs/RENDER3D.md "Shadows (VS)"; the sheet docs/looksheet/2026-12-04-vegshadow. F255 closed; F303–F305. *Was:* queued, foundation (performance); after GT; before the vegetation system's final approval (D42). D42, D44 (owner, 2026-12-04). Brief: docs/tasks/VS.md (2026-12-04). The shadow pass is about 83 % of the vegetation's measured cost (1.54 of 1.85 ms uncapped at 1080p on the bench; F255). Evaluate reusable, configurable shadow optimisations that keep visual quality, gameplay readability and consistent lighting: for example caster distance or importance tiers in data, a cheaper caster geometry per family, cascade or frustum fitting, caching static casters' shadows. Not wanted: switching vegetation shadows off wholesale or lowering geometry quality. Measure with the uncapped, interleaved method (docs/looksheet/2026-12-03-great-tree/perf/), against the frame's p95 budget (4.0 ms) and a vegetation-cost target the brief sets; establish the p95 tail's margin on a quiet machine (F253). D44: optimisations that keep the look first, then distance-based shadow level of detail if needed, then cascaded shadow maps (two to four) evaluated against that baseline; no lower update rate; every visible change shown to the owner before it is kept. **The owner's answers (2026-12-10, after the fix that changes no pixel):** scope "Test split shadows only" (evaluate two, three and four cascades and show them on the sheet; skip the shadow-only caster proxies of brief step 4, whose measured ceiling is about 0.17 ms); the quiet-machine run "Decide later" (the busy-machine numbers are reported as such; the margin claim waits for the owner's quiet half hour). The cascades (the sheet docs/looksheet/2026-12-04-vegshadow/cascades; owner, 2026-12-10): "Keep today's shadow (Recommended)": the single shadow box stays the default; the cascades stay a dev switch (`shadowmode=csm`, two by default) for the first map larger than the box. |
| FM | The fit check by gameplay consequence | on hold (D85: environment art and large maps wait until the fight is proven; only the owner can drop one). Was: queued, foundation; the shape lane, after SH3 merges | Brief: docs/tasks/FM.md (`/design`, 2026-12-03). D36, D37 (owner, 2026-12-03). The fit measure (src/world/shapes/fit.ts, `rules.shapes.fit`, scripts/shapefit.ts) rebuilt by gameplay consequence: structural parts against decorative detail with reusable collision profiles (movement, shots, sight); world-space limits by surface role and Pokémon size, screen-space limits from the gameplay camera poses; shots by their visible core; every limit in data, defaults proposed from a calibration scene and confirmed by the owner. F240 is its cause; F241 found. EA2d waits for it. *D85 (2027-01-01): The brief is stale.* |
| EA2d | Environment art: rocks, cliffs and roots on the shape system | on hold (D85: environment art and large maps wait until the fight is proven; only the owner can drop one). Was: queued, foundation; after SH1 and EA2b, and FM (D36: picked by `/next-task` 2026-12-03 and stopped before code, F240); its brief needs a refresh for D33 answer 3, D36 and SH2–SH3 before it starts | Brief: docs/tasks/EA2d.md. The drawn form of the shape system's natural pieces, one shape source; prototypes before SH3 allowed, placement after the owner's sign-off (D32). Milestone M6. D33 answer 3 (2026-12-03): the bench pond's bank rocks and roots are this task's, as real obstacles and cover on shape-system parts, with their collision and traversal properties in data. *GT (2026-12-03): the great tree now draws its own buttress roots (visual, beyond the edge) and records its sockets where each buttress meets the ground, 12.7–14.5 m from its axis on the balanced preset; EA2d's solid roots fit to them. D38: no root arches, tunnels, dens or passages on the tree; traversal and collision come at this stage.* *D85 (2027-01-01): The brief is stale.* |
| EA2e | Environment art: the look of water | done (2026-12-04, round 1; the owner reviews the sheet, docs/POOL_BASIN.md M6) | `feat/ea2e-water`. D29, D31 item 6, D33, D43; brief docs/tasks/EA2e.md. Record: docs/RENDER3D.md "Environment art (EA2e)"; the sheet, its marks (written before its frames) and results: docs/looksheet/2026-12-04-water. On the art bench only (`?mesh=artbench`; `envwater=0` draws today's water); the range is unchanged. D43 (owner, 2026-12-04): the bench's stream is real water, stepped (a cliff with a waterfall, two stepped stream pools, the pond's bed a bowl); falling water is a drawn effect; reactions are WR. Marks: 1, 2, 4, 5, 6, 7, 8 pass; 3 passes for five of six effects (the flow streaks: 0.78 %, the mark 1 %, F257); 9 passes on `main` f53ad69 with GT's great tree (the bench's GPU p95 3.315 ms with the water at the crowd's orbit, budget 4.0; the water's own cost +0.06 ms at the median with the waterfall filling the view, limit +0.35). Follow-ups F256–F262. |
| WR | Water reactions to Pokémon | on hold (D85: environment art and large maps wait until the fight is proven; only the owner can drop one). Was: queued, foundation; after EA2e's round and the water-shapes step's volumes; brief needed (`/design`) | D43 item 2 (owner, 2026-12-04): planned work, not an optional visual enhancement. Entry and exit splashes, wading ripples, swimming wakes, landing splashes and displacement, scaled by physical properties (size, anatomy, speed, movement state) and movement intensity, never per species; modular, data-driven, on every water body. EA2e leaves the hook (its record names it). *D85 (2027-01-01): WD brings the first rules for water, without these pictures.* |
| EA2f | The pool basin: the playable test scene (the visual benchmark) | on hold (D85: environment art and large maps wait until the fight is proven; only the owner can drop one). Was: queued, foundation; after SH3, the water step, the owner's sign-off of the shape system and approved rounds of EA2a to EA2e | Brief: docs/tasks/EA2f.md (checked by `/design` before it starts). The integrated vertical slice; the owner's approval makes it the benchmark EA3 waits for. Milestone M7. *D40 (owner, 2026-12-04): the great tree is the map's primary central landmark; the basin's terrain, water, routes, combat spaces, sightlines and spawns are composed around it as one environment, without compromising balance, movement or camera visibility; the bench's peripheral placement is a temporary test only. The brief needs this before it starts.* *D42 (owner, 2026-12-04): the wider-crown preset (`great-tree-wide`) is preferred for the map, subject to gameplay camera, traversal and performance validation here; all three presets and the foliage system stay.* *D85 (2027-01-01): The brief is stale.* |
| EA3 | Environment art standards and the training ground's art | on hold (until the owner approves EA2's benchmark: EA2f, docs/POOL_BASIN.md M7) | D29. "Use the approved visual target to establish reusable environment art standards before applying them to the rest of the map." The range's art goes with G1d's layout (on hold, D25). No brief yet. *D85 (2027-01-01): stays on hold.* |
| X1a | Cutover: flags on, fixed views retired, new replay baseline | done (2026-12-07) | `feat/x1a-cutover`. Brief docs/tasks/X1a.md (2026-12-07, `/design`, with the owner's answers D50). **Built:** the page with no query is the 3D range on the 3D stack (`src/rules/shipped.ts`: Rapier, the navmesh, the generated range, shots from the eye, F51); `?tiles=1` (dev only) is the frozen tile game until X1b; the engines load side by side at boot, and a browser without WebGL 2 or an engine that does not load gets a plain message; the graphics setting (D50, F107); the title's backdrop at the range's landmark marker; the fixed views and their shake left Settings (D4); Hold left `MODES` (D9); Settings → World and the tile-only parameters only in the tile game; targets on the range's markers (`MESH_TARGETS.range`, Q22.4); F137 (`range-mewtwo-viewsight` re-recorded; the `-3d` pair did not move: they run without the eye check); the five `-mesh` scenarios (Q22.7); the gates `perf-sim-mesh-50` (p95 0.197, p99 0.258 ms at 50), `perf-sim-mesh` (500, reported: p95 1.686, p99 1.899 ms), `stuckwatch-mesh` (seeds 1–5 baseline: 0 TRAPPED, 15 pinned in the crowd pile, F270, 0 enemy episodes), `range-3d` with no query, `site-3d` (the staged site under `/poke-watch/`), `boot-3d` (an engine refused or WebGL off: a plain message, nothing starts), `gpu-release` (WebGL 2 GPU p95 1.90 ms at 1080p with 50 Pokémon, WebGPU 2.03 reported); F153; F100's report (fade while moving 4.4 %, F272); Node against Chromium on `range-charmander-mesh` (equal). Known gaps it ships with: the match-start hitch (F186, SM-D next), F185, F187. *Was:* queued, bet won: the owner's go given (D46, 2026-12-06: "yep confirmed 3d is better"); PC-P merged (facfa7e, 2026-12-07), so it may start. D9 (supersedes G0 answer B of 2026-11-24): the cutover is the training range. X1a makes the 3D stack the game once the 3D range plays. **Needs I1c, I2a, I2b, I2c, G1a and G1b, not I4.** *(I2c since D16.)* D15: the range ships with its tall grass (Fire burning it) and its breakable and timed-hazard stations inert until I4, accepted as a short gap; the pond's swimming keeps working, on the tile model's liquid rule through G1a's mesh-world seam; Q9's new liquid rules stay I4's. It retires the fixed views (D4), takes Hold out of `MODES` until G2b (`TITLE_MODES` is already `[RANGE]`), records the new range replay baseline (the range scenarios re-scripted against the station markers, WORLDGEN3D Q22.7), and sets the mesh-world perf and stuck baselines. Every map ships `lowpoly` (D11) on one fixed time of day (D12). CL's aim rule (F51) turns on here. When the bot moves onto the spatial path (it sends no crosshair ray today; THIRD_PERSON_IMPLEMENTATION.md Stage 7A), it takes the eye check and the eye launch of WORLDGEN3D CL-Q10 and CL-Q11; the fixed views retire here rather than move. F37 (determinism on Firefox, WebKit and Windows) is no longer owed (D47: Chrome only). D46: it ships today's range blocks and signal look as stand-ins (F156 and F171 do not block it), and it starts after PC-P, so the new range replay baseline includes Pokémon collision. It takes CL-Q9's fade-rate report on the range if I2b merged without it (F100). D31 item 7 (owner, 2026-12-03): the cutover does not wait for the natural range; the range's replays are re-recorded again when G1d lands. |
| SM-D | No hitch at the start of a match | done (2026-12-07) | `feat/sm-d-start-hitch`. Brief docs/tasks/SM-D.md (2026-12-07, `/design`; the owner, D50: "Separate fix, right after"). **Built:** a match on the 3D page starts only when its scene is ready (docs/RENDER3D.md "Preparing the pipelines"): under the loading line the scene builds the run's world, compiles every pipeline its frames can draw (`PassNode.compileAsync` with every object in, then one frame with every caster and every empty list drawn, never shown) and the page draws three still frames of the match, with no tick; the HUD's pixel icons are painted on a canvas kept in memory; every instance-list mesh starts empty. The harness `tools/smoothstart.mjs` (from the title through the hero pick and Start; `--cold` for a first visit) and the spike's `tools/smooth.mjs`. **Measured** (six runs per backend, docs/RENDER3D.md): on a warm browser no frame over 16.8 ms in the first 2 s or in play on either backend (before: one 483–583 ms frame after the first frame, every run); no pipeline is made after the first frame (before: 7–9, each first draw a stall in play on a cold cache, the spike's WebGL 2 stall); Start to the first frame 611–614 ms on WebGPU and 678–696 ms on WebGL 2 (before 497–522 and 579–593). On a cold browser (a first visit) one 133–150 ms frame is left at the first shot, and 5 of 12 runs have one more in play: the browser's own raster, not the scene's; the owner accepted it as an explicit exception to the 25 ms line, to be picked up with the next HUD pass (2026-12-08, F276). F186 closed. Gates: `render` (11 of 11 pass). |
| AC | Aimed attacks land where the camera sees | done (2026-12-08) | `feat/ac-crosshair-shots`. Brief docs/tasks/AC.md (2026-12-07, `/design`). The owner (2026-12-07): "if I can see the target i should be able to shoot from player perspective"; "Change it for good, no test" (D51). **Built:** `rules.aim.crosshairLine` (default off for the tile game until X1b; `SHIPPED_RULES` sets it): the player's aimed attacks (every cast `resolveSpatial` resolves: the bolt and orb shots, their spread fans, the spatial beams) start where the crosshair's line passes the eye's plane and fly along the line, so they meet what the crosshair meets (`src/sim/aim.ts` "The crosshair's line"). F59's skip is closed for shots: a solid the frame shows on the line between the lens and the eye's plane stops the shot (a prop the camera dissolves there does not: `PhysicsWorld.lensPasses`, the rig's `FRAMING.lensPasses` roles), and the shot's own sweep from the eye's plane never skips, so a solid that contains that point stops it. The red crosshair shows only what still stops the shot before its aim point (another body the shot's volume meets); it and the shot come from one sweep. Drawn from the anatomy table's mouth, easing onto the sim's path over `SHOT_LOOK.blend` (1 m, `src/rules/shotlook.ts`; `src/render/shotdraw.ts`). Pinned on Rapier by `tests/crosshairline.test.ts`; the eye rule's tests pass unedited. **Replays:** three `-mesh` scenarios re-recorded once (Charmander, Mewtwo, the swap squad); Caterpie's and Tauros' fire no spatial shot and print as recorded, as do all 18 others. Their `needs` take `lineCasts` where X1a required `eyeCasts` (D51's named change). `range-mewtwo-mesh`'s hold phase never pressed (F281): its holds, throws and contacts had come by chance from the last phase's shots, which D51 moved, so the track failed its needs. The owner (2026-12-08), asked whether to fix the script or drop the check: "Fix the script". The 3D track now presses the first hold move on a move slot (Psychic), and holds 11, throws 10, contacts 67; the tile tracks keep the helper as recorded (D8). F132's close-range band: closed (see F132). Found: F279, F280, F281, F282. The live-site check (`site-3d`) froze at the match start in 3 of 4 full runs on the rebased head (after SM-D); the owner (2026-12-08), asked whether to hold the aiming: "Add aiming, track freeze" (F282). Needs play: AC.md "Needs play" 1 to 3. |
| X1b | Delete the tile stack | done (2026-12-09): X1b-1, X1b-2 and X1b-3 (D52) | *D52 (2026-12-09): three tasks, one after another, X1b-1 → X1b-2 → X1b-3, before SH4; no copy of the tile game is kept ("No copy"); the notes below are the three briefs' input.* Directly after X1a (D9). *(D50, 2026-12-07: after SM-D, which runs between X1a and X1b.)* *(D51, 2026-12-07: also after AC. X1b folds AC's shipped rule value into the defaults with `SHIPPED_RULES`, and keeps the eye path, which the hero bots take at Stage 7A.)* *X1a (2026-12-07): X1b deletes `?tiles=1` (rules/shipped.ts pageSetup and the tile branch of src/main.ts startRun and boot) and folds `SHIPPED_RULES` into `src/rules/defaults.ts`; the `-mesh` scenario ids may lose their suffix then (the hash does not read the id); `range-three` and `three-signal` lose their `tiles=1` with the tile range.* Tests whose subject is the Hold or habitat hazards and whose fixtures X1b deletes become named skips on G2b's or I4's gate list, each with an F-row, never silently deleted. It deletes the flags and their off paths (docs/OVERHAUL_3D.md "Migration rules"). Closes F1, F2, F3 (D7). *PC-P (2026-12-07): Pokémon collision runs only on the 3D stack (`collisionOn` in `src/sim/contacts.ts`); X1b deletes each tile-only side of it: in `src/sim/effects.ts` the dash hit zone's `hitKnock = !CA || ...` and its `else` that strikes at every check; in `src/sim/enemies.ts` `touchPad = CA ? ... : 0`, the guard on `collideEnemy`, the crowd's soft push of the player (`dist < cr && !CA`) and `knockMult`'s `CA` test; in `src/sim/player.ts` the guard on `collidePlayer`; and `collisionOn` itself with `playerContacts`' check.* |
| X1b-1 | X1b part 1: the checks run on the 3D game | done (2026-12-09) | `feat/x1b-1-checks-on-3d`. Brief and record: docs/tasks/X1b-1.md ("Record": the base commit's last results of the deleted gates, every test's bin, the changed assertions, the times). The defaults are the shipped game (`SHIPPED_RULES` folded in); the page has no tile game (`?tiles=1`, `?physics=`, `?nav=`, `?render=` warn and change nothing); every run a test makes is a 3D run, on the range or on a test map of the G1a kit (`tests/fixtures/testmaps.ts`); tests of tile code that make no run build their tile World from `tests/fixtures/tilerules.ts` (X1b-3 deletes both). The replay list is six scenarios: the five shipped ones without `-mesh`, every hash as recorded, and `range-mewtwo-eye` (the eye rule, recorded once); the 16 tile scenarios deleted or skipped. Named skips in `tests/x1bskips.test.ts`: G2a F284, G2b F285, I4 F286. Gates: `navwalk-3d`, `stuckwatch-3d`, `perf-sim-3d-50`, `perf-sim-3d` (and the two flag-off references), `locomotion-rapier`, `range-three` deleted; `habplay-raid` and `hazplay` skips; `jumptiming-rapier` is `jumptiming` on the 3D range; `navhash` on the authored maps (re-recorded once); `three-signal` on the shipped page. The owner's answers (2026-12-09) on the three behaviour differences found: F287 "Log it, fix it soon after"; F288 "Log it; run the check elsewhere"; F289 "Log it; park that half of the check". `npm test` 65.2 s → 67.1 to 73.7 s in the base profile (bound 82 s). |
| X1b-2 | X1b part 2: the tile page and its tools go | done (2026-12-09) | `feat/x1b-2-tile-page`. Brief and record: docs/tasks/X1b-2.md ("Record": the frame check, every deleted file, test, script and tool, the changed assertions, the D10 choices). `Renderer` is the page's frame model (the 3D rig, the HUD's projection, the scene's instance lists) and holds no WebGL context; the tile stage, the fixed views, the tile chase rig, the threat ring, the ground aim reticle, `src/overworld/` (its painters moved to `render/paint.ts` and `ui/font.ts`), the three.js loader's adapter path, the old HUD and Settings → World went. The frame check (`tools/framecheck.mjs`): the title, its backdrop, the spawn, a shot and a crowd, pixel-identical to d2f57b9 on WebGL 2 and WebGPU, 10 of 10. `dist/index.html` 2,305,302 → 2,181,333 bytes. Closes F21, F139, F173, F176, F31's render part, F274's tile part; F291–F293 found. Render, UI and tools. |
| X1b-3 | X1b part 3: the tile world leaves the sim | done (2026-12-09) | `feat/x1b-3-tile-world`. Brief, the owner's answer (2026-12-09: the 3D range keeps its ground effects: "Keep the ground effects working on the 3D training range") and the record: docs/tasks/X1b-3.md. The flags, the tile World, its props, vents and tide, the tile extensions, the tile half of spatial.ts and sight.ts, the tile world package and the generators, PC-P's tile-only collision branches, the tile scripts and suites went; the cell field is the mesh world's ground grid; the Hold reads the map's `contest` marker and the `staging` marker named `stageB`; docs/archive/tile-maps.md. Every scenario as recorded; the frame check 10 of 10 pixel-identical; `dist/index.html` 2,181,333 → 1,909,770 bytes. Closes F1, F2, F3, F31, F63, F66, F116, F124 and F119's tile half; F294–F298 found. Needs play (the owner): wet ground, ice and the sparks on the range (can players see the patches, use them on purpose, react in time; self-soak, stun and freeze tuned after). |
| I4 | Hazards, surface states and destructibles | on hold; split (D85). Was: queued, foundation | After X1b (D9), on the 3D stack only, with no flags and no tile parity; it starts on what the range ships inert at X1a (the tall grass's burning, the breakable and timed-hazard stations) and owns Q9's new liquid rules (wade, float, dive, depth-relative damage), which replace the tile model's liquid rule the pond swims on from X1a (D15). G0's input is collected in WORLDGEN3D "Open items" (Input to I4): Q9 liquids, the Q10 notes, Q15(g), Q21. *X1b-1 (2026-12-09): F286 lists the tests, scenarios and the `hazplay` gate it left as I4's named skips (burning, ice, the tide, vents, breakables, foliage cover: F289); they are on this task's gate list.* *X1b-3 (2026-12-09): the 3D stack's surface states are the mesh world's ground grid (src/sim/cells.ts: wet ground, ice from wet ground, charge, brambles and their fire, rubble; the owner kept them, docs/tasks/X1b-3.md). Deleted with the tile code, to read from `git show 7ec40b4:<path>`: the prop overlay (src/sim/props.ts), the vents and the tide (src/sim/hazards.ts hazardSystem, tideSystem), the tile reaction table and prop materials (src/rules/surfaces.ts REACTIONS, PROP_MATERIALS, flammable), the rules tables rules.surfaces, rules.habitat (vent, ice, tide), rules.caps.burnNavCost and rules.nav.hazardCost (src/rules/defaults.ts), the grass's burning and the ice on water in the cell field, Sun's lighting of tall grass (src/sim/weather.ts), and avoidsStep (F294).* *D58 (2026-12-20): the heat and combustion rules are this task's design input: docs/ELEMENTS.md (the shared model M1–M11, its "What this replaces in the code" list) and docs/elements/FIRE.md. Conduction (M2) needs connection and material data in the world model, a `MODEL_VERSION` change: `/grilling` before it is built. Every value is data in `src/rules/` and on the testing panel (D58 item 18). Burn's meter waits for SC's condition pattern, or the brief takes M8 as written.* *D59 (2026-12-20): the pattern is docs/STATUS.md (S1–S10); Burn's meter follows it, built here or in ST.* *D60 (2026-12-21): Burn is a Damage status effect in the room, and it refreshes only while its cause lasts (docs/STATUS.md section 7).* *2026-12-31 (D72): ground states, element links, liquids and weather become rows (docs/research/data-architecture.md A10). Its brief asks the owner about F365.* *D79 (2027-01-01): docs/elements/WATER.md is design input too (flow, wetness, water against fire), with docs/ELEMENTS.md M3 and M10 as changed. WD builds the depth rules of Q9 first. F365 is answered.* *D82 (2027-01-01): docs/elements/ELECTRIC.md is design input too (paths, pulses, machines, heat of powerful bolts). Conductors need the same connection data as M2's conduction: one `MODEL_VERSION` change for both.* *D85 (2027-01-01): stage 3: WD (water depth, D79), EP1 (the charged pond, D82) and GW (the ground counts in a fight). Stage 5: EL (heat on creatures and ground, Burn, burning grass). The rest follows one design at a time. This row keeps the design input until then.* *D86 (2027-01-02): docs/elements/ICE.md is design input too: cold, ice left by attacks, sheets that carry a load, footing, snow. Ice has no expiry time (WORLDGEN3D Q21.7).* |
| WD | Water depth, movement in water and pushes into it | queued, bet ("depth is easy to read, each body's limits make sense, and a push into deep water feels strong and fair"); starts only after the sparring partner (SP) and MK; stage 3 (D85) | D79. Brief: docs/tasks/WD.md (`/design`, 2027-01-01). Gameplay experiment behind a switch, off by default; sim lane. The first part of Q9's liquid rules (I4) on the range's pond: wading on the bed, a smooth slow by immersion, floating, health loss by depth, pushes and ways out, through one water query that puddles can use later. The sparring partner comes from the strategy plan of 2026-12-31 and has no row yet. *D85 (2027-01-01): the sparring partner has a row now: SP. Opus 5.6 at high.* |
| EP1 | The charged pond: a pulse that races through water | queued, bet ("a pulse is easy to read, fair to avoid and worth setting up"); starts only after WD is done and played | D82. Brief: docs/tasks/EP1.md (`/design`, 2027-01-01). Gameplay experiment behind a switch, off by default; sim lane. An electric attack that touches the pond sends a visible pulse through the water; everyone in it is hit, the sender included; a jump avoids it; static and a stand-in for paralysis; a practice source. It needs a wading body that can jump. *D85 (2027-01-01): stage 3. It takes the electricity rule that the strategy report had planned for GW. Opus 5.6 at high.* *D86 (2027-01-02): static is the first meter in play, so the brief asks the owner what a Block stops besides damage.* |
| EP2 | Electricity through metal, and one lift | queued, bet ("powering things is fun in a fight"); starts only after the owner keeps EP1 | D82, docs/elements/ELECTRIC.md E3 and E9. Brief by `/design` after EP1's verdict. A metal strip on the range carries the pulse to a lift that both teams can use, with a slower way without electricity. Metal needs connection data in the world model: `/grilling` first, and one `MODEL_VERSION` change for electricity and for M2's conduction of heat. |
| SC | The status design: conditions as meters | done (2026-12-20, docs only; D59) | Records: docs/STATUS.md (the rules S1–S10, the starter set, the display direction, the decision record), the dated note on docs/ELEMENTS.md M8, the review docs/research/status-hud-review.md and the proposal it examined (docs/research/status-hud.md, status-hud.html; kept as research). Open items for the build (ST): whether minors have meters, sleep and damage from the world, the numbers, the Blind look round, enemy information under T2's visibility policy, cleanses (docs/STATUS.md §5). *D60 (2026-12-21) answers the first two (docs/STATUS.md §5, section 7).* |
| ST | The status system: meters, the axes, the room, Rest and the display | on hold; split (D85). Was: queued, foundation | D59, D60, D62. Builds docs/STATUS.md in the sim: the meters (S1–S4, S7, S9, S10), D60's rules (section 7: the axes, competition and protection, the room, Sleep, the starter set) and Rest (section 8, D62); then the display (section 7.9: one plate per Pokémon). The mapping onto the taxonomy and its load-time checks: docs/status-effects/poke-watch.md; the taxonomy's required tests (docs/status-effects/taxonomy.md §13) join the gates. Brief by `/design` when its turn comes. The owner picked the layout (L2, with L1 a switch), the names (T2) and the room's shape (a row) on docs/tasks/status-display/layouts.html (2026-12-21); the owner picked the look on docs/tasks/status-display/look.html (2026-12-21; STATUS.md R44b: solid icons, the status colour on the icon only, one frame, the shield, 34 px; the analysis docs/research/status-look.md). The brief asks the owner the icon size inside the badge and the final status colours (STATUS.md section 7.12). The dream view's sensing model goes through `/grilling` before it is built (STATUS.md R37). Its order against I4's Burn meter is set when either brief is written. Sim and render (UI) lanes. Every value is data and on the testing panel (D58 item 18). *D60 and D62 recorded 2026-12-21 (`/design`): the proposal docs/research/status-d60.md is the grilling record.* *2026-12-31 (D72): one status table for both sides replaces the statuses in code (docs/research/data-architecture.md A9). Its brief asks the owner about F360. DA4b (abilities) follows it.* *D82 (2027-01-01): Paralysis joins the starter set (docs/STATUS.md section 7.10; docs/elements/ELECTRIC.md E5 to E8).* *D84 (2027-01-01): one Major runs at a time, and Stun's meter becomes the body meter. The brief asks the owner the open points of docs/STATUS.md section 7.12.* *D85 (2027-01-01): stage 5: EL builds the first part (Burn, Root, and a Slow with its own strength). The other status effects follow one at a time: the next one is built only when its design is done and the one before has been played. This row keeps the design input until then.* *D86 (2027-01-02): Freeze joins the starter set, with the meter Frost (docs/STATUS.md section 7.10). No Major builds while a Major runs, or in the safe window after a lock (section 7.2). No starting amount comes from the main games' chance (S2). Open: what a Block stops besides damage (docs/COMBAT_RULES.md section 7).* |
| HC | The combat HUD: the V2.1 split | done: verdict keep (the owner, 2026-12-31, after playing: "I definitely want this to be the new way to play"; D77); promotion: HC-P. Was: ready to play (2026-12-31), bet ("health on the left and the actions with stamina on the right tell a player in a fight whether they are safe and what they can do") | D68, D71, D73. Brief: docs/tasks/HC.md (`/design`, rewritten 2026-12-31); the design: docs/COMBAT_HUD.md section 0; the approved mockup: docs/tasks/combat-hud/v2.1.html. Gameplay experiment behind `?hud=split`, off by default; render lane; after TW4 is merged (both change `src/ui/`). Health and status effects left, actions with their price lines and stamina right, Source Sans 3. No rule of the sim, no camera and no crosshair changes: the raised picture and the feet rule of the first brief are gone. F353. *2026-12-31 (D72): its table of HUD values also holds the four low-health limits that are in code today, each with its value of today (docs/research/data-architecture.md A14).* **Built (2026-12-31), `feat/hc-split-hud`:** the HUD, its lab, its panel tab, the check against the mockup (`tools/hudsplit.mjs`: 218 elements, 1.0 px at most) and the free-space table (`scripts/hudspace.ts`). Off, every frame is `main`'s; every replay as recorded. Stamina reads 8, not 12: today's rule has two charges. Decide by two play sessions or 2027-01-14. Record: docs/tasks/HC.md; docs/COMBAT_HUD.md 0.1. |
| HC-P | The split HUD becomes the game's HUD | done (2026-12-31) | `feat/hc-p-split-default`. D77. Brief and record: docs/tasks/HC-P.md. The game opens with the split HUD (`?hud=` prints a warning), the corner console is deleted, your own status badges are 42 px and 64 px apart (the owner's pick), and the name over a badge follows its size. Everything outside the status row is `main`'s `?hud=split`, pixel for pixel; every replay as recorded. Closes F353. |
| HM | The match HUD: map, team, objective | parked (needs `/design`; before T1, T2 or G2b draws any of these) | D68. The owner (2026-12-30): "this game eventually wil have minimap so need dedicated space for that ui element it will always be on"; "need to also consider things like objective or team etc". Places are kept in docs/COMBAT_HUD.md section 10 and shown in its mockup. *2026-12-31 (D71): the map goes at the bottom left, about 180 px at 1080p.* Open: what it shows (enemies only when seen?), its shape, whether it turns with the view. *2027-01-01 (D83): the map shows what the player knows; what only the camera shows is not on it (docs/PERCEPTION.md). Its look stays open here.* *D85 (2027-01-01): stage 6.* |
| PN | Perception and knowledge: different senses, and what a team knows | parked (the owner, 2027-01-01: "Keep the system parked until the sparring-partner gameplay has been tested and the relevant core mechanics are sufficiently established") | D83. Design record: docs/PERCEPTION.md (confirmed rules, provisional advice, dependencies, open decisions). No brief. The first test is small: Azumarill's hearing, off and on, against one opponent that can hide. `/grilling` on the sensing model before a brief (docs/STATUS.md R37). *D85 (2027-01-01): the sparring partner is row SP.* |
| STM | Stamina: one pool of 12 for the dash and the Guard | queued, bet ("having to choose between dodging and blocking makes fights better"); stage 4, after FLN (D85) | D65, D68. Brief: docs/tasks/STM.md (`/design`, 2026-12-30). Gameplay experiment behind `?stamina=1`, off by default; sim lane; after the owner's verdict on HC (given 2026-12-31: keep, D77) and after HC-P and HB, before DA2 (D77), not beside another sim task. Separate prices for a dash, for starting a Guard and for holding one; the refill; which Pokémon can dash and which can guard: all data and balance-rule values. It starts at the trial's values (12, 4 a dash, ten seconds for one dash). Closes F339 under the flag. *2026-12-31 (D72): its values are rows that DA3a's tuning panel can show (docs/DATA.md).* *D85 (2027-01-01): it waits for the sparring partner and for longer fights (the owner: "Yes, later"). The brief is stale: check it against D84 and the record of SP0. Opus 5.6 at high.* |
| DA0 | The data standard | done (2026-12-31) | D72. Docs only (`/design`). docs/DATA.md, the audit docs/research/data-architecture.md, "Data first" in CLAUDE.md, a "Data" part in every brief, the reviewer's check 12, the rows below. Found: F360 to F370. |
| DA1 | Tuning never breaks the build, and no trial goes live unnamed | done (2026-12-31) | `chore/da1-tuning-safe`. D72. Brief and record: docs/tasks/DA1.md. The tests pass with a balance rule on; five dead sliders are gone and three (top speed, regeneration, critical-hit chance) reach the Pokémon at once; the build, the gate summary and the pre-review check print every active rule of the committed `content/balance.txt`, and the merge report names them. Open for the owner: whether the live site shows that a rule is on. |
| DA2 | The data foundation | queued, foundation; stage 3, directly before RW (D85) | D72. Brief: docs/tasks/DA2.md. After HB is merged, before TW5; sim lane. Names, types, limits and references are checked; every table survives JSON; `scripts/data.ts` finds any setting; a fingerprint of the data; one function for a change during a run; dead names go. Every replay "as recorded". *D85 (2027-01-01): smaller: only the checks of names and values, one function that changes a value during a run, and the fingerprint of the data. The rest waits. The brief is stale. Opus 5.6 at medium.* |
| DA3a | The tuning panel from the data, first step | queued, foundation; stage 3, after DA2, on top of the lab (D85) | D72. Brief: docs/tasks/DA3a.md. After DA2, beside DA4a, before TW5; interface lane. Search, changed values, reset, copy, import, export, a share link; the default, the override and the value in use side by side. *D85 (2027-01-01): smaller: search, changed values, reset and a share link. The lab (ML) comes first. The brief is stale. Opus 5.6 at medium.* |
| DA3b | The tuning panel, second step | queued, foundation; after DA3a (D85) | D72. Brief by `/design` when its turn comes. After DA3a and TW5; interface lane. A saved list of named tuning profiles, and compare. |
| DA4a | Move numbers as rows | on hold; merged into RW (D85). Was: queued, foundation | D72. Brief: docs/tasks/DA4a.md. After DA2, beside DA3a, before TW5; sim lane. About 100 numbers of `src/sim/moves.ts` and `effects.ts` go to `rules.archetypes`, with an optional value per move. Every replay "as recorded". Its report asks about F361. *D85 (2027-01-01): RW takes the parts that it needs: the ten unused fields and the numbers of each move. Other numbers move when a row uses them. The brief is stale.* |
| DA4b | Abilities as rows | on hold; merged into UP (D85). Was: queued, foundation | D72. Brief by `/design` when its turn comes. After ST and DA2; sim lane. A list of typed effects per ability; the text takes its numbers from the rows; tests on the old code first for the 11 abilities that nothing protects (docs/research/data-architecture.md 6.2). Its brief asks about F362, F363, F364 and F367 to F370. *D82 (2027-01-01): Lightning Rod, Static and Motor Drive: docs/elements/ELECTRIC.md section 5 is input.* *D85 (2027-01-01): abilities use the same blocks as moves. UP takes this row's input.* |
| DA5 | Checked content input | parked (D85: later, when the owner misses it). Was: queued, foundation | D72. Brief: docs/tasks/DA5.md. Any time after DA2; scripts and content only. A typing error in `content/roster.json` is named; the curation goes to `content/curation.json`; the generated files stay the same bytes. *D85 (2027-01-01): the brief is stale.* |
| FLN | Fight length: abilities as accents on the four test lines | queued, bet ("longer fights are better than today's"); stage 2, directly after SP (D85) | D65. After the owner's stamina verdict, and with the owner's go. Gameplay experiment, sim lane. Brief by `/design`. The target: main attacks closer to one duel length, and two abilities that shorten a duel from about 4 s to about 3 s; today's times are in docs/COMBAT_RESOURCES.md section 4. One committed attack at a time is the direction (COMBAT_RESOURCES section 3.3); the brief decides whether weaker abilities are a second variant. It conflicts with "Shooting ... keep it" (2026-12-01), so it is off by default and compared with today's game. *D85 (2027-01-01): widened to the rhythm and the length of a fight: a longer warning, one attack at a time, and weaker abilities, one setting at a time in the duel. Before it starts, the owner has chosen in SP the strength of damage and the protection after a hit, and how long a duel should last. It no longer waits for stamina. It ends at the main decision point: is the duel fun? Opus 5.6 at high. Card: docs/research/strategy-report.md section 3.* |
| BKT | One Break against one Ultimate | queued, bet ("an Ultimate is worth a move slot when everyone has Break"); stage 4, after STM (D85) | D65. Waits for opponents that fight back (T1, T2, or a sparring bot if a brief proposes one), and for the owner's go. The owner wants it early. Brief by `/design`. *D85 (2027-01-01): the sparring partner is enough of an opponent. Opus 5.6 at high.* |
| G2b | The first 3D Hold map: hazards and the Hold | on hold (D85: stage 6). Was: queued, foundation | D13: layer 1's liquids, timed hazards and breakables (WORLDGEN3D Q9, Q21), the sim rule for the team spawn barrier (tested on G1a's range station; Q8h, Q22a), `holdplay`, the calibrations of "Numbers that G2 measures" (WORLDGEN3D "Open items"), the Hold scenarios. *(D48, 2026-12-06: River Gorge's river is water from G2a on, on today's liquid rule; G2b gives layer 1's liquids Q9's depth tiers and banks. F230 is G2b's: the Hold first runs on a mesh map here.)* It repeats CL-Q9's fade-rate report on River Gorge before Hold returns; if fading while moving exceeds CL-Q9's line there, the 2.0 m free arm applies to River Gorge's required routes inside G2b (F100). **Needs G2a, G2a-J, I4 and X1b**; built on the 3D stack only, with no flags and no tile parity (D9). Hold returns to `MODES` here, and the replay baseline is re-recorded once more, for the Hold (D1's note). Layers 2–5 and their mechanics are tasks after X1c. Each later layer changes River Gorge's `gameplayHash` as a planned change, named by its task, with the River Gorge scenarios re-recorded once and the reason in the commit (Q19.6); any other moved hash is still a stop. *X1b-1 (2026-12-09): F285 lists the tests, scenarios and the `habplay-raid` gate it left as G2b's named skips (the Hold, the Raid party, the drop links on River Gorge); they are on this task's gate list.* *X1b-3 (2026-12-09): the Hold reads the map's first `contest` marker (the point; a map with one adds 30 s to the offer) and the `staging` marker named `stageB` (the Raid party's start), with today's fallbacks without them; River Gorge authors both (F296). The habitat Hold's Raider pin, the Raiders' contest field (navigation priced round vent fields, rules.nav.hazardCost) and the `contest`/`stageA`/`stageB` target anchors went with the habitat meta: read them from `git show 7ec40b4:src/sim/enemies.ts`, `src/sim/navseam.ts` and `src/sim/targets.ts`.* *2026-12-31 (D72): the Raid party becomes a table in `src/rules/` (docs/research/data-architecture.md A12).* *D85 (2027-01-01): after G2a, G2a-J and the parts of I4 that it needs.* |
| X1c | Docs and instructions | queued, foundation | After G2b (D9). SB, TD, then queue items 5 and 7 follow it (D6, D7, D13). F33, F101. *2026-12-31 (D72): it rewrites docs/CUSTOMISING.md from docs/DATA.md (sections 5, 6, 8 and 9 describe deleted systems).* *D85 (2027-01-01): **a reminder for the owner, at the end of stage 1:** go through the nine old docs of the tile game yourself, one by one. You only say yes or no to each. Nothing is deleted before that. The list, with a suggestion for each, stands below the table: "The old docs". The rest of this row stays where it is.* |
| SB | The `storybook` profile | on hold (D85: environment art and large maps wait until the fight is proven; only the owner can drop one). Was: queued, foundation | After X1c (D11, D13): the second look, added to I2a's material family and profile registry without changing either. |
| TD | The time-of-day cycle | on hold (D85: environment art and large maps wait until the fight is proven; only the owner can drop one). Was: queued, foundation | After X1c and SB (D12, D13): the running cycle (progression, partial and complete cycles, per-map cycle settings) and the developer preview controls, on I2a's one time-of-day path. The range's day/night cycle (WORLDGEN3D Q22(c)) waits for it. |
| QM | A quieter computer while the project is worked on | done (2026-12-30, the audit, docs only; D63) | Record: docs/LOAD_AUDIT.md (what was measured, how to measure again, each finding and its task). The owner (2026-12-30): "why always fan load? ... we need some safety or optimizations or something as new ticket", and "in future this is not ideal every time need to close tabs, this game and any testing needs to be maximum optimized". The answer: nothing is broken; a whole-suite run fills every core by design; the energy mode, the open game and the dev server add to it; repeats and part of the suite's work prove nothing new. No check is dropped. The work is QM1 to QM9, independent of the other rows. |
| QM1 | Measure with the fan in the picture | done (2026-12-30; docs only; D64) | Brief and record: docs/tasks/QM1.md; the table: docs/LOAD_AUDIT.md "QM1's table". The scripts stay on `spike/qm1`, never merged. Measured without fan speed or temperature (the owner's answer). Thermal pressure 0 in every reading. The suite: 42 s at 81 W, the energy within 15 % at every worker count, the same time in both energy modes. S1 and S2 confirmed, S3 open (the owner skipped it), S4 not supported. An open game draws at the display's rate in every visible state; paused with a full particle list it drew more power than playing (about 27 W against 21 W). |
| QM2 | The runner records what a run costs | done (2026-12-30) | `chore/qm2-run-cost`. Record: docs/tasks/QM2.md. Every gate's result holds its CPU-seconds and its largest process's peak memory; every summary holds the tree hashes, the versions, the energy mode and the thermal pressure, with repo-relative paths; every run adds a line to `gate-runs.jsonl` in the shared git folder; `node tools/loopstats.mjs` prints the heavy commands per week and the repeats; docs/TESTING.md "Machine load" is corrected (D63 item 3). Every verdict and note stayed. Found: the merge check drawn twice in software takes 870 of a `render` run's 1633 CPU-seconds, more than the whole test suite (586); QM6's decision 8. |
| QM3 | The dev server builds only when the source changes | done (2026-12-30) | `chore/qm3-dev-server`. Brief and record: docs/tasks/QM3.md. The dev server serves `dist/` as plain files; only a source change or a request for the page builds, and a build that changes nothing writes nothing. With a game page open for 60 s: 60 rebuilds and 46 % of a core before, 0 and 1.4 % after. The live balance file still reaches the page within a second, and the production build is the same bytes. F337 and F338 found. `chore/qm3-idle-tab` (2026-12-30): a hidden tab no longer asks for the balance file, measured with a tab open, hidden and closed: 0 builds and 0 bytes written in 60 s each. `chore/qm3-start-writes` (2026-12-31): the server serves from memory and writes no file (a restart wrote 40 MB, a save of a source file 13 MB), the third page load stores 2 MB in the browser, not 54 (the second 13.5), and `npm run build` writes only what changed. F337 closed. |
| QM4 | The runner's limits are real, and a killed run stops | done (2026-12-31) | `chore/qm4-runner-limits`. Brief and record: docs/tasks/QM4.md. Where the browser gates are a run's longest path (`render`, `full`), the suite runs with four workers; every other profile runs it as before (D64). The software-drawn gates count six slots. The queue starts the longest path first. An interrupt, a termination or a hang-up signal, or a gate's time limit, stops every process that the gate started. A worktree without a `.venv` uses the shared checkout's. One `full` run before and one after: every verdict the same, the suite 660 and 558 CPU-seconds. Follow-up (`fix/qm4-limit-test`): the time-limit test failed the deploy on GitHub's machine, where the test's program probably started too late; the test now repeats with a longer limit. |
| QM5 | The same proof for less work in the suite | queued, foundation | After QM1 and QM2. Brief: docs/tasks/QM5.md (docs/LOAD_AUDIT.md findings 11 and 12). Every test, case and assertion stays; only setup changes. Estimated 90 to 110 of the 579 CPU-seconds of a suite run, and a lower memory peak. QM1's profile: 64 % of the camouflage-lint file's 8 s is one helper function made again for every pixel (`labLin` in `scripts/lib/rangelint.ts`). QM1's build count names the tests that rebuild one mesh most (`tests/rig3d-aim.test.ts`: 900 times, 22 s). *D85 (2027-01-01): it goes on, in stage 1, beside the other work. Sonnet 5.6 at high.* |
| QM6 | A check runs again only when something changed | done (2026-12-31) | `chore/qm6-reuse`. Brief and record: docs/tasks/QM6.md; D75; the rules: docs/PROCESS.md "Gates". The runner reuses a recorded run when every input is identical, and names it; `--fresh` forces a run. A merge is checked in the task's clean worktree. A speed check over its budget is read three more times beside `main`'s version and ends as a confirmed regression, a pass after a retry or inconclusive (`--again`, at most twice). The complete play runs on the staged site, a short one from the disk; both are complete when the way the page loads changes. The pre-review check verifies the recorded result, and the reviewer reads it. A `render` run: 1594 CPU-seconds and 280 s before, 1274 and 235 after, with the same verdicts. Closed F338. New: F371, F372. |
| QM7 | Speed checks that work beside an open game | done (2026-12-31) | `chore/qm7-speed-checks`. Brief and record: docs/tasks/QM7.md; D76. `gpu-release`, `perf-sim-mesh-50` and `shapechange` read what other programs do while they measure (graphics share, processor cores, thermal pressure, low power mode). Over a limit they say "disturbed", with the reason, and never pass or fail. The gate runner repeats a disturbed check by itself on a quiet machine, up to 30 minutes (`--wait`). Measured: beside a playing game the graphics check read 5.16 and 9.04 ms where a quiet machine gives 1.99 to 2.63 (at most 4.0); a paused game leaves it alone. The budgets stay (D49, D50). What follows a verdict over the budget is QM6's (D75). Closed F358. |
| QM8 | An open game costs less when nobody plays | done (2026-12-30) | `feat/qm8-idle-load`. Brief and record: docs/tasks/QM8.md; D67. A pause and an ended run are drawn once and then only when something changes them: 60 frames and 300 render passes a second before, 0 after, also after ten minutes; a pause's processor share fell from about 30 to 57 % of a core to about 6 %, its graphics time to 0, and the machine's power from about 13 W to between 7 and 8 W (7 W with no game). None of the 13 particle sources makes any while the sim stands, so none pile up (2,501 after ten minutes before, 31 to 31 after) and nothing bursts on resume. The title without the window's focus draws 30 frames a second. In use it draws at most 60 (the owner's answer, `feat/qm8-title-60`, same day). Play keeps its code for particles and its clock, but for the first 4 frames after a pause (at most 33 ms each); three compared scenes of play are pixel-identical. New gate `still-3d`. Not built: a kept shadow map (it changes on every frame of play). F344 found. |
| QM9 | Navigation meshes built once per process | queued, bet; the owner's go is given (D85: QM5, then QM9, go on); stage 2, after QM5, while no task on the rules of play runs | After QM1 and QM5, with the owner's go. No brief yet. The bet: one suite run builds the same navigation mesh about 2,000 times (QM1 counted 2,563 builds, 255 of 512 s; about 214 s repeat a build of the same process), and tiles kept for the life of a process give the same navigation. Product code (F76). Proof: `navhash` and every replay "as recorded". *D85 (2027-01-01): the time in which the owner plays FLN fits. Brief by `/design` when its turn comes. Opus 5.6 at high, because it changes game code.* |
| SP0 | The first fight (throwaway) | queued, foundation; stage 0; its branch never merges, so it may run beside any task | D84, D85. Brief: docs/tasks/SP0.md. A spike: the owner fights one Pokémon that uses its own moves. The settings are those of docs/COMBAT_RULES.md section 6. Start from docs/research/prototypes/opponent.mjs. **Opus 5.6 at high.** |
| RC | Move rules on paper | queued, foundation; stage 1, after the owner's ideas talk; the brief comes from that talk | D85 item 2, D72. Docs only. Its one question: does the list of words stop growing? Its answer decides RW. Input: docs/research/move-words-draft.md, docs/research/prototypes/ (six moves as rows and as code). Card: docs/research/strategy-report.md section 3. **Opus 5.6 at xhigh**; Sonnet 5.6 for one check; Fable 5.2 once, optional. |
| ML | The move lab | **done** 2027-01-02; foundation; stage 1; tools and page | D85 items 1, 4 and 5. Record: docs/LAB.md. Any move on any Pokémon, versions A and B of a move from a file, one key for the other version, opponents that hit back, and a report without the page. Only under `npm run dev`. The rule for lab tries is in docs/PROCESS.md "Lab tries", CLAUDE.md and the `/design` skill. Needs play: is the way from a sentence to play short enough to use on a normal evening? Found: F392. |
| CVR | Combat visuals: file the records, check the two briefs | queued, foundation; stage 1, before HF; docs only, beside any task | D87. Brief: docs/tasks/CVR.md. It checks the drafts of the diagnosis and of the research and files them under docs/research/. It then reads the briefs of HF and SFX against the code and repairs them. `/design` stopped before these two steps on 2027-01-02. The drafts and the measurements are in a local folder beside the repository, `../poke-watch-combat-visuals/`, not in it. **Opus 5.6 at medium.** |
| HF | Hits you can read | queued, foundation; stage 1, after CVR and before the owner's check of HB2 (HB-V part B); sim lane, then render lane; ends ready to play | D87. Brief: docs/tasks/HF.md. Stage 1, no flag: the rules of play report where a hit landed and how each attack ended; a shot moves on every drawn frame; the trail, the dark lines, the glow and the cut at the ground are repaired. Stage 2, eight switches that are off by default: a hit mark at the contact point and at the crosshair, a recoil, a picture for each kind of miss, a health bar, numbers beside the target, a mark on the Pokémon that red means, and where a hit on the player landed. It takes over TW6. **Opus 5.6 at high.** Second reader: before the merge, Sonnet 5.6 also reviews the branch. It lists only faults that a player would notice, also small ones. |
| FX | The aiming repairs | queued, foundation; stage 1, after the owner's check of HB2 (HB-V part B); sim lane | D85; F381 to F385. *2027-01-01: HB-V is on hold until hits are easier to read, and the hit feedback is in AP2, which waits for SP and so for FX. `/design` settles this circle with the owner.* Brief: docs/tasks/FX.md. HB2 repaired three of the five faults; two are left. Recipes: docs/research/fault-recipes.md. **Opus 5.6 at high.** Second reader: before the merge, Sonnet 5.6 also reviews the branch. It lists only faults that a player would notice, also small ones. *2027-01-02 (D87): settled. HF takes the hit feedback and runs first; then HB-V part B, then this task.* |
| AP1 | Attack pictures: the owner chooses a style | queued, foundation; stage 1, after the owner's verdict on HF (D87); its branch never merges; render lane | D85. Brief: docs/tasks/AP1.md. A spike: twelve silent scenes, bite and punch on Diglett and Magnezone in three styles. **Opus 5.6 at high.** *2027-01-02 (D87): the owner: "Defer the visual style decisions until the small task is complete and I have evaluated its results." Whether it becomes a ladder of smaller choices (edges and tones, the pixel Pokémon, motion, then the three styles) is not decided.* |
| SFX | Sound effects as data, ready for the owner's sounds | queued, foundation; stage 1, after HF's first stage; sound only, beside any task; ends ready to play | D87; pivot Q51 stands (only recordings play). Brief: docs/tasks/SFX.md. One plain table says which recording plays for which outcome, how loud and how often. The owner assigns, replaces and tunes sounds there. Behind the setting "Sound effects", off by default. The music and the cries are not touched. **Opus 5.6 at high.** *2027-01-02, later: the owner's sound team makes the sounds, so no recording of a third party ships. The list for the team, with the length and the kind of each sound: docs/SOUND_EFFECTS.md.* |
| CV | Combat visuals: the design record | queued, foundation; docs only (`/design`); stage 2, after the owner's verdict on HF | D87; F322. The owner's brief: docs/research/combat-visuals-brief.md, its stages B to F. It writes what a player must read and in which order, the shared building blocks for attacks, outcomes, types and status effects, and the pass marks. The owner then chooses the style from pictures (AP1). Input: the research and the diagnosis that CVR files (proposals, not decisions). Its brief also asks F366. AP1, AP2 and AP3 build what it decides. |
| AN | A small arena | queued, foundation; stage 1; map lane | D85. Brief: docs/tasks/AN.md. One map by hand, 40 × 40 m: a pond, a drop, three pieces of cover, dry grass, two starting points. **Sonnet 5.6 at high, or Opus 5.6 at medium.** |
| DF | Two drawing faults | queued, foundation; stage 1; render lane | D85; F386, F387. Brief: docs/tasks/DF.md. The picture follows the body in a jump, and a pause never hides the Pokémon. Recipes: docs/research/fault-recipes.md. **Opus 5.6 at medium.** |
| DEP | A deploy that cannot hang, and true help texts | queued, foundation; any time; no lane | D85; F373, F388. Brief: docs/tasks/DEP.md. **Sonnet 5.6 at high.** |
| SP | The sparring partner | queued, foundation; stage 2, after SP0 and FX; brief needed (`/design`); sim lane, then the page | D85. The first part of P1. A duel mode: a second player with its own kit, by the same rules, that acts only through a person's buttons and aim. Card: docs/research/strategy-report.md section 3. Input: docs/research/prototypes/ (both opponents and the turn order), the record of SP0. **Opus 5.6 at high.** Second reader: before the merge, Sonnet 5.6 also reviews the branch. It lists only faults that a player would notice, also small ones. |
| AP2 | Attack pictures: six attacks on six bodies | queued, foundation; stage 2, after AP1, ML and the page of SP; brief needed (`/design`); render lane | D85. It takes over TW6 (hit feedback). Card: docs/research/strategy-report.md section 3. **Opus 5.6 at high**; Sonnet 5.6 for the table of acts. *2027-01-02 (D87): hit feedback left it for HF. It keeps the attack pictures, and gives HF's feedback rows the look that the owner chooses.* |
| MK | Combat signals | queued, foundation; stage 3, after SP; brief needed (`/design`); sim lane | D85. Every hit knows its move and its maker, and every attack says how it ended. Play does not change. The damage places are listed in docs/research/strategy-report.md section 3. **Opus 5.6 at high.** Second reader: before the merge, Sonnet 5.6 also reviews the branch. It lists only faults that a player would notice, also small ones. *2027-01-02 (D87): HF builds its first part: the contact point of a hit, and one end report for each attack. MK adds the move and its maker on every damage place.* |
| GW | The ground counts in a fight | queued, bet ("winning a fight by using the ground makes this game different"); stage 3, after SP, AN, MK and WD; brief needed (`/design`); sim lane | D85. Two rules on the arena, the same for both sides: a push into deep water counts for the one who pushed, where WD leaves it open; a push off the drop costs something. The electricity rule of the report is EP1's. Card: docs/research/strategy-report.md section 3. **Opus 5.6 at high.** |
| RW | Moves from rows | queued, bet ("rows pay for the moves that we keep"); stage 3, only if RC says yes; after RC, ML, MK, DA2 and the owner's verdict on FLN; brief needed (`/design`); sim lane | D85 item 2, D72. It takes the parts of DA4a that it needs. Ember as an exact copy, then U-turn, Fury Cutter, a bite with a step, and Solar Beam. Input: docs/research/prototypes/moves-as-rows.mjs, docs/research/move-words-draft.md. Card: docs/research/strategy-report.md section 3. **Opus 5.6 at high, planned at xhigh.** |
| AP3 | Attack pictures: all moves and all Pokémon | queued, foundation; stage 3, after AP2 and MK; brief needed (`/design`); render lane | D85. It takes over TW9's check of every Pokémon. Card: docs/research/strategy-report.md section 3. **Opus 5.6 at high.** |
| FR | The friends' test | queued; stage 3, while MK is built, after the owner's own "yes, it is fun"; the owner runs it | D85. Two or three people play for 15 minutes each, without help. Card: docs/research/strategy-report.md section 3. No model: **the owner.** |
| EL | The first part of heat and status effects | queued, foundation; stage 5, after MK and AN, and after RW if it was built; brief needed (`/design`); sim lane | D85, D58 to D60. Burn from heat with burning grass, then Root, then a Slow with its own strength. It is the first part of I4 and ST. Card: docs/research/strategy-report.md section 3. **Opus 5.6 at high.** *D86 (2027-01-02): the slow from being cold (docs/elements/ICE.md IC3) reads the same thermal state as heat. Ice and Freeze come after this task, as an own task that is not queued.* |
| UP | Abilities and upgrades as rows | queued, bet ("two builds of one Pokémon play differently"); stage 5, after EL; brief needed (`/design`); sim lane | D85 item 2, D84 item 7. It takes over DA4b. Abilities and six upgrades from the same blocks as moves. Card: docs/research/strategy-report.md section 3. **Opus 5.6 for the blocks, Sonnet 5.6 for the rows.** *D86 (2027-01-02): input for Ice: docs/elements/ICE.md section 5, and an upgrade that trades Chill for Frost.* |
| FU | A clean-up of old follow-ups, and an index of the decisions | queued, foundation; any time; docs only; brief needed (`/design`) | D85. Each follow-up gets one state: open, closed or dropped. Each decision gets one line in an index, the part of RL that is wanted now. Card: docs/research/strategy-report.md section 3. **Sonnet 5.6 reads, Opus 5.6 checks what is closed.** |

**The old docs: the owner's reminder (D85; row X1c).** When stage 1 ends, remind the owner to go through these nine items. They describe the deleted tile
game, and each says so at its top. Git keeps every deleted file, so a mistake can be undone. The owner says yes or no for each one. Claude then deletes it
and repairs the links to it. **Delete none before that.**

| Item in `docs/` | What it holds | Suggestion |
|---|---|---|
| `ART_DIRECTION.md` | The look of the old page | Delete |
| `HABITAT_AUDIT.md` | A check of how the old maps were generated | Delete |
| `habaudit/` (folder) | Seven pictures of the old maps, and their numbers | Delete |
| `HABITAT_PLAYTEST.md` | The test of the Hold on two old maps | Delete |
| `LOCATIONS.md` | The generator for Viridian Forest, Mt. Moon and Chargestone Cave | Look at its part on the three places first, then delete |
| `HABITAT_STATES.md` | How river ice, steam vents and the tide worked on the old maps, with numbers | Keep until the owner's water and ice designs are done |
| `HABITATS.md` | The rules for match maps around one point | Keep until River Gorge is planned |
| `THIRD_PERSON.md` | The old camera | Keep for now: 13 code and test files still point to it |
| `THIRD_PERSON_IMPLEMENTATION.md` | The plan for the old camera and the aiming | Keep for now: 16 code and test files still point to it |

### Owner decisions (2026-11-22)

- **D1 Direction.** A three.js renderer, a mesh world (WorldModel) and Rapier physics replace the hand-written WebGL2
  tile stage and the tile column collision. This reverses the earlier advice to keep both. The replay baseline is
  re-recorded once, at the cutover (X1a), named in that commit. Until X1a no shipped behaviour changes.
  *(Owner, 2026-11-25, D9: the baseline is re-recorded at X1a on the range and once more at G2b for the Hold. D8: the
  frozen tile game may drift or break in tile-only corners before X1a.)*
- **D2 Determinism** stays a hard rule: fixed 1/60 s ticks, one seeded RNG stream per system, physics inside the sim
  using Rapier's cross-platform deterministic build. Physics state is part of the replay hash.
- **D3** Creatures stay PMD 8-direction pixel billboards in the 3D world. How they read from above or below during
  flight is accepted for now.
- **D4** The fixed north-up camera views retire at X1a. Third person is the only view.
- **D5** The Pokémon-location generator (`world/locations`, `world/locgen`) stays until X1b and is deleted with the
  tile stack.
- **D6** T1 co-op waves, T2 3v3 hero bots and multiplayer come after the overhaul. Netcode stays out of scope (pivot
  Q1) until the owner reopens it; the foundation keeps per-player input and physics that can be snapshotted.
  *(D85, 2026-12-31: the sparring partner, a fight of one against one, comes before the rest of the overhaul. The matches T1 and T2 stay late: stage 6.)*
- **D7 Roadmap:** item 6 dropped, item 4 narrowed, F12 folded into I1a and P6 into I3, F1 to F3 closed at X1b, P1
  after X1c.

**The re-plan (owner, 2026-11-25, evening): D8 to D14. Where one supersedes or amends an earlier record, that record carries a dated note.**

- **D8 The old game is frozen.** With every flag off, the tile game is no longer a product requirement; it may drift or break in tile-only corners. Merges still deploy it until the cutover (no workflow change). It stays as test ground until X1b.
  - Flag-off `scripts/checksum.ts all` keeps running. A flag-off hash moved by a change the task names is re-recorded once with the reason in the commit; an unexplained move is still a stop.
  - The other flag-off gates (navwalk, stuckwatch, habplay, habstate, habaudit, hazplay, perf-sim, `range.py` on the old renderer) are no longer required. Tasks don't change tile-only code except to delete it.
  - New behaviour is judged on its own gates, not by matching the tile game. Rules that tie flag-on behaviour to the tile game's (e.g. F66's "walks down exactly the drops the tile game walks down") no longer bind later tasks. A test whose only subject is "flag-on equals tile" may be retired by the task that improves on it, named in the report, with the reason in the commit. Every other test is still never edited to pass.
  - The habitat and location generators are frozen: no `HAB_VERSION` or `LOC_VERSION` change and no work on them. The "layout would move" stop goes with them; the stop on an unexpected `gameplayHash` move of a generated map stays (WORLDGEN3D Q19).
  - With both flags on, the stuckwatch gate is "no TRAPPED". The identity comparison against the flag-off run stays as a diagnostic tool.
  - I1b's answers, given before D8, stand as recorded.
- **D9 The cutover is the training range** (supersedes G0 answer B of 2026-11-24).
  - X1a makes the 3D stack the game once the 3D range plays. It needs I1c, I2a, I2b, G1a and G1b, not I4. The range's liquid, breakable and timed-hazard stations are built as geometry by G1a, and the range gate lists them as inert until I4. *(Amended by D15: the pond's swimming keeps working at X1a; Q9's new liquid rules stay I4's.)*
  - X1a retires the fixed views (D4), takes Hold out of `MODES` until G2b (`TITLE_MODES` is already `[RANGE]`), records the new range replay baseline, and sets the mesh-world perf and stuck baselines.
  - X1b follows X1a directly. *(D50, 2026-12-07: SM-D runs between X1a and X1b: X1a → SM-D → X1b.)* Tests whose subject is the Hold or habitat hazards and whose fixtures X1b deletes become named skips on G2b's or I4's gate list, each with an F-row, never silently deleted.
  - I4 and G2b then build on the 3D stack only, with no flags and no tile parity. X1c runs after G2b. River Gorge layer 1 stays G2's scope; layers 2 to 5 stay after X1c.
  - *(D85, 2026-12-31: I4 is split over stages 3 and 5, and G2b moves to stage 6. The Hold still returns with G2b.)*
- **D10 Engineering choices** (amends CLAUDE.md "Working with the owner", the stop list; the stop list lives in
  docs/PROCESS.md "The stop list" since CX).
  - Claude Code makes an engineering choice itself when all three hold:
    - it can be undone without moving a recorded decision, a contract other systems read, or a shipped baseline;
    - a test or gate covers it;
    - it has a measurable acceptance criterion.
  - It records each such choice where the task's records go (alternatives, numbers, why), and the report lists them under a new heading "Decided without asking", placed after "deviations from the brief".
  - It still stops for:
    - design, feel, look or scope, or anything a player experiences as a rule;
    - anything costly to undo: a contract, a version bump that regenerates baselines, the renderer or shading language, removing something no task names;
    - an unexplained replay or `gameplayHash` move;
    - a test that looks wrong.
- **D11 Low-poly first** (answers WORLDGEN3D Q23.1 for the cutover). `lowpoly` is the look that ships at the cutover; `storybook` moves to its own task after X1c (SB). I2a builds the material family and the profile registry with `lowpoly` only, so adding `storybook` later is additive. I2b, G1b and the lints target `lowpoly`.
- **D12 Fixed time of day at the cutover** (amends WORLDGEN3D Q23.2).
  - Every map ships one fixed time.
  - I2a reads all lighting (the sun, the two sets of six ambient colours, fog, grading, the lamp channel's strength) from one time-of-day value through keyframed per-map data, with a dev URL parameter to set it. A test pins that changing the value changes the lighting through that one path, so a cycle can be added later without architectural change.
  - The running cycle (progression, partial and complete cycles, per-map cycle settings) and the developer preview controls are a task after X1c (TD). The range's day/night cycle (WORLDGEN3D Q22(c)) waits for it.
- **D13 Task splits and order** (from the owner's efficiency audit).
  - G1a (world side): the IR types, the kit, `build`, `emit`, gate classes A and C, the 64-bit hash, the dressing interface, the range as authored space IR with its stations, `scripts/worldcheck.ts`, and the "Numbers that G1 measures" that need no renderer. Needs WM2, I1b, I3, CL. Stop and report if it needs any I2a piece.
  - G1b (render side): the render-side mesh builders, the kit-piece skin list, hull-proxy visuals, the range's readability lints, `range.py` with every flag on and `?render=three`. Needs G1a, I2a.
  - G2a (headless): `plan`, `embed`, the Hold template with all five route roles, gate classes B, D and E, the repairs, the curated-seed fallback. Needs G1a.
  - G2b: layer 1's liquids, timed hazards and breakables, the spawn barrier, `holdplay`, the calibrations of "Numbers that G2 measures", the Hold scenarios. Needs G2a, I4, X1b.
  - Order: lane A, a gate-runner task (GR; its own prompt) → G1a → G1b → G2a; lane B, I2a → I1c → I2b; then X1a → X1b → I4 → G2b → X1c. After X1c: storybook (SB), the time-of-day cycle (TD), then P1, T1, T2 as before. *(D85, 2026-12-31: a new order replaces this one; SB and TD are on hold.)* *(D50, 2026-12-07: SM-D runs between X1a and X1b: X1a → SM-D → X1b.)*
- **D14 Follow-ups F39, F77 and F49.**
  - F39 waived: S2 decision 1 (WebGPURenderer + TSL, WebGL 2 fallback by its backend) stands without the lower-end-machine condition; measure one if it turns up.
  - F77 answered, widen: on generated maps the narrow clear-width rung (WORLDGEN3D Q7's table, 1.10 m) becomes 1.20 m; G1a pins it with a test that a 1.20 m neck is open to the 5-cell narrow agent at every plan offset and refused to Large. The 5-cell narrow agent stays, and G1a recomputes and lists every number derived from the rung. *(Wording from the owner's review of RP, 2026-11-25: it replaces "at least 1.20 m" and a measure-plus-margin step.)*
  - F49 closed. The blueprint is "Map and Environment Generation Blueprint" (the owner's claude.ai project "map generation", exported 2026-11-24). The claude.ai reviewer checked every quote and departure WORLDGEN3D attributes to it on 2026-11-25, and all match: §7's heightfield per terrain chunk; rule 4 (trimesh only for SDF features); milestone 12 (SDF caves); the zone-graph node set; the phantom-concealment lint; ranked maps as validated bundles; the expert layer; Zod; three style families and shading models; report 1's 150,000 trimesh triangles. WORLDGEN3D is the record. The blueprint is kept in the owner's claude.ai project, not in the repo.
- **D15 The 3D range at the cutover** (owner, 2026-11-25, in the review of RP; amends D9).
  - X1a ships the 3D range with its tall grass (Fire burning it) and the breakable and timed-hazard stations inert until I4. Accepted as a short gap.
  - The pond's swimming keeps working at X1a. G1a's mesh-world seam answers liquid contact from the model's liquid volumes with the tile model's rule (no bed, F25), so swimming behaves as it does today; on the physics flag, `physseam.liquidContact` forwards to the tile world now.
  - Q9's new liquid rules (wade, float, dive, depth-relative damage) stay I4's.
- **D16 I2b in two parts** (owner, 2026-11-27, at the start of I2b).
  - I2b: the camera rig on CL's law, own-body fade and pull-in, the information gate, the actor tint for local light, and every effect of today's page renderer in the 3D scene, looking as today.
  - I2c: the signal language (keyline, underlay, patterns, a shape and an icon per kind, one occlusion rule per kind, the lint) and team colours as a player setting with colour-vision presets, picked by the owner from a sheet of frames. X1a needs I2c.
  - The information gate: an enemy the player's eye stops seeing fades out over about 0.1 s and back in the same way (not an instant cut).
  - Dressing near a low lens (F97, I2b's half): plants close to the lens fade, as props between the lens and the subject do; enemies are not drawn through them.

**The task loop (owner, 2026-11-25 and 2026-11-27): D17 to D24** (task AU; the working rules are in docs/PROCESS.md).

- **D17 Tasks run through the `/next-task` loop** (2026-11-25). Claude Code merges a task into `main` by itself when its task-reviewer subagent accepts, every gate passes and no owner question is open. Pushing `main` stays the owner's go, always. *(D85 item 5, 2026-12-31: one exception. A try in the move lab, a message that starts with "Lab:", needs no branch, no brief and no review.)*
- **D18 The owner is asked only for decisions** (2026-11-25): design, feel, look, scope, anything costly to undo (D10's stop list), and the push.
  - Questions are asked in the owner's game terms (what a player sees or feels, one concrete example; no file, code or flag names).
  - Questions that block are asked in one batch before code, the recommended answer first.
  - A question that can wait may be answered "decide later"; the work then keeps both answers open (tunable or flagged) and says what waiting costs.
  - A question that only play can answer is not asked: it becomes a thing to look for.
  - A design question found mid-task is asked at the next checkpoint, in one batch; work that does not depend on it continues.
- **D19 The claude.ai project plans the big picture only** (2026-11-25): audits, re-plans, timelines, research. It no longer reviews each task. It writes task briefs into `docs/tasks/` directly (the owner's permission); the next `/next-task` run commits them.
- **D20 Two acceptances** (2026-11-27). The reviewer's ACCEPT means built correctly and allows the merge. Only the owner's verdict after playing makes gameplay validated. A gameplay experiment merges behind a flag that is off by default and ends as "ready to play", not done.
- **D21 An idea is not an instruction** (2026-11-27). Design talk runs through `/design`, which names its stage (brainstorm, investigate, experiment, decision, build) and moves on only on the owner's word. It writes docs, never game code. *(D85 item 5, 2026-12-31: one exception. A "Lab:" try needs no design talk first. An idea that the owner wants to keep still goes to `/design`.)*
- **D22 Tests** (2026-11-27). Tests are the spec for engine invariants, always, and for the behaviour of validated mechanics. Tests for an experiment prove it runs, is deterministic and is safe; they do not pin feel values. An experiment never re-records a shipped baseline.
- **D23 The owner's work is the owner's** (2026-11-27). Claude never deletes, overwrites, reverts, moves or substantially changes a file the owner made, tracked or not, finished or not, used or not, without the owner's explicit approval for that file. An edit to such a file prompts the owner each time (`docs/OWNER_PATHS`, the guard).
- **D24 Briefs are checked** (2026-11-27). A brief states what it assumes and is checked against current decisions before work starts and again before merging. A task whose brief has gone stale, or whose premise proves wrong, stops and reports; it is not finished for its own sake.

**The range as a habitat (owner, 2026-12-02): D25** (`/design`; the owner's concept art and concept text are in
docs/reference/range-concept).

- **D25 Three workstreams, each reviewed on its own** (2026-12-02). "Separate visual art direction, foundational
  world-generation capabilities, and practice range layout design into independently reviewable workstreams. Begin the
  visual improvements first. Begin architectural investigation and design in parallel. Finalize the practice range
  layout after I evaluate the current 3D range and movement system."
  - **1. Visual art direction (G1c).** *(Amended 2026-12-02, D29: G1c is done, and the owner chose none of its
    variants. The art pipeline and the architecture are now under review in EA1. The text below is kept as recorded.)*
    "Proceed with the visual variant using the existing architecture." The concept
    art is the visual reference; human-built structures in it are "stylistic references only", and "ruin pillars, arch
    bridge in far distance for this level a small handful is ok". "not all rocks need cracks or claw marks": a few,
    where fights have happened. "Do not treat the current geometric limitations as permanent art direction
    requirements."
  - **2. Foundational capabilities (G0b).** "The long-term objective is not to create one visually impressive practice
    range. It is to develop a reusable procedural world-generation system capable of producing visually cohesive,
    spatially rich, natural environments across different habitats. Treat the practice range as a reference
    implementation and validation environment for these capabilities." "Avoid bespoke implementations for individual
    environmental objects when a general capability can support multiple use cases."
  - **3. The restrictions are reviewed, not removed (G0b).** "Distinguish essential gameplay guarantees from
    restrictions introduced by the current implementation." Named: fixed obstacle heights, fixed gap widths,
    rectangular footprints, the maximum decoration height, mandatory collision for taller vegetation and objects, and
    other geometric restrictions. "Preserve predictable movement, combat readability, accurate collision, camera
    usability and fair gameplay. Do not remove existing restrictions without understanding their rationale,
    dependencies, consequences and suitable alternatives." Until a review rules otherwise, every restriction in
    docs/WORLDGEN3D.md stands as recorded.
  - **4. The layout (G1d, on hold).** "Do not finalize the new practice range layout until I evaluate the existing 3D
    range and movement system." "Preserve the functional coverage of all 37 practice stations. Investigate how to
    integrate their functions naturally into a cohesive habitat rather than requiring the environment to resemble an
    artificial collection of testing stations."
  - **5. Planning.** "Before implementing the foundational architectural changes, present the proposed architecture,
    alternatives, trade-offs, migration implications, validation strategy and recommended implementation sequence. Do
    not assume the existing estimates or performance headroom are sufficient without validation." "Keep irreversible
    architectural and layout decisions subject to review."
  - It changes F157's timing: the natural rocks are no longer "the next task after G1b". G1c draws them in the art's
    language inside today's envelope, G0b proposes the collision, and G1d places them.
- **D26 Visibility: natural hiding by default** (2026-12-02, `/design`, after the owner played the 3D range). "Use
  natural hiding as the default. Environmental geometry should physically obscure only the parts of a Pokémon that it
  obstructs from the camera's perspective. Pokémon should not artificially disappear because the player's Pokémon cannot
  see them. Retain anti-peek as an optional, configurable rule so I can test different visibility behaviours during PvP
  playtesting. Keep visual rendering, Pokémon sensory detection, targeting eligibility and attack obstruction separate.
  Seeing a Pokémon through the third-person camera should not automatically mean that it can be targeted or hit. Make
  the visibility rules data-driven and configurable rather than hardcoding a permanent design decision." It amends
  WORLDGEN3D CL-Q7: the information gate stops being the default and becomes an optional rule. D16's fade stays for that
  rule. Task VR.
- **D27 Pokémon collision: solid by default, responses as data** (2026-12-02, `/design`). "I want all Pokémon, including
  player-controlled and AI-controlled Pokémon, to have physical collision by default. However, I want the collision
  system to be configurable and data-driven rather than enforcing a single collision response for every interaction."
  "Separate collision detection from collision response. Allow us to configure how Pokémon interact during ordinary
  movement, attacks and other actions. Support configurable exceptions where appropriate. Account for AI navigation,
  crowding and narrow passages without making Pokémon generally non-solid." It is built as an experiment behind a
  default-off flag (D20). "By default" is the promotion's target. Task PC.
- **D28 Balance rules: a plain rule file with live reload** (2026-12-02, `/design`). "I want a highly customizable,
  modular, data-driven system for defining global and conditional gameplay balance rules." The rules select on species,
  type, evolution stage, evolution family, body shape, size, weight and the individual Pokémon, and change per-Pokémon
  values such as movement and jump speed, dash count and dash distance. The owner's examples are "examples of possible
  balance rules, not predetermined balance decisions". The editing surface is the owner's choice: "Plain rule file + live
  reload". An in-game panel can come later. Task BR.
- **D29 Environment art: reproduce the concept's visual language, made by the AI** (2026-12-02, `/design`, after the
  owner reviewed the G1c sheet: "I don't really like any of them but d is the closest").
  - The goal: "Reproduce its visual language, shape language, organic forms, colour relationships, material qualities,
    lighting, environmental composition and atmosphere." "Do not mistake the existing primitive geometry for the
    intended low-poly aesthetic."
  - Who makes the art: "I want the AI to create the environment art and assets itself." Procedural geometry and
    textures, vertex colours, custom shaders, programmatic modelling, Blender Python, Geometry Nodes, AI-controlled art
    tools and generative AI asset creation are allowed. Assets may be generated offline and imported. "Obtain approval
    before using paid services or external assets." The pipeline should be "reusable, automated and data-driven" where
    practical. Visual geometry is kept separate from gameplay collision where appropriate.
  - The Pokémon: "Keep pixel-art Pokémon as the current design direction. However, investigate how to achieve visual
    cohesion between the Pokémon and the painted 3D environment." "Do not change the established art direction without
    approval."
  - The method: investigation first (EA1), then "a separate, playable environment art test scene without modifying the
    existing training range" (EA2), judged from the gameplay camera, with movement and combat. "Do not consider
    successful implementation, compilation or functional geometry sufficient evidence of visual success." "Once I
    approve the visual benchmark, use the established art direction and reusable art production systems to develop the
    remainder of the training ground" (EA3, with G1d).
  - It amends D25 item 1. G1c's "proceed with the visual variant using the existing architecture" is done, and the
    architecture itself is now under review. D11 and SB stand until EA1's proposal says otherwise and the owner rules.
- **D30 Ledge catching: a tunable rule per Pokémon, slide up if pushing first** (2026-12-02, task EG, asked when a jump
  that only just failed to clear a rock caught its top edge and slid back off). The owner's answer: "Use the
  slide-up-if-pushing approach as the initial behaviour. The old range map will eventually be removed. Do not preserve
  legacy movement behaviour solely for compatibility with that map. Make edge-catching and ledge traversal rules
  data-driven and configurable so we can experiment with different behaviours and traversal capabilities across
  Pokémon." The movement system should "respect the physical dimensions and traversal capabilities of each Pokémon",
  "avoid abrupt or unnatural backward displacement", "produce smooth, responsive and predictable movement", "respect
  player movement intent" and "prevent unintended traversal beyond a Pokémon's configured capabilities". "Treat the
  initial edge-catching behaviour as a tunable design decision rather than a permanent universal rule." Built by EG:
  the `ledge` traversal row (`src/rules/traversal.ts` `LedgeRule`, the default `rules.locomotion.ledge`), read by the
  character controller (docs/LOCOMOTION.md "Resolvers" rule 5 and "Capabilities").
- **D31 Natural environments: one shared shape system** (2026-12-03, `/design`, the owner's answers to G0b's seven
  questions; the words in docs/NATURAL_ENVIRONMENTS.md part 9 "The owner's answers").
  1. One shared, extensible 3D geometry system for every environmental object, never one per object type: collision
     close to the drawn shape (simplified where gameplay holds), irregular, compound, sloped, overhanging, arched, open
     and vertically overlapping shapes; one representation for movement, shots, perception occlusion and spatial queries,
     with each system's own rules over object properties and Pokémon capabilities; per-object identity, ready for later
     changes of shape, position and state; deterministic; independent of biome, art style and object category.
     Validated in the shape yard (movement, shots, occlusion, traversal, verticality, performance) before environment
     production expands. No destruction or elemental interactions unless the architecture's validation needs them.
     Costly to undo: a grilling before N1's brief.
  2. Cover: three fixed heights in fight areas; any height elsewhere, with the map checker keeping unclear spots few.
  3. Size-dependent traversal is a universal rule: a Pokémon's collision size and movement capabilities decide which
     spaces it can pass, for gaps, tunnels, hollows and overhangs alike. Main routes and essential objectives stay
     open to every supported size; no cap on size-exclusive passages and no "secret route" class: map validation
     reports their distribution, accessibility and competitive impact. Drawn shape, collision and navigation agree. No
     squeezing mechanic without a gameplay need.
  4. Tall grass and reeds hide a Pokémon from enemies, built early (N6), before the hazards work.
  5. Confined spaces are allowed, with the camera moving closer when the world blocks it: traversability comes from the
     body and its capabilities, never camera room; camera clearance on primary routes and major combat areas; combat
     in confined spaces is not designed out; smooth transitions in and out; geometry is never enlarged for the camera
     alone; one general camera and clearance system, no shelter-specific exceptions.
  6. Water takes natural shapes with the shape system (N5), as one reusable volume representation also for lava, mud
     and other volumes; surface, bed and volume kept apart; one authoritative form for rendering, queries, boundaries
     and navigation. Today's swimming and hazards stay until the environmental interaction work (I4), except navigation
     fixes.
  7. The cutover (X1a) does not wait for the natural range. Temporary geometry and layout are never constraints on the
     shape system or the final design. The range's replays are re-recorded when the natural range lands (G1d).
- **D32 The shape system's first step: scope, order, walks and switches** (2026-12-03, `/design`, the grilling of D31
  item 1; the owner's words in docs/NATURAL_ENVIRONMENTS.md part 9 "The grilling of question 1").
  1. Scope: a general 3D geometry capability, not arches or overhangs alone: irregular solids, stacked surfaces,
     slopes, ceilings and overhangs, openings, tunnels and hollows, ledges, gaps and drops, continuous elevation
     changes; one shared spatial representation and reusable queries for movement, collision, shots, line of sight,
     navigation and environmental interactions; reusable geometry composes into larger irregular formations. Shown on a
     compact test ground modelled on docs/reference/range-concept: a faceted boulder to stand on, a root arch with room
     above and below, an overhang as cover, a hollow or short tunnel, terraces with slopes and ledges, a drop. Not
     required: full procedural generation, destruction, Pokémon-specific traversal abilities, final art.
  2. Objects that change: a minimal proof that objects keep their identity and can move, turn, change shape and state
     and be removed at run time without rebuilding the map, with rendering, collision, queries and gameplay in step,
     deterministic. Categories (immutable terrain, static decoration, interactive objects) choose optimisations and
     never restrict what an object may do. No interaction system, reactions, destruction mechanics or general physics.
  3. Collision fidelity: no universal tolerance; tolerances by object scale, Pokémon size, gameplay function and
     cost. Representations chosen by geometric complexity, gameplay need and measured fit; rotation alone never forces
     a more complex one. Exact mesh collision where simpler parts cannot keep an important spatial relationship.
     Decorative detail may be ignored where it would snag movement.
  4. Performance: the targets in SH0's brief are provisional; representative benchmarks set them, and any change
     carries its measurement.
  5. Order: SH0 (the design) and SH1 (isolated geometry pieces and tests) start now, beside PC and the art work.
     Shared movement and collision code waits until PC is built, reviewed, merged and technically validated; the
     owner's play verdict on PC is not required. SH2 reviews PC's code first, and both use compatible spatial
     representations, queries and movement resolution. No temporary implementation that integration would replace.
  6. Walks: the owner walks the test ground after each meaningful, independently testable milestone (SH2, SH3, SH4),
     and is asked whenever a judgement of feel, spatial design, traversal, camera or look is needed. Automated tests and
     visual inspections run throughout; the test ground stays playable. Representative Pokémon of different sizes and
     movement capabilities. Before rocks, roots and water enter the pool basin, the owner signs off the yard.
  7. Switches: the shape system and PC each have their own switch, so they play apart and together. Neither is on by
     default without the owner's approval after play. An architectural problem found in play is fixed before dependent
     work continues.
  8. The art plan (EA2) is separate and coordinated: same vision, concept art and pool basin, explicit dependencies;
     rock and root art prototypes may start before SH3; their final placement in the pool basin waits for the geometry
     they need. Each system is validated alone, then together in the pool basin.
- **D33 The environment base, round 2: stronger, layered, and functional where it is geometry** (2026-12-03, `/design`,
  the owner's review of EA2b's contact sheet, docs/looksheet/2026-12-03-envbase/contact.jpg). Verdict: refine. "The
  combined changes are an improvement, but the visual results remain too subtle compared with the concept art. Several
  effects are technically present but do not contribute enough to the overall visual quality." The concept art is the
  authoritative reference: "Match the visual character and strength of these effects, not merely their presence." "Do
  not attempt to reproduce the entire appearance of the concept art through terrain shaders alone. Implement each
  improvement at the appropriate system layer." "If an effect is technically implemented but visually negligible, treat
  it as incomplete." Verification on "representative gameplay cameras used by small, medium and large Pokémon", with
  closer views. The point-by-point feedback is in docs/looksheet/2026-12-03-envbase2/README.md "The owner's review of round 1". Answers:
  1. Light: "Use the lower sun with longer shadows, warm sunlight, and cool blue-violet shade. Include the current
     lighting for comparison. Keep the sun angle, light colour, shadow colour, and intensity independently configurable
     so we can experiment without committing to fixed values. Do not change the training range until the visual
     direction is approved." (Amends F206 and F219's "moving the sun is a look the owner decides" for the bench.)
  2. Order: ground and light first, then plants (EA2c), with a review after each.
  3. Banks: "Build the pond banks with functional geometry and collision that match their visual appearance. Rocks should
     act as physical obstacles and provide cover. Slopes should support natural movement, with Pokémon maintaining
     appropriate ground contact. Prioritize consistency between visual geometry, collision, and movement. Avoid temporary
     visual elements that misrepresent gameplay behaviour. Keep collision and traversal properties configurable and
     data-driven so we can refine and test them later. If necessary, reduce the scope of this round rather than introduce
     misleading or non-functional geometry." So EA2b-R draws the banks as colour on today's shape; the bank's rocks and
     roots come with EA2d on shape-system parts, and its slope and outline with the water step (D31 item 6).
- **D34 Pokémon collision: weight and force together, like real life** (2026-12-03, `/design`, before play). The
  owner, after reading how variants A and B of PC treat weight: "I want weight and amount of force applied to be
  accounted together similar to real life". Answers:
  1. "Add a third version": variant C, the real-life push, played against A. A and B stay.
  2. A charger that hits something much heavier: "Bounce back" (Charmander's Tackle into Snorlax). This amends the
     second half of PC's answer "Shove front one, stop"; the front one is still the only one shoved.
  3. The push counts "Weight, speed and move": the attacker's weight, its speed and the move's own strength, set against
     the target's weight.
  Brief: docs/tasks/PC-R.md. PC's decide-by moves with it: two play sessions of C against A, or 2026-12-17; if PC-R is
  not ready to play by 2026-12-10, 14 days from its merge.
- **D35 The environment base, round 2: approved provisionally; trees and plants next** (2026-12-03, the owner's review of
  docs/looksheet/2026-12-03-envbase2 sheets A to D). "Approve the round-2 changes provisionally and proceed with the trees
  and plants work."
  1. The light: "Use the new warm sunlight with neutral-coloured Pokémon as the starting configuration. Pokémon must
     retain their recognizable colours while responding naturally to environmental lighting. They should become darker in
     shade and brighter in sunlight. Make the strength of environmental colour influence independently configurable."
     "Keep lighting, shadow and material parameters data-driven and independently adjustable." "Keep the existing training
     range lighting unchanged."
  2. Open, not blocking: "The contact occlusion, damp bands, Pokémon shadows and pond banks still require refinement.
     Keep these items open, but do not block the vegetation work on them." (F224, F233.)
  3. Where the gap is: "The environment still differs significantly from the concept art. I believe the largest remaining
     gaps are organic geometry, vegetation, environmental composition, elevation and material richness."
  4. How to judge: "Evaluate the combined result in the test scene once these systems are integrated. Assess visual
     quality at the actual gameplay cameras for small, medium and large Pokémon. Use numerical measurements as supporting
     evidence, not as a substitute for visual evaluation. Prioritize natural environmental appearance, Pokémon
     readability, competitive gameplay clarity and performance."
  EA2c leaves hold and takes item 1's card light into its scope (docs/tasks/EA2c.md, amended). Round 1 (`envround=1`, F227)
  stays until the owner's final ruling: the approval is provisional.
- **D36 What you see is what you bump into: tolerances by gameplay consequence** (2026-12-03, `/next-task` EA2d, before
  any code). Asked how far drawn rock detail may stand from its collision, the owner chose "Tight where Pokémon touch"
  (the surfaces a Pokémon stands on or takes cover behind held tight, set by the Pokémon's size and the rock's; up to the
  10 cm cap where nobody reaches): this answers F205, so docs/ENVIRONMENT_ART.md 6.6's single tolerance gives way to
  docs/SHAPES.md section 4's. EA2d then found the measure as built allows no visible detail at all (F240). The owner's
  answer to that, verbatim: "Revise the validation criteria to distinguish gameplay-relevant geometry from decorative
  surface detail.
  - Require high visual and collision accuracy where geometry meaningfully affects movement, cover, line of sight,
    projectile collision, or combat interactions.
  - Allow small decorative variations such as moss, cracks, chips, and surface irregularities where they do not
    meaningfully affect gameplay.
  - Determine acceptable tolerances based on gameplay scale, Pokémon dimensions, collision volumes, projectile sizes, and
    the function of the surface rather than imposing a universal 0.5 cm threshold.
  - Make collision tolerances and validation rules configurable and data-driven.
  - Test representative scenarios involving the smallest and largest Pokémon, different attack types, and different
    viewing angles.
  - Prevent misleading cover, invisible obstructions, and visually unobstructed attacks being blocked by collision
    geometry.
  The objective is for the environment to behave consistently with reasonable player expectations while allowing
  sufficient artistic freedom to create natural, organic environments. Do not simply relax the existing threshold
  arbitrarily. Establish and validate appropriate tolerances based on actual gameplay consequences."
  The work is FM (the task table); EA2d waits for it.
- **D37 The fit check: collision profiles, hybrid limits, shots by their visible core** (2026-12-03, `/design FM`). The
  owner's answers to three questions, verbatim in part:
  1. Soft detail (moss, grass tufts, lichen): "Use soft collision behavior for soft environmental details. Make collision
     behavior data-driven, modular, configurable, and reusable across environmental assets. Distinguish between
     structural geometry and decorative geometry. Structural geometry must have accurate gameplay collision. Decorative
     geometry should not unnecessarily obstruct movement or attacks. Support independent collision responses for
     character movement, projectiles, and other relevant gameplay interactions. Allow reusable default collision
     profiles with asset-specific overrides where necessary. [...] Avoid unnecessary per-asset configuration or
     simulation of soft materials."
  2. What is noticeable: "Use a hybrid validation approach that combines screen-space and world-space tolerances. [...]
     Use world-space measurements to enforce physical collision accuracy regardless of camera position, distance or
     visibility. [...] Evaluate both invisible collision protrusions and visible geometry that lacks collision. [...]
     Determine appropriate default thresholds through representative gameplay testing. Do not permit visual
     imperceptibility to excuse gameplay-relevant collision inaccuracies."
  3. Shots at rock edges: "Use a bounded, proportional collision tolerance based on the projectile's visible physical
     core and intended collision volume, rather than its full VFX dimensions. Make the proportional tolerance and maximum
     absolute tolerance configurable and data-driven. [...] Decorative VFX must not influence collision boundaries.
     Validate small, medium and large projectiles against different environmental collision shapes, including irregular
     edges, corners and narrow gaps. Determine the final tolerance values through gameplay testing rather than
     hardcoding assumptions."
  Then: "Write it up, queue it." The brief is docs/tasks/FM.md. Decided in the brief: soft detail stays drawn only, so
  the running game gets no new collision response; a profile response that needs one becomes its own row.

- **D38 The great tree: round 2 kept as the direction; a knoll and rocks as temporary context, drawn buttresses without
  arches** (2026-12-03, the owner's verdict on GT round 2 and the answer to round 3's question). The owner's references
  are in docs/reference/great-tree.
  1. Round 2: "Round 2 is an improvement in scale, silhouette and branching direction. Keep this direction, but do not
     consider the Great Tree finalized. The tree still resembles an enlarged ordinary tree rather than the ancient,
     monumental tree depicted in the concept art."
  2. Priorities: "Develop a substantially thicker trunk base with large, organic buttress roots. Introduce more natural
     curvature, tapering, asymmetry and transitions between the trunk, limbs and roots. Improve canopy volume, layering,
     irregularity and foliage cluster variation. Integrate the roots with the surrounding terrain, elevation, rocks and
     water. Preserve gameplay readability, camera visibility, traversal and accurate collision." "Prioritize large-scale
     morphology, silhouette and environmental integration before surface detail. Do not compensate for structural
     weaknesses by simply adding more foliage, textures or decorative assets." "Evaluate the result against the concept
     art and from actual gameplay cameras across Pokémon of different sizes." "Preserve modularity, reusability and
     configurable generation parameters wherever practical."
  3. The ground (asked how far round 3 goes; answered "Proceed with the knoll and rocks approach"): "Keep the tree,
     terrain and rocks modular and independently configurable. Integrate the roots naturally with the ground, slope and
     surrounding rocks. Use thick, irregular, tapered buttress roots that gradually enter the ground. Do not create root
     arches, tunnels, dens or traversable passages. Follow the latest low-poly Great Tree design reference for geometry,
     proportions, colours and foliage. Treat the current knoll as temporary environmental context for visual validation.
     Defer playable root traversal, water integration and collision implementation until the appropriate development
     stage. Avoid temporary implementation decisions that constrain the final pool-basin layout or require changes to the
     tree asset itself."
  GT round 3 implements it (docs/RENDER3D.md "The great tree (GT)"). It changes EA2c's scope for the great tree: the tree
  draws its buttress roots (visual, out of reach), where EA2c left roots to EA2d; EA2d's solid roots fit to the tree's
  sockets, and the tree carries no arches, tunnels, dens or passages.
- **D39 The great tree's crown: a hierarchy of volumes, clusters and leaves, not loose plates** (2026-12-04, the owner's
  verdict on GT round 3). "Approve option A. Keep the wider buttress root spread and the current structural improvements.
  However, do not finalize the Great Tree yet. The canopy currently appears visually noisy, irregular in an uncontrolled
  way, and composed of excessively overlapping angular geometry." "Investigate the underlying cause before making
  changes." The direction: "Preserve the stylized low-to-mid-poly, cel-shaded 3D art direction. Establish a hierarchy of
  large crown volumes, medium foliage clusters and simplified leaf geometry. Organize foliage clusters around the
  underlying branch structure. Create broad, organic, asymmetrical and layered crown volumes. Preserve intentional
  polygonal facets while reducing unnecessary visual noise. Avoid excessive overlapping geometry, random protrusions,
  fragmented surfaces and visible geometric intersections. Avoid uniformly spherical foliage clusters, flat
  umbrella-shaped crowns and overly conical silhouettes. Introduce controlled variation in foliage cluster dimensions,
  orientation, density and elevation. Preserve selected gaps between foliage clusters to reveal the underlying branches
  and improve depth. Maintain a coherent silhouette from all viewing directions. Preserve the thick, ancient trunk and
  wide, grounded buttress roots. Do not introduce root arches, tunnels or passages." "Do not interpret low-poly as
  randomly triangulated or excessively primitive geometry." "Separate geometry problems from material and rendering
  problems. Resolve structural geometry problems now. Defer purely decorative surface refinements where appropriate."
  "Improve the underlying tree generation system rather than creating a one-off correction for this specific tree."
  "Provide comparative renders using identical cameras, lighting and scale. Include front, side, elevated, underside and
  actual gameplay views. Include neutral-material and wireframe diagnostic views where necessary." "Evaluate the result
  against the concept art before requesting approval." Option A: the reference's "6–8 m root spread" is how high the
  buttresses climb the trunk; the roots keep their 12.7–14.5 m reach. The owner's pictures: docs/reference/great-tree
  (03–05).
- **D40 The great tree anchors the future map** (2026-12-04, the owner). "I want the Great Tree to become the primary
  central landmark of the future map, with the environment composed around it. Keep its current placement for temporary
  visual testing. However, do not make permanent design or implementation decisions based on its current peripheral
  placement. When developing the new map, evaluate the tree's placement, surrounding terrain, water features, traversal
  routes, combat spaces, sightlines and spawn locations as an interconnected environment. The tree should anchor the map
  visually and spatially without compromising competitive balance, movement or camera visibility." The pool basin
  (EA2f, docs/POOL_BASIN.md) composes around it; its brief needs this before it starts.
- **D41 The great tree, round 4: the construction approved, the look not yet** (2026-12-04, the owner's verdict on GT
  round 4). "Round 4 is a substantial improvement. Approve the new crown construction architecture and retain the
  improvements to geometry organization, branch visibility and silhouette readability. However, the current artistic
  appearance is not yet approved." "The new crown is considerably cleaner but has become overly simplified. Its foliage
  resembles smooth, faceted green domes rather than recognizable clusters of stylized leaves. The target is a controlled
  balance between these two extremes."
  1. Canopy: "Preserve the coherent primary crown volumes and the existing structural improvements. Introduce smaller,
     irregular secondary foliage forms within and around the primary crown volumes. Introduce simplified polygonal leaf
     shapes selectively across the upper surfaces, outer edges and undersides of the canopy. Use leaf-shaped silhouette
     details to make the crown recognizable as foliage without recreating the geometric noise of Round 3. Vary the size,
     shape, orientation, elevation and density of foliage clusters in a controlled manner. Reduce the appearance of
     uniformly rounded, spherical or scalloped foliage masses. Preserve meaningful gaps between crown volumes and
     visibility of the underlying branches. Maintain a broad, organic, asymmetrical and layered canopy. Evaluate whether
     geometry, materials, vertex colours, textures, shaders or a hybrid approach provide the most efficient and effective
     implementation of each visual characteristic." "Do not assume that every leaf must be individually modelled or that
     every foliage component must belong to a single connected mesh. Preserve the current clean construction where
     beneficial, but prioritize artistic quality, rendering stability and performance over a specific mesh topology."
  2. Trunk, branches, roots: "The tree must resemble an ancient, monumental landmark rather than an enlarged ordinary
     tree. Improve the organic curvature, tapering, asymmetry and visual mass of the trunk and primary limbs where
     necessary. Preserve natural transitions between the trunk, branches and buttress roots. Keep the approved wide root
     spread. The roots must gradually integrate with the terrain. Do not introduce root arches, tunnels, dens or
     traversable passages."
  3. Art direction: "Maintain the established stylized, low-to-mid-poly, cel-shaded 3D fantasy art direction inspired by
     a modernized PlayStation 3-era Spyro game. Prioritize intentional geometry, expressive silhouettes, recognizable
     natural forms, controlled polygonal facets and vibrant colour relationships. The supplied concept art is the primary
     artistic reference." "Resolve the structural characteristics now. Defer fine decorative details where appropriate,
     but implement sufficient representative foliage detail to validate the intended visual style."
  4. Architecture: "Avoid one-off corrections specific to the Great Tree where a reusable improvement to the vegetation
     generation system is appropriate. Distinguish configurable artistic preferences from universal geometry
     requirements. Different tree families must support different crown structures, foliage treatments, branching
     patterns and proportions."
  5. Validation: matched renders of round 4 and the refinement (front, side, elevated, underside, close-up and gameplay;
     neutral and wireframe where useful); evaluate "silhouette readability, foliage identity, organic morphology, concept
     art fidelity, geometric artifacts and rendering performance". "Investigate the remaining frame-time variability. The
     reported median of 0.58 ms against a 0.6 ms limit leaves limited performance headroom, and one of three runs
     exceeded the limit. Do not treat the performance margin as robustly established." "Do not finalize the asset until
     the artistic direction and technical results have been reviewed."
- **D42 The great tree approved for this stage; the vegetation's shadow cost a task of its own** (2026-12-04, the owner's
  verdict on GT round 5). "Approve Round 5 as the Great Tree's structural and foliage design. The foliage now has an
  appropriate balance between coherent crown volumes, recognizable leaf geometry, controlled polygonal facets and visual
  detail. Keep the current foliage density. Do not perform another major geometry iteration without a demonstrated
  need. Approve the trunk, branching and buttress root morphology for this development stage."
  1. Preset: "Select the wider crown as the preferred Great Tree preset for the future map, subject to gameplay camera,
     traversal and performance validation. Retain all three configurable presets and the reusable foliage generation
     system."
  2. Deferred to the art and rendering tasks: "Foliage colour relationships and cel-shading. Foliage outline treatment.
     Bark markings, scars and moss. Fine decorative surface details. Integration with the final terrain, rocks,
     vegetation and water."
  3. Kept: "Keep the Great Tree as the intended central landmark of the future map. Preserve the requirement for grounded
     buttress roots without root arches, tunnels, dens or passages."
  4. Performance: "Approve the Great Tree's structural design independently of the outstanding vegetation performance
     issue. Investigate and resolve [F255; F254 when said] as a separate performance task before final approval of the vegetation system.
     Prioritize the shadow pass because it accounts for approximately 83% of the measured vegetation cost. Evaluate
     reusable, configurable shadow optimization methods that preserve visual quality, gameplay readability and
     consistent lighting. Avoid indiscriminately disabling vegetation shadows or reducing geometry quality." "Correct the
     previous vegetation performance record to reflect the invalidated measurement methodology and the newly established
     results. Do not record an unmet performance requirement as passed."
  5. "Preserve the existing branch dependencies, review requirements and implementation architecture. Proceed with the
     next development stage without unnecessary further iteration on the Great Tree geometry."
  The task VS takes item 4 (the row in the queue).
- **D43 The water round: real water, stepped; reactions planned** (2026-12-04, `/next-task` EA2e, before any code). The
  owner's answers to two questions:
  1. The stream and the waterfall before the water-shapes step: "Proceed with real water, stepped, as recommended. Keep
     the water representation modular and replaceable. Do not introduce permanent architectural constraints or design
     the terrain around temporary limitations of the current water system. Preserve the intended natural appearance of
     the stream, cascades and waterfall. Use temporary visual effects for falling water where physical behavior is not
     yet supported. Implement and validate the remaining water interactions during the water-shapes step." So the bench's
     stream is a chain of level pools, each real water that swims as today; the falls between them are drawn effects on
     real rock faces. The brief's stand-in volume is not built.
  2. Water reacting to Pokémon: "Defer water reactions to a dedicated environmental interaction task after this round.
     Ensure the water architecture supports future reactions without requiring significant rework. The future system
     should be modular, data-driven, reusable across all water bodies, and compatible with Pokémon of different sizes,
     anatomies, movement speeds, and movement states. Support entry and exit splashes, wading ripples, swimming wakes,
     landing splashes, and displacement effects where appropriate. Scale reactions according to relevant physical
     properties and movement intensity rather than implementing Pokémon-specific effects. Record this as planned work,
     not an optional visual enhancement." Task WR (the task table).
     *(D85, 2026-12-31: WR is on hold with the environment art. It stays planned work.)*
- **D44 The vegetation's shadow work: method, cascades, timing** (2026-12-04, `/design` VS, the owner's answers on the
  brief). Three answers:
  1. If the invisible fixes are not enough: "Prioritize optimizations that preserve visual quality. If these are
     insufficient, implement configurable, distance-based shadow level of detail (LOD), including simplified
     shadow-casting geometry and adaptive shadow filtering. Preserve high-quality shadows within playable areas and around
     visually important landmarks. Determine shadow detail based on camera distance, projected screen size, and visual
     importance rather than fixed arena boundaries alone. Prevent noticeable popping, flickering, and abrupt transitions
     during camera movement. Do not reduce shadow update frequency at this stage. Make the system modular, reusable,
     configurable, and independent of specific environments or assets. Measure each optimization independently and in
     combination. Compare visual quality, median GPU frame time, and worst-case frame times under representative gameplay
     conditions. Retain only optimizations with demonstrated performance benefits and acceptable visual trade-offs.
     Present visible changes for approval before finalizing them."
  2. Cascades: "Yes. Include cascaded shadow maps in this task as a configurable, reusable rendering capability. First,
     establish an optimized baseline with the existing shadow system. Then evaluate two-, three-, and four-cascade
     configurations. Determine the optimal cascade count, resolution, split distances, shadow distance, filtering, and
     shadow-caster LOD through profiling and visual comparisons. Preserve high-quality shadows in gameplay-relevant areas.
     Prevent noticeable cascade transitions, flickering, shimmering, and shadow instability during camera movement.
     Ensure compatibility with different Pokémon sizes, camera configurations, environment scales, and future dynamic
     day/night lighting. Integrate cascades with the existing shadow optimizations. Keep the system modular, extensible,
     data-driven, and independent of specific environments. Adopt the configuration that provides the best demonstrated
     balance of visual quality, GPU cost, and frame-time stability. Do not assume cascades are inherently faster."
  3. Timing: write the brief and run it now, beside the shape lane.
  The brief: docs/tasks/VS.md.
- **D45 Jumps and landings correspond to what is seen; the ledge catch's 0.6 m lift is replaced** (2026-12-04,
  `/design`, the owner's walk 2 of the shape test ground: "when I jump near a tall wall, my Pokémon appears to
  automatically move onto the top of the wall, even though the bottom of its sprite (such as its feet) visually appears
  too low to clear the wall"). Amends D30's initial value (the catch's `rise`, 0.6 m), not its data-driven rule. The
  owner's answer: "Investigate and measure the current behaviour, then correct it according to the following
  principles: The visible jump trajectory, collision representation and landing behaviour must correspond accurately. A
  Pokémon must not automatically move onto a surface that its physical jump trajectory cannot reasonably clear. Use the
  Pokémon's ground-contact reference point rather than arbitrary sprite bounds to determine clearance. Retain a small
  edge-catch tolerance where it improves traversal without producing perceptible snapping, teleportation or artificial
  increases in jump height. Apply consistent clearance rules to all relevant terrain geometry, including rocks, walls,
  roots, ledges and platforms. Account for different Pokémon sizes and anatomies. Do not introduce automatic climbing or
  mantling as a workaround. Treat these as separate traversal mechanics if they are introduced later. Determine the
  appropriate edge-catch tolerance through gameplay testing and frame-by-frame visual verification rather than retaining
  an arbitrary fixed value. The objective is responsive, forgiving and physically coherent traversal without
  compromising spatial accuracy, predictability or competitive fairness." Built by JL (docs/tasks/JL.md). The same walk:
  the three bugs (CE, JL, SF) are fixed before SH4 ("Fix first"); the rest of the over-and-under half passed ("Yes, the
  rest is fine"). **The owner's picks from JL's frames (2026-12-07):** the catch's tolerance "Use the 0.1 m ledge catch
  rather than the 0.6 m catch", "the initial tolerance rather than an inherently optimal value", verified across sizes,
  jump heights, speeds and approach angles; the picture in the air "Use the air-feet variant", with no snapping,
  floating or sinking at take-off and landing, for every size, anatomy, locomotion mode and camera angle, the same for
  all players, a unified anchoring preferred over state-specific offsets (the full words: docs/tasks/JL.md).
- **D46 The 3D range plays better than the tile range: the go for the cutover** (2026-12-06, the owner, after playing
  the 3D range: "yep confirmed 3d is better"). This settles the bet on X1a and X1b and gives the owner's go for both.
  Two answers on what the cutover ships with:
  1. The look: "Today's look for now". The cutover ships the range's current blocks and the current signal look and
     presets as stand-ins. F156 and F171 no longer block X1a. The new art (EA2f, then EA3) replaces them when the owner
     approves it.
  2. The fixes before the cutover: "Collision first". PC-P (Pokémon collision variant C as the default) merges before
     X1a, so Pokémon are solid from the 3D game's first day (D27). JL and SF do not block X1a; they stay before SH4.
- **D47 Chrome is the only browser the game is checked on** (2026-12-06, the owner: "dont worry about any testing for
  any other task for other any other browsers like you mentioned Firefox, Safari and Windows chrome is good enough and
  I trust it will be ok on windows. if any issues happen for those instances Ill care about it in the future"). No task
  owes a determinism, replay or browser check on Firefox, Safari (WebKit) or Windows. Chrome on macOS and Linux x64 in
  CI is the coverage. A problem reported on another browser or platform becomes a task when the owner raises it. Closes
  F37.
- **D48 River Gorge, the first generated match map: when, in two tasks, with water** (2026-12-06, `/design G2a brief`,
  the owner's answers to the ask the G2a row carried since 2026-12-02).
  1. When: "After walk 3 and sign-off". G2a starts after SH4's walk 3 and the owner's sign-off of the shape test ground
     (D32 item 6), so River Gorge is built on a shape system the owner has accepted. Was recommended: start now, beside
     the shape fixes.
  2. The split: "Two tasks, walk after first (Recommended)". G2a lays out River Gorge (the recipe, the Hold template,
     `plan`, `check`, `embed`, the ladder without repairs, the curated seeds, classes A and C) and ends with the owner's
     walk of each curated seed at its own address (no Hold, no enemies, the plain look). G2a-J adds the judges and the
     repairs (classes B, D and E, the repair catalogue). G2a-J starts after the owner's walk of G2a; a layout problem
     found in that walk is fixed first. This supersedes D13's "G2a (headless)" in this point: G2a is walkable.
  3. The river: "Real water, today's swimming (Recommended)". River Gorge's river is level water from G2a on, on the tile
     model's liquid rule, as the range's pond (D15). G2b gives layer 1's liquids Q9's depth tiers and banks, and I4 the
     sim's liquid rules. This moves the river's volume from G2b to G2a (D13's split, in this point).
- **D49 Pokémon collision's promotion: Tackle's strength and collision performance** (2026-12-06 and 2026-12-07,
  `/design PC-P brief`).
  1. Tackle's strength with one hit per charge (2026-12-06): "Keep as played (Recommended)". With bodies solid, a charge
     strikes each Pokémon once (Tauros' Tackle into a standing Rattata about 48 damage, where passing through struck
     twice, about 95). Dash damage does not change. Closes F231's open question.
  2. Collision performance (2026-12-07). Asked: C makes the 500-Pokémon stress test about 5 times the speed limit (p95
     7.6 ms against the 2 ms bar; 1.5 ms without collision); fix before the 3D switch, or switch now and fix before
     co-op. The owner's answer, in full: "Preserve solid-body collision and establish a scalable collision architecture
     now. Investigate the cause of the performance regression and address fundamental architectural inefficiencies that
     could become more expensive to fix later. Ensure that collision performance meets the existing budget under
     realistic gameplay conditions. Retain the 500-Pokémon stress test as a scalability benchmark. Defer specialized
     large-crowd optimizations until co-op wave development, unless the investigation identifies fundamental scalability
     problems that should be addressed now. Do not sacrifice collision accuracy, gameplay consistency, physical presence,
     or competitive fairness for performance. Avoid premature optimization, but ensure the architecture supports future
     optimization without requiring a major rewrite."
     How the brief reads it (docs/tasks/PC-P.md Scope items 7 and 8): the existing budget (p95 ≤ 2 ms, p99 ≤ 3 ms) holds
     in a new realistic gate, a crowd of 50 on the 3D stack with hazards on (the brief's choice: today's largest fight is
     6 Pokémon); the 500-body `perf-sim-3d` stays as a benchmark, reported and never judged; a cause whose work per body
     grows with the crowd, or whose later fix would change the detection's callers, is fixed now; constant-factor crowd
     work waits for T1 as F-rows; no speed-up may change an outcome (a brute-force reference pin).
- **D50 The cutover: the start hitch, the graphics setting and the order** (2026-12-07, `/design for the X1a brief`;
  the brief is docs/tasks/X1a.md).
  1. The hitch at the start of every match on the 3D page (F186): "Separate fix, right after (Recommended)". X1a does
     not fix it. SM-D fixes it directly after X1a (docs/tasks/SM-D.md).
  2. The graphics setting (F107), in the owner's words: "Add Automatic (default) and Compatibility mode (WebGL 2) under
     Settings → Display. Remember the choice and apply it on page reload. Keep ?backend=webgl as a recovery option that
     overrides the saved preference if the player can't reach Settings." X1a builds it. Was asked: nothing new, or a
     compatibility choice.
  3. On the review of the briefs (2026-12-07), the owner set:
     - the order X1a → SM-D → X1b (this amends D9's "X1b follows X1a directly" and D13's order);
     - the no-query browser gate checks Rapier, recast and the generated 3D range explicitly, and the same checks run
       against the staged site served over HTTP under a Pages-style subpath; *(D75, 2026-12-31: since QM6
       the staged site keeps every check and the page opened from the disk a short form.)*
     - the release gate is 4.0 ms GPU p95 at 1080p on WebGL 2, and the report gives both backends at 50 Pokémon;
     - SM-D starts recording before Start is pressed, measures the first 2 s from the first gameplay frame, triggers the
       first-use effect on both backends, and first confirms that its harness catches the existing hitch.
- **D51 Aimed attacks land where the camera sees** (2026-12-07, `/design`, after X1a merged; the brief is
  docs/tasks/AC.md). The owner: "make a task to make it so that if I can see the target i should be able to shoot from
  player perspective? or should we fix now?" Asked in game terms. The answers as given:
  1. What to do: "Change it for good, no test". It ships on, with no experiment flag. Was offered: test it with a
     switch (recommended), or leave it as it is.
  2. How the shot looks as it leaves: "From the Pokémon, then onto the line (Recommended)". The hit follows the
     crosshair's line. The drawn shot starts at the Pokémon's mouth and eases onto the line within about a metre.
     Near a corner it can look like it clips the wall's edge.
  3. Which attacks: "Every aimed attack (Recommended)": the main attack and every extra move that flies to the
     crosshair, shots and beams alike. Lobbed and close-range attacks stay as they are.
  4. When: "Beside the stutter fix (Recommended)". AC runs in its own chat beside SM-D, before X1b.
  - The owner was told first that the version approved on 2026-12-01 ("Shooting ... keep it") launched from chest
    height under the same blocking rule. The owner was also told that the change reverses Q15c's camera-peek clause for
    the player's shots: a Pokémon hidden behind a wall can hit an enemy the camera sees round the corner while that
    enemy cannot see it, and the bots keep the eye rule.
  - It supersedes, for the player's aimed attacks only: WORLDGEN3D Q15(g) "What you see is what you can hit" read from
    the eye (the viewer is now the camera); Q15c's camera-peek clauses as they apply to those attacks; CL-Q10 (launch
    from the eye); CL-Q11 (a shot blocked by cover that the camera sees past fires and is reported); and the shot half
    of CL-Q13. Each keeps its text with a dated note.
  - It does not change: the eye as the camera's height (CL-Q4, CL-Q5); the eye launch and the eye check for the hero
    bots when they move to the spatial path (CL-Q12, Stage 7A; F275); the information gate and natural hiding (D26);
    the camera (CR).
  - *2026-12-17 (D53 items 5 and 6): the launch along the crosshair's line and answer 2 are superseded when TW4 lands:
    the player's aimed attacks leave the Pokémon's own origin for the move, fly to the aim point and stop on a wall in
    between. This entry keeps its text.* *Superseded: TW4 is in (2026-12-31).*
- **D52 X1b: deleting the tile game, in three tasks** (2026-12-09, `/design X1b`; the briefs are docs/tasks/X1b-1.md,
  X1b-2.md and X1b-3.md). Asked in game terms. The answers as given:
  1. Keep the old game playable after it is deleted: "No copy". No tag, no build command and no hidden address. It
     stays only in the project history. Was offered: a copy started by one command on the owner's computer
     (recommended), or also a hidden address on the live site.
  2. The order against the moving-objects shape test (SH4, walk 3): "Removal first, as planned (Recommended)". SH4
     starts after X1b-3. Was offered: moving objects first.
  3. "Write it up (Recommended)".
  - Decided without asking (D10), recorded in the briefs:
    - X1b runs as three tasks, one after another: X1b-1, the checks run on the 3D game (the defaults, the page's
      `?tiles=1`, the tests, the replay scenarios, the gates); X1b-2, the tile page and its tools; X1b-3, the tile world
      leaves the sim (the flags, the tile World, the tile extensions, the generators). X1b-2 goes before X1b-3 because
      the tile stage's code imports the tile world. The owner was first told that parts 2 and 3 could run side by side;
      the order was found while writing the briefs, within the "about 2–3 work sessions" the owner was told SH4 waits.
    - X1b changes nothing the shipped game does: every surviving scenario prints "as recorded", and the page with no
      query draws identical frames.
    - F30 (a real height at the `GROUND` call sites) moves to G2a, the first map with stacked spaces (F149).
    - A test whose subject ships is retargeted onto the 3D stack, never deleted; a test whose subject is the Hold, a
      habitat hazard, a surface state or a destructible becomes a named skip (D9) with an F-row on its owning task's
      row; a test whose subject is the tile stack is deleted and named in the report.
    - `npm test` may grow to at most 82 s on the owner's Mac (65.3 s at 821862e × 1.25): a run on the 3D range costs
      0.35–0.40 s to create against 0.016 s on tiles (measured 2026-12-09).
    - `docs/archive/tile-maps.md` keeps one paragraph per old map, with the commit to read its code from, as input for
      later 3D maps. It is not a copy of the game.
- **D53 The test ground walk: nine tasks in dependency order, the camera as dials, shots that respect walls, a clean
  picture** (2026-12-17, `/design`, after the owner walked the shape test ground with every Pokémon and did not sign it
  off; the owner's words, answers and the causes found: docs/playtests/2026-12-17-test-ground.md). Asked in game terms.
  The answers as given:
  1. River Gorge: "Wait for everything". G2a waits for TW1 to TW9 and the test ground's sign-off.
     *(D85, 2026-12-31: a new order. TW5 moves to stage 3, TW6 joins AP2, TW7 and TW8 become one small task, and TW9, the sign-off and River Gorge move to stage 6. Each
     task still ends with the owner's check.)*
  2. The look, the parts named: "Dark outlines", "Jagged, low-res world", and "Remove the dotted, grainy visual effect
     [...] I want the environment to look clean and smooth without this visible dot pattern." Not named: the pixel
     Pokémon (D3 and D29's "Pixel Pokémon stay" stand). It supersedes, for the 3D game: the look sheet's ink share pick
     (2026-11-27, docs/RENDER3D.md "Look values") and the transcribed dithers (the sky's bands, the vignette's levels,
     F113's subject); and the screen-door look of the lens dissolve (I2b, D16), not the rule of which props dissolve.
     *Corrected 2026-12-17 by D54 item 1: "Dark outlines" did not mean the ink pass. The look sheet's ink share pick is
     not superseded; it stands. The outlines meant were the ground ring's keyline (TW7) and the projectiles' painted
     border (TW2).*
  3. The order: the owner's dependency order (1 movement, collision and grounding; 2 camera; 3 aiming and targeting;
     4 attack origins, trajectories and targeting requirements; 5 projectiles; 6 hit feedback; 7 the reticle; 8 the
     look, indicators and assets; 9 a playtest of every Pokémon), adjusted on the architecture's evidence and accepted:
     "Yes, use this order. Test and validate each task before proceeding to the next. Do not defer all gameplay testing
     until the final step. The final playtest should verify that all systems work correctly together and that earlier
     fixes have not introduced regressions." The changes and their reasons: the clean picture moves up to second
     (independent of the rest, cheap, and every later walk is judged by eye and measured on its frame cost); aiming and
     attack origins are one task (one step, `src/sim/aim.ts` `resolveSpatial`, decides where a shot starts, where it
     goes and the reticle's state); the indicators join the reticle (one marker design). The tasks: TW1 to TW9 (rows
     below G2a-J). Each ends with the owner's check of that system before the next starts; each brief after TW1 is
     written by `/design` when its turn comes, from the previous task's result.
  4. The camera's smoothing, offered a choice: "I would prefer to experiment with camera behavior during gameplay
     before committing to a specific approach." Dials the owner tunes and turns off one by one: "Horizontal movement
     smoothing", "Vertical movement smoothing", "Smoothing during jumps, falls, and landings", "Camera displacement and
     recovery near environmental obstacles", "Positional follow-through during normal movement", "Camera rotation and
     aiming responsiveness". "Use the reference videos as inspiration for the initial configuration. I want smooth,
     natural, and expressive camera movement without excessive trailing, swinging, or input delay. Keep aiming
     responsive and precise. Ensure camera smoothing does not introduce clipping or obstruct the player's view. My
     previous preference for no follow-through should not prevent us from experimenting with better camera behavior."
     It opens to experiment, not yet supersedes, the 2026-11-28 camera verdict's "I don't want follow-through" and
     docs/CAMERA.md's lock of the lens to the body; the camera's law and data stay the system (the verdict's
     "adaptive, universal, capable of being data driven").
  5. Shots at a corner the camera sees past: "Attacks should respect environmental collision by default. If the camera
     can see a target but the attack trajectory from the Pokémon is obstructed by a wall, the attack should hit the wall
     instead of passing through it." Three reticle states: "No valid target", "A visible target with a clear attack
     trajectory", "A visible target with an obstructed attack trajectory"; "The player should still be free to attack in
     all three states unless the move explicitly requires a valid target." "Account for the actual attack origin,
     trajectory, projectile dimensions, and collision behavior when determining whether an attack is obstructed."
     "Moves specifically designed to penetrate, bypass, or travel around obstacles should be exceptions supported by
     the universal attack system." "Ensure the obstruction detection is accurate and does not unnecessarily prevent
     attacks near corners or ledges." The states' look waits for the owner's reticle design (TW7).
  6. Attack origins, asked first how they work today (answered: estimated fractions of the body, one default `mouth`
     for every species, no per-species or per-move origin; docs/playtests/2026-12-17-test-ground.md "What the
     investigation found" 3): "The origin should depend on the Pokémon's anatomy and the design of the move";
     "a universal, data-driven attack origin system that supports configurable origins for different Pokémon and moves
     without requiring hardcoded exceptions"; "I want attacks to originate naturally from the Pokémon and travel toward
     the point the player is aiming at. I do not want projectiles to visibly warp, swerve, or snap onto the camera's
     crosshair line after being fired."
  - Items 5 and 6 supersede, when TW4 lands, D51's launch for the player's aimed attacks (the shot starts on the
    crosshair's line and the drawn shot eases onto it; AC) and its answer 2 ("From the Pokémon, then onto the line"):
    the shot leaves the Pokémon's anatomical origin for the move and flies to the aim point, and a wall between them
    stops it. D51's "if I can see the target i should be able to shoot" gives way at corners, by the owner's answer 5.
    The eye rule for the hero bots (F275) is TW4's to align or keep, and to report.
  - Found by the investigation, owned by the tasks: the camera follows at 0.6 of the far bound, about 1.1 m behind a
    small body (TW3); the lens rides the feet 1:1, so body jolts reach it (TW1, TW3); Thunder Shock's `chain` and four
    other archetypes refuse a cast without a target, and `chain` is drawn at the ground + 0.9 m (TW4); the reticle's red
    means blocked (TW4, TW7); shots wet the ground under them at any height, in cell squares (TW5); the renderer draws at
    pixel ratio 1 with no antialiasing (TW2).
- **D54 The clean picture: settings to experiment with, smooth see-through, clean projectiles; the dark outlines
  corrected** (2026-12-17, `/design TW2`, writing the brief for TW2; the owner's words in full:
  docs/playtests/2026-12-17-test-ground.md "The owner's answers for TW2"). Asked in game terms. The answers as given:
  1. The outlines, asked whether the faint light crease lines go with the dark ones: "I think there has been a
     misunderstanding about which outlines I was referring to." "The thin outline on the ground around my Pokémon, in
     addition to the blue ring" and "The unusual dark outline around certain projectiles". "Do not remove environmental
     outlines or crease lines based solely on my previous feedback. Those are a separate visual design decision."
     Corrects D53 item 2: the look sheet's ink share pick (2026-11-27) stands. Found: the thin ground outline is the
     `own-marker` ring's two-tone keyline (I2c: a dark band outside the coloured stroke, a light band inside it, so it
     reads on any ground); the projectiles' outline is the one-texel border the pixel painter gives every effect sprite
     (`src/render/pixelart.ts` `fxSprite`, `#201820` by default). Both are intentional; both came from the top-down
     game. The owner's screenshots did not reach `/design`; the identification is from the code.
  2. The ground ring's edge: "The ring was originally introduced to identify the player's Pokémon in crowds during
     top-down gameplay. Since we've moved to a third-person camera, reassess whether the ring is necessary at all during
     TW7, including its facing indicator, colour and outline. Remove it entirely if it no longer serves a meaningful
     gameplay purpose." (TW7.)
  3. Sharpness, offered full with a setting, full only, or automatic: "Use full-resolution rendering by default, but
     make rendering quality configurable to accommodate different hardware capabilities": native resolution with high
     DPI, an adjustable render scale, configurable anti-aliasing, the UI and reticle sharp at any render scale, optional
     dynamic resolution toward a configurable target frame rate. "Lower rendering quality should be a performance
     option, not an intentional visual aesthetic." "Make these settings accessible so I can experiment with the balance
     during gameplay testing." (TW2.)
  4. Props between the camera and the Pokémon: "Use smooth, partial transparency without a frosted-glass blur or
     distortion effect. Keep the object recognizable. Make the minimum opacity and fade transition speed configurable
     for gameplay testing. Transparency must not affect physical collision or attack obstruction." Supersedes the
     screen-door look of the lens dissolve (I2b, D16); the rule of which props fade stays until TW3. (TW2.)
  5. Projectiles: "I want projectile visuals to look clean and smooth rather than like enlarged, low-resolution pixel
     art": no dark borders, no visible pixels, each attack's look kept; "Do not assume that all projectiles need to use
     the same visual representation"; "If achieving the intended visual quality requires a substantial redesign of the
     projectile system, explain the limitations and proposed approach before proceeding." Their flight, origins,
     collision, hits and ground effects stay with TW4–TW6. (TW2.)
  6. The own silhouette: "Replace the checkerboard pattern with a smooth, semi-transparent fill using the existing
     colors for now." Subtle, its colour and opacity configurable; "For this task, change only the visual presentation.
     Review when the silhouette should appear, whether it is necessary, and how it interacts with environmental
     transparency during the camera task." (TW2 the look; TW3 the rest.)
  7. The timing: "Prepare the brief now, but do not begin implementation until I have tested and approved TW1. After
     TW1 is complete, review the brief against the updated codebase." "Keep the tasks separate so I can evaluate each
     set of changes independently and identify regressions more easily."
- **D55 Up only by a step or a slope; feet on the surface** (2026-12-17, `/design`, after the owner's check of TW1:
  not approved; the owner's words and screenshots: docs/playtests/2026-12-17-test-ground.md "The owner's check of TW1
  (2026-12-17)"). Asked in game terms. The answers as given:
  1. Walking into an obstacle, offered "up only by a step or a slope", "only stop the full climb" or "leave it": "Up
     only by step or slope". "Normal walking should allow Pokémon to move smoothly over gentle slopes, uneven terrain,
     and small changes in surface height. However, walking into an obstacle should not automatically lift the Pokémon
     onto it or cause it to ride up a steep or rounded side." "Pichu should not automatically climb onto the log, and
     Tauros should not be lifted 0.4 m up its side." "If an obstacle is too high or steep to walk over naturally, the
     Pokémon should need to jump." "Apply this behaviour consistently across all Pokémon and environmental geometry.
     Avoid log-specific fixes. I do not have a specific height or slope threshold in mind yet." The step height and the
     climb angle stay tunables at today's values.
  2. The picture on raised things, offered "lift only where the ground drops", "always stand on the lowest row" or
     "leave it": no option picked; the result asked for: "The Pokémon should look naturally grounded on the surface it
     stands on, regardless of its elevation. Preserve the original sprite proportions and pixel art. The feet should
     appear to rest on the supporting surface rather than clip through it or hang down its side when the Pokémon is
     standing fully on top of it. If the Pokémon is genuinely standing near an edge, some visual overhang is
     acceptable, provided it looks natural and consistent with its position." "The behaviour should work consistently
     across different Pokémon, sprite orientations, body shapes and environmental surfaces. Avoid fixes specific to
     logs or individual Pokémon. I am describing the desired visual result rather than prescribing a specific rendering
     technique." Open ground keeps D45's air-feet look.
  3. The timing: "Now, before TW2". Task TW1-R (row below TW1); TW2 still waits for the owner's approval of TW1, now
     TW1 and TW1-R together (D54 item 7).
- **D56 The loop audit: fix what it found** (2026-12-17). The owner asked for an audit of the codebase, the
  automation and the task loop, with no change to the code. The audit measured the loop on this machine (the record:
  docs/LOOP_AUDIT.md, which lands with task LE) and recommended, in this order: (1) a not-built gate no longer blocks
  the reuse of a gate result, and the 500-Pokémon benchmark runs once; (2) a scripted pre-review check, only
  correctness findings block a merge, later review rounds check the fixes; (3) a new layout for the records, "after
  your approval of the new records layout"; (4) smaller sessions, "measured on three tasks before it becomes the rule";
  (5) less standing context and the small items. The owner's answer, in full: "fix".
  - Tasks: LE takes (1) and (2). RL takes (3) and still asks the owner to approve its layout before any file moves.
    SS takes (4) as a trial and is a bet. CX takes (5).
    *(D85, 2026-12-31: RL is on hold. Only the one-line index of the decisions is made now, in FU.)*
  - What does not change: the benchmark stays in its profiles as a benchmark (D49); a merge still needs the reviewer's
    ACCEPT, every gate and no open owner question (D17); ACCEPT stays technical (D20); the limit of 3 review rounds.
- **D57 TW1 and TW1-R approved; the camera keeps the Pokémon in view; the picture rule, not wider bodies (2026-12-20)**
  (2026-12-19, `/design`, after the owner walked the shape test ground; the owner's words, the screenshots and what the
  investigation measured: docs/playtests/2026-12-17-test-ground.md "The owner's walk of TW1 and TW1-R (2026-12-19)").
  The owner's standing rule, given with the report: "Treat the Pokémon, object, or scenario in my feedback as an
  example of the problem, not as the intended scope of the fix." Asked in game terms. The answers as given:
  1. TW1 and TW1-R: "Approve both". TW2 is eligible.
  2. A wall or object between the camera and the own Pokémon: "Camera keeps it in view"; the blue silhouette stays
     only as the last resort. TW3.
  3. Near a wall on the right the camera moves in and the Pokémon slides toward the middle of the screen: "Try both
     live": a switch between moving in smoothly and steadily and swapping to the left shoulder, tuned in play. TW3.
  4. A Pokémon's picture is wider than its body (every roster Pokémon, median 2.0×, up to 3.8×; F317), so a wall
     beside the body cuts the picture's wide parts: offered "hide only where the body is hidden" (recommended),
     "make bodies as wide as their pictures", "draw the art smaller" and "leave it"; the answer: "Make bodies as wide
     as art". **Not yet a task**: it changes what plays (movement, the passages a Pokémon fits, hit areas, pushing,
     navigation, the maps' clearances, every replay), so `/design` gave the impact list first (the playtest record) and
     asks the owner to confirm it before a brief is written. Until then nothing changes. Asked to confirm against the
     impact list (offered "try it first", recommended; "go ahead fully"; "switch to 'hide where body is'"; "decide
     later"): "Go ahead fully". Then `/design` found the owner's research of the same day, on branch
     `research/sprite-body-mismatch` (docs/research/sprite-body-mismatch.md, not yet on `main`), which recommends the
     picture rule over wider bodies (a Large body about 2.8 m wide against 3.0–3.7 m doors; the picture rule removed
     every slice and leak in its model). Asked again: "Read the research first". **Open: the owner decides after
     reading the research;** nothing is superseded, no row is held and no brief is written until then.
     *2026-12-20: decided.* After `/design` compared the two fixes against the research, the owner: "I choose option
     b": the picture rule. Bodies, movement, the passages a Pokémon fits, navigation, the maps and the replays stay as
     they are; only how the picture is drawn changes (the research's stage 1, render-only). "Make bodies as wide as
     art" (2026-12-19) is replaced; it was never built, so no row is held and nothing else is superseded. Shots still
     hit today's body until the owner chooses otherwise (the research's hit-shape step, stage 2). The timing, the
     research record and the pass marks are asked before a brief is written.
     The owner's answers the same day, each the recommended option: the timing, "After clean picture" (its own task,
     TW2-P, between TW2 and TW3); shots, "Decide at aiming task" (hits stay on the body until TW4 decides); the
     research, "Yes, add to records" (docs/research/sprite-body-mismatch.md on `main`, unchanged); the approach,
     "Measure first, then fix" (stop after the cheap part under 5 % cut; pass marks: at most 2 % wrongly cut, nothing
     through cover 0.15 m or thicker). Brief: docs/tasks/TW2-P.md.
  - Found: the own Pokémon's sideways shift near a wall is the camera's, not the body's (F316); a solid between the
    lens and the body hides it correctly by depth (F318); the own ring, drawn over everything, makes a Pokémon behind
    an object look as if it stands on it (F319, TW7's ring review).
- **D58 Fire: heat and combustion, and the shared element model (2026-12-20)** (`/design`, five rounds of decisions on
  the owner's consolidated Fire specification; the owner confirmed the summary: "1 confirmed"; records: "2 yes
  please"). Records: docs/ELEMENTS.md (the shared rules M1–M11, offered to every type) and docs/elements/FIRE.md (the
  Fire report; its "Decision record" lists the 22 answers as given and the changes to the specification). Status:
  hypothesis; nothing built. The decisions, in short:
  1. The pasted specification is the baseline; it replaces the coat pair table for heat.
  2. Thermal state: one signed number read as five global bands (Frigid, Cold, Mild, Hot, Searing); cold is negative
     heat on the same axis.
  3. Every applicable entity carries heat; four pathways (direct, radiation, convection, conduction); barriers block
     (the owner chose this over the minimal option).
  4. Fire typing: the canonical damage relations, and no harmful heat reaction on the body.
  5. Burn from heat only, no random chance; it ends at the Cold band.
  6. One set of band edges for every entity; materials differ by transfer, settling and reaction band.
  7. Open air holds no heat: a sphere and a column around each source; the column is the updraft.
  8. Moisture caps heat at Hot; `soakedFire` goes. *D79 (2027-01-01) keeps the cap and changes how water cools (M3).*
  9. Burn has its own meter. The owner's principle: significant conditions build up as stacks, default 5 ("5 as the
     global default max threshold to reach for anything"); "every major condition should be independent".
  10. Only burning materials and explicit sources emit; a Pokémon passes no heat on unless it has the emitter property.
  11. Only map-tagged fuel burns, in patches with gaps; a regional cap as a safety net that play never reaches.
  12. Fast fuels regrow on a per-material timer; slow fuels stay burnt; growth processes restore fuel.
  13. Heat beyond Searing fills the Burn meter (overflow).
  14. Major conditions (significant loss of agency) are exclusive; Burn is a damage condition.
  15. An updraft lifts responsive airborne bodies inside its column, never above its top.
  16. Smoke and mist hide sight by depth, for players and bots.
  17. Grace: while a major condition drains, no new condition applies and the other meters clear and do not fill.
      *Replaced by D60 (2026-12-21): only full locks compete, per axis, and Burn lives in the room (docs/STATUS.md
      section 7).*
  18. A condition lasts while its meter drains (offered to SC as the pattern). The owner: "please ensure the
      architecture is module data dtiven so i can tweak everything until it feels right".
  19. Heat and moisture react between all shots, teammates included ("a fire team mate and water teammate aim together
      to create enough steam to let their team escape and hide").
  20. Weather acts through properties; it changes damage only where no property gives the advantage (offered to every
      type). *Replaced by D79 (2027-01-01): weather also changes damage, by a table (docs/ELEMENTS.md M10).*
  21. Fast drying makes mist.
  22. Between teammates' shots only heat and moisture react; Weight cancels only between opponents.
  - Departs from canon: Burn beside a major condition (14); no weather damage changes for Fire (20).
  - Departs from VISION.md §14's record "shots of one team never interact" for heat and moisture only (19).
  - Tasks: I4 takes the rules (its row); SC designs the conditions.
- **D59 Status conditions: the meter rules, the starter set and the display (2026-12-20)** (`/design`, three rounds of
  questions on row SC, then an independent review of another AI's display proposal). Records: docs/STATUS.md (the
  rules S1–S10, the starter set, the display, the decision record with each answer as given); a dated note on
  docs/ELEMENTS.md M8. Status: hypothesis; nothing built. The decisions, in short:
  1. No random rolls: a hit adds set stacks, from the move's original chance; a condition with a physical cause fills
     only from it.
  2. A starter set now (stun, sleep, silence, blind major; burn, poison damage; root, slow, confusion minor); each type
     design adds its own (Freeze in Ice, Paralysis in Electric) by the group test.
  3. A major condition cannot be extended; damage conditions refill while you stay in their cause.
  4. Root and slow are minor: only taking away acting or seeing is major.
  5. Build-up fades after a pause.
  6. A short, visible safe window follows a major condition. It replaces the hidden anti-lock rule (`rules.reactions.cc`).
  7. and 13. The display: mockups first; then, on the review docs/research/status-hud-review.md, the owner: "ill ggo
     with your recomendations". A control gauge under the crosshair for the leading major, three lanes by group above
     health, a small icon strip over the focused target, Inspect held, search in the range and the faint recap. The
     look is still picked through mockups.
  8. A teammate's move never adds stacks; the world adds stacks to everyone.
  9. Sleep breaks on any damage.
  10. Blind is major; its look is the owner's concept (STATUS.md §2, verbatim), designed later.
  11. Silence stops moves and abilities, not the basic attack.
  12. Confusion is minor.
  - Refines D58's M8: no extension for a major condition (M8 said every same-kind input refills); three groups, not
    two; fading and the safe window added.
  - Departs from canon: Sleep breaks on damage; no condition comes from a random chance.
  - Tasks: SC done (docs only); ST builds it (its row); I4's Burn meter follows S1–S10.
  - *Refined by D60 (2026-12-21): items 4 (Root is Major), 6 (the safe window, now per axis), 7 and 13 (the lanes and
    the target strip become one plate per Pokémon) and 9 (a hit wakes, a tick never does) are replaced; docs/STATUS.md
    section 7. The text above is kept.*

- **D60 Status: agency axes, the room, Sleep, the dream view and one plate (2026-12-21)** (`/grilling`, twelve rounds on
  2026-12-20 and 2026-12-21, then `/design`). Records: docs/STATUS.md section 7 (the rules R1–R48, with dated notes on
  the parts of D59 it replaces); docs/status-effects/poke-watch.md (this game's rules on the taxonomy); the owner's
  taxonomy and terms (docs/status-effects/taxonomy.md, CONTEXT.md); the grilling record with the owner's answers
  verbatim (docs/research/status-d60.md); the dream-view research (docs/research/dream-view.md). Status: hypothesis;
  nothing built. The decisions, in short:
  1. A status effect is atoms plus a lifecycle (the owner's taxonomy). Three agency axes: Movement, Action, Sight. An
     axis is taken when the combined state of all active atoms blocks all of it.
  2. Groups come from the atoms: Major (a blocking atom), Damage (periodic damage, blocks nothing), Minor (weakens).
     Root is Major. Minors have meters.
  3. Only full locks compete, each axis on its own: a lock takes the free axes; its atoms on a taken or protected axis
     are dropped; no lock is extended; partial blocks that together take an axis count as a full lock. Self-applied
     locks (Rest) are exempt.
  4. A 2 s safe window per axis after a full lock ends. Partial blocks already running are shadowed during it, not
     removed. Diminishing returns waits for the playtests.
  5. A press released during a block is discarded; a late-input buffer starts at 0. A block interrupts the actions in
     progress of the capability it blocks.
  6. One room of 3 places, ranked Major > Damage > Minor, with at most 2 Majors. A new status effect evicts a building
     one of the same or lower rank (lowest rank, then least recently fed); a new Major or Damage status effect evicts
     the oldest running Minor as the last resort; otherwise it is refused. The owner: "can we try seeing how if 3
     actually should be the max where there is no dedicated slots its just the hierarcy".
     *D84 (2027-01-01): one Major runs at a time, not two. This also changes item 3.*
  7. The meter is the clock. A drain rate of 0 only for a status effect that blocks nothing; every full lock is finite.
     A running status effect refreshes only under continuous exposure, never a Major.
  8. Sleep heals at the base rate it shares with Rest. A hit wakes; a tick never does. Sleep does not cleanse.
  9. The dream view for Sleep and Rest: a partial Sight restriction, not a wallhack, the same information for bots. No
     technique is chosen before the alternatives are evaluated.
  10. One plate per Pokémon: full for yourself, teammates and the focused target, reduced for other enemies. The gauge
      shows the room's Majors; shield indicators per axis; the marks "next out", "open only to a higher rank" and
      "blocked". The picks: L2 over your Pokémon (adaptive), T2 (the name on arrival), the room as a row; L1 stays a
      switch in the first playtest build.
  11. The taxonomy stays general, and this game's rules on it are in poke-watch.md. The owner: "Keep the taxonomy
      general-purpose and put Poke Watch's specific rules in poke-watch.md." Major, Damage and Minor keep their names.
  - Replaces D59's S5, S6 and S8, the lanes and the target strip, and D58 item 17 (grace). Keeps S1–S4, S7, S9, S10.
  - Departs from canon: Sleep heals and ticks never wake it.
  - Tasks: ST builds D59 as refined by D60, and D62 (its row); I4's Burn meter follows docs/STATUS.md section 7.

- **D61 The camera as dials: one experiment; obstruction by what geometry does in play; the silhouette as the fallback
  (2026-12-20)** (`/design TW3`; the owner's words in full: docs/playtests/2026-12-17-test-ground.md "The owner's
  answers for TW3 (2026-12-20)"). Asked in game terms. The answers as given:
  1. The packaging: "One task (Recommended)". The six dials of D53 item 4, the distance and height, the two wall
     behaviours of D57 item 3, keeping the Pokémon in view (D57 item 2), the obstruction rule and the silhouette rule are
     one experiment behind one flag (task TW3).
  2. Geometry between the camera and the own Pokémon: no option picked; the rule given: "determine camera behaviour from
     the gameplay properties of the obstructing geometry rather than its object category". "Use smooth, localized
     fading for non-tactical geometry"; "Retract the camera when solid cover, walls, terrain or other gameplay-relevant
     geometry obstructs its position or view of the controlled Pokémon"; for tactical concealment, "allow fading only if
     the concealment remains effective"; "Keep camera occlusion, gameplay visibility, physical collision and attack line
     of sight independent. Camera adjustments must not invalidate cover or concealment mechanics"; "Preserve
     player-controlled camera orientation and minimize disruption to aiming. Prevent clipping, abrupt camera movement,
     flickering and repeated camera oscillation"; "Apply the same rules to static, dynamic, destructible and
     Pokémon-created geometry with equivalent gameplay properties"; "Determine fade amounts, transition speeds and
     obstruction thresholds through gameplay testing rather than arbitrary fixed values."
  3. The own silhouette: no option picked; the rule given: "a fallback for residual character occlusion after camera
     collision and geometry fading have been applied"; only over the parts that stay hidden, all of it when all is
     hidden; "smooth transitions and hysteresis to prevent flickering"; "Preserve the visibility of obstructing
     geometry"; "Do not reveal other Pokémon through geometry unless an explicit gameplay mechanic permits it"; opacity,
     transition speeds and thresholds "through gameplay testing".
  4. The brief: "Write it (Recommended)". docs/tasks/TW3.md.
  - Opens for the experiment, and does not yet supersede: the 2026-11-18 rule "props never stop the lens, they dissolve"
    (`FRAMING.lensPasses`, by material role); with D53 item 4, the 2026-11-28 lock of the lens to the body. The
    verdict on TW3 decides both.
  - Coupling found: the sim's aim reads the lens rule (`src/sim/aim.ts`, a shot on the crosshair's line skips a prop the
    lens passes). Item 2 asks for the two to be independent; TW3 keeps the aim truthful under its flag and TW4 removes
    the coupling with D51's launch.
  - Found: F328 (a fading prop may show an enemy behind it).

- **D62 Rest: a universal emergency cleanse, paid for through vulnerability (2026-12-21)** (from the D60 grilling, then
  `/design`). The record, in ADR form: docs/STATUS.md section 8. Status: hypothesis; nothing built. The decisions, in
  short:
  1. Rest is always available, during every Capability block. It has its own action selector, registered as
     unblockable; the load-time check refuses a status effect that would block it, also through a broader selector.
  2. Rest removes harmful status effects once, on entry. Helpful ones stay.
  3. A recovery phase with no waking. Its length is set on entry from the missing resources at the shared base healing
     rate, with a minimum that applies even at full health. Damage neither ends nor extends it; damage lowers the
     health it ends with.
  4. Then the dream phase: the player may wake (0.75 s) or stay asleep. Movement and combat actions stay blocked
     throughout. The dream shop is optional throughout. No new Rest while resting.
  5. Rest and the decision to wake stay under the original controller's exclusive control, also during a hostile
     Control takeover. The owner: "Future takeover mechanics must respect these guarantees."
  - Replaces the earlier Rest's "wake at will" during the recovery (docs/STATS_GROWTH_TARGET.md "Rest and the dream
    shop", dated note). Keeps its slow heal, its dark presentation (now the dream view) and the dream shop.
  - Open: the input, resources other than health, the numbers, the shop's offers.

- **D63 The load audit: the plan (2026-12-30).** The owner asked why the fans are loud whenever checks run and whether
  it harms the computer (ticket QM), then asked for an evidence-based audit, and approved its plan. The record:
  docs/LOAD_AUDIT.md.
  1. QM is done as the audit. The work is QM1 to QM9, in that order. QM1 (measure with the fan in the picture) and QM2
     (the runner records what a run costs) come first, side by side. Before them comes the owner's own step: the
     energy mode on the power adapter.
  2. No check is dropped, weakened or skipped (unchanged from QM). A change to when a check runs is the owner's
     decision, asked by the task that needs it: the record's "The owner's open decisions".
  3. docs/TESTING.md "Machine load" gets its correction and two rules with QM2: a session does not start a heavy run
     beside its own heavy run, and it reads a gate's log instead of running the gate again.
  4. Nothing personal about the owner or the machine goes into a commit. The owner: "make sure nothing personal about me
     or my machine or anything is commited to the branch", "like from cybersecurity perspective". A record holds
     numbers and repository paths. It holds no account name, no absolute path, no raw output of a system tool, no list
     of the machine's apps or processes, and no clock times. F336 lists what older commits hold.
- **D64 The energy mode and the test runs (2026-12-30, after QM1's numbers).**
  1. The energy mode on the power adapter stays Automatic (the owner: "Stay on Automatic").
  2. The suite keeps running fast, and no quiet mode is built. The owner: "if there is confirmed no damage or harm in
     the fast mode and the fast mode does provide valuable meaningful quality testing then im ok keeping fast no quiet
     mode just was bit scared fans went off wasnt sure if laptop was overheating would prefer milder temperatures."
  3. What the owner's two conditions rest on (docs/LOAD_AUDIT.md). The owner can reopen this decision.
     - No harm: no reading confirms it directly. The basis is indirect: macOS reported no thermal pressure in any
       reading, and Apple calls the fans' sound under load normal. The temperature was not read, by the owner's choice.
     - Valuable testing: the deploy needs `npm test` to pass, and a slower run would run the same 1047 tests. An
       estimated 15 to 20 % of the suite's work proves nothing new (finding 11, QM5).
  4. The wish for milder temperatures is served by less repeated work, with no check dropped: QM3, QM5, QM6 and QM8
     (queued). They lower the total heat, not the peak of a run.
- **D65 Combat resources: the direction, and what is tried first (2026-12-30)** (`/design`, from the owner's context
  record and notes). The record: docs/COMBAT_RESOURCES.md. Status: hypothesis; nothing built. The decisions, in short:
  1. The direction is recorded, and the owner tries stamina first through the balance rule file (3 dashes, a slower
     refill), with no code.
  2. The owner's rule for all of it: "ensure this is configurable datadriven so i can try and adjust later if needed".
     Every price, size, refill and limit is data, on the balance rules where it can differ per Pokémon.
  3. Stamina is one continuous bar that the dash and the block share.
  4. One full charge pays for exactly one of the Ultimate, a Break or evolving. Damage taken gives no charge.
  5. Evolving in a fight goes only through Break and costs Candy and the full charge.
  6. Abilities are accents. "Test longer fights (Recommended)": an experiment on the four test lines, off by default
     (FLN).
  - Replaces, when built: STATS_GROWTH_TARGET "Breakthroughs" (the trigger and the price) and "Kit and gating" (the
    pips, the Ultimate, limits from PP); the free hold-F form of pivot Q39. Reopens CONTROL_SCHEME_TARGET's removal of
    the universal block and of reloading. Dated notes are in each record. The free hold-F form stays until then.
  - Keeps docs/VISION.md 5.7: Candy, and the player chooses when to evolve.
  - The specification's own D1 to D56 are RA1 to RA56 here.
  - Tasks: STM, FLN, BKT. Found: F339.
  - *(D85, 2026-12-31: the order turns round. Fight length (FLN) comes first, and stamina waits for it and for the sparring partner. Item 1's trial through the rule file stands.)*

- **D66 Aiming: what the crosshair says, and where a shot gets its distance (2026-12-30)** (`/design TW4`, from the owner's
  context file docs/research/attack-feedback.md). Asked in game terms, with the measurements of docs/tasks/TW4.md. The
  answers as given:
  1. *(Amended by D81, 2027-01-01: red when the attack would hit a visible enemy, also beside the centre.)* Whether the crosshair changes on a clear target: "Yes. Change the crosshair when I'm on an enemy my Pokémon can see,
     my move can reach it and nothing is in the way. Show it with a shape as well as red. A blocked shot gets its own
     shape and is no longer red. An enemy my Pokémon can't see never changes the crosshair."
  2. Aiming just ahead of a flying enemy, where the shot from the Pokémon can pass under it: "When my crosshair is close
     to an enemy my Pokémon can see, the shot uses that enemy's distance. Make the change gradual so shots never swerve.
     Never bend the shot toward the enemy. Measure the miss first." Was offered: the exact point under the crosshair first
     (recommended), or a helper with a switch.
  3. Showing where a thrown or placed move lands: "Yes, but only for thrown and placed moves, and only while I'm aiming
     one. Never a circle that is always there. Build it in the projectile task, not this one, and ask me then how it
     should appear." Was offered: later as its own test (recommended), now with projectiles, or no outlines.
  4. The brief: "Yes, write it up with these answers. Don't start building until the new camera is merged and I've checked
     it."
  - Refines D53 item 5: its three crosshair states stand. Red moves from blocked to a clear target.
  - Keeps D26: natural hiding decides what is drawn. Item 1 gives targeting its own rule, which it did not have.
  - Amends, when TW5 builds it, the 2026-12-02 removal of every aim preview (AR), for thrown and placed moves only.
  - Read with the 2026-12-17 answer "Invisible or fully obstructed targets should not activate the red reticle": an enemy
    whose whole picture is hidden from the player does not count either.
  - Told to the owner: over low cover the new camera often sees an enemy that the shot cannot reach (46 of 58 heroes see
    over a 0.9 m wall halfway to an enemy 10 m away; 43 of those shots hit the wall). D53 item 5 stands: the wall takes
    the hit. The owner judges it in play.
  - Tasks: TW4, TW5, TW7. Found: F340 to F342.
- **D67 An open game that nobody plays (2026-12-30).** The owner's request for QM3 and QM8, as given:
  1. "Fix particle accumulation during pause across ALL particle sources", "Avoid continuously rendering unchanged
     scenes", "Avoid recalculating unchanged shadows and other expensive rendering work where safe", and "Optimize paused,
     hidden, unfocused and idle states appropriately".
  2. The limits: "Do not reduce active gameplay FPS, resolution, graphics quality, simulation accuracy or visual effects to
     achieve these optimizations", and "Preserve intentional menu animations, controller input, audio behaviour, resizing
     and immediate responsiveness when resuming."
  3. The title in use, asked after QM8: "cap the focused title screen at 60 FPS. Keep the unfocused title at 30 FPS and let
     gameplay use the full display refresh rate."
  - This settles what the QM8 row left to the owner for a pause (it stands still) and for a window without the focus.
- **D68 The combat HUD: bars at the bottom centre, status effects above them (2026-12-30)** (`/design`, from the owner's two
  HUD requests of that day). Asked in game terms, with a mockup and the measurements of docs/COMBAT_HUD.md. The answers as given:
  "1A, 2 — above HP, 3A".
  1. The moves stay in the corner. Was recommended: one row with the bars.
  2. The own status effects stand above the health bar, in the look picked on 2026-12-21: "I kinda like the existing look feel of
     the status indicators stuff we have just the positioning maybe need to change". Was recommended: left of the health number.
  3. Two tasks, the HUD first and then the stamina rules, "so that I can evaluate each independently".
  - Also decided by the owner: continuous bars for health and stamina with division marks that follow the real prices; the health
    number stays; a thin row is kept for a later full charge; a general rule for the feet, never one per species; quieter move cards.
  - After the stamina trial, the owner likes that the dash and the Guard share one resource (D65). Stamina is 12 at first;
    each Pokémon may have only the dash or only the Guard; prices and refills stay open.
  - Replaces the place of the own plate in docs/STATUS.md R44a ("L2 Over your Pokémon (adaptive)") and the health and Reflex plates of
    the corner console (2026-11-28), once the owner keeps HC. The look of R44b stands.
  - Tasks: HC, STM. Found: F345 to F347.
- **D69 The game's camera is the one the owner chose in TW3 (2026-12-30)** (task TW3-P; docs/CAMERA.md "The game's camera").
  The owner, after playing preset 9: "this is it lets do it".
  - It supersedes: the shoulder camera of 2026-11-28 with its lens at the eye's height and its 60 % distance (CL-Q4, CL-Q5 and CL-Q8
    as amended then); the rule of 2026-11-18 that props never stop the lens (D61 left both to this verdict); the look limits of
    ±89° (decision E: the view now turns 72° up and 73° down); the lens at the Pokémon's eye as a rule.
  - It keeps: one rule for every body and no adjustment per Pokémon; "I don't want follow-through"; the far bound of 9 m the maps
    are sized for; D26 (natural hiding); D51 (shots fly along the crosshair's line); D61 item 2 (what the geometry does in play
    decides).
  - The testing panel, asked in game terms: "Your camera's sliders only".
  - Tight spaces, after three jumps of 3.4 to 4.4 m in one frame were found in preset 9: "I approve changing how preset 9 handles
    obstructions in tight spaces. Keep its usual framing, field of view, and immediate, precise aiming. When space gets tight,
    ease the camera in before it would jump and ease it back out once there's room. Keep the Pokémon readable and the
    crosshair clear. Avoid automatic turns, aim lag, and revealing opponents through cover." The answer in full:
    docs/tasks/TW3-P.md.
  - The before-and-after clips: "Yes, I approve making the new camera the default." The merge also asked for "a quick human
    playtest with Croconaw: follow the target into the tunnel, then try a dash and a fast turn there. If the player can pick the target
    back up comfortably and the checks and review pass, go ahead and merge into local main. If they keep losing the target, hold
    the merge and tell me where it happens."
  - The see-through, after playing it: "i dont like the see through effect it looks like just burning a hole through the pokemon,
    if pokemon need to become see through should be whole thing". The whole Pokémon fades now, softly. After playing that: "this is
    alot better thanks i like it"; on finding the target again after a dash and a fast turn in the tunnel: "yep could find great!". It
    supersedes preset 9's soft circle. Their words on the older switch hold: "The current
    flashing effect when camera obstruction occurs is distracting".
- **D70 Aiming from the Pokémon: what attacks hit, corners, red, and the pass marks (2026-12-31)** (task TW4, asked before its code
  with the measurements of `scripts/aimmiss.ts`). The questions, the options and the answers in full: docs/tasks/TW4.md "The owner's
  answers". In short:
  1. *(D80, 2027-01-01, replaces "stable": the shape follows the animation.)* What attacks hit: "Use simplified, Pokémon-specific combat hurtboxes that accurately closely approximate each Pokémon's physical
     body. Keep combat hurtboxes separate from movement collision." Stable shapes, not one per sprite frame; one primitive where it is
     accurate enough, several for complex bodies; each unusually wide Pokémon checked on its own. Was offered: keep the body
     (recommended). It is a task of its own right after TW4 ("Own task, right after"): HB. Until then attacks hit today's body.
  2. Corners: "Keep the current centre-line rule for now." "Only introduce extra clearance if playtesting shows the clipping looks
     worse than having otherwise clear shots blocked." The room an attack needs is data of the attack, never one number for all ("Use
     attack-specific collision shapes and dimensions"). Was offered: half the shot's width (recommended). "Make the shot's appearance
     match that behaviour as closely as practical": not done in TW4, a drawn shot keeps its size; it is TW5's (its row).
  3. Low walls: "The wall takes the hit". It confirms D53 item 5 over the same day's "if the crosshair sees past the corner, I can
     shoot past it", which holds at the side of a wall, where the centred camera and the Pokémon see alike.
  4. Red: "Red = clear enemy". It confirms D66 item 1 over the same day's "red currently means 'blocked' [...] keep that meaning".
  5. The pass marks of the brief: accepted with refinements. The preview uses the attack's own path and collision rules; hidden enemies
     change nothing before contact; no downward bias, no automatic lead, no tracking; 3° per 1° is "only a safety ceiling; ordinary mouse
     aiming should stay close to 1:1"; general rules, not only Water Gun's cases.
  - Closes D57's open question (shots and the picture's width) and F241's (a shot's room at corners, until playtesting).
  - *Built by TW4 (2026-12-31).* It supersedes D51's launch along the crosshair's line and CL-Q10's from the eye.
- **D71 The combat HUD is the V2 Split (2026-12-31)** (`/design`). The owner chose the look and the layout of
  docs/tasks/combat-hud/v2/HUD.html: "I am selecting the V2 Split layout as my preferred design direction", "superseding my previous HUD
  layout preferences wherever they conflict", "I want refinement within this direction rather than another complete redesign."
  - Left: the health number, the health bar, the status badges centred above it. Right: Dash, Guard and the moves, with the stamina bar
    under them. The space between them stays free for the Pokémon and its ring.
  - It supersedes, in D68: both bars at the bottom centre, and the moves in the corner. It supersedes the look picks of 2026-12-30
    (docs/COMBAT_HUD.md section 10) where they differ. The look of the status effects stands (docs/STATUS.md R44a T2, R44b).
  - The icon artwork and the final colour values are provisional. Prices, costs and times in the mockup are examples.
  - The map's place: bottom left, smaller. The owner: "smaller map at bottom left". About 180 px at 1080p; above the health group on
    screens with too little room beside it. It replaces the 22-unit place of COMBAT_HUD section 10.
  - An enemy's stamina shows only when it has run out, never as an amount. The owner: "yes only when they are out because they will animate
    slower and visiibly look tired".
  - Next: the V2.1 mockup (docs/tasks/combat-hud/V2.1.md), then a new HC brief. *Done the same day: D73.*
- **D72 Data first: the data standard and its tasks (2026-12-31)** (`/design`; docs/DATA.md;
  docs/research/data-architecture.md). The owner asked for "a consistent, extensible data-driven architecture across this
  project", as "the simplest architecture that provides sufficient flexibility, extensibility, discoverability, consistency, and
  maintainability as the project grows".
  - Tuned values: "Copy changes, with import and export." "I want to tune values during play, see which values I changed, and
    reset one value or all of them." The panel shows "the default, the override and the value the game uses now".
  - "Keep one authoritative source for the default rules. A tuning profile is a named draft that holds only changed values. It is
    never a second source of defaults, and it never ships."
  - "State one fixed precedence: defaults, mode, mods, tuning profile, balance rules. content/balance.txt (D28) stays. If a balance
    rule changes a tuned value, the panel shows this."
  - "'Promote' means: I approve the changes, and you put them in the defaults in a commit."
  - The panel comes in two steps. Before TW5: "search, changed values, reset, copy, import, export and a share link". After TW5: "a
    saved list of named profiles, and compare".
  - Timing: "Build the data foundation between aiming and projectiles". "Where a planned task already replaces a system, put the
    migration in that task." The order is "Added by D72" above.
    *(D85, 2026-12-31: the order is now "The order now" above. The move lab comes before the panel. DA2 and DA3a become smaller, DA4a joins RW, DA4b joins UP, DA5 is parked. The
    standard, docs/DATA.md, stays.)*
  - Format: "Keep typed TypeScript tables with JSON-compatible data and JSON export. Do not add a database, a generic rule engine or
    another storage architecture without a demonstrated need."
  - "Keep gameplay exactly as it is during migration. Document every difference between a setting and actual play. Each one is a
    separate decision for me." They are F360 to F370, each with the task that asks.
  - CLAUDE.md holds six short lines ("Data first") that link to the standard. DA2 adds the search command to the second line when
    it exists.
- **D73 The refined HUD is approved: V2.1 (2026-12-31)** (`/design`). The owner's picks on docs/tasks/combat-hud/v2.1.html, as sent: "V2.1
  picks: 1 on, 2 on, 3 on, 4 on, 5 on, 6 on, 7 on, 8 on; letters Source Sans 3; price line Dash tile scale; prices all; map on; Exhausted on;
  charge off; messages off."
  - The eight changes: a dark band behind each status ring; a cooldown also shows "cannot pay"; the icon dims in every cooldown; a price line
    under each action; Poison as bubbles; letters shipped with the game; long names squeeze; narrow screens fit.
  - "Prices all" (every attack costs stamina) is the mockup's test setting. Which attacks cost stamina stays open (docs/COMBAT_RESOURCES.md).
  - The messages under the aim are off. docs/research/hud-look.md advised them, because the split puts health farther from the aim. HC asks in play
    whether critical health is missed.
  - An approved mockup is not a played HUD: the layout stays a bet until the owner's verdict on HC.
- **D74 The hit shapes: whose, wings, and the owner's check (2026-12-31)** (`/design`, task HB; D70 item 1). Asked with the first
  automatic fit of 12 Pokémon to look at. The answers as chosen:
  1. The player's own Pokémon: "True shape for all". It is hit exactly where an enemy of its kind would be. The limits on its hit size
     (`rules.size.playerRadius`) stay for the body it pushes and touches with. Was offered: a minimum size for the smallest; keep the
     limits on the player's own Pokémon.
  2. *Replaced by D80 (2027-01-01).* Wings that move: "Where wings mostly are": the part that is there in at least half of the animation. Was offered: the whole swing;
     body only.
  3. The check: "Sheet of heroes and wide ones": the 58 heroes and about 25 of the widest others, corrected first, before the code
     changes how attacks hit. Was offered: only in play; all 240.
  - The owner was told that small Pokémon become harder to hit and big ones easier (Water Gun: about 30 % smaller for Eelektrik, about
    47 % bigger for Venusaur). It is judged in play.
- **D75 When a check runs again (2026-12-31)** (`/design`, task QM6; docs/LOAD_AUDIT.md open decisions 3 to 6 and 8). Asked in plain terms,
  with the run log's numbers. The answers:
  1. After a merge with identical content: "Reuse the result". The owner's refinement: "Reuse successful results only when all relevant
     validation inputs are identical. Validate in a clean, isolated workspace so unfinished work from other tasks cannot affect the results."
  2. After a change to documents only: "Reuse the result". "Retain the proposed dependency safeguard. Invalidate results whenever a
     changed file can affect a check or its inputs."
  3. A failed speed check: "Repeat only that one". "Retry only the failed performance check. Control environmental interference where
     practical. Record all measurements. Do not automatically treat a successful retry as proof that the original failure was environmental.
     Distinguish confirmed regressions from inconclusive measurements. Preserve the existing performance budget."
  4. The reviewer's own run: first "Keep it", then changed to "Read the recorded result." "Retain the independent reviewer and all review
     responsibilities. The reviewer must verify that recorded results are complete, valid and applicable to the exact relevant inputs. Run
     additional checks when evidence is insufficient or a specific risk requires investigation."
  5. The play drawn twice: "Do not retain two complete playthroughs by default." "Run the complete gameplay regression test against the
     production build that players receive. Replace the local development version's duplicate playthrough with a lightweight smoke test that
     verifies environment-specific behavior." "Run both complete playthroughs when changes introduce a material risk of environment-specific
     regressions, or when there is insufficient evidence that reduced coverage is safe." "Preserve all existing gameplay assertions and
     acceptance criteria. Retain the ability to run both complete playthroughs when necessary." "Verify that the optimization maintains
     defect detection while reducing execution time and resource consumption."
  6. For all of it: "Retain the ability to force fresh validation. Consider targeted or periodic fresh execution to detect intermittent
     failures and incorrect result reuse where justified." "Preserve all existing quality standards. Prefer the simplest reliable
     implementation. Do not introduce unnecessary infrastructure, complexity or maintenance overhead."
  - Amends, since QM6 landed (2026-12-31): D50 item 3 (the same checks on the staged site: the site keeps them all, the page opened from the disk keeps the
    short form) and the owner's rule of 2026-12-02 that the reviewer reruns `base` (docs/PROCESS.md "Gates").
  - Keeps D63 item 2 (no check is dropped), D49 and D50's budgets.
  - The brief: docs/tasks/QM6.md. The owner asked for the brief first; built on 2026-12-31 on the owner's `/next-task QM6`.
- **D76 Finished work waits for an undisturbed speed check (2026-12-31)** (task QM7). Asked: what happens to finished work when its
  speed check says "disturbed". The owner chose the first of three options and gave its text back as the answer: "The check retries by itself
  and the work merges after one undisturbed result, so no slow build slips in. The cost is that a merge can wait while you play. Pausing the
  game or hiding its tab may be enough, because a paused game now draws nothing; QM7 would measure that."
  - Not chosen: merge with a note and check the speed later; decide later.
  - Beside D75: "disturbed" is said before a check judges, from what other programs do. D75 item 3 is about a check that has judged and failed.
  - Keeps D49's and D50's budgets and D63 item 2 (no check is dropped or weakened).
- **D77 The split HUD is the game's HUD: verdict keep (2026-12-31)** (`/design`, task HC). The owner, after playing `?hud=split`: "I played the
  new split HUD and I love it. My verdict: I definitely want this to be the new way to play, just have some minor comments."
  - On the status effects: "I think the status symbols for character you are playing maybe just need to be little bit bigger so easy to read /
    see". It changes the 34 px of docs/STATUS.md R44b for your own badges only. The size: "B: 42 px", picked from a
    sheet of 34, 42, 48 and 56 px in the game (docs/tasks/HC-P.md "Open questions").
  - On stamina: "stamina i hope is data driven so I can adjust if needed the max amount of the bar". Today the maximum is `dash count` × 4 (a
    balance rule: 3 gives a bar of 12). STM makes it a number of its own.
    When: "Right after those two" (HC-P and HB), so before DA2. The other choices were after the settings clean-up, or later.
    *(D85 item 3, 2026-12-31: "Yes, later". Stamina waits for the sparring partner and for longer fights.)*
  - HC-P: "Build it now, here".
  - Heard, not acted on: "Might have new ideas as time goes on and I experiment with ult charge etc". The charge row's place under stamina is
    kept (docs/COMBAT_HUD.md section 0); BKT is the task that gives the game a charge.
  - Replaces the corner console, kept on 2026-11-28 ("We will keep the new HUD UI/UX"; tasks HU). Promotion: HC-P.
- **D78 The camera adapts to any character by itself; a clear crosshair is tested as an experiment (2026-12-31)** (`/design`, task CC; from
  the owner's play: "some chracters, such as Salamence, can partially or completely obscure the aiming reticle"). The answers as given:
  1. "I want the camera system to be character-agnostic. Its behavior should adapt algorithmically to a character's dimensions, body shape,
     proportions, animations, and vertical movement, without species-specific logic, exceptions, or manually tuned camera offsets. Importing
     a new character should not require bespoke camera tuning."
  2. "Consider future support for 3D character models when evaluating the architecture. Implementing 3D support is outside the immediate
     scope, but core camera decisions should avoid unnecessary dependencies on sprite-specific properties or rendering behavior."
  3. "Yes, write up and queue A, with B as a separate toggle for attacks only. Brief obstruction while being hit is acceptable for this
     first test." A: frame each Pokémon for how it moves. B: fade the whole Pokémon while an attack covers the crosshair.
  4. "Before implementing the experiment, review the underlying camera architecture and discuss your findings and proposed approach with me.
     Treat A and B as candidate solutions to evaluate within that review." The review: docs/research/camera-architecture.md.
  5. "Keep the changes experimental until I've played them and given feedback." To check in play: clearer aim, the camera's height on
     Salamence and Graveler, and whether attack fading distracts.
  6. 2027-01-01, after the review: "Yes, I approve 1a, 2a, 3a and the shared body measurement for the CC experiment. Raise the camera only as
     much as needed and keep it steady. Start with the views from behind and give me a switch to test every side. Use a separate fade only for
     quick, repeated attacks that block the crosshair. Keep both features off by default until I've playtested them. Please include a strafing
     comparison with Graveler so I can judge the extra height." (1a: raise only as far as needed. 2a: from behind first. 3a: quick attacks only.)
  - Keeps D69: one rule for every body, the centred view, no soft circle. Item 1 widens "no adjustment per Pokémon" to every future character.
  - B would change a rule of TW3-P that the owner did not decide (no pose starts the see-through; a D10 choice). Only a kept B changes it.
  - Found: F374. Open: the owner's verdict after playing CC (built 2027-01-01, both features off; docs/tasks/CC.md "Record").
- **D79 Water: one material, wherever it is (2027-01-01)** (`/design`, three rounds on the owner's Water foundation specification, then
  the confirmation: "Confirm the remaining Water design except for deep-water survival eligibility"). Records: docs/elements/WATER.md (the
  design; its decision record has each answer as given), docs/ELEMENTS.md M3 and M10. Status: hypothesis; nothing built. The decisions, in short:
  1. One water amount with a temperature and a place, under the same rules for moves, rain, puddles and ponds. It is never lost or doubled.
  2. Thin water lives on ground cells and flows; a body of water is one record. Pond levels stay fixed at first. The architecture must allow
     filling and draining, and a change of level rebuilds no map.
  3. Immersion slows a body smoothly and within a bound. Wetness and shallow water never do. Deep water costs health; the 8 s to a knock-out is
     provisional.
  4. Who can swim (the owner, the same day: "b"): the species' body decides, and a move can lend it while it is in the move set. Surf and Dive
     lend it fully. Waterfall and Whirlpool stop the health loss, not the slow. The type itself grants nothing (WATER.md section 4).
  5. Electricity needs a connected path of enough water. Nothing jumps between wet bodies. The Electric design sets every limit.
  6. Water takes heat by its amount and temperature. It can weaken a fire, or put out part of it or all of it. A wet material does not ignite.
  7. Becoming wet ends Burn ("wet should also put out the burn condition not sure if that helps"): a switch, for play to decide.
  8. Weather changes damage too: rain ×1.5 Water and ×0.5 Fire, sun the reverse ("Full main-game rule"). All four are provisional. Playtests
     compare the sets.
  9. VISION.md §5.2 is revised in the owner's words: effects may add up when they earn it. "Do not classify weather as a special exception."
  10. Plants regrow by themselves, and faster with water up to a limit. Substances are supported by the architecture and built later.
  11. Wetness shows on the body and in a small indicator of its level, with no countdown. It takes no status place.
  12. The first part to play: depth, immersion and pushes in the range's pond (WD), after the sparring partner.
  - Replaces D58 item 20 and the wetting rule of its item 8 (M3 rule 3). Adds an ending to Burn (D58 item 5). Answers F365.
  - Tasks: WD (new); I4 takes the rest as its design input.
- **D80 What can be hit follows the animation (2027-01-01)** (task HB-V, test 1; the owner's words in full:
  docs/playtests/2027-01-01-hit-shapes.md). "Substantial body parts should be hittable where they appear during the animation, rather than
  where they usually are." HB's fixed shapes are not approved.
  1. Hittable: every solid part, with wings, fins, ears, feet, tails and arms. Not hittable: flames, thin connecting parts, meaningful gaps.
     "Minor discrepancies around body edges, small protrusions and individual pixels are acceptable."
  2. "Proceed with C as the preferred approach for the current sprite-based representation, subject to an architectural review": a few simple
     pieces that follow the picture that is seen.
  3. The limits: the fewest pieces; damage shapes apart from movement and physical collision; "authoritative, consistent combat outcomes in
     multiplayer"; not "dependent on sprite frames or an individual player's camera"; room for 3D models with shapes driven by their animation.
  4. A piece stays with its body part from picture to picture: no detached pieces, no jumps, no unexplained change of the hittable area. Both
     the fit of each picture and the steadiness between pictures are checked.
  5. The architecture is validated before the whole roster is made again. Water Gun's width is not changed to make up for a shape; it is
     judged on its own (F375).
  - The architecture review: docs/research/hit-shape-architecture.md. It proposes one moving 3D body per Pokémon in place of C's shape per side.
    The owner went on with "the moving-body prototype" the same day: HB2.
  - Replaces D70 item 1 where it says "Keep stable body hitboxes rather than making collision follow every sprite frame" and "without making
    every animation change what can be hit", and D74 item 2 ("Where wings mostly are"). The rest of both stays.
- **D81 Red means: the attack would hit an enemy you can see (2027-01-01)** (task HB-V, test 3; the owner's words in full:
  docs/playtests/2027-01-01-hit-shapes.md). "I want the reticle to indicate whether the selected attack could hit a visible enemy along its actual
  resolved trajectory, assuming the enemy remains in its current position. Include valid grazing hits and hits on appendages."
  1. The attack and its prediction use the same hit shapes, geometry, origin, trajectory, range, penetration and obstruction.
  2. What the crosshair says is apart from what a move needs to fire: "Keep reticle feedback separate from target acquisition requirements".
  3. "Do not introduce aim magnetism or reveal hidden enemies."
  4. Hit shapes, the width of shots and the crosshair are three systems, each judged on its own. No hit shape grows to make red come more often.
  5. "Establish reusable rules that apply consistently across current and future attack types, Pokémon, and visual representations."
  - Amends D66 item 1: "when I'm on an enemy" becomes "when the attack would hit an enemy". So a nearer visible enemy that takes the hit is red too.
    Blocked, out of reach, hidden enemies and the shapes stay.
  - Measured: a third of Water Gun's hits on the pictures of Avalugg and Venusaur left the crosshair white. Task HB2 builds it.
- **D82 Electric: energy that travels (2027-01-01)** (`/design`, three rounds, then the confirmation: "Yes, write it up"). Records:
  docs/elements/ELECTRIC.md (the design for all 18 types; its decision record has each answer as given), docs/ELEMENTS.md M12 and "Light",
  docs/STATUS.md section 7.10. Status: hypothesis; nothing built. The decisions, in short:
  1. Electricity travels only through connected conductors: enough water, and metal. A Pokémon never passes it on.
  2. A pulse races along the path where players see it, weakens, and ends at a maximum reach. A jump avoids it. It leaves no charge behind.
  3. A pulse acts on everyone who touches the path, the one who fired it included.
  4. Electricity alone fills static. A full meter is Paralysis, a full stun. A wet Pokémon gains static faster, with the same damage.
  5. Electric Pokémon are never paralyzed. What a full meter gives them is parked in two versions (an automatic burst of speed; the same with a
     risk when overfilled) until every type has its design. Then the owner asks it for each type.
  6. Ground Pokémon take zero electric damage and no static, and absorb what reaches them, so that they protect what is behind them.
  7. Machines run on stored electricity. Both teams can use them, each has a slower way without electricity, and none is the only route.
  8. Only powerful electric moves carry heat and can ignite dry fuel. Light is a value of any move, fire or machine.
  - Adds an exception to S9 (a teammate's direct attack gives static to an Electric Pokémon). Fills in WATER.md W6.
  - The first playable part (the owner, the same day, after the reasons for a small test: "yes I approve"): EP1, the charged pond, after WD. Then EP2, a
    metal strip and one lift.
  - Tasks: EP1 and EP2 (new); I4, ST and DA4b take it as design input. Found: F376.
- **D83 Perception and knowledge: the camera, what a Pokémon senses and what a player knows are three things (2027-01-01)** (`/design`, two rounds on
  the owner's idea and context document, then: "Yes, save the context document as a design record"). Records: docs/PERCEPTION.md (the design, with
  each answer), docs/research/perception-context.md (the owner's document, unchanged). Status: parked; nothing built. In short:
  1. The world makes traces. A sense detects some of them. What a player learned can outlast the sensing, and can be out of date.
  2. Teammates near each other share what they know and what they sense live. Live information is not passed on through a third.
  3. The camera does not change. What only the camera shows makes no detection, no map information, no targeting assistance and no shared knowledge.
  4. Passive sensing of a concealed opponent is approximate or intermittent by default, not by necessity. No sense tracks without limits.
  5. Players can understand what they give away. Not every trace is drawn, and detection is not announced as a rule.
  6. Attack warnings stay, apart from the senses. The status effects keep their own visibility rules for now.
  7. Bots and wild Pokémon follow the same rules eventually. The wider AI change is deferred.
  8. Players are taught that some secrets need certain senses, never where they are or that one was missed.
  - Keeps D26, D60, D61 item 3, D66, D81 and I2c's answer 2. Partly answers row HM. No other decision changes.
  - Task: PN (new, parked). F191 is a dependency.

- **D84 Combat rules: five actions, a block that covers the front, the body meter, and one Major at a time (2027-01-01)** (`/design`, the owner's notes and
  context document, four questions, then: "Yes, write it up, with these changes"). Records: docs/COMBAT_RULES.md (the rules), docs/research/combat-context.md
  (the owner's document, a snapshot from 1 January 2027, unchanged). Status: hypothesis; nothing built. Every number is a starting value. In short:
  1. Strike, Dodge, Grab, Block and Shot are the shared actions. What beats what depends on the distance. The owner: "Dodging past a Block only gets you a
     better angle. Grab is what really punishes a Block." "Don't also make Grab hit much harder, because then Dodge mostly drops out."
  2. "Grab: start at half a win for dodging past a Block, and 1.25 times for a won Grab. Keep both as settings."
  3. A Block covers the front only.
  4. Stamina: "Decide after playing". "Keep the shot price the same and add an on/off setting: shots cannot use the last dodge's worth of stamina." Not a
     shot price of zero: "It makes shots free."
  5. "Body meter plus statuses (Recommended)": hits that shake the body fill one meter that leads to a stun, a hold or a throw. It is the meter planned for
     Stun. Burn, Sleep and the others keep their own.
  6. "Status meters: show one only while it fills. Allow only one major status at a time." Recorded as: one Major runs at a time.
  7. Upgrades, shared or for each Pokémon: "Decide later". The data that describes moves must allow both.
  - The document's own D1 to D23 are MR1 to MR23 here. The owner: "Record D15 (one shared meter) as replaced. Record D16 (separate charges) as reopened, not
    replaced."
  - Changes D60 items 3 and 6 (two running Majors become one). Reopens the shared bar of D65 item 3 until the owner has played. Ends the deferral of grabbing
    opponents (CONTROL_SCHEME_TARGET). Keeps D59's meter for each status effect, D62 (Rest) and D82. Dated notes are in each record.
  - Tasks: none yet. The first fight against one opponent has no row; its brief takes the settings of COMBAT_RULES section 6. STM and ST re-check their
    input when their turn comes. *(D85, 2027-01-01: its row is SP0, with a brief.)*

- **D85 The order of the work: an opponent and new moves first (2026-12-31, written down 2027-01-01)** (`/design`, the owner's answers to the strategy report,
  then: "This is my go to write it up and to queue its tasks"). Records: "The order now" above; docs/research/strategy-report.md (the reasons, the card of each task, the
  evidence); docs/research/move-words-draft.md, docs/research/fault-recipes.md, docs/research/prototypes/. The five questions and the answers:
  1. Do an opponent and new moves come before the rest of the test ground list and River Gorge? **"Yes".** Nothing is dropped. Environment art goes on hold, hit feedback
     becomes a part of the attack pictures, and the sign-off of the test ground moves to stage 6.
  2. May the owner make a new move, ability or upgrade by combining blocks in data? **"Kind of".** The owner wants to flesh it out first and add ideas of their own. **This is a
     direction only; no rule or word is decided.** The ideas get a talk of their own, and RC waits for it. One limit of D72 stays: no data that can express any rule.
  3. Does stamina wait for the sparring partner and for longer fights? **"Yes, later".**
  4. Does the move lab come before the tuning panel of D72? **"Yes".** The panel follows in stage 3, smaller, on top of the lab.
  5. May quick tries in the lab run without a branch, a review and a design talk first? **"Yes".** This is an exception to D17 and D21. Such a message starts with "Lab:", and nothing of
     a try is kept. An idea that the owner wants to keep still goes to `/design`. ML writes the rule into docs/PROCESS.md, CLAUDE.md and the `/design` skill when the lab exists. The owner
     approved those edits. Until then no lab exists, and the exception has no use.
  - **Also settled:** QM5 goes on, then QM9. The owner designs water, ice and the other status effects, one by one, and the plan builds from those designs. The owner goes through the old
    docs of the tile game themself (row X1c).
  - **Not decided.** The report's other proposals are not decisions of the owner: the picture style, protection after a hit, the length of a duel, the warning, one attack at a time, the cost of a
    fall, a step in close attacks, and the first status effects. They stay open until the owner has seen or played the thing (strategy-report.md section 8).
  - **Changes:** the order of D6, D9, D13, D43 item 2 (when the water reactions come), D53 items 1 and 3, D65 (stamina before fight length), D72 (the order of its tasks; the panel's place) and D77 (stamina right after
    the hit bodies). An exception to D17 and D21. Of RL (D56), only the index of decisions is made now. Each has a dated note. Everything else in them stays.
  - **Joined with newer records** (decided without asking, 2027-01-01; where they differ, the newer record wins): HB2 stands where the report says HB (D80). CC is built, and its two
    questions are answered (D78 item 6). WD (D79) and EP1 (D82) take the water push and the charged pond, which the report had given to GW; GW keeps the credit for a push and the cost of
    a fall. SP0 takes its settings from docs/COMBAT_RULES.md section 6 (D84), not from the report. PN stays parked (D83).
  - Tasks: SP0, RC, ML, FX, AP1, AP2, AP3, AN, DF, DEP, SP, MK, GW, RW, FR, EL, UP and FU (new). Found: F381 to F388.
- **D86 Ice: cold that slows, freezes and builds (2027-01-02)** (`/design`, four rounds on the owner's Ice foundation specification and a last check
  after D84, then: "confirmed"). Records: docs/elements/ICE.md (the design for all 18 types; its decision record has each answer as given),
  docs/STATUS.md S2, sections 7.2 and 7.10, docs/ELEMENTS.md M1, M6 and M10. Status: hypothesis; nothing built. The decisions, in short:
  1. Each attack has separate values for damage, cold, Frost, the ice it leaves and push. None is derived from another. The owner: "lean toward buildup
     framework with independently authored contributions, rather than a growing collection of universal restrictions".
  2. Chill is how cold a body is. The colder, the slower it walks, up to a limit. It is not a status effect.
  3. Frost is the meter that leads to Freeze. Light attacks can fill it. A wet Pokémon gains it faster. Heat removes some.
  4. A frozen Pokémon cannot move or act for a limited time. Its ice takes a share of each hit, and breaks when it is used up. Teammates can break or melt
     it safely. Rest ends it.
  5. Each attack leaves surface ice, solid ice or nothing. Ice carries what it can bear. It melts or breaks, and no timer removes it.
  6. Footing on ice belongs to the body, as swimming does. A hovering Pokémon does not slide.
  7. Thick snow hides like smoke. Snowy weather makes everything colder, and gives Ice Pokémon the main games' defense bonus. Both can be switched off.
  8. Ice Pokémon are never slowed or frozen by cold. A teammate's Ice attack brings cold, but no damage and no Frost.
  - **For every Major status effect:** none builds while a Major runs, or in the 2 seconds of protection after a lock ("1 a, for every major status"). This answers one
    open point of D84 and replaces R10's "while at least one of its axes is free".
  - **For every status effect:** the starting amount no longer comes from the main games' chance (S2, D59).
  - **Open:** what a Block stops besides damage. The owner: "2 c (im leaning towards damage part is blocked but not status build up)"
    (docs/COMBAT_RULES.md section 7).
  - **Changes:** S2 (D59), R10 (D60), WATER.md W5 for a frozen Pokémon (D79), and WORLDGEN3D Q21.7 for ice. Each has a dated note.
  - **First playable part** ("4a"): Frost and Freeze on dry ground with Bergmite, after the charged pond (EP1) and after EL (stage 5 of D85). No brief and
    no row: it waits for the owner's word.
  - I4, ST, EL, UP and EP1 take it as design input. Found: F391.
- **D87 Hits you can read first; sound effects as data; the style waits (2027-01-02)** (`/design`, on the owner's brief of 2027-01-01 and three questions). Records:
  docs/research/combat-visuals-brief.md (the owner's brief, unchanged). The diagnosis of the game as it is and the research on other games are drafts in a local folder; task CVR
  checks and files them (docs/research/combat-visuals-diagnosis.md, docs/research/combat-visuals-research.md). Status: CVR, HF and SFX are queued; nothing is built. The three
  questions, and the answers as given:
  1. Do hits you can read get their own small task now, before the hit-body check starts again? **"A now, followed by the broader effects overhaul later."** "Proceed with
     the small task to resolve the immediate readability problems and unblock the hit-body investigation. Retain the comprehensive effects overhaul on the roadmap."
     - "Ensure the temporary visual effects do not introduce architectural limitations or unnecessary rework. Derive combat feedback from the actual combat outcomes."
     - "Treat projectile penetration and stopping on impact as separate gameplay decisions, not purely visual changes." So HF changes no rule of play (F393).
  2. May hits make a sound? **"C, with temporary placeholder sounds."** (C was: "Yes, and you bring the sounds.") "Establish a modular, configurable, data-driven sound effects
     system that allows me to assign, replace, and tune recorded sounds without modifying gameplay code." "Use placeholders for now that fit the cries and grounded lore accurate
     etc, I intend to supply and refine the final sound assets later." "Keep sound optional during visual testing. Combat feedback must remain understandable without audio."
     "Do not modify or interfere with music, adaptive scoring, or any related systems."
  3. May the style task be rewritten so that the owner chooses the basics first? **"C."** (C was: decide after the small task.) "Defer the visual style decisions until the
     small task is complete and I have evaluated its results." "Optimize for the long-term architecture and maintenance modularity robustness etc while implementing and
     validating the improvements incrementally. Avoid unnecessary temporary systems that will require replacement later."
  - **The waiting circle is settled:** HF, then HB-V part B, then FX, then SP. Hit feedback leaves AP2.
  - **What HF builds to stay:** the rules of play report each outcome; one list of outcomes that the picture, the crosshair and the sound read; one table of feedback rows in
    data. The shapes that HF draws are placeholders, and the later work changes their look in the rows.
  - **Not decided:** every look; whether a shot passes through a Pokémon (F393); where the placeholder recordings come from (SFX's question; pivot Q51 stands); whether AP1
    becomes a ladder of smaller choices. D81 stands: red means that the attack would hit an enemy you can see. The research's proposals (an order of priority, principles,
    building blocks, options for the crosshair) are not decisions of the owner.
  - **Not checked yet:** `/design` stopped before the briefs of HF and SFX were checked against the code by a second reader. CVR does it.
  - **Changes:** D85 (the order in stage 1; hit feedback in AP2) and TW6 (its work is HF's). Each has a dated note. F322's redesign is row CV.
  - **Later the same day, on the sounds:** "ill just put in sounds my self later but you need to tell me how long each sound needs to be and what kind of sound you need so I can ask my sound design team to make something so make sure the architecture is plug and play pipeline easy to maintain and documented readable for coders etc clean code software etc". So no placeholder of a third party ships, and SFX has no open question.
    The list for the sound team: docs/SOUND_EFFECTS.md.
  - Tasks: CVR, HF, SFX, CV (new). Found: F393 to F399.

## Item 3: A1 plan (2026-11-22)

For the hero shooter. It replaces `docs/archive/size-extremes-plan.md` "Proposed stage A1", whose loader keyed on stages,
spawn tables, elites, bosses, recruits and regions (all deleted at the pivot). Owner decisions, 2026-11-22: no
single-file variant; the hero pick is one portrait sheet fetched at boot, nothing inlined; the dev roster's "All
Pokémon" portraits load as rows scroll into view; a match starts only when its art has loaded; cries may load on first
use.

1. **Build.** `scripts/build.mjs` writes `dist/art/` from `src/content/art.json`, every name content-hashed: per species
   the atlas PNG, a frame table (JSON), the portrait PNG and the cry (OGG and its MP3 transcode); `heroes.<hash>.png`,
   one sheet of every `PROTOTYPE` portrait; `manifest.<hash>.json`, with each species' file names, credits, licences,
   cry facts and the clip report the Credits table shows. The bundle is given the manifest's and the sheet's names at
   build time. `dist/poke-watch-artifact.html` is no longer written.
2. **Boot.** The manifest and the hero sheet, fetched together. The title and the hero pick need nothing else. Cries
   are registered with their file names and fetched and decoded on first use.
3. **Match.** `startRun` builds the run as today (the pointer lock is still asked for inside the Start click); the sim
   does not step until the match's art has loaded, behind a short loading line. The set comes from the run itself
   (`matchArt`, `src/sim/matchart.ts`, runs in Node): every squad member's whole line, the run's target set, and the
   Raid party's species when the mode holds a point. A test plays the range and a Hold and checks that every species
   that appears, and every form a Breakthrough reaches, is in the set.
4. **Placeholders** only for a species nothing can know in advance (`pokewatch.spawn` and other dev parameters): it
   draws as a placeholder of its size class while its art loads on first sight.
5. **Dev roster.** Each "All Pokémon" row fetches its portrait when it scrolls into view. Its art check reads the
   manifest, not the loaded art.
6. **Music.** The adaptive score's seven MP3s (9.9 MB, about 13 MB as data URLs) leave the page too, as `dist/music/`
   files: the 3 MB budget cannot hold with them inline. They were already fetched and decoded after the audio unlock.
7. **Unchanged.** The sim (no replay hash moves), Node tests and scripts (they keep reading `src/content/art.json`), the
   content build.
8. **Tools.** The page fetches its art, so it no longer runs from `file://` in a plain browser. The tools that open
   `file://` launch Chromium with `--allow-file-access-from-files`. `pokewatch.ready` waits for a `?go=1` match's art,
   and `pokewatch.loading` is true while art is in flight (`cap.mjs` and `range.py` wait on it).
9. **Gates.** `dist/index.html` ≤ 3 MB (the build fails above it); the Pages workflow stages `dist/art/` and
   `dist/music/`; capture parity (the same frames with inline and loaded art); boot-to-title and pick-to-play before
   and after; the Ghostery click cost before and after; no replay hash moves; `range.py` passes.

**Results (2026-11-22, `perf/a1-art`).** `dist/index.html` 1,425 KB (was 26,040 KB); `dist/art/` 976 files,
9.4 MB; `dist/music/` 7 files, 9.9 MB. Beyond the plan: the title's backdrop run draws Charmander, so boot also loads
that one species; the hero pick prefetches the picked hero's line and the mode's species (Start still waits for the
run's real set); the score's MP3s are fetched one at a time at low priority, so they do not crowd out a match's art;
`node scripts/build.mjs --out <dir>` replaces copying the build script for private builds (its art writer is a sibling
module).

| Gate | Before (`main`, `e72ded5`) | After |
|---|---|---|
| Page size | 26.7 MB, 1 request | 1.43 MB; boot fetches 1.77 MB in 6 requests (manifest 242 KB, hero sheet) |
| Boot to title, local http (median of 5) | 1,302 ms | 596 ms |
| Boot to title, 20 Mbps / 40 ms (median of 3) | 12,072 ms | 1,422 ms |
| Pick to play, local, Start 1.5 s after the pick opens | 368 ms | 430 ms (the score still downloading and decoding in the background) |
| Pick to play, local, Start after 6 s | 377 ms | 392 ms |
| Pick to play, 20 Mbps / 40 ms | 365 ms | 435 ms (1,150 ms before the score's fetches were serialised) |
| Ghostery, canvas clicks (`?go=1`, 6) | 0 ms each, no long task | 0 ms each, no long task |
| Ghostery, title clicks (4) | first click 192 ms long task | first click 144 ms long task; without the extension 175 → 134 ms: the game's own first click (audio unlock), not Ghostery |
| Capture parity, 19 scenes, 60 game-canvas frames | | 60/60 identical (a second `main` run: 60/60) |
| Capture parity, 128 page screenshots | | 114 identical; the rest are the camframe `open-*` scenes and one Breakthrough banner, which differ between two runs of the same `main` build too (CSS fades and slides on wall-clock time) |
| Replay hashes | | 10/10 as recorded |
| `range.py` | PASS | PASS (Snorlax dummy 320.9 → 163.9 in both) |

The Ghostery stall itself was already gone after F13; A1 does not change the canvas-click cost.

After the owner's review: a species whose fetch failed is fetched again on the next `ensure()` (a match start, a hero
pick), once per call; first sight does not retry (`tests/loader.test.ts`). F18 closed. Deferring the score was
measured and declined (F19).

## Open follow-ups

From `docs/hero-shooter-pivot.md` §11 unless marked. The queue item each belongs to is in brackets.

### Navigation and performance

- **F1. Enemy stuckwatch episodes: 31 over 217 415 enemy-seconds** [T1, P6; **closed by X1b-3, 2026-12-09:** the tile maps and the tile World went; the navmesh never reproduced it (D7)]. Navigation, not the crowd's placement
  (pivot §11 "Before step 10"): small walkers jam in a staircase-wall notch on Viridian Forest seed 1 (15); walkers at
  the ledge lip above River Gorge seed 3's pocket, the same fault that TRAPs the player 3 times at (−28.6, 16.4) (9);
  the wide field against `moveBody` at a prop corner on Volcanic Ridge seed 3 (1); six single walkers elsewhere.
  Logged, not fixed; `stuckwatch` not re-baselined. Superseded by the overhaul; closed at X1b. **Not reproduced on the
  navmesh (I3, 2026-11-25):** `stuckwatch all 3 --nav navmesh` has no episode at any of the three sites (nor the 3
  TRAPPED player episodes at River Gorge seed 3), with the narrow agent at 5 cells and at the 4 of the review (F77); its own episodes (12 at 4 cells) are in F85. **With the partner on physics (I1b, 2026-11-25):** the 3 TRAPPED player episodes at River Gorge seed 3 (−28.5, 16.5; t 15, 20, 25: ticks 900, 1200, 1500, tile −29,16) reproduce exactly with `--physics rapier`, matched by identity against the flag-off run (`stuckwatch --save`/`--compare`), because F70's exact moves put the partner on the tile path into the pocket; the cause is the enemy crowd at the ledge lip, which moves on the tile World until I1c (owner O2). Owner now (the owner's record, 2026-11-25): I1c, whose gate is stuckwatch with the flags on and no TRAPPED; F1 closes at X1b.
- **F2. perf-sim spike on Totodile seed 1** [P6, before T1's crowd; **closed by X1b-3, 2026-12-09:** the tile shore search went; the navmesh search is bounded (D7)]: ticks up to 18 ms after about 199 s,
  deterministic. The exposure system's pond shore search for enemies knocked into the pond. Within the gate's p95 / p99;
  cache or bound the shore search. Superseded by the overhaul; closed at X1b. **Not reproduced on the navmesh (I3,
  2026-11-25):** with `rules.nav.engine = 'navmesh'` the enemy's shore is the nearest reached navmesh within 16 m
  (`NavBridge.shoreFor`), a search bounded at 289 locate buckets; perf-sim's tick max falls from 17.1 to 1.28 ms (min of
  3; 17.3 to 3.75 ms at I3). The tile path, flag off, is unchanged.
- **F3. 54 `ready` species exceed the frozen habitat profiles** (footprint 0.88 m, eye 1.42 m: Onix, Lugia,
  Wailord…) [6; **closed by X1b-3, 2026-12-09:** the habitat profiles went with the habitat generator (D7)]. Making one a hero re-measures `profilesFor`, which moves accepted layouts. Superseded by the
  overhaul; closed at X1b.

### Balance and design

- **F4. Hold is easy for a ranged hero** since the Bulwark went (Charmander's mean damage taken 60 → 10, lowest health
  171 of 208); every `rules.enemy.behaviourHp` is 1 [T1 or T2].
- **F5. Kit tuning**: `KIT_TUNING` logs Bagon, Graveler, Golem, Magneton, Magnezone and Diglett beside `HERO_KITS`
  [no slot yet].
- **F6. How a Breakthrough chooses a branch** [decision]. Snorunt, Tyrogue, Nincada, Applin, Cosmoem and Sneasel have
  more than one next form, so none is linked and no branching line is a hero. Options: a choice at the Breakthrough, a
  rule by stat or form, or one authored branch per line.

### Tools and dead paths

- **F7. Scene files after the bare-`?go=1` change** [no slot yet]: a bare `?go=1` opens the range arena, so scene
  files whose queries name no map capture the arena, and many still carry dead parameters (`calm`, `level`,
  `autopick`).
- **F8. `tools/perf.mjs` and the `play` phase of `tools/audiocheck.mjs` need a map with a crowd** [2, T1]. Their URLs
  ask for the survivor boss fight, which now opens the training range: their numbers are not comparable with the
  survivor build's. Needs T1's wave or a dev parameter that runs `scripts/lib/crowd.ts` in the page.
- **F9. Survivor leftovers with one caller each** [no slot yet] — **partly closed** (C1, 2026-11-23): `audio.boss()`,
  `portal()` and `pickup()` (only the Maplebrook overworld called them) and the `chest` event (with the chests) are
  gone. Still there: `onBossSpawn` and the `boss` music state (`tools/musiccheck.mjs` drives the climax through it),
  and the `learn` and `stageStart` events (one emitter each).

- **F343. Full folder paths in committed files named the owner's Mac account** — **done** (2026-12-30, the owner's
  request; `chore/no-personal-paths`). Nine lines in six files, all replaced: a path in the repository or beside it is
  relative, any other keeps its last parts after `(outside)/`; no measured number changed. `tools/actorsheet.ts`,
  `tools/benchsheet2.ts` and `tools/watersheet.ts` wrote such paths into their `results.json`; they use `recordPath`
  (`scripts/lib/runcost.ts`) now. Local commit hooks in the shared `.git/hooks` stop a new one in a commit's files,
  file names, message and author. They do not check an automatic merge, and they are not in the repository, so a new
  clone does not have them. The old commits keep the lines: the history is not rewritten. Two sources are left, and
  only the hooks stop them: the `.html` pages of `tools/actorsheet.ts` (in its frames folder), `tools/benchsheet2.ts`,
  `tools/gtsheet.ts` and `tools/plantsheet.ts` hold full paths, so commit the pictures and not the pages; and
  `tools/s2matrix.mjs` and `tools/vsperf.mjs` save a failed run's error text, which holds the build path as typed.

### Found in C1 (2026-11-23)

- **F20. CLAUDE.md lines C1 made stale** — **done** (2026-11-23, owner review of C1): "Modes and mods" says `RANGE`
  runs "with `solo`", and the subsystem-doc list no longer names WORLDGEN (its W4 materials rules are in
  `docs/SYSTEMIC.md`).
- **F21. Camera benches lost their rough-terrain regions** — **closed** (X1b-2, 2026-12-09: `scripts/camaim.ts`, `camstats.ts` and `lib/cambench.ts`'s benches deleted with the tile chase rig; the 3D rig's bench is `scripts/rigstats.ts`, its track in `scripts/lib/approach.ts`). Was **not done** (I2b, 2026-11-27): the three benches are tile-only code, which D8 freezes; the 3D rig's bench is `scripts/rigstats.ts`. X1b deletes them. [I2b]: `scripts/camaim.ts`, `scripts/camstats.ts` and
  `scripts/lib/cambench.ts` run `mode: 'generated'` over stages 0–3 by default; the badlands and frost stages were
  classic regions and are now the handcrafted arenas, so the benches' numbers do not compare with earlier runs. The
  tests no longer depend on that default: `stepAim` and `modeTrack` take an optional worldgen override, and the 9
  restored tests pin their maps (camaim A/C/D, camstability ×3 and the viewsample replay: Cinder Crater for badlands,
  Memorial Ridge for frost, the default locations otherwise; camaim E2: Cascade Lagoon map seed 4, the only habitat or
  location map with a bare 0.5 m step in seeds 1–30; habstate ice ×3: Shrine Gorge). Pointing the benches' own
  defaults at those maps is still open.
- **F22. `SpeciesDef.ability` and `rules.damage.stabAdaptive`** [no slot yet]: only the deleted original creatures set
  `ability: 'adaptive'`; `sim/combat.ts` still checks it on every STAB hit (always false). Left in place (a sim edit
  outside the brief).
- **F23. The habaudit `sim` digest** [next habaudit regeneration]: `scripts/habaudit.ts` no longer hashes chest
  positions, so a fresh run changes the `sim` field of all 24 entries in `docs/habaudit/baseline.json` and nothing else
  (checksum, geometry, paint, nav and the six layout sheets are byte-identical; `main` with only that hash line removed
  gives the same digests, e.g. river-gorge seed 3 `46929314` → `55812614`). The committed baseline is unchanged.

### Found in C2 (2026-11-23)

- **F24. CLAUDE.md's first architecture rule predates C2** — **done** (WS, 2026-11-23): the rule now matches README rule 1 and names `tests/imports.test.ts`. Was: it still reads "`src/sim/` and `src/world/` never import `render/`, …" and does not say that `src/world/` never imports `src/sim/`, the overhaul's `three` / Rapier / recast rules, or that `tests/imports.test.ts` enforces them (README §Architecture rule 1 has the full list). Left alone: CLAUDE.md is outside the brief.

### Found in P5 (2026-11-21)

- **F13. Unlocked clicks paid the Ghostery stall too** [2] — **done** (2026-11-21, `perf/stutter`). The capturing click and every click in the fixed views (no lock) target the canvas, whose third ancestor is `<body>`. The inline `<script>` now removes itself at the end of its synchronous start (`index.html`: `document.currentScript?.remove()` after the bundle, so the bundle's `"use strict"` stays first; the engine keeps the source). Nothing reads the element: no `currentScript`, `document.scripts`, script query or page serialisation in `src`, `tools`, `tests`, `scripts` or the bundle; the deploy copies `dist/index.html` only. With Ghostery, 26.7 MB page: unlocked canvas clicks 0–1 ms (were 103–132 ms), the capturing click no long task (was 121 ms), locked clicks 0 ms (as with the window-capture fix alone). Title-menu buttons never reached `<body>` within three ancestors: 0 ms before and after.
- **F14. Mouse-look gaps** [2, parked by the owner]: the overlay's "mouse look gaps" (a frame with no look movement while the mouse moves) read as judder. A timestamp-based look resampler would add up to a frame of latency; an owner decision, parked.

### Found in A1 (2026-11-22)

- **F15. Page screenshots are not repeatable** [tools, no slot yet]: two `cap.mjs` runs of the same build differ in the
  camframe `open-*` scenes and in DOM layers animated on wall-clock time (the map plaque's slide, the hurt vignette, the
  Breakthrough banner, the HP bar's transition). The game canvas is repeatable (`raw` steps: 60/60). Parity checks
  should compare `raw` frames, or capture mode should freeze CSS animations.
- **F16. The art manifest is 242 KB** [no slot yet]: every species' provenance (SHA-256 per source file, fetch date)
  rides in it for the Credits screen's checksum column. It could move to a second file fetched by the Credits screen.
- **F17. Cries are OGG only** [pre-existing, no slot yet]: the bundle carries no MP3 transcodes (docs/ASSETS.md), so a
  browser without Vorbis (Safari) plays no cries. Unchanged by A1.
- **F18. No Python `playwright` on this machine** — **done** (2026-11-22): `tests/browser/requirements.txt` pins
  `playwright==1.65.0`; setup in `tools/README.md` "Python checks" (a gitignored `.venv`).
- **F19. Fetch the score after the first match's art?** — **declined** (owner, 2026-11-22): about 40 ms of pick to play
  is not worth silent menus; the music keeps playing on the title and hero pick. Measured on `perf/a1-art` (Start 1.5 s after the
  pick opens, same session): pick to play local 445 → 409 ms, 20 Mbps / 40 ms 430 → 391 ms (`main`: 368 / 365). The
  cost: the title and hero pick are silent until the first match starts, and `tools/musiccheck.mjs`, which waits for
  the score on the title, would need to start a match. Not applied. The change is small: `Audio.unlock` creates the
  player but loads it only after an `allowScore()` that `main.ts loadMatchArt` calls once a match's art is in.

### Found in WM (2026-11-23)

- **F25. No water bed** [I1a / I4]: on every map, every water tile's `elev` lies above its surface. The column model has no bed (spatial.ts: liquid down to −∞), so the adapter puts no collider under a liquid, and its volume runs from the bounds floor. Physics needs a bed depth (a rule or generator data) before bodies sink in it. **G1a (2026-11-28):** generated liquids have a real bed (a floor under the volume, `Volume.bed`), kept out of the navmesh; contact is the tile model's rule (D15) through the mesh world.
- **F26. Wall under a deck: two rules** [I1a]: spatial.ts ends a wall column at the deck's underside; World.wallTopAt does not. The adapter follows spatial.ts. This affects 36–55 tiles per River Gorge map, 1 on Shoal Grotto seed 3 and 1 on Cascade Lagoon seed 1.
- **F27. Bare walls are 8 m+ boxes** [G1]: the low ruin and cemetery walls (1.1–1.4 m, stored as bare walls) become full-height boxes, the recorded limitation in docs/SIZING.md "Wall tops". The generators fix it, not the adapter.
- **F28. Adapter gaps by design** [I1a / I3]: every deck is `wood`, rock shelves included (ArenaMap does not say which is which). The stairs wedge between the ramp and its base box is left open; only the range has stairs (2 ramp triangles). No kill volume, because killY comes from `rules.hazards.killDepth`, not from map data. The contest is a marker (a cylinder, not a box). Ice, tides, burning and breaking are run state: colliders carry the prop index as `destructible`, and the model is the map as built. *I1a:* the physics bridge (`sim/physseam.ts`) fills the stairs wedge with query-only hulls, reads ice and chasms from the World, and rebuilds from the live map after a geometry change (F57); the adapter is unchanged.
- **F29. Conformance gate runtime** [tests]: `tests/worldmodel.test.ts` takes about 11 s, mostly map generation and World construction (the adapter itself runs in 14–38 ms per map). *(WM2, 2026-11-25: 12–19 ms per map, the median of 7 runs, against 14–23 ms on main by the same measure.)*

### Found in WS (2026-11-23)

- **F30. 77 column calls pass `GROUND`** [I1b, I1c]: `surfaceAt`, `walkableAt`, `nearestWalkableAt`, `place` and `setNavGoal` calls with no reference height (spawns, relocations, grounded checks, the bot's probes). Each needs a real y on the physics path; that changes behaviour, so it lands behind the physics flag. `grep -rn GROUND src/sim` lists them. **I1c (2026-11-27), the 3D stack only (both flags):** the seam's `surfaceAt` and `supportAt` give every one of these calls Rapier's height at the tile model's layer (the ground for `GROUND`), and `walkableAt`, `nearestWalkableAt` and `place` answer from the navmesh (F83); the calls themselves still pass `GROUND`. Open for X1b: a real y at each call site once the tile model no longer picks the layer. *D52 (2026-12-09): moved to G2a, the first map with stacked spaces (F149); X1b stays hash-invariant on the shipped game and leaves the calls as they are.*
- **F31. World readers outside the seam** [I2a, X1b; **closed**: the render part by X1b-2, 2026-12-09, the sim part by X1b-3 (SimContext.world is the mesh world, read through worldOf; tests and scripts read the mesh world's members); X1b-2's note: the tile stage, `chaseinput.ts`'s probes and the tile chase rig went; the page renderer's remaining world reads are the mesh world's page reads, docs/RENDER3D.md "What the page reads off the mesh world", which X1b-3 decides with the tile World]: render (`renderer.ts` 33 `height` calls, `chaseinput.ts`, `camera.ts`), `ui/ui.ts` and about 1,500 accesses in tests and scripts read `World` directly (`SimContext.world` stays typed `World` on purpose, Q1). Render moves at I2a; the tile tests and gates go with the tile stack at X1b. **Narrowed by I2a (2026-11-27):** the three.js scene reads the WorldModel (through `render/threeload.ts`) and sim state, never `World`; its one tile read is `World.height` for the tile lamps' emitter heights (`render/world3d/tilelamps.ts`, deleted at X1b). The page renderer's reads stay: its tile stage goes at X1b, and the camera's (`chaseinput.ts`, `camera.ts`) move with I2b's rig. *(I2b, 2026-11-27: the 3D rig reads the sim's world seam and the map's model, never `World`; under the flag the page's effect fill still reads `World.height` for decal heights and `ctx.world` for surface states, as the tile path does, until X1b.)*
- **F32. `W.tiles.hazards` and `W.tiles.los`** [I1a]: World copies of `rules.hazards.enabled` and the location maps' "terrain blocks shots" flag, kept as tile extensions so nothing changed. A mesh world has no `los` off state; I1a decides whether the physics path reads `ctx.rules` and drops both.
- **F33. Subsystem docs name the tile World's methods** [X1c]: docs/LOCOMOTION.md, SIZING.md and HAZARDS.md describe `World.moveBody`, `topUnder`, `inRock`, `liquidAt`, `nearestFit` (still accurate: the seam calls them), without the seam names. Rewrite with the 3D docs.

### Found in S1 (2026-11-23)

- **F34. Stepping** [I1b]: Rapier 0.21's autostep climbs a 0.5 m step only above about 4 m/s head-on and rarely at
  45°, and with autostep 0.6 it climbs 0.62–0.78 m. The tile sim climbs any rise up to 0.6 m at any speed and angle,
  and the navmesh (walkableClimb 0.6) will claim the same. The partial fixes and the test matrices are in
  docs/spikes/S1-physics.md §7 "Steps". 0.5 m is not enough: over the 28 map sources of `tests/worldmodel.test.ts`
  there are 227 rises between adjacent walkable tile tops in (0.5, 0.6] m (147 in (0.5, 0.55], 80 in (0.55, 0.6];
  none on the range, River Gorge 14–21 per seed; owner's count, 2026-11-23). Owner (O4): I1b's own step rule must
  climb every rise ≤ 0.6 m for every class at 0.5–9 m/s, head-on and at 45°, and refuse ≥ 0.62 m; G0 keeps generated
  rises out of a dead band below the lowest blocking ledge. **Closed (I1b):** Rapier's autostep is off and our step rule (the roll since I1b's second fix round, F69)
  (`src/physics/controller.ts`) meets the gate: `tests/stepping.test.ts` climbs 0.3, 0.5, 0.55 and 0.6 m for every
  class at every speed and both angles and refuses 0.62, 0.65 and 0.8 m; on the adapter maps' real rises navwalk on the
  flag reaches every mandatory target with every class. The dead band is G0's (WORLDGEN3D Q6).
- **F35. The adapter's render surfaces are not collision-grade at stairs** [I2a, G1]: a stairs tile is drawn as a
  column at the ramp's mid height plus the slope quad, so 0.5–1 m lips stick up through the drawn ramp (the range's
  flight). Physics must build from the colliders; the renderer shows the lips too.
  **I2a (2026-11-27):** unchanged: the 3D scene draws the adapter's chunks as they are, lips included; G1b's builders
  draw from generated geometry.
- **F36. No run or map disposal for physics** [I1a]: an unfreed Rapier world leaks about 1.7 MB of wasm memory (River
  Gorge), and wasm memory never shrinks. `createRun` has no dispose step, and `npm test` builds runs by the hundred.
  This needs a dispose entry point and a flat-memory check in the shared test setup (decision O7). **Closed (I1a):**
  `disposeRun(ctx)` and map changes free the world; `tests/physics.test.ts` asserts flat wasm memory over 50 runs.
- **F37. Determinism coverage** — **closed by the owner** (D47, 2026-12-06: Chrome only; another browser or platform
  becomes a task when the owner raises a problem there). [I1a, before X1a]: shown on macOS arm64 and Linux x64 with V8 only. Firefox,
  WebKit, Windows and the snapshot round trip (D6) are untested (decision O8). **I1a:** the snapshot round trip is in
  `tests/physics.test.ts` (Node, this machine). Firefox and WebKit page runs and Windows are still open, before X1a.
- **F38. The loader depends on wasm-bindgen glue internals** [I1a]: `__wbg_set_wasm`, the import module name
  `./rapier_wasm3d_bg.js` and the extensionless `raw.js`. A Rapier upgrade can break it, so keep the exact pin and a
  load test. The Node path needs Node ≥ 22.15 (`module.registerHooks`). Owner (O1): I1a adds
  `"engines": { "node": ">=22.15" }` and the load test. **Closed (I1a):** both added (`tests/physics-load.test.ts`).

### Found in S2 (2026-11-23)

- **F39. Renderer timings on a lower-end machine** — **waived** (owner, 2026-11-25, D14): S2 decision 1 (WebGPURenderer + TSL, WebGL 2 fallback by its backend) stands without the lower-end-machine condition; measure one if it turns up. Was [owner, before I2a]: S2 measured only an M3 Max, which idles through every scene, and step 4 (the owner on a weaker machine) was recorded as not measured; the WebGPURenderer choice would have reopened if `forceWebGL` missed the budget where WebGLRenderer met it. If a machine turns up: URLs and what to read are in docs/spikes/S2-renderer.md "Step 4". WebGPU needs a secure context (`navigator.gpu` exists only on HTTPS or localhost): copy the `S2_THREE=all` build folder to the lower-end machine and serve it on that machine's localhost, or use HTTPS; the Mac's dev server over the LAN has no WebGPU. The frame budget there stays a proposal until then.
- **F40. WebGPURenderer's output pass** [I2a]: with sRGB output it renders into an RGBA16F target and blits it with the colour transform: one more call and up to +0.9 ms GPU on this GPU when sprites overdraw (an RGBA8 target does not help). Owner (S2 decision 2): a `RenderPipeline` from the start, ending in `renderOutput`; no sRGB in the materials. **Closed (I2a):** one `RenderPipeline` whose final quad applies `renderOutput`, grading, the vignette and the signal composite (`outputColorTransform` off); no separate output blit, no sRGB in the materials (docs/RENDER3D.md "Pass order").
- **F41. The x-ray silhouette shows the player's feet** — **done** (I2b, 2026-11-27): the x-ray discards the rows under the card's anchor (render/three/billboard.ts), so the ground the Pokémon stands on never draws them; the 3D scene only (the tile renderer is frozen, D8). [I2b]: the sprite's lowest rows sit below the adapter's ground surface, so `GreaterDepth` draws them through the ground the Pokémon stands on (both renderer paths). Needs a depth bias or a test that ignores the ground under the subject.
- **F42. TSL churn and typings** [I2a]: renames inside 0.18x (`directionToColor` → `packNormalToRGB`, `PostProcessing` → `RenderPipeline`), `PCFSoftShadowMap` removed in 0.187, and `@types/three` 0.187 rejecting valid TSL calls (the spike casts them to `any`). Owner (S2 decision 6): three pinned exactly, upgraded as its own task with the S2 matrix re-run; I2a brings `tools/s2perf.mjs` and `tools/s2matrix.mjs` into `tools/`. **Closed (I2a):** three and `@types/three` pinned at 0.187.0; `tools/s2perf.mjs` and `tools/s2matrix.mjs` ported to the game page. The typings still reject valid TSL calls (`src/render/three` casts node chains to `any`), and I2a uses one internal (F103).
- **F43. Look of the three.js frame** [I2a]: the spike's frames are paler than the art direction (Lambert, untuned light intensities, three's linear fog instead of `FOG_GLSL`'s squared ramp and veil, the x-ray colours passed through the output transform under TSL). No art judgement was made in S2. **Narrowed (I2a):** the scene now transcribes today's look: binding colours from the old tables, light calibrated so an open top shows its base colour at the map's fixed hour, `FOG_GLSL`'s squared ramp and veil, today's banded sky. Every new look value (ramp, paint, ink, bloom, the hours, the key-to-ambient split) is open: docs/RENDER3D.md "Look values" [owner]. The x-ray colours are I2b's.
- **F44. Creature shadows** — **done** (I2b, 2026-11-27): the 3D scene draws the page's blob-shadow decals (S2 decision 4), gated with their body. [I2b]: billboards can cast card shadows (free under TSL; a `customDepthMaterial` under WebGLRenderer), but a card faces the main camera, so its shadow turns with the camera's yaw. Owner (S2 decision 4): blob decals, as today; the decal work is deferred.

### Found in I1a (2026-11-25)

- **F57. A physics rebuild costs about 16–23 ms** [I4]: a run-time geometry change (a prop burns or breaks, the tide turns, water freezes or thaws) rebuilds the whole physics world at the next query. Re-measured on WM2's adapter (2026-11-25, median of 7 after a warm-up, the bridge's own rebuild): range 16.0 ms (13.9–33.4), River Gorge seed 1 22.7 ms (22.3–24.2). Of that the adapter is 11.1 / 15.1 ms (most of it the render surfaces physics does not read), the extras 0.6 / 1.1 ms, Rapier 2.9 / 6.5 ms. Before WM2's welded surfaces it was 25–50 ms. No replay track changes geometry (one build each, asserted in `tests/physics.test.ts`), so it is in no gate. I4 owns the incremental update (remove and add the changed tiles' colliders), or a model build that skips the surfaces.
- **F58. Sweeps stop up to about 1 cm short** [I4]: Rapier's shape cast stops within its GJK tolerance, a few millimetres before contact (decimetres of t on a grazing approach); rays are exact to f32. Shots with a world radius stop a little before walls on the physics path. Nothing in the replay tracks moves by it. *I1b, narrowed:* the character controller keeps a 1 cm offset from everything, so a cast stopping millimetres short changes nothing it does; the other side of the tolerance did matter: a capsule cast grazing a step's edge on its way down can end 2–5 cm past contact (River Gorge seed 2, Chargestone Cave seed 1). The controller takes a set-down or a step landing only to a pose its capsule fits (an intersection test), backing off by offsets (`src/physics/controller.ts`). Left for I4: shots with a world radius.
- **F59. skipInitialWorld skips a merged box whole** [G1]: on physics a collider containing the start is ignored entirely, on tiles only the start's own tile column (parity D6). Only the camera trace skips (from the partner's chest plane). The mesh world's chunks make it larger; **Narrowed by CL (2026-11-25, WORLDGEN3D CL-Q13):** under `rules.aim.viewSight` the crosshair trace starts at the eye's plane with the skip, and the shot's own sweep starts at the eye point with no skip on both engines, so D6 moves only the aim point T, never whether a shot passes a solid. With the flagged aimbot (CL-Q12, with its harness pull-in) the trace start lies inside a solid on 207 of 3,600 Grotto ticks and 371 of range-swap's (unflagged: 1,360 and 209), and that moves only the aim point. What remains is that aim-point difference, re-measured on the mesh world at G1. *I1b, narrowed:* the controller never uses skipInitialWorld; its casts start from a capsule that touches at most what it rests on and use Rapier's `stopAtPenetration: false`, which lets a shape move away from a collider it starts in contact with and still meets every other. *D51 (2026-12-07): the player's aimed attacks fly along the crosshair's line, so the skip would decide whether such a shot passes a solid. AC closes that for shots (docs/tasks/AC.md).* *AC (done, 2026-12-08): closed for the player's shots. Between the lens and the eye's plane a solid on the crosshair's line stops the shot unless the camera dissolves it there (a prop: `PhysicsWorld.lensPasses`); from the eye's plane the shot's sweep never skips, so a solid containing the trace's start stops it, and the HUD shows it blocked (`tests/crosshairline.test.ts`, both cases). The skip still moves only the aim point T. On the tile World (frozen, D8) no prop is passed. Still open for this row: the eye path's aim-point difference, for the bots at Stage 7A.*
- **F60. The far field** [G1]: the tile columns are infinite (walls and the map edge up, the ground down); physics stops at the model's bounds floor and EDGE_PAD (64 m) above its top (parity D5). Matters only for rays leaving the play space.
- **F61. Concealment volumes and the sight-only kinds** [I4, G1]: the query modes keep shots and sight apart and read each collider's `blocksSight` directly. WM2 added the `concealment` volume kind to the model (WORLDGEN3D Q12.9, Q15.4 `screen`), but nothing writes one until I4 or G1, so physics builds nothing from it yet and nothing blocks sight only. Whoever writes the first one adds it to `PhysicsWorld.build` as a sight-only, query-only piece that sight rays from inside pass (Q12.9).
- **F62. Physics in the replay hash** [I1b]: D2 says physics state is part of the replay hash. I1a's world is static and query-only, a function of the map, so `replayHash` reads nothing from it; I1b's bodies and controllers must be hashed. **Closed (I1b): nothing to hash.** The controller adds no rigid body. Its capsule colliders (collision groups 0, so no query meets them) are set to the body's position before every move, so their stored position is never read before it is overwritten, and Rapier's controller object holds settings only (its computed results are read in the same move). The next tick depends on the sim state alone, which `replayHash` already covers (position, vertical speed, grounded). The snapshot round trip still holds (`tests/physics.test.ts`: the restored world reuses the capsules by handle; the next 600 ticks hash as the original). The first kinematic body (a moving platform, F67) is state a later tick reads, and enters the hash with it.
- **F63. F32 left as it was** [X1b; **closed by X1b-3, 2026-12-09:** W.tiles went; enemy fire meets cover on Rapier everywhere, the hazards switch is rules.hazards.enabled]: the physics path reads `W.tiles.los` (enemy fire on location maps) and `W.tiles.hazards` (chasms are voids only with hazards on) exactly as the tile World does; dropping them waits for the mesh world. The page bundles Rapier's JS always (+249,936 B on `dist/index.html`) and fetches the wasm only with `?physics=rapier`.

- **F64. The physics seam's forwarding costs about 0.05 ms at p95** [I1b]: with the flag on and no crosshair ray, Rapier answers nothing in perf-sim, yet p95 rises 0.674 → 0.728 ms (min of 3): every world call site now sees two receiver types (World and PhysicsSeam) and goes through one more call. I1b moves the movement members to physics anyway; if the forwarding stays, World can hold the bridge and branch in its four ray wrappers instead. **Closed (I1b): World holds the bridge.** The movement members cannot move to physics in I1b: enemies, bodies, the bot's probes and placement call them and stay on the tile World until I1c, and the partner's controller is a resolver of its own (`World.mover`), not a seam member. So `worldOf` returns the World, which branches in `raycast`, `segmentClear`, `solidAt` and `sight` (`PhysicsSeam` stays as a view for `tests/physics-parity.test.ts`). perf-sim 500 --repeat 3 --gate, min of 3, the same machine and session against `main` (25e20ed): flag off 0.685 / 0.940 ms against 0.686 / 0.942 (p95 / p99, no cost from the branches). With the flag on the two do different work, since the partner now moves on the controller and the crowd follows a different path: 0.921 / 1.059 against 0.743 / 1.017 (with `--aim` 0.896 / 1.035 against 0.681 / 0.994). Physics' own share of that is small: mean 0.038 ms a tick, p95 0.097 ms, 3.8 % of the ticks at or above the tick p95 (`--aim`: 0.042, 0.109, 4.2 %). The rest of the rise was not separated from the changed run (no tile run follows the same path to compare with). Before the shoves were summed, one controller move per shove gave p95 2.9 ms (gate FAIL), with physics at 84 % of the slow ticks.
- **F65. Enemy shots and planar player shots still stop on the tile model** [I1c]: with the flag on, only the spatial player shots (`traj` 1, `flyLinear`), beams, aim and sight ask Rapier. Enemy shots (`PK.hostile`) and the planar player shots (`traj` 0: the bot and the fixed views, lob, orbit, boomerang) end on `T.wallAt` and `W.surfaceAt` in `src/sim/effects.ts` (the 0.15 m ground band, the deck node test, `T.los`). I1c owns them, since it moves enemies and bots onto physics and the fixed views retire at X1a; the planar path may go with them rather than move. **Closed by I1c (2026-11-27) on the 3D stack:** enemy shots and the planar straight, homing and boomerang shots end on Rapier (the segment flown each tick, shots mode, every wall's column; docs/OVERHAUL_3D.md "Actors (I1c)"), the enemy shot's ground band on the seam's Rapier height. The planar path stays (the bot fires it until X1a); with one flag alone it is the tile model's as before.

### Found in I1b (2026-11-25)

- **F66. Walking off a ledge** [owner, first 3D playtest; **closed by X1b-3, 2026-12-09:** the tile model and the tick-for-tick comparison with it went (D8); tests/stepping.test.ts keeps the walk-down and fall rule on the controller]: **rule (owner, 2026-11-25, option 1): the tile model's, for every size class.** On the controller a supported body stays supported while the support under its axis drops less than the snap (0.35 m, the tile STICK) plus the tick's gravity: drops up to 0.3583 m are walked down, 0.359 m and deeper are falls (gravity, coyote time, air presses), the same at every speed (docs/LOCOMOTION.md "Resolvers" rules 4–5; `tests/stepping.test.ts` "down (F66)": every class at 0.5–9 m/s from two starts, grounded per tick from the edge as on tiles). The cause of I1b's first cut (every class walked down 0.4 m, Medium to Extra Large 0.5 m, Extra Large 0.6 m) was the capsule's rounded bottom riding the ledge's edge: its contact there reads as a walkable slope until it has ridden 0.3 × its radius down, and the snap then measured the floor under the axis from those lowered feet; the fix decides by the support under the axis, not by the contact, and rolls a falling capsule off the edge instead of landing it there. Open for the playtest: symmetric walk-down (≤ 0.6 m, all classes) to be judged at the first 3D playtest; note that snap drops the full height in one tick. Second fix round: the drops agree with the tile model tick for tick on all 420 walks (the round before: 6 crossings a tick late from Rapier's planar drift, 90 landings a tick early from F70; both 0 now). Two findings on the way: (1) a corner cut across a chasm's corner (navwalk viridian-forest seed 4, Small): the tile body falls one tick and lands back up on the next tile; the capsule, its fall cut by the floor's edges, rolled off them into the chasm, so it now waits on the edge, airborne, when its own next planar move takes the axis over a higher support at or above its feet (docs/LOCOMOTION.md "Resolvers" rule 5); (2) the tile model's first airborne tick (owner: a note here, no number): a Large body walking off a 0.6 m drop at 2 m/s (from x 1.66) moves 1.3231 m in its first airborne tick on tiles, 40 times its travel of 0.0333 m. That is on main today (measured at a749628), not introduced by I1b; the airborne footprint clear of `moveVertical` (`clearLanding` at its new feet) is the likely cause, not traced. Flag on, the same walk's first airborne tick moves 0.1229 m (the roll-off below; F69 has no forward hop and F70's moves are exact), so the controller path does not reproduce it. It ends with the tile model at X1b. ***D8 (owner, 2026-11-25): the tile-parity clause no longer binds after I1b.*** The rule above (the tile model's walk-down, for every size class) stands as I1b recorded it. Later tasks judge walk-down on its own gates, not by matching the tile game, and a test whose only subject is that parity may be retired by the task that improves on it, named in its report, with the reason in the commit.
- **F67. Moving platforms are not built** [I4]: owner O6 (our code carries a body by its support's horizontal delta, never the vertical) has nothing to act on: no system makes a kinematic body before I4. The first moving platform adds the carry to `src/physics/controller.ts` (the support collider's parent body, its next translation minus its translation, horizontal only) and its state to `replayHash` (F62).
- **F68. Rapier controller workarounds** [with F38, any Rapier upgrade]: behaviours of Rapier 0.21 that I1b works around in `src/physics/controller.ts`, to re-check on an upgrade with `tests/stepping.test.ts` and `scripts/navwalk.ts all 5 --physics rapier`: its snap-to-ground set capsules 2–5 cm into a step's edge on tile staircases (ours replaces it); asked to move a capsule resting at its offset even slightly into the floor, it returns no movement at all (supported moves are sent planar); it calls a capsule on a ledge's edge, and a falling one a few centimetres above the floor, grounded (the support and landing are ours, at the axis); its offset cuts a fall that ends a hair above the floor (a fall it met only floors on is resolved exactly, F70); it lets a walking capsule dip up to its offset where two boxes meet (the rest lifts it out); its answers are f32 sums: free moves on flat floor drifted 0.7 mm along and 0.5 mm across over a 3 m walk (free moves now return the desired translation: 0 drift); its 1 cm skin stops a body slower than 0.6 m/s short of a face for good (the roll's plain move); a shape cast's witness and normal are centimetres off along an edge a round bottom barely overhangs (heights come from the touched box's top; the roll-off direction from a ring of support rays); its intersection test reports a capsule over a box top as intersecting at gaps up to its offset (about a third of positions), and its contact query put a capsule 5 mm into a box's vertical edge at +6e-5 m (fits are decided in 64-bit against boxes). Capsules are also never in the broad phase (the world is stepped once, at build): no query could meet them even without their collision groups 0.
- **F69. The step is a hop** [closed, I1b second fix round]: owner's answer (2026-11-25): the roll. Built (docs/LOCOMOTION.md "Resolvers" rule 3): a supported move the controller cut goes the tick's own travel, lifted by the least height that fits; where the capsule fits at its own height the move is plain (the 1 cm skin had stopped slow bodies short of faces for good); the planar carry is the controller's own move at body height with climbable boxes left out, sliding at full radius along anything higher (navwalk volcanic-ridge seed 5: a Large body stepping onto 0.90 m beside a 1.34 m block's corner; chargestone-cave seed 3's Large and Tiny walks pass with the same change, not traced); the carry hop and the ±45° candidates are gone. Measured: the stepping test's roll case over 81,172 controller moves of the step matrices, no tick moves the body further than its own travel along the wish or at all, and on all 240 climbs every one of 6,053 rolling ticks is grounded, goes its whole travel and never sinks. A flight of four 0.3 m or 0.5 m steps on 1 m treads is crossed in exactly the ticks of flat ground by every class at 0.5, 2, 6 and 9 m/s, on both resolvers (ticks, flight = flat: Tiny 696 at 0.5 m/s, 39 at 9; Small 708, 40; Medium 716, 40; Large 740, 42; Extra Large 766, 43); carry beyond the tick's own travel 0 for all 80 runs (the hop: 0.30–0.92 m, flights 20–57 % faster). Not covered: a fall's roll-off of a ledge's edge (F66) still carries a body up to 0.154 m beyond its travel in one tick (Extra Large walking off at 0.5 m/s; 0.114 m at 6 m/s), the one place a tick moves further than its own travel.
- **F70. supportBelow is f32** [closed, I1b second fix round]: owner's answer (2026-11-25): exact unless cut. A move Rapier's controller reports no collision on returns the desired 64-bit translation ("cut" is read from its reported collisions, not by comparing its answer with the wish); `supportBelow` returns a box's f64 top when its ray enters the box from above; the height of what a cast meets is the touched box's f64 top; a fall the controller met only floors on is the tile landing at the exact planar end. Measured: `tests/locomotion.test.ts` "a ballistic body … lands on the support" lands at y === 0 and the tile tests pass 27 of 27 on the flag (with F72's one line); F72's case passes without its line too (all 240 ticks bit for bit: the 7e-9 m came from an f32 answer on the knife-edge tick); the planar drift (F68) is 0 over a 3 m walk at 0.5, 3 and 9 m/s; the F66 pin's 6 late crossings and 90 early landings are 0 and 0; `jumptiming --physics rapier` taps 12 54 96 as on tiles (were 12 53 94). New test: a free walk, fall and take-off return the desired translation exactly, and a flat-floor jump flies the tile arc bit for bit and lands at y === 0 on the tile tick, at 0, 1, 4 and 9 m/s. **For G1:** only boxes are exact. On a mesh (the stair ramps today, all of G1's terrain) the floor height, the contact heights and the fit test are still Rapier's f32 (its intersection test reports touching at gaps up to 1 cm). G1 needs 64-bit triangle versions of all three, not only of the floor height. **G1a (2026-11-28):** on generated maps the floor height, the height of what a cast meets and the capsule fit on a mesh are its triangles in 64-bit (`src/physics/exactmesh.ts`, `tests/exactmesh.test.ts`); adapter maps keep Rapier's answers, so no replay moved. Measured with it: the controller on 34k terrain triangles costs 96 µs per body-tick, 3.5 ms with the f32 fit.
- **F71. Steps measured top to top can chain** [G0 band, X1a; **closed by TW1-R** (2026-12-17, D55): a perched body measures from its feet unless its round bottom rests on a top, and a roll must lead onto a top within the step (docs/tasks/TW1-R.md "Record"); on the shape test ground's rounded parts it walked Pichu onto the 0.85 m log, one roll a tick]: the roll measures a rise from what the body rests on: its feet on its axis support, or, perched higher (its round bottom on a block's edge), that block's top. So a body perched on a low block's edge may roll onto a block up to 0.6 m above that block's top without its axis ever standing on the low block, which the tile model would refuse from the floor. That is how a wide body climbs the location maps' diagonal staircases (navwalk volcanic-ridge seed 1); not seen as an over-climb on the adapter maps (navwalk and stuckwatch on the flag); WORLDGEN3D Q6's band (no rise in (0.50, 0.80) m) keeps it off generated maps.
- **F72. The capsule's height where there are no decks** [closed, I1b fix rounds]: one rule: a body's capsule is its own height on every map, and the height is required (`LocoTick.height`, `BodyMove.h`; no size-class fallback, and a move without a positive height throws). Production callers, all passing `partnerHeight`: `sim/player.ts` (the tick), `sim/enemies.ts` and `sim/bodies.ts` (the shoves, `pushFootprint`), `scripts/stuckwatch.ts` (its escape probe), `scripts/navwalk.ts` (its overlap check). Test inputs (owner, 2026-11-25: input lines allowed, no assertion changed): the tick helpers of `tests/locomotion.test.ts`, `tests/jumpcontrol.test.ts`, `tests/walltops.test.ts` and `tests/stepping.test.ts` give the height the old fallback gave (identical results flag off and on, shown before the fallback was removed), and `tests/locomotion.test.ts` "one body, two callers" gives `partnerHeight` as player.ts does. The old switch existed only because the tile model's `tall` is undefined on maps with no decks; no cost found. With F70 the two-callers case passes with or without its line.
- **F73. stuckwatch on the flag** [I1c]: the escape probe's headings move the partner's capsule through the controller, but its room flood stays the tile lattice's; and the enemies it watches are still on the tile World. **Closed by I1c (2026-11-27):** on physics the room flood's steps move the controller too; the enemies it watches move on the 3D stack with both flags.
- **F74. navwalk on the flag walks only the trainer** [I1c]: the enemy walkers stay on the tile World until I1c, so `--physics rapier` drives the trainer of every size class and skips them; I1c adds them. **Both flags (rebase onto I3, 2026-11-25):** `navwalk all 5 --physics rapier --nav navmesh` (each flag alone 0 failures). The gate with both flags is a known-failure list (owner, 2026-11-25): `navwalk --known tests/fixtures/navwalk-known.json` passes only on the two cases listed there (1 and 3 below), matched by map, seed, space and size class and by how they fail. (1) **Known, not fixed:** viridian-forest seed 4, arena2, Medium, stuck at (−15.90, 17.55): perched on a 0.434 m step's edge beside a 0.934 m block, the roll's climb check measures from the support it rests on (the edge's top, top to top: F71) while its lift is measured from its feet, so the lift never clears the 0.934 m block it may roll onto. Lifting from the support it rests on fixes it, but moves `gorge-hold-rapier`, and is not in (owner, 2026-11-25). (2) **Fixed:** chargestone-cave seed 5, boss1, Extra Large, wedged against a deck's corner at head height (underside 1.72 m above its feet) beside a 0.29 m step: free in every heading away from the corner, stopped only pushing into it; the roll now lifts at its carry's end when a ceiling over the start cuts its lift. (3) **Known, not fixed (owner, 2026-11-25: listed, not to be fixed further):** chargestone-cave seed 5, arena10, Extra Large, stuck at (−14.41, 47.64): perched on a stair's edge (base 1.094 m) with a deck's corner (underside 2.4 m) over both the start and the carry's end, so lifting at the target cannot clear it. It moves freely in every other heading (e.g. (−0.71, 0.71): 0.0997 m, rising); only pushing −x into the corner makes no progress. Tried and not kept: lifting at the target in every case (fails the climb matrix, moves `gorge-hold-rapier`), a glide along head contacts (fails three stepping cases). **The controller limitation behind it [G1a]:** under a deck's corner overhead that cuts the lift, the body gets no slide and makes no progress while it pushes in (Rapier's slide along the down-facing contact goes into the floor, and the roll has no height to climb). G1a tests it on its generated decks, with this case as the fixture that reproduces it: `npx tsx scripts/navwalk.ts chargestone-cave 1 5 --physics rapier --nav navmesh`. **I1c (2026-11-27):** with both flags the enemy walkers walk again, each grounded tick checked by `World.fits`' rule on Rapier (footprint from a step over the feet to the head); results in the I1c row and F118. **G1a (2026-11-28), on generated decks:** the trap cannot be built: emit's point-wise clearance (WORLDGEN3D Q5a) refuses a step under a deck at a clearance inside a body's heights (a 0.45 m step under a 2.00 m ceiling: 1.55 m, Large's range; `tests/worldgen.test.ts`), and the range's low room passes its Large and narrow walkers.
- **F75. Spawns and respawns are put at the tile surface** [I1c, with F30]: the partner's spawn, a hazard respawn and a swap put it at `W.surfaceAt(x, GROUND, z)`, which the adapter's colliders match at tile centres; on a stair ramp the capsule starts inside the ramp (the ramp's height at the centre is below where a capsule rests on it) and its first move lifts it out, 0.06–0.18 m up and along the slope (the range's flight, Tiny to Extra Large). Nothing gated spawns on a ramp. F30's real heights land with I1c. **Closed by I1c (2026-11-27) on the 3D stack:** a spawn, a respawn, a swap and a relocation read the seam's Rapier height, so a body put on a stair ramp rests on it (`tests/actors3d.test.ts` F75, every stair tile of the range at three points).

### Found in I3 (2026-11-25)

- **F76. The Recast build is over the run-start target** [G1, owner]: River Gorge seed 1 through the adapter takes 292 ms median (p95 324) for the three width groups at tile 128 (`scripts/navbench.ts`, M3 Max; 285.7 / 306.4 at I3, before the 4-cell narrow agent): adapter 19, soup 3, tiles 268. WORLDGEN3D Q20.2's run-start target is a curated seed's p95 ≤ 250 ms for everything; G1 measures run start on generated maps, where this number belongs. Why the numbers differ: (a) one group alone is about 135 ms but three are about 285, not 400, because the rasterisation (63 ms) is shared and each group's own stages (filter 4, compact 15, erode 21, regions 14, contours 13, Detour 1 ms) are about 68 ms; (b) perf-sim's 225–276 ms are not River Gorge but its default map (meadow, 112 × 112 m, seeds 1–3; the first build of a process about 40 ms slower, JIT), while per map at seed 1 `navbench all` gives 97 (Tidal Cave) to 298 ms (Forest Cemetery). **The build blocks the main thread**: the sim runs on it, and the bridge builds synchronously inside the first `setNavGoal` after a map entry, so the first tick takes the whole build. Options (not implemented): build during the map-entry load, before the first tick, tile by tile across frames (removes the hitch, not the cost; the sim needs the navmesh before its first answer, so never on wall time); the groups in parallel workers (each about 135 ms alone, so about 140 ms wall with three wasm instances); bake the navmeshes of curated seeds at build time as side files (Detour's tile data; load cost is `addTile`, a few ms, and bytes per map); build only the groups a run's bodies need; tile 256 (with the ledge filter it measured 262 ms of tiles against 304). A run-time change rebuilds 1–2 tiles in about 31 ms, most of it the adapter (F57's shape). Q20.2(b)'s free-seed targets and feature and state caps wait on this number.
- **F77. Neck widths and the narrow agent** [G1a; I1c] — **answered, widen** (owner, 2026-11-25: D14, worded in the review of RP): on generated maps the narrow clear-width rung (WORLDGEN3D Q7's table, 1.10 m) is 1.20 m; G1a pins it with a test that a 1.20 m neck is open to the 5-cell narrow agent at every plan offset and refused to Large. The 5-cell narrow agent stays (`rules.nav.groups.narrow`), and G1a recomputes and lists every number derived from the rung. Why 1.20 m: I3's fixture has a neck open at every plan offset to the cells from 1.18 m (one of 1.17 m shuts at some), and WORLDGEN3D Q6.4's 0.10 m keep-away from Large's 1.32 m footprint diameter allows at most 1.22 m. Unchanged, adapter maps (owner, 2026-11-25): the narrow agent is 4 cells (`rules.nav.adapterRadius.narrow`), so the tile maps' one-tile (1.0 m) necks stay open on the navmesh (`navwalk all 5 --nav navmesh`: narrow 313/313, no `closed` category; at 4 cells the minimum is 0.98 m). I1c re-checks Medium's 6 cm wall overlap at adapter-map necks once enemies leave the tile World; the same 6 cm overhangs a drop's edge (the navmesh keeps the agent's radius, 0.40 m, from it). **I1c re-check (2026-11-27):** see F118 (the enemy walkers on the 3D stack). **G1a (2026-11-28):** pinned (`tests/rungs.test.ts`: a kit-built 1.20 m neck open to the 5-cell narrow agent at all ten offsets, refused to Large) with every derived number listed in docs/tasks/G1a.md; the same measurement shows the 1.50 m Large rung shut to its agent (F145).
- **F78. No detail mesh** [I1c]: a polygon's floor is read from its vertices. Polygon floor against the tile surface on the 28 adapter sources (`scripts/navheight.ts`, every walkable surface on a 0.25 m lattice, 3.0 million narrow samples): at 2 cm cells p50 0.020 m (the cell), p99 0.333, p99.9 0.784, max 1.591 (Viridian Forest seed 1, a terrace polygon); large and xl p99 0.32 / 0.31, max 1.45 / 1.50; 0.22 % of samples over 0.6 m (5 cm: p50 0.050, p99 0.338, max 1.567); the error is the polygon's, not the cell's. Detour's own query reads the same without a detail mesh. With one at 0.6 m / 0.05 m (the generators' defaults): p99 0.144, max 0.749, and the build costs 10–25 % more per map (River Gorge tiles 267 → 311 ms). `rcBuildPolyMeshDetail` at sample distance 0 (`R.buildPolyMeshDetail(ctx, polyMesh, chf, 0, 0.05, detailMesh)`, every map, the range included) fails with `RuntimeError: memory access out of bounds` in the wasm. `locate`'s 2 m layer tolerance absorbs the error and stays under the 2.4–2.9 m deck gaps (tested); it also lets a body in a one-tile pit snap to the lip above it (F85). Owner O2's "ground height from the navmesh polygon" for enemies on physics (I1c) needs the detail mesh and NavGraph reading it (`NavConfig.detail` is a measurement switch today). **Answered by the owner for I1c (2026-11-27, Q2): no detail mesh;** an enemy's height is one Rapier ground ray per moving enemy per tick (S1 O2 as amended). The polygon floor is still what `locate` matches feet against (the 2 m layer).
- **F79. Recast's climb: 2 cm cells** [G1]: resolved in the I3 review (owner, 2026-11-25): `rules.nav.ch` 0.02 m with every vertical count re-derived from its physical size (step 30 cells, Recast's build climb 29, agent heights 48 / 85 / 139, giant 179; cs and radii unchanged; S1 O9's review note). The sim's 0.6 m step stays the authority. Recast rounds span tops up to cells, so one cell under the step never joins a rise over 0.6 m and joins every rise up to 0.58 m at every alignment (`tests/nav.test.ts` "the step boundary", 20 alignments, every group); a rise in (0.58, 0.6] m may be cut and routed round, the known approximation (a rise of exactly 0.600 m is cut at every alignment; none exists on the adapter maps). Census over the 28 adapter sources (`scripts/navrises.ts --group all`; 223 valid rises in (0.5, 0.6] m, S1's 227 counted 4 rises of 0.5 m plus float noise): valid rises joined narrow 176 → 211 (12 not: 4 have water below, 8 in (0.58, 0.6) routed round in 2.1–2.2 m), large 85 → 105, xl 14 → 18; rises over 0.6 m joined 0 of 621 at both (climb 12 at 5 cm would join 31). Build time and memory unchanged (River Gorge 282 ms median against 285; wasm heap 64 MB). Rejected: ch 0.01, because Recast stores a compact span's clearance in 8 bits (`rcCompactSpan::h`, clamped to 255; recastnavigation `599fd0f`), so Extra Large (278 cells) and the giant (357) build nothing; TileCache (unused) keeps a layer's heights in a byte, under 255 cells (5.1 m at 0.02). **G1** validates generated geometry against the physical traversal capabilities (the 0.6 m step, body heights and footprints) and checks the navmesh against those, not the other way round: voxel dimensions are not the gameplay authority, and a generated step in (0.58, 0.6] m costs a detour until G1 or a finer representation answers it; WORLDGEN3D Q6 keeps generated walkable rises at or under 0.50 m (0.50–0.80 m is the step dead band), so that band arises only on adapter maps.
- **F80. Recast's ledge filter is not run** [G1]: its steep-slope rule cut the tile maps' terraced diagonal slopes (Viridian Forest seeds 1–5: 167 navwalk failures with it, 14 without, at I3). The 14 went later and not through the filter: 12 were narrow walks behind one-tile necks, shut by the 5-cell agent and open at 4 (F77); 2 were the trainer, fixed in navwalk (densified routes and the resting bodies as obstacles). What the filter being off allows: on a fixture with a 1 m drop the navmesh's edge is the agent's radius from the drop (0.40 / 0.70 / 0.90 m), and one cell more with the filter; Recast's erosion already treats a drop over the climb as a boundary, so paths come 0.1 m nearer drop edges and no agent's body overhangs one (Medium on the 4-cell agent by 6 cm, F77), and diagonal slopes whose neighbours spread more than the climb stay walkable. G1 re-checks it on generated slopes, which are continuous.
- **F81. Surface states are not navmesh costs** [I4]: the tile flow's weighted field (burning tiles at `burnCost`) has no navmesh counterpart yet; WORLDGEN3D Q21.6 makes surface states nav cost fields. Ice is geometry (a freeze or thaw rebuilds the touched tiles), as on the tile World.
- **F82. Nothing in the sim adds a navmesh obstacle** [I4, I1c]: TileCache-style obstacles exist (`NavWorld.addObstacle`, tested) for I4's temporary objects (Q21.7(b)). `scripts/navwalk.ts` adds the loose rocks as obstacles for the trainer's route (the lattice route stepped round them); enemies do not collide with resting bodies today. **I1c (2026-11-27, owner's Q5):** unchanged: enemies do not collide with resting bodies and nothing adds an obstacle for them; I4 revisits it.
- **F83. Placement stays on the tile World** [I1c]: `place`, `walkableAt` and `nearestWalkableAt` are not among I3's three members, so spawn fit, relocation and rescue still read the tile fields (`place`'s `reach` the tile wide field; `setNavGoal` forwards to keep it current). With the flag on, a spot is fitted on the lattice and judged by `navReached` on the navmesh. **Closed by I1c (2026-11-27) on the 3D stack:** the three members answer from the navmesh (the body's own group, the field-reached part with `reach`) with a fit test on Rapier, falling back to the tile World where the navmesh has nothing within 20 m (counted: `NavBridge.placeFallbacks`).
- **F84. Off-mesh links carry no traversal** [I1b, after X1c]: links route by `needs`, and an agent on one steers to its far end; drops, jumps, ladders and burrows need mechanics (F46). The tile maps write none.
- **F85. stuckwatch on the navmesh** [T1]: `stuckwatch all 3 --nav navmesh` (2 cm cells, 4-cell narrow agent): 14 player episodes (1 pinned, 0 TRAPPED), 12 enemy episodes over 227,908 enemy-seconds (5 cm: 12 / 12 over 207,550; 5 cells: 13 / 18). F1's three faults do not appear. Nine are one site, a one-tile pit on Tropical Lagoon seed 2 (31.5, 4.5): a 1.10 m tile walled north and east, 1.4 m under the 2.50 m plateau on its other sides, too small to keep a narrow polygon; a body that ends up in it (3 Medium Ekans, 6 Small Sandshrew) snaps to the plateau's polygon 1.45 m above its feet (`locate`'s 2 m layer, F78), so it has a route and walks into the face (the tile World gives it none, so flag off it is not counted). The rest: Mt. Moon seed 1 (1 Medium, by a wall, also flag off), River Gorge seed 2 (1 Large), and at 2 cm Mt. Moon seed 3 (2.5, 18.5; 1 Medium Sentret), where Tidal Cave seed 2's 1 Extra Large went. The Mt. Moon seed 3 site is F1's flag-off single walker at the same spot and time (tile flow: Sentret at 2.5, 18.1, t 28): at 5 cm a Sentret stands there with the same navmesh direction (0.04, −1.00, a 0.45 m step down the sim allows) and leaves at t 30, inside stuckwatch's 5 s window, so it is the tile movement fault, not the cell height. No Medium episode is at a neck. Player episodes are crowd oscillations whose sites move with the run.

### Found in G0 (2026-11-24)

- **F45. The camera docs describe a superseded framing law** [CL; **narrowed** by CL, 2026-11-25]: the 3D rig's law is settled and documented (WORLDGEN3D Q15c, CL-Q4 to CL-Q9; docs/CAMERA.md "Direction for the 3D camera"): the lens at eye height, D = 3.5 × the anatomy table's height inside 1.8–9.0 m, the information gate, pull-in and fade I2b's. The framing inputs live in the single framing source (`src/rules/framing.ts` FRAMING), which `CHASE_CONFIG` reads unchanged. What remains: the old renderer's law (back distance from drawn height, up to 14 m) stays in force for the old renderer and docs/THIRD_PERSON.md describes it, until I2b builds the 3D rig on the new law.
- **F46. Traversal kinds the generator assumes** [I1b, owner; mechanics after X1c by the owner's answer B, 2026-11-24]: `climb` and `burrow` are not kinds in `src/rules/traversal.ts`; `fly`, `levitate` and `dive` are reserved with no mechanics. The flight mechanic (fuel, time or a jump count) is the owner's open decision (WORLDGEN3D Q8.2).
- **F47. A recipe's species section has no reader** [owner, T1]: WORLDGEN3D Q14(e) lets a recipe carry a species list or filter (wild and ambient spawns, an allowed roster). Pivot Q9 removed spawn pools, nothing in the sim reads such a list, and `SpeciesDef` has no region or theme field for a filter.
- **F48. No item system** [owner]: the generator emits item-candidate markers balanced between the teams (WORLDGEN3D Q10e); the sim would pick the items per match. Pickups left with the survivor loop.
- **F49. The blueprint and the research reports are not in the repo** — **closed** (owner, 2026-11-25, D14). The blueprint is "Map and Environment Generation Blueprint" (the owner's claude.ai project "map generation", exported 2026-11-24). The claude.ai reviewer checked every quote and departure WORLDGEN3D attributes to it on 2026-11-25, and all match: §7's heightfield per terrain chunk; rule 4 (trimesh only for SDF features); milestone 12 (SDF caves); the zone-graph node set; the phantom-concealment lint; ranked maps as validated bundles; the expert layer; Zod; three style families and shading models; report 1's 150,000 trimesh triangles. WORLDGEN3D is the record. The blueprint is kept in the owner's claude.ai project, not in the repo. Not the source: the Claude Docs artifact titled "Procedural Pokémon World Blueprint" (2026-10-22), an older tile-era document that holds none of the quoted terms; this entry first used that title, taken from code comments in `src/rules/surfaces.ts` and `src/sim/props.ts`.
- **F50. The porting order of the other five habitat recipes** [owner, after G2]: River Gorge is the first recipe in the new format (WORLDGEN3D Q14.10); the order of the rest is not decided.
- **F51. Shots need line of sight from the eye** [CL; **narrowed** by CL, 2026-11-25; turns on at X1a]: built behind `rules.aim.viewSight` (default off). Spatial shots and beams launch from the anatomical eye (after its wall and overhang pull-backs) and their own sweep from there is the check and the HUD's `blocked` (WORLDGEN3D CL-Q3, CL-Q10, CL-Q11, CL-Q13); tested on both engines (`tests/viewsight.test.ts`) and replayed by `range-mewtwo-viewsight`. What remains: switching it on at X1a (a planned baseline change), and the bot onto the spatial path (Stage 7A), which takes the same check. *X1a (2026-12-07): on in the shipped game (`src/rules/shipped.ts`; the `-mesh` scenarios record it). The rule default stays off until X1b; the bot onto the spatial path stays open (Stage 7A).* *D51 (owner, 2026-12-07): superseded for the player's aimed attacks, which land where the camera sees (AC). The eye rule stays for the hero bots (Stage 7A, F275).* *AC (done, 2026-12-08): the shipped game sets `rules.aim.crosshairLine`, which wins over `viewSight` for the player's shots; `viewSight` stays on in `SHIPPED_RULES` for the replay aimbot's lens and pick, and its eye path stays for the bots. `range-mewtwo-viewsight` keeps the eye rule's replay coverage.* *TW4 (2026-12-31): closed. `viewSight` and the eye launch are gone: every aimed attack leaves the Pokémon from its own origin and is stopped by what is on its way (docs/THIRD_PERSON.md "Aiming and attacks").*

### Found in WM2 (2026-11-25)

- **F52. The role of Mt. Moon's crate and fossils** [owner]: the `crate` (0.80 m) and `fossil` (0.45 m) low props have no `PROP_MATERIALS` row, so their colliders take the tile's terrain name (`dirt`) as material, as on main, and the adapter gives them that terrain's role, `soil` (4 tiles on Mt. Moon seed 1; their render tops were terrain-coloured on main too). The brief's prop rule (by material) does not cover them. Options: keep `soil` until G1; call them `cover`; or give them material rows, which changes the sim (props.ts reads the table) and moves hashes. **Resolved by the owner (2026-11-25):** `cover` in the tile adapter (collider, render top, side segments above the ground); the collider's `material` stays `dirt` (F55), no material rows, no sim change. G1 replaces it.
- **F53. The adapter does not read the habitat fallback** [G1]: `meta.requestedSeed` is written equal to `meta.seed` (= `ArenaMap.gen.seed`, the seed asked for), as the brief says. A habitat that fell back records `{ requested, used, why }` in `gen.hab.fallback`, and `m.id` names the used seed; no map source in the tests falls back today. G1 writes the real pair and `seedReason`.
- **F54. Crude roles to replace** [G1, I2a]: the side faces of ground are `cliff`, bridge-plank rims (`wood` ground) included; stairs are `rock` (their terrain is stone); a deck is `floor` on its top, underside and rim (not `trim`); `bed`, `wall`, `roof`, `trim`, `objective` and `hazard` are never written (no bed under a tile liquid, no built walls or roofs in the tile data, vent fields are volumes). I2a (2026-11-27): the renderer resolves every role through the binding, written or not, so G1a's real roles need no render change.
- **F55. `material` is still a string** [G1]: the additive rule kept `ColliderBase.material` as the tile era's string (a `MaterialId` for props, a terrain name for ground). Q16.4's resolved `MaterialId` is therefore not enforced by the type; narrowing it is a `MODEL_VERSION` change for G1, after the `soil` material of Q16.6 exists.
- **F56. Feature nav tiles need I3's tile size** [I3, G1]: `Feature.navTiles` lists navmesh tiles (tx, tz) per state (Q20b), and the tile size is not decided until I3 measures Recast. **Answered by I3 (2026-11-25):** `rules.nav.tileSize` 128 cells (12.8 m) from the model's bounds minimum; a tile's build reads its square plus the widest group's border (12 cells), so a feature's tiles are `NavTiles.tilesTouching` of its footprint (F76 has the size sweep).

### Found in CL (2026-11-25)

From the owner's direction WORLDGEN3D Q15c and the CL grilling answers recorded under it (CL-Q2 to CL-Q13).

- **F86. The anatomy lint becomes a gate** [the task that builds hit bodies from the table, at the latest]: CL ships `src/rules/anatomy.ts` and a report-only lint comparing the table with each sprite's measured outline (drawn top ÷ sim height was 1.09–1.99 over 240 species on `main` 25e20ed, median 1.32). It gets a pass/fail tolerance once the owner sets an expected ratio, no later than F91.
- **F87. A review flag for new species whose sprite contradicts the table** [owner, content]: a species added to the roster whose measured outline disagrees with its table entry (default or override) is flagged for review automatically, not left to the next lint report.
- **F88. Attack origins from the table** [later task]: the table stores named attack origins (`mouth` now; tail, horns, hands later) and nothing in the sim reads them. Since CL-Q10, flagged spatial shots and beams launch from the eye (`rules.aim.viewSight`). What remains: whether a table origin (the mouth or another) becomes the gameplay origin, and the paths still on the muzzle or their own origin (planar casts, melee, `assistSees`). The table's default mouth is 0.6 × the species' sim height up and 0.9 × its footprint forward, the same figures as `rules.aim.muzzle` (which also multiplies `bodyOf().height`); a mouth would not carry `rules.aim.muzzleBy`'s per-move and per-archetype overrides, and per-species or per-shape mouths would move launch points, so reading it is a planned behaviour change. *D51 (2026-12-07): AC draws the player's aimed attacks from the table's mouth. This is presentation only; the gameplay origin stays this row's question.* *AC (done, 2026-12-08): the mouth is the drawn origin of every line attack (`src/render/shotdraw.ts mouthPoint`, the anatomy table's `attacks.mouth`); the sim's origin is the crosshair's line.* *TW4 (2026-12-31): closed. The table's named origins (`mouth`, `hands`, `body`, by body shape, with overrides by species) are the gameplay origins, picked by the move's kind or its own row (`rules.anatomy.origins`, `rules.aim.needs`, `needsBy`).*
- **F89. Postures beyond `stand`** [later task]: the table has room for postures (for example `low`, `swim`, `fly`) that override its dimensions and points; only `stand` is used.
- **F90. Cover, partial cover and concealment from the table's dimensions** [I4, G1]: concealment, cover and exposure should follow each species' shape and posture against environmental geometry, with partial states (Q15c). Today cover is binary per trace.
- **F91. Sim bodies from the table** [owner; its own task or X1a]: hurt heights and dimensions still come from `rules.size` class rows × tilt (`bodyOf`). Moving them onto the table moves replay hashes. Movement collision and navigation stay in class tiers (CL-Q2 direction). *Seen in play (owner, 2026-12-30): Croconaw walks through a tunnel it looks too tall for, and the roof cuts its picture. The body that meets roofs is the class height (Croconaw 1.28 m); the picture's typical head is at 1.56 m and its highest pose at 1.65 m; the tunnel is 1.45 m clear. Over the 240 measured bodies: 191 are drawn over 5 cm taller than they collide, 79 over 20 %. The tunnel admits 145, and 28 of those have the head through the roof (26 of the 55 Medium ones); of the 42 playable ones it admits, 10. The 2.00 m rung admits 202, 17 with the head through; the 3.70 m one 240, 3. The owner wants the general cause fixed, not this tunnel. It moves replays, routes and the maps' clear heights, so it needs the owner's decision (`/design`).*
- **F92. Enemy detection on the same sight origin** [I4, T1]: Q15c asks that concealment apply the same to targeting and enemy detection. `src/sim/enemies.ts` ranged fire checks sight from literals (enemy +0.9 m to player +0.6 m), `assistSees` (`src/sim/aim.ts`) from the muzzle height, and `scripts/lib/aimbot.ts` from +0.7 m.
- **F93. Environmental material properties** [I4, Q16]: Q15c's system separation lists material properties as their own system (vegetation hides without protecting, solids do both). The current flags are `blocksShots` and `blocksSight` per material.
- **F94. Environmental scale** [G1, G2, owner]: Q15c asks for environmental dimensions from believable world-scale proportions and intentional level design, not derived only from size classes. The Q15b cover ladder (1.45 / 2.00 / 3.70 m), the Q7 clear-height rungs for optional spaces, the cover dead-band and Q23.7's "on the ladder" are provisional until this is settled.
- **F95. Tall grass decoration hides small bodies on screen only** [I4]: the `tall` grass prop (and flowers, reeds, lilies) has no `PROP_MATERIALS` row, so neither engine gives it a collider or a sight block, while on screen it can cover a small body. A Q15c consistency gap for the `screen` kind.
- **F96. The low lens and the 0.30 m near plane** — **reported** (I2b, 2026-11-27): the pull-in rule is the 3D rig's (docs/RENDER3D.md "The 3D rig"); Tynamo (eye 0.33 m) fades 2.2 % of the time it moves on the range's 3D track and 56.8 % on River Gorge's (F121). [I2b]: CL-Q5 puts the lens at eye height for every body, down to 0.33 m (Tynamo, on the draft eye fractions), 0.03 m above the 0.30 m lens clearance. I2b reports how often pull-in triggers for the lowest eye on the adapter maps and owns the pull-in rule (CL-Q(d)).
- **F97. Dressing height and the concealment eye band for low eyes** [G1, I2b]: the 0.50 m dressing height (Q15.9, Q17.5) and the phantom-concealment check (Q15.8) were derived for eyes at 0.60 m or higher; eyes now go down to 0.33 m, so dressing with no collider can hide on screen what the sim eye sees and can hit. I2b decides how dressing in front of a low lens is drawn (faded near the lens, or actors drawn through it) — **answered** (owner, 2026-11-27, D16): it fades near the lens (built by I2b: the prop dissolve's near-lens rule, `LensDissolve`, which G1b's dressing materials pass); G1 re-derives the dressing height and the check's eye band for the lowest eye. **Done (G1a, G1b):** the height is the lowest eye less 0.10 m (0.23 m; G1a answer 4); G1b's dressing materials pass the dissolve, and its phantom-concealment lint samples lenses from 0.33 m and bodies from 0.55 m, with no point covered by dressing (scripts/lib/rangelint.ts).
- **F98. The default eye fractions are balance values** [owner, first 3D playtest]: CL-Q6's fractions of sim height by official shape are provisional. The lint report (eye against the drawn picture; who sees over each cover rung) is checked at the first 3D playtest. On `main` 25e20ed, 80 of 240 species have their eye under 0.6 of the drawn picture, and 45 Large and Extra Large species (11 heroes) have an eye within 0.10 m of a cover rung. Whether eyes should follow the drawn height instead of the sim height is decided then, through reviewed override data; the sim never reads the art.
- **F99. The camera distance law is provisional** [owner, first 3D playtest; I2b]: The generator's eye bound (3.21 m) leaves out the authored boss bodies (`SpeciesDef.scale`: Sudowoodo eye 3.72 m, above the 3.70 m clear height; Articuno and Houndoom 3.60 m; Magcargo 2.87 m) are excluded from the eye bound and from the anatomy lint: no mode uses a boss role today. If one returns on generated maps, or such a body becomes a partner, the bound and the clear height are a planned layout change. CL-Q8 sets D = 3.5 × the anatomy table's height inside 1.8–9.0 m, in the single framing source. k and the limits are re-judged at the first 3D playtest (framing, awareness and any advantage at the size extremes). Pull-in and obstruction across body sizes are I2b's. Giants above 2.57 m frame at 9.0 m and rely on pull-in and fade (I2b); if a body taller than 2.57 m becomes a hero, its framing is judged at a playtest. A change to the framing source after G1 (raising the max among them) is a planned layout change, since the generator sizes `camera-clearance` spaces (short side 10.18 m) and the tall-dressing keep-out (9.30 m) from it. CL-Q9: the generator owes nothing more for pull-in and fade; I2b reports the fade rate on G2's map split into moving along required routes and stationary, and if fading while moving on required routes exceeds the adapter maps' 5.5 %, a free arm ≥ 2.0 m both ways along the route axis on required routes is reopened for G2. *(F100, owner, 2026-11-25: I2b reports the rate on the 3D range and G2b repeats it on River Gorge, where the free arm, if needed, applies inside G2b.)*

### Found in I2a (2026-11-27)
 *(I2b, 2026-11-27: pull-in and fade across body sizes on the replay tracks, docs/RENDER3D.md "The 3D rig": Hariyama 4.0 % fading while moving on the range's 3D track, 0 % on River Gorge's; Tynamo 2.2 % and 56.8 %, F121.)*
- **F103. One internal three API** [three upgrade task]: three's `PassNode` renders once per node-frame id, which three
  advances only on its own animation-loop tick; capture mode (`pokewatch.advance`, many frames in one task) therefore
  redrew a stale scene pass. `src/render/three/view.ts` calls `renderer._nodes.nodeFrame.update()` once per drawn
  frame. Re-check it, with `tools/s2matrix.mjs` and `tools/three-signal.mjs`, on every three upgrade.
- **F104. The adapter's side faces are not consistently wound** [G1a]: about a fifth fail an outward test (range 871 of
  4,454, River Gorge 2,889 of 12,074), so world materials are `DoubleSide`. G1a's `emit` writes outward winding; then
  `FrontSide` (and back-face culling in the shadow pass) can return. Revisit both I2a choices together then (owner,
  2026-11-27): world materials are `DoubleSide` (so the shadow map holds both sides of every face) and the sun's shadow
  `normalBias` is 0.08 m, up from S2's 0.03, to clear acne on level ground under a low sun. With outward winding,
  back-face shadow casting (`shadowSide = BackSide`) can replace most of that bias and cure F110's stripes; under
  I2a it removed real shadows (the range's rocks at 7:00) on the mis-wound faces. **G1b (2026-12-01):** generated maps draw `FrontSide` (F148), so three casts their shadows from back faces (its default for a front-sided material); the 0.08 m normal bias and F110's stripes were not re-measured (TD). Adapter maps keep both until X1b. **G1a (2026-11-28):** `emit` writes outward winding for generated maps (`tests/worldgen.test.ts` checks every render face has solid behind it); FrontSide is G1b's (F148).
- **F105. Cinder Crater's vent pools overlap 7 at one vertex** [G1b, owner]: the tile light pools transcribed as lamp
  emitters reach Q20(c)'s overlap bound (≤ 4 at a vertex, as I2a restated it) 7 deep among the crater's vents;
  Chargestone Cave (54 emitters, 2 deep) and Mt. Moon (1) pass. A generated map's `Dressing` emitters meet the bound at
  `dress`; the tile maps' pools go at X1b. **G1b (2026-12-01):** the 3D range writes no emitter (0, overlap 0): it passes the bound. The tile maps' pools are left alone (X1b).
- **F106. Under `?render=three` the frame shows only the world and the creatures** — **done** (I2b, 2026-11-27): every page effect is drawn by the scene from the page's instance lists (docs/RENDER3D.md "Actors and effects"); the fixed views still drive the lens until X1a. [I2b]: decals and blob shadows,
  telegraphs, projectiles, particles, glows, ribbons and the fainting clip are drawn by the page renderer, which
  presents nothing with the flag on. Damage numbers and the HUD (DOM) still show. The fixed views still drive the lens
  (they retire at X1a). F41's x-ray feet show here too.
- **F107. No Settings entry for the renderer** [X1a]: docs/OVERHAUL_3D.md "Migration rules" names `?render=three` and
  a Settings entry; I2a built the URL flag only (G1b's row names the flag). X1a turns it on for everyone.
  **Answered by the owner (2026-12-07, D50):** the entry is a graphics choice, Automatic (the default) or Compatibility
  (WebGL 2), under Settings → Display, saved and applied on reload; `?backend=webgl` overrides the saved choice. X1a
  builds it (docs/tasks/X1a.md scope 3). **Done (X1a, 2026-12-07):** `src/ui/settings.ts` graphicsBackend,
  `tests/settings.test.ts`.
- **F108. Bloom on the WebGPU backend** [owner, before bloom is turned on]: three's BloomNode measured 3.7–9.4 ms of
  GPU time at 1080p on WebGPU against 1.6–2.9 ms on the WebGL 2 backend, the same scene (docs/RENDER3D.md "Budgets"),
  and over the post budget on both. It has about a dozen render passes; the per-pass timestamps may overstate WebGPU.
  `lowpoly` lists bloom at weight 0 (not built). Before a profile turns it on: profile it without timestamps, and
  consider a cheaper glow pass in the registry.
- **F110. Shadow stripes under a grazing sun** [TD; G1a]: below about 15° of key-light elevation (before 7:00 and after
  17:00 on the day path) the shadow map shades level ground in whole-tile stripes; `?shadow=0` removes them. The fixed
  hours (10:00, 22:00) are clear, so nothing ships with them; the running cycle passes through those angles. Back-face
  shadow casting cures it but loses real shadows on the adapter's mis-wound faces (F104), so it waits for G1a's
  winding; slope-scaled bias or fading the key light's shadow below 15° are the other options.
- **F111. The `lowpoly` look sheet** [before G1b, or as part of it; does not hold up I1c] (owner, 2026-11-27): the
  ramp and normal mode, the paint terms, ink and the shadow tint are chosen by the owner from frames. Pass marks are
  written before any capture: tops read apart from sides (Q23.3, the luminance gap between each role's resolved top
  and side tones), `tools/three-signal.mjs` still reads (255, 102, 32), the frame stays within 4.0 ms p95. Tuned on
  the range and River Gorge at 10:00 on one camera pose with a creature in frame: ramp smooth or 3 soft bands × paint
  all 0 or a moderate set × ink off or thin and dark with a low world share, 8 frames per map, in one capture folder
  with a table of variants, marks and pass/fail. Chargestone Cave and the dusk lagoon are hold-outs, not looked at
  until the variants are picked; the picks are then applied and shown on them.
  **Sheet built (2026-11-27, `feat/i2a-look-sheet`): docs/looksheet/README.md**, frames in `docs/looksheet/2026-11-27/`.
  All eight variants fail mark 1 (the sun-facing side sits 3.4–5.7 ΔL\* under its top at worst, the light split
  being outside the grid); marks 2 and 3 pass for all (signals 80 of 80, at most 1.51 ms p95). Waiting on the owner's
  pick, or a change to the grid or the mark.
  **Round 2 (2026-11-27):** bands dropped; a toplint-only sweep first (key share 0.65 / 0.75 / 0.85 × 10:00 / 11:00 ×
  facet tone by plane or locked to orientation; the crushing line declared before the run). Exactly one split
  passes mark 1 for every role without crushing: share 0.65 at **11:00** with facets **locked to orientation**
  (trunk 12.8, cliff 15.6); both are owner calls (the accepted hour is 10:00; the lock is in the lint only). Re-capture
  on 4 variants × 2 poses × 2 maps: marks 2 and 3 pass, mark 1 fails as in round 1. Found and fixed: ink and edge
  light ignored the fog, and the ink pass's depth read the quad's camera (S2's edge pass too). Waiting on the owner.
  **Round 3 (owner, 2026-11-27):** the fixed hour is 11:00 for day maps and caves, facet tone locked to orientation
  (+0.06 tops, −0.06 sides) in the shader and the profile, `tests/looksheet.test.ts` gates mark 1; the ink fix is on
  `feat/i2a-three-scene` as F112. Re-shot at 11:00: all four variants pass all three marks (mark 1 min 12.8 on
  trunk; signals 40/40; at most 1.34 ms p95).
  **Picked and shown (owner, 2026-11-27):** p1i1, in the `lowpoly` profile. On the hold-outs mark 1 **fails on both**:
  Chargestone Cave 6.5 (cliff; the cave split is 0.4) and the dusk lagoon 5.1 (trunk; the moon stands 60° up at
  22:00); no crushing, marks 2 and 3 pass. Reported, not tuned: docs/looksheet "The pick and the hold-outs". Open: the
  cave and night light splits and the night hour [owner]; F113.
  **Cave and night sweep (owner, 2026-11-27):** night moves to 23:00 (the lagoon: 5.1 → 7.8). Key share 0.50 /
  0.55 / 0.65, facet ±0.10 at the best uncrushed share (Chargestone 0.50, the lagoon 0.55), and on Chargestone a side
  jitter of 0.03. Mark 1 per role and shadowed-top L* in docs/looksheet; no variant passes without crushing (closest:
  the lagoon 0.55 + facet 0.10, only trunk under, 10.6; Chargestone 0.50 + facet 0.10, 9.0). Frames on the hold-out
  poses with GPU p95 on both backends. Waiting on the owner's pick. F113 parked.
  **After the sweep (owner, 2026-11-27):** night takes key share 0.55 and facet ±0.10, applied, provisional until
  the owner confirms it by eye (the lagoon: mark 1 10.6 on trunk, the rest ≥ 13.1). Facet ±0.10 is for dim scenes
  only (caves and night, the profile's `paintByLight`); day keeps ±0.06, and the range and River Gorge numbers do not
  move. The side jitter is dropped; cave colours and the cave split (0.40) are unchanged, no cave variant applied.
  Trunk: stumps and logs are standable on 8 of 14 maps (none on the range; wall-prop trunks are not standable today;
  the 3D range is not built), so trunk stays in mark 1, colour unchanged, **waiting on the owner**. Chargestone: a
  key sweep with the ambient held at 0.45 (the lowest keeping shadowed tops ≥ 20), key 0.55 → 0.85 in 0.10 steps;
  at 0.85 every role reaches 12 (cliff 12.4) with no top clipping; frames, scene lightness and GPU p95 in
  docs/looksheet "After the cave and night sweep". **Waiting on the owner** for the night confirmation, trunk and
  Chargestone.
  **Key sweep accepted (owner, 2026-11-27):** night confirmed (0.55, ±0.10). Caves to key 0.85 over ambient 0.45:
  **not applied, stopped** on `tests/timeofday.test.ts` (every open top lit to luminance 1; the split gives 1.30), the
  owner rules on that test; the mechanism is in; under it floor tops clip on the `moon` binding (1.19). Stump and log
  tops take a render-side role `endgrain` (proposed `#d8c09a`); trunk leaves mark 1, endgrain joins it against trunk
  sides (≥ 49.9 everywhere); **G1a's 3D stumps and logs must carry `endgrain`** (a model role there: `MODEL_VERSION`).
  `tests/looksheet.test.ts` gates the dusk lagoon (Chargestone with the split). Frames before/after on Shrine Gorge
  and the dusk lagoon: docs/looksheet "Endgrain". F113 stays parked. **Waiting on the owner:** the endgrain colour
  by eye, and the ruling on the time-of-day test. Then the look sheet is done.
  **Closed (owner rulings, 2026-11-27):** the split is Chargestone's binding's alone (`BINDING_SPLIT`; `moon` keeps
  0.40), `tests/timeofday.test.ts` and RENDER3D "Time of day" amended for it; Chargestone gated in
  `tests/looksheet.test.ts`; Cinder Crater is F114; endgrain catches only stumps and logs on every current map; Mt.
  Moon / Shoal Grotto at 0.40 recorded (mark 1 9.3, ground; shadowed tops 31.1), not tuned. Endgrain ships at the
  proposed `#d8c09a` (the owner's colour line came back unfilled; a one-line change in `ENDGRAIN` if it changes).
  The look sheet is done: docs/looksheet "Rulings and closing checks". **G1a (2026-11-28):** `endgrain` is the 16th model role (MODEL_VERSION 3, the contract test amended as the owner approved); generated stumps and logs carry it; the render-side split stays for adapter maps.
- **F112. The ink pass ignored the fog and read the wrong camera** [found by the owner in the look sheet, fixed on
  this branch, 2026-11-27]: ink and edge-light lines showed through the fog on far blocks (River Gorge, round 1). The
  pass runs after the scene's fog, and inside the pipeline's quad pass the TSL `camera*` nodes are the quad's camera,
  so its view distance was about 0 and S2's ported depth edge used the wrong near and far. Fixed: the pass reads the
  scene camera explicitly; the ink colour is fogged with the scene's curve and colour and edge light fades by it.
  Ink is at weight 0 in `lowpoly`, so nothing shipped showed it. Any later post pass that reads depth takes the scene
  camera the same way.
- **F113. The transcribed dithers at native resolution** [owner; parked 2026-11-27]: the sky's six bands and the vignette's four levels
  are dithered on a 4 × 4 Bayer grid, as today's `SKY_FS` and `VIG_FS` draw them (I2a transcribed both). Today they
  sit on the low internal resolution and are upscaled in pixel steps, so the dither reads as pixel art; the 3D scene
  draws at native resolution (owner, 2026-11-27), where it reads as a 1 px stipple across the sky and a stippled
  ellipse on the ground ("rings on the range grass"). Checked on the range by switching each off: the sky stipple is
  the sky's dither, the rings and the sparse dark dots at the top of the sky are the vignette, and the fog shows no
  banding. Options: keep them; drop the dither (smooth gradients); or dither at a coarser grid. **Closed by TW2
  (2026-12-20; D53 item 2: "Remove the dotted, grainy visual effect"): smooth gradients, the same colours and strength.**
- **F114. Cinder Crater fails mark 1 and the crushing line** [owner, 2026-11-27; before any `volcano` map ships in
  3D]: on the `volcano` binding (day, 11:00, key share 0.65, facet ±0.06) the look sheet's mark 1 is **9.9 (cliff)**
  and the shadowed tops reach **L\* 15.6**, under both lines (ΔL\* ≥ 12, L\* ≥ 20; docs/looksheet "Pass marks").
  Found by the look sheet's last round, unchanged by it; the binding has never been on the sheet. Must be fixed before
  any `volcano` map ships in 3D. Not tuned now (owner).
- **F109. `scripts/dev.mjs` had no recast plugin** [found and fixed by I2a]: since I3 the dev server's bundle imports
  `src/nav/web.ts`'s `.wasm`, which esbuild cannot load without `navWasm`; I2a added it beside the three side file.

### Found in I2b (2026-11-27)

- **F121. The lowest eyes fade often on River Gorge** [owner; G2b]: on the adapter's River Gorge 3D track Tynamo
  (eye 0.33 m) fades 56.8 % of the time it moves (24.2 % standing), against CL-Q9's 5.5 % line; on the range 2.2 %.
  *(With the game's camera of 2026-11-28, which follows at 60 % of that distance: 63.5 % moving, 37.1 % standing, 2.6 %
  on the range.)*
  Its lens sits at its eye (CL-Q4, CL-Q5) and the gorge's 0.25–0.5 m tile steps and slopes stop a 0.33 m arm.
  Generated maps have their own step band (Q6); G2b repeats the report on the generated River Gorge (F100). Options if
  it holds there: a low lens may rise over ground behind it (above the eye, against CL-Q5 as recorded), a shorter
  shoulder for small bodies, or accept it.
  *TW3-P (2026-12-30): the lens is over the head now, not at the eye. On today's range tracks the camera fades Caterpie's body 9.1 % of
  the time it moves and every other body at most 1.7 %. The gorge is G2b's to measure.*
- **F122. Signals near a gated enemy keep today's rule** — **done** (I2c, 2026-12-02): the Raider tag, enemy status (a tint on the body), hit sparks, damage numbers, the fainting clip, ability callouts, reactions and element rings on an enemy the eye does not see follow the gate (owner, answer 1); the 3D view has no threat ring (answer 2). [I2c]: the gate hides an enemy's body and its blob shadow; the
  Raider tag, status rings, hit sparks and damage numbers on a gated enemy, and the off-screen threat ring, keep
  today's rule until I2c gives each signal kind one occlusion rule (Q23.4(c)).
- **F123. The WebGPU backend's live crowd is over the frame budget** [owner, with F108]: 1080p, 240 actors on the
  player, GPU p95 4.18 ms on WebGPU (WebGL 2, the rule's baseline, 3.32). `main` measured 3.13 the same day.
  *X1a (2026-12-07), the release gate's scene (the shipped page, 1080p, 50 Pokémon on the range, the crowd frozen, the
  camera turning; Chrome's new headless mode): WebGL 2 p95 1.90 ms, WebGPU 2.03 ms (reported, never judged).*
- **F124. The tile World's lens probe pulls in more than Rapier's** [X1b deletes it; diagnostic; **closed by X1b-3, 2026-12-09:** the tile World's lens probe went]: on gorge-hold
  (flags off) Tauros fades 57.3 % of the time it moves, on gorge-hold-rapier 3.0 %. The 3D stack is the cutover's
  (X1a); the tile path under `?render=three` with no physics flag is test ground (D8).
- **F125. The x-ray shows through dissolving props near the lens** — **done** (I2c, 2026-12-02): the own silhouette's card writes depth into the signal pass, and the composite draws no block where 4 or more of
  16 pixels are seen through (docs/RENDER3D.md "Signals (I2c)"; the frames: docs/looksheet/2026-12-02-signals, `silhouette-*`). [I2c, look]: where a prop dissolves between the lens
  and the Pokémon, the kept half of its pixels still hides the Pokémon, so the x-ray stipple draws there (a cyan
  checkerboard over the body in the forest capture). Today's rule, transcribed.
- **F126. At eye height the body stands across the crosshair's line** [owner, first 3D playtest; F99]: with the lens at
  the eye and the view 11° down, the body's eye shows about 11° above the crosshair and its feet a few degrees under it;
  only the keep-out's side rule (7° left) holds, never its "below" rule. Judged at the first 3D playtest with the law's
  k and limits.

### Found in GR (2026-11-27)

- **F127. navwalk-3d is the gate runner's critical path** [AU or later; engineering]: `navwalk.ts all 5` with both flags is
  one process of about 1030 s; the full profile's wall time (1268 s) is navwalk plus the alone phase, and every other gate
  finishes inside it. One run per map would cut it to the slowest map, but the known-list verdict and the run-wide
  clipping histogram (F120's measure) would then come in pieces, so the runner would merge them. Measure it against one
  `all` run before it replaces the gate.
- **F128. Two gates exit 0 on a failure** [later; small]: `scripts/checksum.ts` exits 0 when a scenario prints `MOVED` or
  `(not recorded)` (`tests/replays.test.ts` catches both in `npm test`), and `scripts/habplay.ts` sets no exit code. The
  gate runner judges their output (docs/tasks/GR.md); run by hand, a red is read from the text only. Exiting 1 there is a
  gate change, outside GR.
- **F129. The gate runner's reference snapshots** [AU, if it runs many bases]: a snapshot links the checkout's
  `node_modules`, so a base commit with other dependency versions runs on today's; and `.gates/ref/` is never pruned
  (about 62 MB a base commit).

### Found in CR, the camera review (2026-11-27)

- **F130. The 3D rig's lens can end within its clearance beside a rock** — **fixed** (CR, 2026-11-28): the cause was the
  second guess below. After a pull-in the arm eases back out, and the point it had eased to was never tested, so the
  lens could rest with a corner inside its near plane. `Share.set` (`src/render/rig3d.ts`) now moves such a lens on out
  to the first clear point. 0 lenses within the clearance on the wall exercise (seventeen bodies, both stacks; 6 and
  8 ticks before), on the range and meadow grids (34,560 samples), on all sixteen replay tracks (57,616 ticks; the
  first law had 2 on each River Gorge and Cinder Crater track and 35 on Shoal Grotto) and on Spear Sanctuary seed 4.
  Gates: `tests/rig3d.test.ts`, `scripts/rigstats.ts --gate`, `scripts/camlab.ts --gate`. As first written:
  [CR step 6; I2b's rig]: on a 2.3 × 3.1 m grid
  of the range (240 samples, the lens turned 0.37 rad a sample, `tests/riglab.test.ts`), the game's rig at the neutral
  pitch ends with `near()` true on one sample for Charmander (feet 0.3 m south of the rock at tile 46, 60; the lens
  1.4 cm off the rock's corner, 5 cm over its top; back 1.01 of 3.34 m, shoulder 0.30 of 0.94 m), on tiles and on
  Rapier; Tynamo and Hariyama 0. `tests/rig3d.test.ts`'s own grid does not meet the spot. Not diagnosed: a rock is a
  prop, which the lens passes, so either a near-plane ray is refused at the rock's corner or the arm eases out through
  a point its end test never saw. The camera review tests it with the technical gate "the lens and its near plane stay
  out of solids" (docs/tasks/camera-review.md, step 6). The lab's variant adds no such sample.

- **F131. The 3D rig dissolves a Pokémon while it attacks** [CR step 9; owner]: with the lens at the eye's height the
  body stands beside the crosshair, so every frame's right edge counts against the 7° keep-out. The shoulder rule
  (`render/framing.ts reserveCorner`) reserves a combat frame only where it is also taller than the body, which was right
  for a lens over the head. Measured on the lab's ladder (real sprites, level aim, idle, strafes, a hurt frame, the basic
  attack): the game's rig and camera B dissolve Charmander 63 %, Magnemite 75 % (its frame crosses the crosshair),
  Butterfree 50 %, Charizard 75 %, Snorlax 55 %; ten bodies not at all. The lab's closer cameras reserve the widest
  frame of all (attack, shoot, hurt) and none of the fifteen dissolves. Whichever camera is approved needs the rule
  settled (docs/tasks/camera-review.md "The closer framing"). Measured again per sprite state on seventeen bodies (2026-11-28): with the ordinary outline 7° left of the crosshair (the lab's camera T) the idle, walk and basic-attack frames are clear for all seventeen, and the hurt frame dissolves five (Magnemite, Charmander, Butterfree, Charizard 75 %, Snorlax 61 %): being hit ghosts the Pokémon for the frames of the flinch.
  *Closed by TW3-P (2026-12-30, D69): the body stands under the crosshair, and no pose makes it see-through, an attack or a flinch neither (`fadeCard`; 240 bodies,
  `tests/camshape.test.ts`).*
- **F132. Nothing nearer than the side offset can be under the reticle** [owner, with the side-offset decision]: the
  crosshair's line passes the Pokémon at its side offset, so a target nearer than that is never on it: 0.7 m for
  Tynamo, 1.3 m Charmander, 2.8 m Hariyama, 3.4 to 4.6 m for the giants, from the Pokémon's centre (the game's rig and
  the lab's alike). Past it every primary shot lands (320 of 320, four cameras, both launch modes,
  `tests/riglab-aim.test.ts`), but for a band of 0.1 to 0.3 m where the target is beside the muzzle and a fired shot
  misses. *AC (2026-12-08): under D51 that band is closed on open ground. The same scan as `tests/rig3d-aim.test.ts`'s close-range
  test, in 0.05 m steps from the bodies' footprint out to 2 m past the side offset, ahead, with the crosshair on a small
  target (Tynamo, Charmander, Hariyama, Wailord): from the eye, 1 shot of 159 that the crosshair was on missed
  (Charmander); along the crosshair's line, 0 of 159, and the first target hit stands 0.02 to 0.10 m past the side
  offset (0.03 to 0.10 m from the eye). What stays: nothing nearer than the side offset is under the reticle.*
  *Closed by TW3-P (2026-12-30, D69): the camera has no side offset. What a centred camera costs instead: the body hides a strip of
  ground straight ahead (docs/CAMERA.md "Known costs").*
- **F133. Beside a wall a big body's camera jumps by metres in one tick** — **fixed** (CE, 2026-12-06): the lens moves
  as one point and takes the nearest good point (docs/RENDER3D.md "Enclosed places"). In the wall exercise Hariyama's
  largest shift is 1.09 m with 1 hop on tiles and 0.70 m with none on Rapier (2.38 m and 3 before, both), Wailord's
  1.32 m and 1.30 m with 1 hop each (3.19 m and 4). As first written: [CR step 6; owner, with pull-in]: the rig
  hops the lens where its own point is blocked. In the lab's 14.5 s wall exercise (`npx tsx scripts/camlab.ts`) the
  game's rig and camera B move Hariyama's lens 7.2 m in one tick (5 jumps over 1 m) and Wailord's 6.7 m (3); bodies up
  to Charmander's size never over 0.41 m. The closer cameras jump less far (4.7 and 3.1 m), about as often. Same on
  Rapier.

- **F134. A sprite is drawn too tall under a raised lens that aims level** [owner, with the choice between T and G; render]: the billboard shaders stretch a card by 1 / cos of the elevation it is seen at (`render/framing.ts billboardStretch`, up to 1.6), which is right when the view looks down at it and wrong when the lens is above it and the view is level (an upright card is then not foreshortened at all). In the lab's camera G (the lens over the head at 60 % of B's distance) Charmander is drawn 1.27 times its height at level aim and 1.5 times at the resting aim, and the big bodies reach the 1.6 cap; the taller card also lifts the pivot, so the crop grows twice. Without it G would crop Charmander's standing frame about 13 % instead of 35 %. A stretch by the view's pitch instead of the lens's elevation would fix it for every card; it changes how every sprite is drawn from above, so it is the owner's (docs/tasks/camera-review.md "The revised closest").
- **F135. The move buttons cover part of the player's own Pokémon in the closer cameras** [owner: HUD layout revisit]: the strip's top edge is at 0.919 of the frame's height. Share of the standing sprite's height behind it at level aim, the seventeen ladder bodies: old B closest 0 to 13 %; camera T 0 % but Celesteela 12 % and Eternatus 11 %; camera G 6 to 17 % (on top of 9 to 77 % off the bottom of the screen); camera G with the crop limit 0 to 23 %. The table is in docs/tasks/camera-review.md "The revised closest". The owner will use it when the HUD layout is revisited.
- **F136. A very wide sprite stands close to the frame's left edge in the game's camera** [owner: framing]: at level aim Eternatus's ordinary outline is 0.5° inside the left edge and Diglett's 2.5° (most bodies: 4° or more). The `wide` number (0.9 × the drawn width) was tuned when the camera stood at 50 %. Two ways, both data: raise `FRAMING.law.wide` for every body, or give these two a row in `FRAMING.lawOf`. Not changed: where a Pokémon stands on screen is the owner's to judge. *Closed by TW3-P (2026-12-30, D69): the body stands in the middle, and `FRAMING.law` and `lawOf` are gone.*
- **F137. The replay tracks' aim bot frames from the far bound** [engineering; with X1a]: `scripts/lib/aimbot.ts` puts its lens at `cameraDistance` (the far bound) behind the eye with a fixed 1.25 m shoulder, "a test value only". The game's camera follows at 60 % of that. Moving the bot to `followDistance` moves the `-viewsight` and `-3d` replay hashes: one named re-record. **Done (X1a, 2026-12-07):** the lens at `followDistance` with the size class's assumed outline (`classOutline`, as `scripts/rigstats.ts`); `range-mewtwo-viewsight` re-recorded (its end hash). The `-3d` pair did not move: they run without `rules.aim.viewSight`, so the law lens is never taken there.
- **F138. Rooms are sized for the far bound; the camera uses 60 % of it** [owner, with G1a: a map rule]: `cameraClearance` (short side 10.18 m, keep-out 9.30 m, ceiling 3.66 m) is unchanged and holds the camera (a test). Sizing rooms for the closer camera would make them smaller and is approved separately, after the largest body is tested in a measured doorway, corridor and low combat room (the camera review's step 8, not done). *TW3-P (2026-12-30, D69): the camera now follows at a distance that comes from the body's size, up to the 9 m far bound for the biggest. The clearances did not move, and the largest bodies use them in full: smaller rooms would press their camera in. The lens stands over the head now: above the 3.66 m ceiling figure for 25 of the 240 measured bodies in the open (Stakataka 5.82 m), and it goes down under a lower roof.*
- **F139. The old HUD goes with the tile game** [X1b; **closed** by X1b-2, 2026-12-09: the move strip, the control hints, `?hud=`, the HUD lab's `Y` key and the classic reticle deleted; the console is the HUD]: the console is the 3D game's HUD (owner, 2026-11-28). The old layout (the move strip, the corner card, the control hints: `src/ui/ui.ts`, `layout` `classic`), the `?hud=` parameter, the HUD lab's `Y` key and the classic reticle (`src/ui/reticle.ts`) are kept only because the tile game draws them. X1b deletes them with it.
- **F140. Two browser gates started together can break each other's first page load** [done: testing audit F175, 2026-12-02: browser gates run one at a time, `tests/gates.test.ts`]: in `npx tsx scripts/gates.ts --profile render` the signal check and the merge check launch headed Chromium in the same second; the signal check's first navigation was "interrupted by another navigation to about:blank" and it printed "0 of 0 ok" (2026-11-28, once in one run). Run alone on the same build it passes 10 of 10. Either stagger the browser gates or have the tool retry its first load.

### Found in EG (2026-12-02)

- **F180. The rocks' drawn edges sit up to 0.1 m inside their collision** [open, G0b step 1]: a range rock's proxy (1.6
  by 1.2 m, `src/rules/archetypes.ts`) is exaggerated by `rules.gen.exaggeration` (1.25) and rounded up to an even count
  of 0.25 m cells (`src/world/gen/build.ts`): its collider is 2.0 by 1.5 m. The renderer facets that box within ±0.1 m
  (the archetype's tolerance, `src/render/world3d/solid.ts` `pieceOfBox`) and cuts its top edges and corners, so a body
  may stand where the drawn top is cut away by up to 0.1 m, and falls only when its axis passes the collision edge. Not
  a movement fault (EG measured it: standing and walking on the top never drift). Natural shapes with matching
  collision are G0b's (docs/NATURAL_ENVIRONMENTS.md question 1); EG changed no collision.
- **F181. Rolling off an edge can still move a body back up to 0.22 m in one tick** [**closed by TW1** (2026-12-17): the
  cap is built, `rules.physics.controller.step.rollOff` 0.05 m a tick, a first value; the owner tunes it after the walk;
  TW1 also found the roll-off's length was wrong where a wall stood beside the path (up to 0.80 m in one tick) and fixed
  it; docs/tasks/TW1.md "Record"; was: open, needs play; D30 "avoid abrupt or unnatural backward displacement"]: when the ledge catch does not ride (the wish points away, or the rule is
  `rollOff`), LOCOMOTION rule 5 carries the falling body clear of the edge by the least shift that lets the fall go on:
  over a few ticks, the largest single tick 0.22 m (Extra Large, 6 m/s run-up). A cap per tick (a ledge rule number)
  would smooth it; the owner plays first. *JL (2026-12-06): with the catch's `rise` at 0.1 m (D45), a near miss deeper
  than that rolls off instead of being caught, so this roll-off happens more often now; the walk is the check.*
- **F182. The landing glide can carry a body off a small top** [answered by BR, 2026-12-03: `acceleration` per Pokémon in the balance rules, docs/BALANCE_RULES.md; the value itself is the owner's to play]: with no input after landing, a body glides
  its speed ÷ `rules.player.groundAccel` (16/s): 0.26–0.28 m at run speed, as on flat ground. On a rock top 1.5 m deep
  a landing near the far side glides off it (Tauros on rock-1, its axis 0.4 m from the face at the jump, EG's probe). A feel value: BR makes
  it editable per Pokémon.
- **F183. Balance rules should reach the ledge rule** [closed by BR, 2026-12-03: `ledge catch`, `ledge rise`, `ledge intent` in the balance rules]: D30 asks for edge catching per Pokémon. Today a
  Pokémon gets its own rule from a `ledge` template row in `rules.locomotion.templates` listed in its
  `SPECIES_OVERRIDES[id].traversal` (which replaces its derived rows), and every other body reads
  `rules.locomotion.ledge`. BR's parameter registry should carry `catch`, `rise` and `intent`.

### Found in VR (2026-12-02)

- **F191. Targeting shares the shot's cover rule, and auto targeting has none** [VR; docs/VISIBILITY.md]: device
  assist's `los` policy (`assistSees`, `src/sim/aim.ts`) admits an enemy by the attack cover policy (`combatFlags`), the
  rule that stops shots; auto and assist casts take the nearest enemy in reach (`nearestEnemy`, `src/sim/moves.ts`) with
  no sight test. D26 keeps targeting eligibility a layer of its own: it has no rule or data of its own today.
- **F192. Sensing is the line of fire** [VR; docs/VISIBILITY.md]: enemies sense nothing (they follow the flow field to
  the player at any range); a ranged enemy's only sight test is its line of fire (`W.sight` from 0.9 m to 0.6 m on the
  player, foliage solid, `src/sim/enemies.ts`), so sensing and obstruction are one test, and on a different foliage rule
  from the player's shots.
- **F193. The anti-peek policy renders by the shot's sight test** [VR; docs/VISIBILITY.md]: under `?vis=eye` a body is
  drawn while `eyeSeesPoint` (`MASK.los` under `combatFlags`) clears, as CL-Q7 designed; with `rules.aim.foliageCover`
  on, foliage would hide a body as it stops a shot. Natural hiding, the default, does not share it.
- **F194. Natural hiding's mark samples scale with the body radius, not the drawn card** [VR; docs/VISIBILITY.md]:
  `VISIBILITY.camera.samples` reach ±1.5 radius; a sprite much wider or narrower than its body radius could show its
  marks a sliver early or late at a cover's edge (measured on Snorlax only: shown from 1.4 % of the body drawn, hidden
  when none draws).

### Found in the strategy report (2026-12-31)

The recipe of each fault and the run on `main` df6a4b1: docs/research/fault-recipes.md.

- **F381. The crosshair is red for a far enemy when something nearer stops a charge** [closed 2027-01-01: repaired by HB2; FX adds the test].
- **F382. On a ramp the crosshair says "blocked", but the charge climbs the ramp and hits** [closed 2027-01-01: repaired by HB2; FX adds the test].
- **F383. Homing and draining moves say "on target" over a low wall, then curve into it** [repaired by HB2 in all 72 cases of the recipe; FX runs the opposite case,
  a low kerb, and adds the test].
- **F384. Near the edge of the map the crosshair says "blocked" at empty sky** [FX; reproduced 2027-01-01]: no hit is lost. Only the sign is wrong.
- **F385. An enemy close beside you, not under the crosshair, throws your shot 12 to 46° upward** [FX; reproduced 2027-01-01]: `aimDistance` in `src/sim/aim.ts`.
- **F386. In every jump the picture moves at about twice the speed of the body at take-off and landing** [DF; read in code]: `smoothLift` in `src/render/airfeet.ts`.
- **F387. A pause just after a hit can hide your Pokémon for the whole pause** [DF; read in code]: the blink reads the drawing clock, which stands still in a pause.
- **F388. The README and the screen "How to play" explain the Hold, which nobody can start** [DEP]: `openHelp` in `src/ui/ui.ts`; README.md, first paragraph.

### Found in HB2 (2027-01-01)

- **F378. Predicting a charge costs about 1 ms a tick** [open; before T2, when more than one Pokémon aims]: while the move in hand is a charge (Tackle, Quick
  Attack), the crosshair walks a copy of the Pokémon to the charge's end on every tick, through the real walls and bodies: mean 0.8 to 1.0 ms, p99 2.0 ms at 50
  Pokémon. Every other kind takes under 0.1 ms. The speed gate passes (p99 1.862 of 3 ms; 0.46 before HB2). One way out: ask it every second tick.
- **F379. The hit body does not know every picture** [open; only if a hit body of its own is kept; HB2's limits]: a Pokémon that is hurt, asleep or in an attack pose
  shows another picture than the walking or standing one its hit body follows. The renderer also lifts the card of a hovering or jumping Pokémon so that its lowest
  paint is at its feet (`airLift`), and the hit body stays. Measure both before the other 235 Pokémon follow.
- **F389. With a hit body of its own, the crosshair can be red while nothing of the Pokémon is drawn** [open; before a trial hit body becomes the default; HB-V, test B1]:
  `enemyCounts` (`src/sim/aim.ts`) looks for a visible point on the pieces of the hit body, wings included. The picture rule (D57 item 4) draws a wing only where the edge
  of the body's post shows. Corviknight behind a wall's corner: 4 of 170 red aims had nothing drawn, in both trial settings; today's setting had no red there. Against D81.
- **F390. At a wall's edge a wing stops in the open air, as if an invisible wall cut it** [owner, needs play; the look of D57 item 4; HB-V, test B1]: the picture rule works
  as approved: a wing past the wall counts as a leak through cover while the body is hidden (docs/research/sprite-body-mismatch.md R3). Under D80 that wing can be hit, so the
  two rules now pull apart. Decide it after the verdict on the hit bodies; drawing a wing that can be hit may also settle F389 (not tried).
- **F380. The pre-review check cannot read two gate profiles in one brief** [open; the tools]: a brief that names `movement,render` gives a FAIL on the gates
  line, because the pattern in `scripts/lib/prereview.ts` takes no comma. Until it does, run the check once for each, with `--profile movement` and `--profile render`.

### Found in `/design`, combat visuals (2027-01-02)

The measurements: the diagnosis that CVR files (docs/research/combat-visuals-diagnosis.md).

- **F393. Does a plain shot pass through Pokémon?** [owner; a decision on the rules of play, apart from the picture (D87 item 1); `/design`, or a try in the move lab]: a bolt
  passes two Pokémon and stops on the third, and an orb passes one (`pierce` in `rules.archetypes`). 17 of the 58 main attacks do this. Water Gun flew 19.5 m past a Pokémon
  that it had hit. A centred shot is hidden behind that Pokémon afterwards, and an off-centre one visibly flies on. HF shows the hit at the body and leaves the rule.
- **F394. Test B1 needs a shot thinner than Water Gun** [HB-V part B, before it starts again]: Water Gun touches everything within 0.4 m of its line, so a difference smaller
  than that cannot be seen with it. How far the two pages differ stays unsaid until B1 and B2 are answered. A thin test shot is staging of the test, like the health × 40, and
  no rule of the game.
- **F395. No check measures what effects cost in play** [open; the task that builds richer effects (CV, AP2)]: the GPU gate runs with the fight frozen (`tools/gpugate.mjs`,
  `speed=0`), so its frames hold no shot and no combat particle. The budget gives effects 0.64 ms of the 4.0 ms. HF's report gives a reading with shots in the air, not judged.
- **F396. What HF leaves for the effects work** [TW5 for the sizes; CV and AP2 for the rest]: Bubble's picture is 0.54 as wide as what hurts, most other shots are between 0.27
  and 0.88, and an enemy's shot is drawn up to 1.7 times too large (D70 item 2); a charge's zone has no picture; a cone's picture comes 7 frames after its damage and reaches
  less far; effects nearer than 5 m to the camera are dropped, so most launch flashes never show; effects run on three clocks; the hurt picture of a Pokémon is one still frame;
  some drawing code has no caller.
- **F397. A hit on the player hides its Pokémon** [owner, needs play; test B2 of HB-V]: for about 0.35 s the player's Pokémon is white or not drawn, and it goes on blinking
  for the 0.55 s without damage. Nothing shows where the hit came from. A cue for the direction needs a shown problem first (docs/RENDER3D.md "Signals (I2c)", answer 2).
- **F398. The crosshair's red is one fixed colour** [TW7]: `#ff5a4a` (`src/ui/reticle.ts`) is in no colour preset, and the signal lint does not read it. On a red Pokémon the
  ring is hard to see. The red state also has its own shape, so it does not rest on colour alone. While the player strafes, red stays up until the aim is 0.7 m (Water Gun) or
  1.1 m (Bubble) past a body's edge; HF tries a shorter hold.
- **F399. `?aa=smaa` gave a black frame in a headless capture** [open; check it in a normal browser]: 86 % of the pixels were black, on WebGPU in Chrome's new headless mode.
  Not yet seen in a normal browser.

### Found in ML (2027-01-02)

- **F392. In the testing panel, the name of the open tab is hard to read while the mouse is on it** [open; the next task that changes the panel, DA3a; found in ML]: the hover colour goes over
  the colour of the open tab, so the letters are dark on dark (`#tuning .tune-tabs` in `src/ui/style.css`). It was so before ML.

### Found in `/design`, Ice (2027-01-02)

- **F391. No Pokémon on the pick screen has an Ice attack** [the kit-tuning pass; before the first playable part of Ice]: none of the 58 has one in its kit, Bergmite
  (Bite, Harden) and Avalugg (Body Slam, Bite) included. By level Bergmite learns Powder Snow, Ice Shard, Icy Wind, Avalanche, Ice Fang, Ice Ball and Blizzard. Avalugg
  learns most of these and Icicle Crash. Totodile's line learns Ice Fang. Lapras has Ice Shard in its kit, but is not on the pick screen.

### Found in `/design`, Electric (2027-01-01)

- **F376. Kits that cannot hurt a Ground Pokémon** [the kit-tuning pass; before D82's zero damage is built]: on the range every damaging move
  of Raichu is Electric (Thunder Punch, Discharge; Agility does no damage). Without the E slot that the range fills, the same holds for Pikachu and
  Tynamo. Today a quarter of the damage gets through (`rules.damage.immuneMult`). D82 makes it zero.

### Found in the camera review (2026-12-31)

- **F377. The clear crosshair counts a gap under a raised part as body** [open; only if CC is kept; found by CC, 2027-01-01]: the body profile
  knows how high the middle of the body reaches, not what is open under that height. So the camera also rises where the crosshair shows through a
  gap. From behind: Chandelure (0.08 m), Ho-Oh and Aegislash's shield form, of 240. Ho-Oh is not playable. It would stand at the limit and stay see-through for
  nothing. Options: accept it, or let the profile hold the open stretches too.
- **F375. How wide Water Gun is, judged on its own** [needs play; D80 item 5]: it reaches 0.4 m to each side of its middle, so it hits through any
  gap under 0.8 m, for example inside Eelektrik's curve. HB's review page calls it "a shot 0.4 m wide". Compare the drawn shot with its reach
  after the hit shapes, never as a repair for them. D70 item 2 (a drawn shot matches its size: TW5) belongs to it.
- **F374. The camera's maths assumes a flat picture** [open; before the first 3D character; CC's promotion does the first part]: `armFor`,
  `airNeed`, `overHead` and `law` in `src/render/rig3d.ts` correct for the stretch of a card seen from above (`LEAN_FROM`). For six mock 3D
  bodies the lens would stand 0.15 to 1.13 m too high. The stretch belongs to the sprite's measurement, not to the camera. A 3D model also needs
  a measurement of its own (docs/research/camera-architecture.md section 5). Nothing is wrong for sprites.

### Found in a stuck deploy (2026-12-31)

- **F373. A deploy can hang in `npm test` until someone cancels it** [open, deployment reliability; DEP (D85)]: the
  deploy of `9fc0b7e` stayed in `npm test` for about 55 minutes, until the next push cancelled it. A whole deploy normally takes 4
  to 8 minutes. The next deploy (`42e7139`, the same code) passed in 6. Seen once, not reproduced. While a deploy hangs, the live
  site keeps its previous version.
  - Known: the printed results stop just before `tests/devserver.test.ts` (QM3). At the cancel, one test process and two
    `esbuild` processes were still running. QM7, the new work in that deploy, did not change that file.
  - Suspected cause, not confirmed: "npm run dev writes no file" starts `scripts/dev.mjs` and ends it with `p.kill()`. That server's
    `esbuild` process inherits its error stream. If `esbuild` outlives the server, it holds the test's pipe open, and the test
    process cannot end. Why `esbuild` would stay alive is not known.
  - To do: (1) investigate the test's cleanup: reproduce the hang or rule the cause out, then make the test end the server with
    everything it started and close its output streams. (2) Add `timeout-minutes: 20` to the `build` job of
    `.github/workflows/deploy.yml`, which has no limit of its own, so that a hang of any cause ends as a failed deploy.

### Found in TW4 (2026-12-31)

- **F354. The aim assist of a gamepad or a touch screen no longer bends the attacks that joined the aimed path** [TW8 or the
  owner; decided by the brief's "no magnetism"]: strikes, homing shots, cones, dashes, drains, volleys, boomerangs, chains and
  vortexes took the planar path's assist before TW4. A cast with a crosshair ray has none now. Only thrown and placed moves and
  the ones around the body keep it (`rules.aim.deviceAssist`). Mouse play is not affected.
- **F355. Up and down past an enemy 3 m away, the launch turns up to 3.2° for each degree of the crosshair** [the camera; a
  diagnostic; D70's mark of 3° is not met there]: the lens turns in place behind a tall Pokémon at some pitches, so with the aim
  point at the enemy's distance the camera alone turns the launch this fast. Every sweep from 4 m on, and every sideways sweep,
  stays at 3.0 or less (`scripts/aimmiss.ts sweep`).
- **F356. A shot at a wall right beside an enemy lands high on the wall** [needs play; D70 item 5]: the aim point has the enemy's
  distance there. The testing panel's "Aiming" row compares it with the rule off.
- **F357. A vortex's area reaches through walls** [TW5 or `/design`]: since TW4 the world stops the vortex on its way to its middle
  point, but the area round that point still hurts what stands behind a wall within its radius (`src/sim/effects.ts` zones):
  Whirlpool put against a wall hit an enemy 1 m behind it. The crosshair stays plain there: the enemy does not count. A nova,
  a spin and an aura do the same and declare it (`needs.passes`).
- **F358. The gate `gpu-release` fails while another program draws on the same graphics chip** [closed 2026-12-31, QM7: it reads other programs' use of the chip and gives no verdict beside it]: the same build
  gave p95 1.94 ms and, an hour later beside other graphics work, 4.40 ms (at most 4.0); a clean main gave 4.82 and 3.92 ms in the
  same minutes. The gate cannot tell a slow game from a busy chip. A control in the same run (a fixed scene, or main's build) could.
  The bar stays as it is.

### Found in `/design TW4` (2026-12-30)

- **F340. An enemy hidden in leaves can change the crosshair** [TW4; read in code, not reproduced]: the crosshair's trace
  stops at any enemy (`src/sim/aim.ts` CAMQ), and leaves and tall grass are open to it (`combatFlags`). So an enemy the
  player cannot see sets the aim point, and with it the dimmed and blocked states. *TW4 (2026-12-31): closed. An enemy counts only when the Pokémon's eye sees it past what blocks sight, leaves included, and the picture shows it (`enemyCounts`; `tests/attackaim.test.ts`).*
- **F341. The crosshair shows the first straight shot or beam of the kit, not the move about to be used** [TW4; read in
  code]: `presentAim` (`src/sim/moves.ts`) takes the first slot whose kind is on the 3D path. A Pokémon with a melee main
  attack and a Water Gun sees the Water Gun's state, and one with neither sees no blocked state at all. Those kinds are
  32 of the 58 heroes' 172 move slots (the range's kits). *TW4 (2026-12-31): closed. The crosshair speaks for the move the player is about to use, of any aimed kind.*
- **F342. A thrown move passes through walls** [TW5; read in code]: a `lob` rides a fixed height over the ground and bursts
  only at its end (`src/sim/effects.ts`); nothing on its way is tested. A preview of its arc has nothing to show until it
  meets the world.

### Found in `/design`, the combat HUD (2026-12-30)

- **F345. The new camera puts some feet under the bottom edge of the screen** [open, camera; no longer HC's (D73); measured on `feat/tw3-p-camera` at 40279bc]:
  Charmeleon and Eelektrik, with a level view, standing or running (the lowest point 102.6 % down the screen; 107 % in an attack).
  15 of the 58 heroes come lower than 92.6 % in more than a tenth of the frames.
- **F346. The ground ring has one size for every Pokémon** [open; no longer HC's (D73); read in code]: 0.72 m (`src/render/signalfill.ts`), far wider than a
  small Pokémon and narrower than a big one's feet. *HC (2026-12-31, `scripts/hudspace.ts`): standing, it is wider than the free ground between the
  split HUD's groups for 11 heroes, Tynamo by 199 px, and reaches behind a group for 7 of them; no body does (docs/COMBAT_HUD.md 0.1).*
- **F347. Status plates over the own head no longer fit the centred camera** [ST; worked out]: a plate over the own Pokémon's head
  meets the crosshair for 56 of the 58 heroes (D68 moves it). The crosshair gauge of docs/STATUS.md R41 stands about 56 % down the
  screen, where the median hero's head begins.

### Found in `/design`, combat resources (2026-12-30)

- **F339. Holding the block costs nothing** [open; D65]: the block drains one charge each 2 s
  (`rules.combat.braceDrainEvery`), and a charge refills in 1.8 s (`reflexRecharge`), so a held block never runs out
  (held for 20 s on a flat test map, Charmander). It halves damage at 0.4 of the running speed. STM's prices close it.

### Found in `/design`, the data audit (2026-12-31)

Differences between a setting or a text and the game (D72; read in code at 024f9ab; docs/research/data-architecture.md 3.5). A
move to data keeps each one as it plays today. The task in brackets asks the owner; each one is a separate decision. (F354 to
F357 are TW4's.)

- **F360. Burn and poison deal 10 times their setting** [ST asks]: the setting (`defaults.ts:437`) is multiplied again
  (`combat.ts:171-172`). A burn of 3 s deals about 1.8 times the hit, on top of the hit.
- **F361. A dash attack deals its setting divided by 2.2** [DA4a asks]: 30 becomes about 13.6 (`moves.ts:397`). The divisor is from
  the first commit, when a dash hit again every 0.08 s while it touched. Since Pokémon collision (PC-P, 2026-12-07) it hits each
  Pokémon once per charge.
- **F362. Pressure does nothing** [DA4b asks]: its text says "your cooldowns recover 15% slower" and it is marked as working
  (`abilities.ts:32`), but no code reads it. It is the ability in use of 12 Pokémon.
- **F363. Water Absorb and Dry Skin heal the player less than an enemy** [DA4b asks]: an enemy heals a quarter of its health; the
  player heals that or half the hit, whichever is smaller (`combat.ts:108, 218`). The text gives the first only.
- **F364. Swarm works differently on the two sides** [DA4b asks]: it boosts the player's Bug moves, and every contact hit of an enemy
  (`combat.ts:19, 41, 94`).
- **F365. Wet ground lasts 10 s or 6 s** [I4 asks]: 10 s after heat melts its ice, 6 s after the ice runs out
  (`cells.ts:104, 246`). *Answered by D79 (2027-01-01): melted ice gives back its water, which dries like any other. I4 builds it.*
- **F366. The `basin` look uses the meadow's fog distance for its draw distance** [TW6 asks]: 199 m instead of 230 m
  (`src/render/sky.ts`, `src/rules/styles/bindings.ts`). Only the developer's art bench uses `basin`; the shipped range does not.
- **F367. Guts has different conditions on the two sides** [DA4b asks]: it boosts an enemy that is burned, poisoned, asleep, chilled,
  confused or stunned, and a player that carries a coat or is paralysed (`combat.ts:40, 97`). The text gives the first.
- **F368. Overgrow, Blaze and Torrent do nothing for an enemy** [DA4b asks]: only the player gets the boost at low health
  (`combat.ts:19, 37-44`).
- **F369. Chlorophyll does nothing for the player** [DA4b asks]: it doubles an enemy's speed in Fire weather (`enemies.ts:207`).
- **F370. Static and Effect Spore differ by side** [DA4b asks]: they slow the player to half speed for 1.5 s; used by the player, they
  stun the enemy for 1.2 s (`combat.ts:114-115`, `enemies.ts:365-366`). *D82 (2027-01-01): Static fills the static meter, the same for both
  sides (docs/elements/ELECTRIC.md section 5). Effect Spore stays open.*

### Found in QM, the load audit (2026-12-30)

The audit's findings are in docs/LOAD_AUDIT.md, each with its task (QM1 to QM9). One finding has no task:

- **F336. Committed records hold absolute paths of this machine** [open, owner; QM]: 9 lines in 6 files. Four result
  files under `docs/looksheet/` hold the absolute paths of their frames or builds (written by `tools/actorsheet.ts` and
  the sheet tools that record `build` and `ref`), and two docs quote a working folder
  (`docs/environment-art/AI_TRIAL.md`, `docs/research/sprite-body-mismatch.md`). D63 item 4 keeps such paths out of
  new commits. The owner decides about the published lines: write them again as repository paths (the history keeps
  the old text), or leave them. A tool that writes a result file should record repository paths; QM2 does this for
  the gate summaries' `cmd`.

### Found in QM6 (2026-12-31)

- **F371. No gate runs the fallback for a wasm file without its content type** [open, tools; QM6]: `src/physics/rapier.ts` and
  `src/nav/recast.ts` compile from bytes when the streaming compile refuses the file. The installed Chromium (158) gives a wasm file from the
  disk the type `application/wasm`, and the site check's server and GitHub Pages do too. With the fallback taken out of
  `rapier.ts`, both plays still passed. A server without that type would need it. A gate for it: serve the wasm files with another type in
  `tools/bootcheck.mjs`.
- **F372. The merge check's damage line also passes when only the burn hurts the dummy** [open, tools; QM6]: `range.py` asks that the
  dummy's health dropped. With the direct hit's damage taken out of `damageEnemy`, it still dropped (320.9 to 283.2) by the burn and the coat.
  The unit tests and the replays cover the direct damage. A line that reads the health at the first hit would close it.

### Found in QM3 (2026-12-30)

- **F337. `npm run build` in the same checkout breaks a running dev server's 3D scene** [closed 2026-12-31, QM3: the server serves from memory]: both write `dist/`,
  and each names the three.js side file after its own bytes (`dist/three/scene.<hash>.js`). The production build deletes
  the dev server's file, so the next page load asks for a file that is gone, until the dev server restarts. Read in
  code, and older than QM3. A dev server with its own output folder would close it.
- **F338. A build in a worktree with a linked `node_modules` holds one three.js file twice** [closed 2026-12-31, QM6: the plugin gives the real path]: the side file
  is 24 KB larger than the shared checkout's (1,151,405 bytes against 1,127,056) and has another name. The `three`
  import resolves to the link's path and `three/webgpu` to the real path, so esbuild takes `three.webgpu.js` for two
  files (its metafile lists both). Task branches run their render gates on such a build. The deployed site has no link.
  A real path in `threeWebgpu` (`scripts/lib/threebundle.mjs`) would close it. *2026-12-31: closed by QM6 (D75 item 5: the gates check the build that players get). Before: 24,353 bytes more at f232a4c. After: a worktree's build and the shared checkout's have the same files, byte for byte, and the shared checkout's build did not change.*

### Found in QM8 (2026-12-30)

- **F344. A projectile's trail and a rolling body's dust depend on the frame rate** [open; TW5]: they are made by chance
  once a drawn frame (0.25, 0.35 and 0.04 a frame, `src/render/renderer.ts` `queuePixelFx`), not per second as every
  other source is. A 120 Hz display shows twice the trail of a 60 Hz one, and slow motion shows more of it. Read in code.
  Not changed: per-second chances would change the picture of play on one of the two displays, and QM8 changes nothing in
  play.
- **F350. The gate `camx-conceal` fails beside other graphics work** [closed 2026-12-30: TW3-P removed the gate]: with two copies side by
  side it failed 7 of 7 times on a clean main and 6 of 7 on the QM8 follow-up; alone it passed 4 of 4 on a clean main. It
  counts up to 208,430 pixels where it must count 0. One red gate run had the byte-identical page of a green one. What in
  the tool depended on time was not looked for. The concealment part that `vis-3d` runs since TW3-P passed 3 of 3 alone and
  6 of 6 in pairs.

### Found in TW3-P (2026-12-30)

- **F348. The camera still jumps in tight spaces for big bodies and fast moves** [the camera; needs play]: 52 of `camtight
  --enclosed`'s 300 runs move the lens over 0.5 m in a frame (133 before TW3-P's rules), none of them walking: 3 turning (under
  the arch and the bridge), 16 flicking, 24 dashing, 9 jumping. The largest is 4.04 m (Wailord dashing on the crest). With the
  crosshair kept on a moving target, 5 of 60 runs: Tauros, Hariyama and Wailord under the arch and on the crest. A flick or a dash
  cuts the arm sooner than the lens may move. At the tunnel's mouth the lintel hides a target inside for 20 frames
  (Croconaw, Charmander). Options: a faster move where a corner forces it, a wider mouth on the maps (a map rule), or accept it.
- **F349. A pose of a few Pokémon covers the crosshair for a moment** [CC is built for it and waits for the owner's verdict, 2027-01-01]: no pose starts the see-through
  (docs/tasks/TW3-P.md "The see-through after the playtest"), so a picture that reaches the crosshair stays solid. Of the 58 playable
  bodies: standing 5 (Avalugg 0.60 s per run of the clip), walking 4 (Salamence 0.80 s), attacking 15, shooting 11, hit 18 (0.17 s). The
  owner wants "the crosshair clear" and no flashing; the owner played Croconaw and Charmander, which do neither standing or walking.
  Options, for every body alike: a steady fade while a standing or walking clip covers the crosshair for more than a share of its time;
  a higher `frame.crown`; or accept it.
  *2026-12-31: the owner met it in play with Salamence. The cause is the measurement: standing and moving poses go into one "typical head".
  Task CC tests a fix for every body (D78; docs/research/camera-architecture.md). Still open.*
- **F351. Damage does not say where it came from** [`/design`, 2026-12-30; docs/research/hud-study.md]: the `playerHurt` event carries
  the player's own place (`src/sim/combat.ts`, `src/sim/cells.ts`), so no display can point to the attacker.
- **F352. A refused press is silent** [`/design`, 2026-12-30]: a dash or Guard without a charge gives no event, and nothing shows
  `fireDropped`, the event a refused move gives.
- **F353. The move tiles probably look ready while you are down on the range** [**closed** by HC-P, 2026-12-31: fixed in the split HUD (HC, with a test); the corner console, which had it, is deleted]:
  `consoleModel` tested `faintT`, and a faint on the range sets `respawnT` (`src/sim/squad.ts`).

### Found in TW3 (2026-12-20)

- **F329. Turning the experiment camera on in play compiles its materials at that moment** [TW3's promotion; render]:
  the experiment's world materials (the fade by gameplay class) are built the first time its flag is on in a world, so a
  page that never turns it on builds exactly today's objects (F324). With `?camx=1` at load they compile in the
  pipelines' preparation (SM-D; the probe's first-frame p99 39.8 ms before that, 18.8 ms after); turned on from the
  testing panel they compile then, one stall per world. Not measured. A promotion builds them with the world.
  **Done (TW3-P, 2026-12-30):** they are built with the world and compile with the rest.
- **F330. The aim reads the experiment camera's lens rule** [TW4; D61 "Coupling found"]: the experiment's crosshair ray
  carries `lensPass: 0` (`src/sim/types.ts` AimRay), and `src/sim/aim.ts` `lensSideSolid` then passes no prop on the
  lens's side, so the crosshair rests on what the frame draws. Today's ray passes the props today's lens passes. TW4
  removes both with D51's launch. *TW3-P (2026-12-30, D69): the experiment camera is the game's camera now, so every player's ray
  carries `lensPass: 0`. Still open for TW4.* *TW4 (2026-12-31): closed. The ray carries the lens and the view's axis only, and what the crosshair rests on starts at the Pokémon.*
- **F331. With concealment set never to fade, nothing keeps the lens out of it** [TW3; needs play]: the experiment's
  lens passes concealment (it stops no shot), so a lens inside tall grass or a hedge looks through leaves when the row
  "Leaves and grass fade" is 0 (today's near-lens fade, the row's 1, clears them and shows what stands behind them:
  F328, measured in docs/tasks/TW3.md "Record"). A lens that also keeps out of concealment, or concealment that fades
  for the own view while enemies behind it keep their depth, are the options if the owner wants the row at 0.
  *TW3-P (2026-12-30, D69): this is the game's camera now. The row is at 1. Still open.*
- **F333. Every Pokémon is drawn up to one sim tick late** [TW3's promotion; render; measured 2026-12-21]: the page draws
  every body between the last two sim ticks (`render/renderer.ts` render, alpha = the time left over / the tick), so what
  the frame shows is the state of one tick ago: the own Pokémon and the camera 0.097–0.098 m behind where they are at a
  6 m/s run, at 60 Hz and 144 Hz alike (measured with a script TW3-P removed with the flag). The experiment camera's row "Draw at the
  frame's moment" draws the own Pokémon and the camera at the latest tick carried forward by its velocity
  (`src/render/drawnfeet.ts`; 0 m behind by construction, a fall clamped at the ground); every other body stays interpolated, so beside it they show up to one tick behind it.
  A promotion decides whether the other bodies are drawn the same way.
  *TW3-P (2026-12-30, D69): the experiment camera is the game's camera now, so every player's own Pokémon is drawn this way. The other
  bodies are not (out of the brief's scope). Still open.*
- **F334. With the camera pulled in at once, enclosed places snap more** [TW3; needs play; measured 2026-12-21]: "GW2
  tight" (the lens pulled in at once, no look ahead, the lens 1.2 m over the eye for a medium body) moves the lens over
  0.5 m in a frame in 125 of `camtight --enclosed`'s 300 runs (today 66; walking 15 runs, today 3), the largest 5.33 m,
  and fades the Pokémon over half in 1,338 frames (today 940). The owner asked for the immediate pull-in; the rows
  "Pull in at once", "Look ahead" and "Height" bring it back toward today's. The breakdown: docs/tasks/TW3.md "The rigid
  camera".
  *Closed by TW3-P (2026-12-30): preset 9 does not pull in at once, and it looks ahead. What still jumps: F348.*
- **F335. The own silhouette's dark edge stays when the silhouette is faded out** [TW3's promotion; render; found 2026-12-30]:
  with the experiment camera, the strength eases the fill only (`src/render/three/view.ts`), so where a wall hides a part too
  small to count, thin dark lines show on the wall, and they come and go at full strength. Preset 9 eases both; presets 0 to
  8 are left as they were.
  **Done (TW3-P, 2026-12-30):** the fill and the edge take the same strength.
- **F332. A moved or changed object keeps the fade class of its authored place** [TW3's promotion; found in TW3's
  review; not reachable on the play maps today]: with the experiment camera on, the fade class of a world face is read
  once from the map's authored colliders (`src/render/three/view.ts` `new ObstructionIndex(tacModel)`, the world's model).
  A shape object redrawn after it moves or changes (SH4) is classed by its authored place, so a moved object of a role
  that may fade could fade where it now stops shots, while the rig, which syncs the run's objects, treats it as solid
  (against D61's "static, dynamic, destructible and Pokémon-created"). Not reachable today: on the shape test ground no
  collider role may fade (the yard's objects are `rock`), and on the range only `trim` may fade and nothing moves. The
  art bench's placed art (`?envart=1`, EA2b and EA2c) has no chunk record, so it keeps today's role rule with the flag on.
  **Done (TW3-P, 2026-12-30):** `ObstructionIndex.sync` classes an object by its colliders now (`tests/camera-rules.test.ts`).

### Found in `/design TW3` (2026-12-20)

- **F328. A fading prop may show an enemy standing behind it** [TW3; D61 item 2; read from the records, not measured]:
  a prop between the lens and the own Pokémon fades by a twin mesh that writes no depth where it fades, so "what is
  behind a fading prop shows through it" (docs/RENDER3D.md, TW2). Under natural hiding (D26) only the depth buffer
  hides an enemy, so an enemy behind the faded part of a bush or hedge may be drawn. The owner's rule (2026-12-20): for
  concealment, "allow fading only if the concealment remains effective"; "Camera adjustments must not invalidate cover
  or concealment mechanics." TW3 measures it first and gates it to 0 with its flag on.
  *TW3 (2026-12-20): measured. With the flag off the tall grass's near-lens fade shows Snorlax behind and inside it (up
  to 1,544,134 pixels over 12 places with the own Pokémon in the grass; 8,683 over 15 places behind it); the range's
  cover rungs and trunks stop shots, so the experiment never fades them. With the flag on, 0 pixels show that the
  flag-off camera hides (gate `camx-conceal`); its row "Leaves and grass fade" at 0 hides what today's fade shows (F331
  for the lens's view then). Open until the owner's verdict on TW3.*
  *TW3-P (2026-12-30): solid cover never fades (gate `vis-3d`). The tall grass near the lens still shows what stands in it, as before
  TW3. Whether it may is the owner's; the row "Leaves and grass fade" at 0 stops it (F331).*

### Found in TW2-P (2026-12-20)

- **F323. A far Pokémon's lowest rows are cut by the ground in front of it** [owner's call; TW2-P's switch]: the rows a
  three-quarter view draws below the feet sit below the ground at the body's axis; TW1's depth pulls them in front of the
  ground only near the lens, so from 8 m on the ground in front cuts them (the roster on open ground: p50 2.4 %, p95 14 to
  15 % of a card's opaque texels at 8 to 15 m; Quilava 18 to 24 %, Dugtrio 27 to 33 % at 10 m; a frame of Quilava at 10 m
  shows its lowest rows cut flat, at 4 m they show). It is the picture before TW2-P, so the default keeps it.
  `PICTURE.cardRule.feet` (the testing panel: "Feet show (1) / ground cuts (0)") shows them wherever the body's feet show;
  on, it changes how every far Pokémon looks on open ground. The owner decides at TW2-P's look.
  **Answered by the owner (2026-12-20):** "Decision 2: Show the feet (1)". `fix/tw2-p-feet` makes it the default and
  adds the margin that keeps the shown rows solid under MSAA (docs/tasks/TW2-P.md "The owner's look"). Closed.
- **F324. A frame check against a `main` build fails after any change to a shader's node graph** [tools]: capture mode
  seeds `Math.random` (src/main.ts), and three.js draws from it for every object's UUID, nodes included, so a build whose
  shaders build more nodes spawns its effect particles (petals, sparks) at other places: TW2-P's build against `main`
  differed in 158 to 3,508 pixels a frame, all in particles and the damage number, and the same build with the rule off
  against on was identical. A check that a change leaves the picture alone compares the change on and off in one build;
  a seed for the render's particles apart from `Math.random` would make `framecheck` against `main` usable again.
  *TW3 (2026-12-20): the experiment camera builds its materials only once its flag is on, so the flag-off page matches
  `main` frame for frame; with the flag on the petals fall elsewhere, and `tools/vischeck.mjs conceal` turns the
  ambience off for that reason.*
- **F325. Looking along a wall a Pokémon stands beside, the part of its picture past the body draws over the wall's
  face** [needs play; the rule's look]: the rule's design (research W1, its falsifier 4: the owner may judge it wrong).
  On the roster the leak measure counts part of it at the wall sites: p99 up to 2.0 % (7.6 % looking along the wall),
  texels the rule shows while the body's exact edge is just behind the wall. The 0.5-pixel edge inset adds most of it
  (with no inset the wall sites' leak p99 was 0.0 %, max 3.8 %), and the 5 cm `tolerance` the rest; both are testing
  values. The rule's known gap stays: a thin pole in front of a wing but not of the body does not hide the wing.
- **F326. A hovering Pokémon can fly into walls and cover, and the parts of its picture near or past a face show**
  [open; the flyers' wall test is for `/design`; the tolerance part fixed]: the owner, at TW2-P's look (2026-12-20, the
  cover sheet's Togetic): "im worried that the clipping might unintentionally show enemies where you are even though
  techincally you should be visible". A hovering wild body has no wall test (docs/LOCOMOTION.md, the `hover` row: "no
  footprint, no wall test"), so it moves into and through walls and cover. With the rule's 5 cm `tolerance`, the parts of
  its body less than 5 cm behind the face that hides them showed: a strip of Togetic through the 0.4 m cover, its body 3
  to 5 cm behind the face. The follow-up sets `PICTURE.cardRule.tolerance` to 2 cm: the strip is gone at 2 cm or less
  (136 pixels at 5 cm, 1 at 3 cm), and under 2 cm a ground body pressed against a slanted face loses a column of its
  picture (a wild Rattata at the yard's slab: 88 pixels at 0, 18 at 1 cm, none at 2 cm). What stays: a part of a hovering body that is past a wall's face shows, as the rule
  means it to (the body is there). The fix is a wall test for hovering bodies: a sim change that can move replay hashes,
  with design questions (does a flyer rise over low cover? how does it route?). The frame tool (`tools/tw1frames.mjs
  --set tw2p`) kept a body off the wall by its footprint, 0 for a hovering body, so it placed Togetic inside the cover;
  it now uses the body radius, as the sim's `bodyR` does.
- **F327. Two limits of the margin a shown picture part keeps in front of the world** [found in the review of
  `fix/tw2-p-feet`, 2026-12-20; not measured]: a shown texel draws in front of the world at its pixel by `bias` plus one
  pixel of the world's own depth change, capped at `slopeMost` 1 m (docs/RENDER3D.md "The margin in front of the
  world").
  - Where shown texels of two cards both sit behind the world plus the margin at one pixel, they write the same depth
    and the draw order decides. With the feet on, a farther Pokémon's lowest rows can draw over a nearer Pokémon's
    feet row for a few pixels when one stands just behind the other, at about 10 m or more.
  - At a world feature one pixel wide (a far thin post, a lip one pixel tall), both neighbours differ, so the margin
    reaches its cap and a shown wing draws up to 1.02 m in front of the feature, over a Pokémon standing that close in
    front of it, in a one-pixel column.
  - Wall faces are not affected at play distances: the overdraw of a Pokémon standing in front of a face needs a
    distance over r/α (α the pixel's angle, about 0.00116 rad at 1080p), more than 150 m.
  - The comments at `scripts/cardclip.ts:18` and `scripts/lib/cardclip.ts:19` still say the feet off is the shipped
    default; the tool now measures with the feet on. Fix them at the next change of those files.

### Found in TW2 (2026-12-20)

- **F322. The attacks' visual design: the owner wants it redone later** [owner, 2026-12-20, at TW2's look; `/design`
  when the owner returns to it]: "I think the attacks look more clean but still not happy with the visual aesthietic /
  design of the visual effects i think will come back to it to redo when im happy weith other core gameplay stuff."
  TW2 kept each attack's shapes and colours (D54 item 5); the redesign is new design work, after the core gameplay. *2027-01-02 (D87): the owner returned to it. Readable hits come first (HF); the redesign is row CV, after the owner's verdict on HF.*

- **F321. The flat rocks of TW8 are most likely the range's cobbles** [TW8; D53]: the range's loose rocks are bodies
  (`src/rules/materials.ts` `cobble`, and `rubble`), drawn as a camera-facing pixel sprite (`rockChunk` at 1.4×) from the
  effects' pixel atlas, beside the 3D rocks of the map: the "2D assets even though we already have 3D rock assets" of the
  owner's note 9 (2026-12-17). TW2 left them on the pixel atlas (the bodies are TW8's); TW8 can confirm them with the
  owner on a frame (docs/tasks/TW2.md "Record", `tools/tw2frames.mjs` `fx-rows` shows them behind the sprite rows).

### Found in the walk of TW1 and TW1-R (2026-12-19, `/design`; D57)

The owner's report and the measurements: docs/playtests/2026-12-17-test-ground.md "The owner's walk of TW1 and TW1-R
(2026-12-19)". No body overlapped a solid in any probe: the reported clipping is the picture and the camera.

- **F316. Near a wall on the right the camera moves in and the Pokémon slides on the screen** [TW3; D57 item 3]: the
  rig's shoulder comes in to what the wall leaves free (`render/rig3d.ts` `bestShoulder`), so the own Pokémon moves from
  about 27 % across the screen (open ground) to 46–50 % with the wall 2 cm beside it, 32–41 % at 0.6 m, while the body
  walks straight (0.000 m sideways in every run). Six Pokémon from Pichu to Mewtwo, a 4 m wall on a test map, the rig
  ridden in Node. Past the wall's end the shoulder eases back over several metres; the largest move in one frame was
  up to 4.3 % of the screen width for Tiny to Large and 13–15 % for Feraligatr. In the sim, a body walking past faces and
  corners with a clear path never moves toward them (2,794 walks, five classes, the shape test ground); a body blocked
  by a slightly turned face slides along it (1.7° steps of the worn stair: 4 % of its speed), and one that brushes a rock
  is deflected away from it and keeps its new line.
  *Closed by TW3-P (2026-12-30, D69): the camera has no shoulder to bring in, so the body stays in the middle.*
- **F317. Every Pokémon's picture is wider than its body** [D57 item 4: the picture rule, 2026-12-20]: the widest drawn half-width
  (`scripts/lib/silhouette.ts spriteOutline`) over the footprint (`partnerFootprint`), 58 roster Pokémon: all over 1.1×,
  median 2.04×, 34 over 2×; Dugtrio 3.80×, Avalugg 3.51× (2.32 m on a 0.66 m footprint), Quilava 3.48×, Feraligatr
  2.02×. Beside a wall 2 cm clear the body's own columns are never hidden (0 of 208 sample points: TW1's `cardDepth`),
  and the picture past the footprint is (160–240 points for Avalugg, Feraligatr, Tauros and Pichu).
- **F318. The camera lets a solid stand between the lens and the own Pokémon** [TW3; D57 item 2]: behind the log and
  on the worn stair beside its wall, rays from the lens to the body's own columns meet a solid nearer than the body's
  front (Avalugg: 39 of 208 points behind the log, 98–103 on the stair), so the depth test hides them correctly and the
  own silhouette draws them in the team colour. The owner read it as the picture inside the object.
  *Closed by TW3-P (2026-12-30, D69): the camera moves to a place that sees the body when solids hide over 15 % of it for 0.1 s
  (docs/CAMERA.md "Your Pokémon stays in view").*
- **F319. The own ring is drawn over everything, so a Pokémon behind an object looks as if it stands on it** [TW7;
  D57]: `own-marker`'s occlusion is "always" (`src/rules/signals.ts`); in the owner's first screenshot Avalugg stood on
  the ground behind the log (reproduced: feet 0.00 m at z 17.6) and its ring showed on the log's top.

### Found in CX (2026-12-19)

- **F320. The plugins' skills cannot be hidden per project** [open, owner; CX]: the owner chose to keep only the Blender
  skills in Claude's listing (CX, 2026-12-19). Claude Code lets a project hide a skill of its own or a skill synced
  from claude.ai (`skillOverrides` in `.claude/settings.local.json`; CX set the 15 document skills to
  `user-invocable-only`), but a plugin's skills are locked by the plugin: the memory tool's 34 commands (3,201 tokens
  of listing), the extra engineering copies (11 listed, 845 tokens), the 8 research add-ons and caveman (measured with
  the `/skills` menu's rows: 101 skills, 11,402 tokens; an override set on one skill of each group in a scratch project
  changed only the document skill: docs/tasks/CX.md "Item 4"). The per-project switch is the whole plugin (`enabledPlugins`
  false), which also stops its typed commands, and for the memory tool its memory. The owner decides: keep them, turn
  a whole plugin off in this project, or hide them in the plugin's own settings where it has any.

### Found in LE (2026-12-18)

- **F315. The pre-review check's `--reviewed` fails after a rebase** [done: CX, 2026-12-19: it compares the branch's own
  patch of each non-record path (`git patch-id`), so a clean rebase passes and a changed code patch fails; `/next-task`
  step 5.2 runs it again after the rebase; test in `tests/prereview.test.ts`]. Was: after an ACCEPT with record
  items the conductor runs `npx tsx scripts/prereview.ts <ID> --reviewed <commit>`. When `main` moved, the branch is
  rebased first, and the reviewed commit is then no longer an ancestor of the head: the check prints "the branch was
  rewritten since the review, so it needs a review", also for a clean rebase. It fails closed. LE met it on its own
  merge. Until it is fixed: run the `--reviewed` check before the rebase (it then fails only on "main has moved"), then
  rebase, rerun the gates and run the check without `--reviewed`. The fix: compare each non-record path's patch before
  and after (`git patch-id`), so a clean rebase passes and a changed code patch fails; then say the order in
  `/next-task` steps 4.3 and 5.2.

### Found in TW1-R (2026-12-17)

- **F314. A body moving along a low step's flank rides part way up it** [needs play; older than TW1-R; D55]: Tauros
  from (2.27, 17.03) on the shape test ground with the wish (0.966, −0.259) slides along the yard slab's flank (0.45 m,
  a step) held 0.35 m up it for 19 ticks with the support under its axis on the ground, then slides down; Feraligatr
  0.42 m for 12 ticks; the same on `main` before TW1-R. A lift or hold only while the wish points at the edge stops it
  at a cosine of 0.5 but refuses step climbs `tests/stepping.test.ts` asks for (docs/tasks/TW1-R.md "Record"). The
  owner's D55: "walking into an obstacle should not ... cause it to ride up a steep or rounded side"; whether a body
  brushing past a step should ride its edge is for the walk.
- **F311. The test ground's frame captures differ run to run** [tools; with the next frame task]: `tools/tw1frames.mjs`
  run twice on the same build differs by up to 395,000 pixels a frame (the change yard's text, the lens's ease after a
  snap, wall-clock effects), so its before and after frames are compared by eye. `tools/framecheck.mjs` is the
  pixel-identical check (the range's scenes). A deterministic capture of the test ground would let a frame pass mark be
  checked by pixels.
- **F312. The feet's lift reads the card's centre line only** [needs play; TW1-R's rule]: `edgeLift` follows the view
  ray through the card's lowest row on its centre line. A card wider than its body (Feraligatr's 1.77 m half-width) can
  still draw its side rows past a top's side edge, over the side (the owner: "some visual overhang is acceptable"
  near an edge). Sampling the card's outline at its sides would cover it, at two more support rays a card.
- **F313. On a top, a frame drawn shorter than its clip's longest stands that much higher** [needs play; the owner's
  `overhang`]: the lift, like JL's in the air, uses the most any frame of the clip reaches below the anchor in its
  direction row, so the card never bobs with the walk. Tauros side on, on the log (`feet-held-log-tauros-2`): its
  hooves end above the log's top line in that frame. `FRAMING.airFeet.edge.overhang` lowers the lift for every card.

### Found in TW1 (2026-12-17)

- **F306. A small body pops up a step taller than its round bottom in one tick** [the step rule (F69); TW3 for the camera;
  needs play]: the roll lifts a body by the least height at which it fits beyond the face, so where the face is taller
  than the capsule's round bottom the whole rise comes in one tick (Pichu, a 0.29 m ball: up to 0.42 m at the yard
  root's ends; Small to Extra Large up to 0.27 m on the test ground's hulls), and the walk-down sets a body down up to
  0.31 m (within the snap) in one tick. Both are the recorded step rules (F66, F69); `scripts/jolts.ts` counts them
  (docs/tasks/TW1.md "Record"). The camera smooths grounded steps (CHASE_CONFIG.step); TW3's vertical smoothing dial is
  the place to judge them.
- **F307. A moved object moves what stands on it, or puts it out, in one tick** [SH4's object rules; with the next change
  task]: the change yard's `G` moves the slab 2 m in one tick and the body on it with it; a turned box puts a body out by
  up to 0.6 m in one tick (docs/SHAPES.md 3.12, `rules.objects`). A change that moves over time would carry it smoothly.
- **F308. Hits knock bodies off tops** [needs play]: knockback (`rules.player.knockback` 9 m/s) moves a body at most
  0.13 m a tick, never off an edge in one tick; over several ticks hits at 0.25 s knocked bodies off a top in TW1's walks
  with hits: 137 (Tiny) to 164 (Extra Large) after TW1, 124 to 140 before. The roll-off that follows is capped like any other. Whether hits should
  hold a body on a top is the owner's (the walk with a Pokémon being hit).
- **F309. The log is narrower than most bodies** [FM, the map; needs play; the hanging feet are TW1-R's (D55)]: the yard root's top is a flat face about
  0.45 m wide at 0.85 m; every class stands on it only while its axis is within 0.2 m of the middle (`scripts/logrest.ts`),
  and its card reaches up to 0.89 m past its capsule (Tauros, Feraligatr). Since TW1 the card draws over the log; a giant
  balancing on a thin log is a question of the object's size for the classes that use it.
- **F310. The player's own card fades when the lens is near a wall** [TW3, TW2]: with the lens beside a wall the rig's
  keep-out fade dithers the player's card (render/renderer.ts `keepFade`); in TW1's wall frames it was partly faded before
  and after the card-depth fix. Where the owner saw a card "split in half", this fade may have been part of it. The
  dither is TW2's (the dot patterns), the lens's distance TW3's. *TW2 (2026-12-20): the dither is gone; a fading card
  is drawn blended by its share (docs/RENDER3D.md "The clean picture (TW2)"). The lens's distance stays TW3's.*

### Found in SH4 (2026-12-09)

- **F299. A static object keeps its floor cut after it changes** [the shape system; before a static object changes in
  play]: `emit` cuts the floor's walkable faces and drawn face under a static or terrain object's axis-box parts (its
  walls, the stair, the terraces' boxes on the test ground), so when one of them moves or goes, the floor where it stood
  has no navmesh and no drawn ground (a hole). Interactive objects cut nothing (SH4), and every yard object is
  interactive; the dev keys can still change any object by its id (`pokewatch.object`). Options: no cut for any part
  (navigation's inside rule for every part form; moves the test ground's model: a `WORLD_VERSION` bump), or emit keeps
  each object's cut faces as a restore list beside the model.
- **F300. A navigation graph's re-read costs the whole map** [nav; before changes on match maps (G2a and after) or I4's
  destructibles]: `NavGraph.extract` reads every tile again and makes every drop link again (src/nav/graph.ts), about
  2.2 ms a group on the 48 × 40 m test ground, 1.5 ms of it drop links with every Rapier check kept (SH4's cache; 841
  checks a re-read without it). It grows with the map: on River Gorge one re-read would pass the 3 ms p99 by itself.
  SH4's queue makes the re-read a step of its own (docs/SHAPES.md 3.12). A fix: a per-tile cache of each tile's polygons
  and links, and drop links made again only near the changed tiles.
- **F301. Loose bodies are neither carried nor pushed by a changed object** [small; sim/objects.ts]: the carry and the
  push take the players and the enemies; a thrown or seeded body (`ctx.bodies`) a moved object overlaps stays inside it
  until its own move. The body pool's move would need the same two steps.
- **F302. `scripts/checksum.ts --update` reflows the whole replay fixture** [small; tooling]: it writes
  `tests/fixtures/replays.json` indented by 1 space while the file is indented by 2, so every recording rewrites every
  line (SH4 put the file back at 2 spaces by hand: its diff is the new scenario's 8 lines). The writer's indent is a
  one-character fix.

### Found in VS (2026-12-10)

- **F303. three keeps a small instanced batch's matrices in a uniform buffer** [render: any new instanced batch; a three
  upgrade]: three 0.187 (`nodes/accessors/Instance.js`) puts an `InstancedMesh`'s matrices in a uniform buffer when
  room × 64 bytes fits the renderer's limit (64 KB on WebGL 2 here and WebGPU's default: up to 1024 instances), and then
  compares the whole array at every draw of every pass. On the bench that cost the vegetation about 4 ms of CPU a frame.
  The vegetation's batches avoid it (`attributeRoom`, src/render/world3d/envbatch.ts). The dev bench's backdrop and
  strokes (`bench3`) do not. Any new instanced batch must take the same room, or the next three release must be checked
  for a changed rule.
- **F304. The GPU timers miss a CPU-bound frame** [measuring: `tools/vsperf.mjs`, `tools/s2perf.mjs`, the `gpu-release`
  gate]: on this machine's tile-based GPU, the timer queries showed the vegetation's casting at 0.17 ms while it cost
  about 2.5 ms of the frame interval (`attr-orbit.jsonl`: 7.10 against 4.59 ms) and about 4 ms of CPU (`cpuRenderMs`, two
  single runs: the sheet's README). A frame-cost target read from the GPU p50 alone can pass a frame that is CPU-bound. Read the
  frame interval and `cpuRenderMs` beside it (docs/RENDER3D.md "Measuring"). The `gpu-release` gate judges the GPU p95
  only.
- **F305. The vegetation's mark is missed on the walk: +0.75 ms against +0.6** [the owner's quiet-machine run (F253);
  EA2f]: measured with the fix on a loaded machine (load average 5 to 9), 4 rounds, +0.73 to +0.84; the orbit's +0.52 meets
  it. What remains is mostly the shadow lookup and the caster pass (0.10 and 0.17 ms by the class switches). The owner
  chose not to build the shadow-only proxies (2026-12-10). The quiet-machine run, when the owner gives one:
  `node tools/vsperf.mjs 6 walk none=<build>/index.html?envplants=0 all=<build>/index.html`.

### Found in X1b-3 (2026-12-09)

- **F294. Enemies walk into open air and lethal liquids on their own on the 3D stack** [I4; behaviour as shipped]: the tile
  World's `avoidsStep` (sim/hazards.ts) kept a walker out of a chasm or a liquid it is not safe in unless knocked; on the
  mesh world it never answered (its tile grid was all stone, so every step was "no hazard"), and X1b-3 deleted it with no
  change of behaviour. An off-mesh enemy (sim/enemy3d.ts) now has nothing that stops it at a lip. The same holds for the
  fire-ahead steering round burning tiles (`burningAt` answered false on the mesh world). I4 decides the 3D rule.
- **F295. The step rule depends on how deep the boxes reach** [physics, the controller; found by the box worlds]: on a box
  world whose boxes reach 4 m below the plain (tests/fixtures/boxworld.ts with BOX_FLOOR −4) an Extra Large body at 9 m/s
  and 45° climbed a 0.65 m rise (the step is 0.6 m), and a Medium body rolling onto 0.3 m at 0.5 m/s and 45° sank 3 mm on
  one tick; with the tile adapter's 1 m (BOX_FLOOR −1) every step-matrix case holds. The generated maps' boxes are not
  checked for this depth. Wants a look at the controller's step against tall faces.
- **F296. The Hold's markers are a contract G2a and G2b author** [G2a, G2b]: X1b-3 named them (a D10 choice): the point is
  the map's first `contest` marker (its `radius` and `height` as the model has them), team B's staging the `staging`
  marker named `stageB` (and team A's `stageA`, which nothing reads yet). No authored map has them today.
- **F297. Habitat restrictions have no answer on the mesh world** [profiles]: placement asks `habitatAllows(id, 0)` (the
  mesh world tags no habitat), so a species with a `requires` row would never be placed and one with `avoids` always would;
  no species has either today (only `prefers`). The habitat tags (`HAB`) moved into src/rules/profiles.ts.
- **F298. The page keeps branches for the tile adapter's maps** [X1c, render]: src/render/three/view.ts draws a map with no
  presentation record "as its chunks, both sides", src/render/three/worldmat.ts keeps DoubleSide for the adapter's side
  faces (F104), and src/render/world3d/mesh.ts and src/rules/styles (bindings, profiles) name the adapter's roles. No map
  takes those paths since X1b-3 (every model is a generated map's); X1b-3 changed only the render reads of deleted
  members and left these branches alone.

### Found in X1b-2 (2026-12-09)

- **F291. `rules.camera` is read by nothing** [X1b-3 or X1c; a contract]: the fixed views' tunables (`pitch`, `fov`,
  `pxPerMetre`, `height`, `lead`, `shakeDecay` in `src/rules/defaults.ts`) were read only by the tile path of
  `Renderer.render`, deleted by X1b-2. Removing them changes the `Rules` shape every run carries; left for the task that
  owns the rules.
- **F292. The input's fixed-view paths are unreachable** [X1c or the next input task]: `Input.chase` is always true
  since X1b-2 (main.ts sets it at boot), so `src/input/input.ts`'s `!this.chase` branches (the stick's planar aim,
  `stickAim`, and the mouse's ground aim) never run; the page no longer reads `input.stickAim` or `mouseX/mouseY` for
  aim. Outside X1b-2's scope (the page and its tools).
- **F293. viewsample's collision course no longer meets a wall** [tests]: since X1b-1 the course of
  `tests/viewsample.test.ts` › camera collision and species sizes runs on the open range, where nothing cuts the 3D
  rig's arm (4.80 m used of 4.80 m wanted on seed 3), so its lens-jump bound is checked without a collision. X1b-2
  dropped its "the course cuts the boom" line, which had passed only against the tile rig's longer law, and put the
  zero-time sample test on a walled test map; the collision course could move there too.

### Found in X1b-1 (2026-12-09)

- **F284. G2a's named skips from X1b-1** [G2a]: `tests/x1bskips.test.ts` group G2a: the two Mt. Moon scenarios
  (`mtmoon-onix`, `underDeck`: a 2.78 m giant under a 2.9 m deck; `mtmoon-wailord`, `deckEdge`: a 3.23 m giant refused
  there; the shape test ground has no space between 2.78 m and 3.23 m clear: 1.40, 1.45, 2.00 and 3.70 m),
  `headroom.test.ts` › the tall giants' walk at a 2.7 m gap, and `locations.test.ts` › decks in the sim. G2a writes each on
  its stacked spaces, or names why it no longer applies.
- **F285. G2b's named skips from X1b-1** [G2b]: group G2b: the four `gorge-hold*` scenarios (`holdTicks`, `raiders`), the
  `habplay-raid` gate, the Hold tests of `habitat`, `lagoon`, `habtac` (the Raid party's staging, three seeds), `range`
  (the Hold opens its point on a habitat map), `footprint` (the tidal-cave retreat), `actors3d` (raiders take drop links on
  River Gorge) and `navseam` (gorge-hold-navmesh steers by the navmesh).
- **F286. I4's named skips from X1b-1** [I4]: group I4: `grotto-totodile` (`floods`) and `crater-charmander`
  (`hazardEnter`, `hazardExit`; its `coats` need moved to `range-charmander`), the grass's burning on `range-charmander`
  (`cells`, `tileBurn`), the `hazplay` gate and `hazards.test.ts`' live cases, every test of `cells` and `surfaces` (both
  files removed), the vent, ice and tide tests of `habitat`, `habstate`, `habtide` and `habtac`, weather's Sun and Hail,
  caps' Firebreak, `actors3d`' broken tree (Q21.9), `navseam`'s run-time rebuild, and beam3d's foliage-cover half (F289).
- **F287. A Pokémon that grows into a doorway is stuck for good on the 3D stack** [bug; the owner, 2026-12-09: "Log it, fix
  it soon after"]: Croconaw centred in the 1.20 m opening of the range's narrow pen (station `gap-narrow`, z −54 or −54.5)
  evolves into Feraligatr, whose footprint (0.88 m) no longer fits: 240 ticks of walking out move it 0.00 m. Half out
  (z −53.5) it gets out. The tile rule was "a move is accepted when the overlap does not grow, so a body left in a tight
  spot walks out of it and never further in" (docs/SIZING.md "Escape"; `footprint.test.ts` › a body left inside a tight
  spot, tile World only). Wants its own fix task (the controller's escape from an overlap), after X1b-1.
- **F288. Azumarill lands 0.175 m into a flat floor at one spot** [bug; the owner, 2026-12-09: "Log it; run the check
  elsewhere"]: on a flat test map (one floor box, its top at 0; `tests/fixtures/testmaps.ts` `testMap([], 64)`) Azumarill
  jumping in place at (0.5, 0.5) lands at y −0.175 and stays there, grounded; the 3D rig then pulls its lens into the body
  (boom 0). Deterministic; not at (0, 0), (0.3, 0.3), (1, 1), (0.5, −0.5), (5.5, 5.5) or the other points tried; Squirtle at
  (0.5, 0.5) and Azumarill at the range's spawn land on the floor. `camfollow.test.ts` › jumping and falling caught it; its
  scene moved to (5.5, 5.5). Wants its own fix task.
- **F289. `rules.aim.foliageCover` does not reach the 3D stack** [I4; the owner, 2026-12-09: "Log it; park that half of the
  check"]: with the rule on, a hedge (the kit's foliage piece) should stop a beam; on Rapier the beam passes it (its
  collider does not block shots, whatever the rule says). Off, the shipped value, behaves as asked. `beam3d.test.ts`'s
  foliage test keeps its off half; the on half is I4's named skip (F286).
- **F290. A kill volume is no rule of the sim** [I4, the range's lethal edge]: the range's railed pit (station
  `lethal-edge`, kill volume `pit-kill`, y −4 to −2) knocks out nothing: a body dropped into it lands on the pit floor at
  −4 m and stands there (World.killY is the lowest floor less 3 m, −7 m). The station's rule says "a railed edge over a kill
  volume"; the tile range had none, so nothing regressed.

### Found in AC (2026-12-08)

- **F279. `tests/viewsight.test.ts` runs its "rapier" scenes on the tile model** [engineering; a test owner's call]: its
  `flatWorld` builds the scene's World on `defaultRules` with no physics bridge, so `W.physics` is null and every query of
  the scenes it marks `rapier` takes the tile World's path (a hit's `id` is a tile key). Shown by AC's first draft of
  `tests/crosshairline.test.ts`, which had the same helper: a prop on the lens side met `id` 5427 (tile 51, 48) where
  Rapier's world holds 2,302 colliders. `tests/crosshairline.test.ts` builds its World on the run's rules and bridge and
  asserts it (`ctx.world.physics`). The fix is the same in `viewsight.test.ts` (and any test that copies its helper), an
  edit to a test, so it was not made here (tests are the spec): the owner or a follow-up task decides. `aim3d` and
  `beam3d` run on the default rules on purpose and are not affected. *TW4 (2026-12-31): closed. The scenes went with the eye launch they tested; the file keeps the eye's own tests, on the 3D stack.*
- **F280. The replay aimbot's crosshair can pass inside a solid before the eye's plane** [engineering; harness only]: the
  aimbot's lens pull-in (CL-Q13) clears the segment from the eye to the lens, not the crosshair's path from the lens to
  the eye's plane, so under D51 its line meets a solid there on 1 of 63 spatial casts on `range-charmander-mesh`, 2 of 29
  on `range-mewtwo-mesh` and 4 of 78 on `range-swap-mesh` (the shot then stops on that solid, as the rule says). The
  game's rig keeps the lens and its arm clear of every solid but props, so this is the harness's, not the game's. If a
  replay needs those casts to fly, the aimbot's lens gets the rig's clearance along the crosshair too (a re-record).

- **F281. The hold-and-throw tracks press nothing when the kit's primary is a hold move** [frozen tile tracks; D8]:
  `holdAndThrow` (`tests/fixtures/scenarios.ts`) takes the kit's first hold move and gives up when that is the primary
  (slot 0). Mewtwo's primary is Confusion, a hold move (`HOLD_MOVES`), so `range-mewtwo`'s 10 to 50 s phase presses
  nothing; its `holds` and `throws` needs are met by the primary's shots in the last phase. Fixed for
  `range-mewtwo-mesh` by AC on the owner's answer (2026-12-08, "Fix the script": `moveSlot`). The tile tracks
  (`range-mewtwo`, its `-viewsight` twin) keep the helper as recorded, since D8 freezes their hashes; X1b deletes them.

- **F282. The live-site check freezes at the match start under the gate runner's load** [closed 2026-12-09 on
  `fix/f282-start-freeze`: the check's fault, not the game's; the owner chose "Chase the start freeze" for the chat
  (2026-12-08) and "Frame by frame" for the fix (2026-12-09)]. **Cause:** `range.py`'s `adv(1.0)` asked for 60 frames
  in one `pokewatch.advance` call. The call returns as soon as the page has queued them (0.06 s), and SwiftShader, the
  check's software GPU, draws them afterwards. The screenshot that follows waits until the whole backlog is drawn. The
  first second of a match costs SwiftShader about 4 times a later second (14 s against 3.4–3.7 s for 60 frames, idle,
  1280 × 720): lazy first-draw work in the GPU process. Since SM-D the page queues all of it at once; before SM-D the
  synchronous compile of the first frames held the page, so the wait was split between `adv` (4.4 s) and the screenshot
  (6.0 s). Measured with a probe of range.py's steps (main 53019ad, the SM-D merge 1ae5f27, before SM-D 4878540) beside
  N busy loops at nice 10, the runner's priority: the screenshot took 14.0 s idle, 20.5 s (N 12), 22.1 s (16), 26.4 s
  (20) and 34.0 and 36.7 s (28, over the 30 s limit); before SM-D, 6.0 s idle and 15.7 s at N 28. The page never hung:
  with a 180 s limit every screenshot came. A later second costs the same on main and before SM-D (3.42–3.71 s
  against 3.23–3.71 s), so SM-D leaves no lasting cost. The staged server played no part (the probe failed the same
  way from `file://`). site-3d failed and range-3d passed because site-3d always starts first, right after the build,
  at the runner's peak load (the queue starts gates by their `est`, 150 against 120). **Players:** on the real GPU,
  `tools/smoothstart.mjs` (warm, 1920 × 1080, main's build) beside 28 busy loops started the match in 612–630 ms on
  WebGPU and 717–734 ms on WebGL 2 (3 runs each, 2026-12-09, load average about 61), with no frame over 25 ms in the
  2 s window or in 3 s of play. On a quiet machine (load average 2), interleaved, the SM-D merge took 611–630 ms and
  main 610–630 ms (6 runs each), SM-D's recorded 611–614 ms (docs/RENDER3D.md); a first set of runs on main read
  647–649 ms while the load average was still about 40 from the loaded runs before it. This branch changes no game
  code. **Fix:** `adv` and `fire_at` advance one frame per call and wait for the next animation frame, as a browser
  paces frames. Each frame steps
  `s / n`, so the ticks and draws are the same as one call of `n = round(s × 60)` frames: the check's printed state
  (positions, health, `breakT`, Rapier's query count, the navmesh's answers) is identical to the old script's, idle.
  Beside 28 loops the old `sitecheck` failed 2 of 2 (`Page.screenshot: Timeout 30000ms exceeded` at `range.py:85`)
  and the new one passed 5 of 5; the probe's paced form took its screenshot in 0.75 s. Idle, the check takes 60.8 s
  against 54.9 s. Also fixed: the descriptions in `scripts/lib/gateprofiles.ts` (perf-sim-mesh-50) and the
  `scripts/perf-sim.ts` header said the shipped rules shoot "from the eye" (D51: along the crosshair's line). docs/TESTING.md
  "Browsers" holds the rule. Decided without asking (D10; each is undone by reverting `range.py`, and range-3d, site-3d
  and range-three judge it): (1) each paced frame steps `s / n`, not 1/60, so every frame's step equals the old call's
  (the printed state is identical); (2) a wait for the next animation frame after every frame, not a wait before each
  screenshot: two animation frames after the 60-frame call still left a 10.0 s screenshot beside 28 loops (the probe's
  `60y`, against 0.75 s paced); (3) only `range.py` changes, the capture tools go to F283, and the runner keeps its
  start order (site-3d first), since the paced check passes at the heaviest load measured (wall time 197–266 s beside 28
  loops). Gates: `full`, 3 runs on the fix commit d12ab00 (site-3d passed 3 of 3, started each time right after the
  build); `holdplay` may be "not built yet" (G2b writes it), as AC's and X1a's briefs allow. The record as it
  stood when the row was open: on AC's head
  rebased onto SM-D's merge (af93b03), `site-3d` failed in 3 of 4 full runs (2026-12-08 18:15, 18:47, 20:19; passed
  19:52): `Page.screenshot` timed out after 30 s at `tests/browser/range.py:85`, the first shot after Start and
  `adv(1.0)`, with no attack fired yet; the page's `state()` call just before it returned. It is the first browser gate
  and runs beside nine CPU gates (load average about 13.7). Never reproduced by hand: 18 of 18 passes with AC's build
  and with main 1ae5f27's, idle, under busy loops, under npm test and worldcheck, and in the runner's slot with
  navwalk, npm test and worldcheck all under nice 10. main 1ae5f27 passed its one runner run. AC alone passed both its
  runner runs before the rebase. `range-3d` (the same script from a private build) passed right after each failure,
  its scene preparation 1.27 s (compile 1.05 s, 50 pipelines). Next step: run `site-3d` in the runner several times on
  main without AC, then read what the page waits on (SM-D's `prepareScene` / `prepareNow` with a cold shader cache).
  Also stale, for whoever touches them: `scripts/lib/gateprofiles.ts` perf-sim-mesh-50's description and the
  `scripts/perf-sim.ts` header still say the shipped rules shoot "from the eye" (D51: along the crosshair's line).
- **F283. Three SwiftShader capture tools still take a screenshot right after a burst of frames** [open; found by
  F282; tools, not gates; X1b-2 deleted `tools/sizecap.mjs`: two are left]: `tools/cap.mjs` and `tools/sizecap.mjs` (a step's `advance`, then its `shot`) and
  `tools/film.mjs` (its `pre` steps' `advance`, then a screenshot per frame) step capture mode with one
  `pokewatch.advance(s, {frames})` call and then call `page.screenshot`. After a long step on the 3D page, that
  screenshot waits for SwiftShader to draw the whole backlog, as `range.py`'s did (F282: the first second of a match
  14 s idle, 34–37 s beside a loaded machine, against Playwright's 30 s). No failure seen yet. A readback inside the
  page (`toDataURL`: cap's `strip` and `raw`) waits without Playwright's limit. The fix is F282's: one frame per call,
  then the next animation frame (docs/TESTING.md "Browsers"), each frame stepping `s / n`.

### Found with D51 (2026-12-07)

- **F275. The player and the hero bots aim by different rules** [T2, the owner; from D51]: since D51 the player's aimed
  attacks land where the camera sees (AC). The camera sees past corners on its side: the crosshair's line passes the
  Pokémon at its side offset, about 1.3 m for Charmander and 3.4 to 4.6 m for the giants (F132). The hero bots have no
  camera. When they move to the spatial path (Stage 7A), they take the eye launch and the eye check (CL-Q12). A player
  can then hit a bot round a corner that the bot cannot shoot back past. Before T2 (3v3 with hero bots), the owner
  decides whether that is fair, or whether the bots get a matching reach. The Hold's raid party and T1's crowds use
  their own attacks and are not affected. *TW4 (2026-12-31): closed. The player's attacks leave the Pokémon now, so the camera's side no longer gives a shot round a corner that a bot does not have. Bots still pick their own aim point (Stage 7A).*

### Found in SM-D (2026-12-07)

- **F276. On a first visit the first shot drops frames in the browser's own raster** [the next HUD pass (owner,
  2026-12-08); brought forward if it happens on repeat visits or players report that it gets in the way of aiming or
  firing]: **An accepted exception to SM-D's 25 ms line (owner, 2026-12-08), asked in game terms after the review:
  "Let’s finish the match-start fix once the usual checks pass. I’m okay with the measured first-visit load time and the brief freeze on the first shot for now. Please record that as an explicit exception to the 25 ms target, including the occasional second freeze, and pick it up with the next HUD pass. If it starts happening on repeat visits or players report that it interferes with aiming or firing, bring it forward."** Was offered: accept and merge (recommended), merge and add a chase task before X1b, or hold the merge until
  it is gone. The exception covers the frame at the first shot, the occasional second one in play and the longer
  loading line on a first visit (1.3–1.5 s from Start, against 0.5–0.7 s before). With the test browser's shader cache empty (`tools/smoothstart.mjs --cold`), every
  run has one 133–150 ms frame at the first shot (0.42–0.45 s into the match, the frame that first draws a glow, in 12
  of 12 runs) on both backends, and 5 of 12 runs one 100–133 ms frame later in play. The page's main thread works 0.7–1.6 ms in those frames and the scene makes no pipeline;
  a trace shows Chrome's raster of the page (`RasterDecoderImpl::DoEndRasterCHROMIUM`) waiting on Dawn compiling its
  own pipelines (`CreatePipelineAsyncEvent`) for page content that first appears then. Not identified: damage numbers
  drawn in the still frames and a near-invisible copy of the move tiles' recovering and unavailable states under the
  loading line did not move it (SM-D tried both, removed). With a warm cache (a second visit, or any run after the
  first on this machine) it does not happen. A browser that has shown other pages does not avoid it (`--browse`).
- **F277. A match's loading line freezes for about 0.45 s after Start** [engineering; with F76]: the Start click makes
  the run in one task (`createRun`: 296 ms of it is the navmesh's Recast build, F76), and the scene's world build
  (about 100 ms) runs in one task inside `prepare`, so the loading line cannot animate then (frames of 433 ms and
  117 ms while it is up). Play is not affected.
- **F278. Art that arrives during a match compiles its card at its first draw** [T1, or the first mode that spawns a
  species the match did not load]: `prepare` makes the cards of the sheets whose art has arrived. A species spawned
  later (`pokewatch.spawn`, waves) gets its sheet, material and pipeline at its first draw. Not on the range: its
  targets are the match's art.

### Found in X1a (2026-12-07)

- **F272. On the 3D range two replay tracks fade above CL-Q9's line while moving** [the camera's owner; diagnostic, with
  G2b's River Gorge report]: `npx tsx scripts/rigstats.ts -mesh` (F100's report): over the five tracks the body fades 4.4 %
  of the time it moves (the line is 5.5 %), but Caterpie's track 10.8 % (eye 0.51 m, the lowest of the five) and the swap
  squad's 7.9 %. Not traced. CL-Q9's rule binds River Gorge's required routes (G2b), not the range.
- **F273. No hero of the range's replay baseline swims** [engineering; with G1d's re-record]: none of Charmander,
  Caterpie, Tauros and Mewtwo is a Water type or knows Surf, so `range-swap-mesh` takes Totodile in its twin's Tauros
  slot to cover the pond's swimming (`swimTicks`), and Caterpie's and Tauros' kits launch nothing from the eye (melee), so
  `eyeCasts` is on the three tracks that fire spatial shots. When G1d re-records the range, a swimmer of its own (or the
  same loadout) keeps that coverage.

- **F274. Dev tools that open the page still assume the tile game** [engineering; each tool's next user, or X1b; **tile part closed** by X1b-2, 2026-12-09: the tile scene files deleted, the dead parameters dropped from `s2perf`, `s2matrix`, `three-actors`, `three-signal`, `looksheet`, `signalsheet`, `watersheet`, `perf`, `film`, `audiocheck`, `smooth`; whether each tool still measures what it was written for is its next user's]: since
  X1a the page with no query is the 3D range, and on it the tile-only parameters (`loc`, `map`, `world`, `stage`,
  `stageTime`, `tp`, `cam`) print a warning and change nothing. Tools whose scenes or measurements were tile-range ones
  now open the 3D range instead: `tools/cap.mjs` with the scene files that name tile maps (`?loc=`, `?stage=`, `?cam=`),
  `tools/s2perf.mjs` and `tools/s2matrix.mjs` (S2's numbers were on the tile range under `?render=three`),
  `tools/three-actors.mjs`, `tools/perf.mjs`, `tools/film.mjs`, `tools/audiocheck.mjs` and the sheet tools that pass
  `render=three` (`tools/looksheet.ts`, `tools/signalsheet.ts`). The gates are not among them: `range-three` and
  `three-signal` add `tiles=1` (X1a). A tool whose scene is a tile scene adds `tiles=1` until X1b deletes the scene, or
  moves to the 3D range.

### Found in PC-P (2026-12-07)

- **F270. A crowd that cannot reach the player piles into itself** [open, gameplay; T1, the owner]: with collision on,
  the player is solid and a crowd held up by its own side for 0.75 s goes soft on it (the queue exception, PC's D10
  item 4), so a chasing crowd overlaps itself around the player. perf-sim's crowd, hazards on (docs/COLLISION.md
  "Cost"): within 4 m of the player 110 of 200 bodies (17 without collision) and 246 of 500 (70); overlapping pairs 2,723
  and 18,752 (650 and 8,044). It is C's behaviour on main, kept by PC-P (its brief: C's behaviours do not change), and its
  cost is fixed. The live watch shows it too: `npx tsx scripts/stuckwatch.ts all 3 --physics rapier --nav navmesh
  --known tests/fixtures/stuckwatch-known.json` (the `stuckwatch-3d` gate, crowd 120) on PC-P's head gives 91 player
  episodes, 84 of them pinned (the bot held where it stands with 8 to 114 Pokémon within 2.5 m, median 86), and 112 enemy
  episodes over 113,040 enemy-seconds; main `4c41318` without collision gave 14 (0 pinned) and 83 over 272,755. TRAPPED
  stays 0 and the known-site gate passes: each pinned bot had free headings and a reachable room on the map; the bodies
  around it held it. Whether a crowd may pile up like that is a question for co-op waves (T1), with the owner's PC
  question "Do crowds jam, or feel stuck, in narrow places?".
- **F271. The broad phase hands back whole 3 m cells** [open, performance; T1, specialised (D49)]: after PC-P a move
  that does not take the teammate shortcut (57 to 59 % of moves in perf-sim's crowd: a body not yet held up, a knocked
  body, a charge) and the shortcut's teammate scan walk every body in the grid cells around the move. From 200 to 500
  bodies the candidates per body per tick grow from 28.7 to 49.1 while the swept tests grow from 2.70 to 3.62
  (`scripts/contactcost.ts 200,500`); the contacts cost 0.66 and 0.80 µs per body. A finer grid, or a walk from the
  mover's own cell outward, cuts the rejected candidates and changes only `src/sim/broadphase.ts`. Measure with
  `scripts/contactcost.ts` and keep `tests/contactref.test.ts` passing.

### Found in JL (2026-12-06)

- **F268. The range's jump block reads "apex 1.84 m"** [open, a text fix]: `src/rules/maps/range.ts` (the station's
  rule) and `src/world/arenas.ts` quote the jump's height as v² / 2g, 1.84 m. At 60 ticks a second the held jump's feet
  peak at 1.75 m, the same for every class (JL measured it). The generator's jump gate uses v² / 2g less the keep-away
  (1.74 m, `src/world/gen/gates.ts`), which matches the arc; only the two texts are off.
- **F269. A few capsule overlaps on the controller older than JL** [open, physics; found by `scripts/jlsweep.ts`]: after
  JL's guard, 25 of the sweep's ticks still overlap the world by more than 1 cm, each case present before JL too: Tiny's
  ball sliding down a face sits up to 2 cm in it with the collision reported (Rapier's own answer), a landing beside a
  face may stand 2 to 3 cm in it for one tick, and at a jump speed of 13 m/s (a balance rule; the default is 10.5) a
  fall beside a face lands 0.22 m into the floor for one tick. None after a ledge catch. Fix when it matters: the same
  fit check on a cut move's answer and on the landing (more casts on those ticks).

### Found in SF (2026-12-06)

- **F266. A closed exact mesh cuts no other part's drawn faces** [SF; the shape lane, before a map draws exact meshes
  against other parts]: the joins (docs/SHAPES.md 3.11) subtract convex solids only; an exact mesh part (`form: 'mesh'`,
  not convex) is reported in `partJoins(...).report.nonConvex` and left out as a cutter, so a face of another part inside
  it stays drawn (hidden) and a face flush with one of its faces, facing the same way, is drawn twice and can flicker. Its
  own faces are cut by convex neighbours. None on the test ground or the range (tested). Fix when needed: split the mesh
  into convex pieces for the joins (its inside rule's cross-sections, src/world/shapes/mesh.ts), or clip by its triangles.
- **F267. A kit piece and a shape part are not joined** [SF; the shape lane / G2a]: the joins run between parts only. On
  the test ground one pair overlaps flush: the field floor's slab side at z 8 (facing −z, down into the hollow) and the
  terraces' base part's side, over 10 m × 0.05 m (0.50 m², y −0.05 to 0), both `cliff`: no colour change, so no flicker
  today. A generated map that stands parts flush with kit floors or walls of another role would show it. Fix: include kit
  boxes as convex cutters in `partJoins` (their skins' boxes), with the part or the kit winning by the same rule.

### Found in CE (2026-12-06)

- **F263. The camera still hops in enclosed places for the biggest bodies and the fastest moves** [the camera's owner;
  the owner's answer to CE's question]: after CE, 67 of `camtight --enclosed`'s 300 runs move the lens over 0.5 m in a
  frame against the unblocked camera (126 before), mostly Extra Large bodies (Wailord 19 runs, Hariyama 16, Tauros 13;
  Tynamo 3) and fast flicks (23 runs) and dashes (23 runs); the largest 3.30 m (Wailord dashing on the crest). Where
  a turn or a move cuts the arm faster than the lens may move (`RIG3D.in`, 15 m/s) and the eye would not see the lens
  there, it takes the nearest good point at once. Options: a faster but still continuous move where a corner forces it
  (22 m/s measured: 56 runs, more fading), a short fade of the player's own Pokémon, or a lens that slides along the
  geometry (the owner's later strategies, CT row). The brief's "can wait" question; docs/RENDER3D.md "Enclosed places".
  *TW3-P (2026-12-30): replaced by F348, the same question for the camera of D69.*
- **F264. The camera's probe costs about twice what it did** [render; with any frame-budget task]: on the replay tracks
  in Node on Rapier and on both flags, 28–92 µs a frame (12–53 before CE), 33–86 rays (15–48): the line-of-sight ray for
  every point tried and the look ahead's second shoulder search. About 2 % of the frame's 4.0 ms p95 budget at worst;
  not measured in the browser. A cheaper look ahead would skip its search when neither the turn nor the move changed
  much since the last frame.
  *TW3-P (2026-12-30): 64–110 µs a frame in Node, 79–124 rays: the longer look ahead and the look under roofs. Not measured in the
  browser.*
- **F265. Fading while the view turns rose in enclosed places** [the camera's owner; needs play]: with the view swept,
  frames with the player's own Pokémon faded over half went from 52 to 165 of `camtight --enclosed`'s turning runs
  (876 against 857 over all 300 runs); on all sixteen replay tracks together fading while moving went from 1.8 % to
  2.7 %. CL-Q9's line (5.5 % fading while moving) is per map: one track now crosses it, gorge-hold (Tauros on the
  adapter's River Gorge, tile physics: the frozen test ground, D8), 1.5 % → 7.9 %; one was over it before CE and is
  further over, grotto-totodile (the adapter's Shoal Grotto), 25.9 % → 27.4 %; gorge-hold-navmesh 0.0 % → 3.0 %; the 3D
  stack's gorge-hold-3d 1.3 % → 1.5 %. G2b repeats the report on the generated River Gorge (F100). Lenses that used to stand behind a wall now stand in front of it, nearer the body, and after a pull-in the
  lens holds 0.25 s and eases out over 0.45 s as before (CL-Q9's starting values). The owner's walk judges it.
  *TW3-P (2026-12-30): with the camera of D69, 165 frames of the turning runs and 1,195 of all 300 (1,077 before its tight spaces); on the
  replay tracks 1.1 % while moving. 707 of the frames are dashes.*

### Found in EA2e (2026-12-04)

- **F256. The held-out pose `h-north` sees the ledge's face, not the water** [the next water sheet's poses]: from (35, −11)
  the upper stream pool lies on a 2 m ledge above the lens, so both of the pose's read points fall on rock (L\* 59,
  a\* +15). A held-out pose needs its subject in view checked before any frame, without looking at the frame (as F225
  says for the card).
- **F257. The flow streaks are under their mark at the stream pose** [the owner's review of the sheet]: taking streaks and
  white water away moves 0.78 % of `w-stream`'s pixels (mark 3: at least 1 %). The pose shows mostly the pond; the stream
  pools are a thin strip at the large Pokémon's camera, and the lines show only in front of the cascade's landing. Either
  stronger streaks or a pose on the stream; the owner's review decides whether they read.
- **F258. A low lens cannot see the pond's shore foam** [the water step; D33 answer 3]: the pond's surface lies 0.25 m under
  its bank, so the bank's lip hides the first metre of water from a small Pokémon's camera. The bank pose uses a medium
  Pokémon. Sloped natural banks are the water step's.
- **F259. A rock in a liquid space is a flat stepping stone** [EA2d; the shape system]: the generator stands it 5 cm proud
  of the surface, drawn as a flat slab in the rock colour. The concept's rocks rise well out of the pool.
- **F260. The look assumes a level surface per body** [the water step; D31 item 6]: `WaterBody.level` and the fall finder
  (which crosses a rim level with the water) read today's level liquids. A sloped stream surface needs the surface's
  height per point and the flow from its slope.
- **F261. Falls are drawn only** [N6; WORLDGEN3D U29]: a sheet hides nothing from the sim's sight, and a Pokémon behind one
  is drawn through it. Every fall on the bench runs down a rock face, so none has room behind it. A fall with a space
  behind it needs N6's sight screen.
- **F262. The camouflage lint reads water as a lit top** [the readability lint's owner]: water is 45 % self-lit, so in
  full shade it is brighter than the lint assumes, and the lint is the stricter of the two. Kept as is: it passed.

### Found in EA2c (2026-12-03)

- **F242. Before EA2c the cards in sun ignored the key light's colour** — **fixed** (EA2c, 2026-12-03): the card in sun
  took the binding's actor light alone; the sun's colour fed only the sun-visibility ratio, so EA2b-R's
  `envcard=neutral` and `envcard=world` drew the same card, and the owner's D35 review of sheet D compared two identical
  cards. Now a sun tint carries the gain and the colour influence (docs/RENDER3D.md "Environment art (EA2c)").
- **F243. The pond's banks hold almost no plants** [the water step (D31 item 6); `/design` with the owner]: the drop rule
  (G1c's eased rule: a plant beside lower standable ground is at most the decoration limit less the drop, eased over
  5 m) caps a plant within about a metre of the bench pond's water near zero, because a swimmer's eye stands lower. The
  concept's banks are lined with plants and reeds. It needs the bank's own shape (the water step) or a review of the rule
  for liquids.
- **F244. Plants in reach are at most 0.231 m tall** [N6 (tall grass hides, D31 item 4); the owner]: the concept's
  meeting places hold ferns, foxgloves and broad leaves of 0.4 to 1 m at a path's edge, a wall's foot and a bank. Today's
  restriction stands (D32): a taller plant in reach would hide a body the game does not hide (Q15.8). So the bench's tall
  families are a far fringe past the camera keep-out, and at Tynamo's camera the in-reach plants hardly show. Tall plants
  in reach need the concealment step (N6) or a gameplay kind of their own.
- **F245. A crown's shade on open grass is darker than the concept's** [the next light round; the owner]: 0.527 of the
  open grass's L\* at `c-tree` (the concept 0.63; the sheet's band 0.55 to 0.75). The plants cast it; the ratio is the
  concept light's fill (1.2), and F226 bounds the fill (Geodude on rock sides). Measured as F223 asked.
- **F246. "Brighter in sunlight" is hard to see at gain 1.1** [the owner, sheet C]: the card's median L\* rises 1.3 (the
  mark asked 2); gains 1.0, 1.1 and 1.3 look nearly alike at the gameplay camera. A higher gain pushes sprite colours to
  white (2.6 % of the roster's pixels from 1.15, Metapod 11.8 %). Brightness alone barely changes a lit sprite; the
  contrast against the shade (EA2a's `shade`) is what reads. The owner picks.
- **F247. The sheet's mark 6 read the gain, not a colour cast** [the next sheet that marks the card light]: its neutral
  clause compared the shipped frame (gain 1.1) with gain 1.0, so it measured the gain's own Lab shift (Δa\* 1.22). A
  corrected clause compares influence 0 with a frame of the same gain.
- **F248. The vegetation has no distance culling** [EA2f, or a larger map]: every instance draws at every distance
  (`frustumCulled` off), 330k triangles in the bench's frame with the shadow pass against 25k before, +0.5 ms at the
  median. A map larger than the bench needs culling by distance or level of detail. *(VS, D44: frustum culling of the
  vegetation and its casters; culling visible geometry by distance stays here.)* *(VS, 2026-12-10: the batches culled
  to the view's frustum, in cells, measured no gain on the bench and were removed; the batches draw with
  `frustumCulled` off as before. A larger map brings this row back.)*
- **F249. The AI comparison is dropped (the owner, 2026-12-04: "tree fine, drop AI trial")** [the owner: delete the folder]: the owner
  judged the Blender great tree fine, so the great tree's method is the Blender script. Nothing was run. The port
  (`trellis2-metal`) and TRELLIS.2's weights (16.2 GB) and decoder are in `../ea2c-ai-trial/` (outside the repository,
  about 16 GB with the tools) and can be deleted. The DINOv3 request at Meta is no longer needed. The input crops tool
  (`tools/ea2c_aicrop.py`) stays. The trial can be reopened for EA2d's one-off organic pieces if the owner asks
  (docs/environment-art/AI_TRIAL.md "Status (2026-12-04): dropped").

### Found in GT (2026-12-03)

- **F250. The art bench has no ground past its edge** [EA2f, or a backdrop-ground step; the owner]: the band beyond the
  edge stands at y 0 over the haze. *(GT round 3: the great tree now stands on its own knoll; the rest of the band has
  no ground.)*
- **F251. The crowns draw darker than the concept's lime** [the next light round, with F245; the owner]: at the gameplay
  camera every tree's crown, the great tree's included, reads mid-green where concept 02 and 03 show a light lime top.
  The leaf slot's colour (`7cbf34`) and the concept light set it, not the geometry. *(GT round 3: the great tree's own
  slot `gt-leaf` is brighter, b6e04a; its crown still reads darker than the reference's. Round 4 rebuilt the crown's
  geometry; the colour stays open, F254.)*
- **F252. The great tree's crown shades the bench's north-east corner** [EA2f, where the pool basin places the tree; the
  owner]: the concept sun stands east-south-east at 40°, so the 22 m crown 18–32 m up throws its shade 18–29 m
  west-north-west, about x 30–48, z 10–40 on the bench (the sheet's `gt-edge` frames stand in it). The camouflage lint
  holds in full shade (EA2a), but where the tree stands in the pool basin decides which play space lies in its shade.
- **F253. The frame budget's absolute limits were not judged for GT** — **answered** (GT round 5, 2026-12-04; the sheet's
  README, "Frame time: the investigation"). The capped GPU p50 is not a reliable instrument: the same setup measured
  twice differs by up to ±1 ms, because the GPU picks its clock each run. Uncapped and interleaved, the measures agree to
  about ±0.05 ms:
  - the frame's p95 is 3.29 ms at the median (budget 4.0); 2 of 21 runs with everything reached 4.14 and 4.19 ms under
    load, so the tail's margin is not established;
  - the great tree's group costs 0.135 ms;
  - all the vegetation costs 1.85 ms, so EA2c's +0.6 ms vegetation mark is not met at full clock (F255).
  *(Reopened by D41: round 4's 0.58 ms median against the 0.6 limit, with one of three runs over, was not a robust
  margin.)* (Round 4 measured the vegetation's cost at 0.58 ms at the median and the p95 at most 3.29 ms; the
  sheet's `perf-r4-1080p.txt`.)
  [the next quiet-machine perf run; EA2c's merge]:
  the 1080p runs ran on a loaded machine, where the unchanged round 1 also failed both limits (vegetation cost 0.80 ms
  median against +0.6; p95 up to 4.28 against 4.0). GT's own increment was +0.05 ms at the median. Re-run
  `tools/s2perf.mjs` at 1920 × 1080 on a quiet machine (no plants, round 1, GT) and record it in the sheet.
- **F254. The great tree's decorative surface and its rendering are deferred** [the next light and material round, with
  F245 and F251; the owner] (D39, D41: "Defer fine decorative details where appropriate"; round 5 added the leaf shapes
  themselves). Four items:
  - leaf bumps on the clusters' tops, the bark's scars and claw marks, moss tufts;
  - the banded (cel) shading on large foliage facets;
  - the ink's width on foliage (round 3's diagnosis: a minor contribution);
  - the crown's colour against the reference's lime (F251).
  The geometry is round 4's.
- **F255. The vegetation's shadows cost 1.54 ms at full clock** [the owner; a light or performance round; EA2f]: measured
  uncapped (GT round 5):
  - all the vegetation: 1.85 ms against none;
  - the vegetation with shadows off: 0.31 ms over none;
  - the great tree's group: 0.135 ms.
  The cost is the tall families beyond the play edge (trees, bamboo, bushes, logs) drawn into the shadow map. EA2c's mark
  (+0.6 ms, set and checked with the capped instrument) is not met when measured properly. Options to weigh: no shadow
  casting past the keep-out (their shadows fall on the band and the haze), a cheaper caster LOD, distance culling (F248),
  a smaller shadow frustum. The frame's p95 is inside the 4.0 budget at the median (3.29 ms, round 5, 6 of 6 runs), but
  its tail is not established: 2 of 9 uncapped round-4 runs reached 4.14 and 4.19 ms under load (the sheet's README).
  Nothing is blocked today; a margin claim needs a quiet-machine run. *(Taken by VS, D44, 2026-12-04.)* **Closed by VS
  (2026-12-10):** the premise was wrong. The cost was three's uniform path for the batches' matrices, paid in the view
  and again in the shadow map, and mostly on the CPU, where the GPU timers do not see it (docs/RENDER3D.md "Shadows
  (VS)"). With the fix the vegetation costs +0.52 ms on the orbit and +0.75 on the walk (F305); the margin is F253's.

### Found in EA2a-P (2026-12-03)

- **F215. A capture's ambient petals move with the number of three.js objects the page builds** [tools; small]: capture
  mode seeds one page-wide `Math.random` stream (`src/main.ts`), and three.js draws each object's id from it, so a page
  that builds a different number of objects (the lit card against the unlit, the shadow map on or off) moves where the
  meadow's ambient petals spawn (`src/render/renderer.ts` `ambient`). Two captures of one configuration are
  byte-identical; captures of two configurations differ by a few petals (0 to 308 pixels per 1280 × 720 frame, none on
  the player's card: docs/looksheet/2026-12-03-actorlight "EA2a-P", the `?shadow=0` check). A frame comparison across
  configurations reads the card's pixels or masks the petals. Fix if it gets in the way: a seeded stream of the
  render's own for the ambience.

### Found in EA2a (2026-12-03)

- **F206. At the fixed hour a Pokémon's own shadow lies almost under its feet** — **on the bench, a lower sun** (EA2b-R,
  2026-12-03, D33 answer 1: the concept light stands 40° up; the range keeps 11:00 until the owner approves the direction)
  [EA2b (light as data) or TD; the
  owner]: the range's sun stands 75° up at 11:00 (`meadow`, `basin`), so a card's cast shadow is about a quarter of its
  height long and its sprite shape hardly shows; at `tod=16` it reads clearly (docs/looksheet/2026-12-03-actorlight
  `low-sun`). The sun's height is the light's, not the card's.
- **F207. A card misses an occluder closer than its half-width on the sun's side** [EA2f, if play shows it]: the shade
  sample moves toward the sun by the card's half-width plus 0.15 m so the card never reads its own cast shadow
  (docs/RENDER3D.md "Pokémon in the world's light"); a wide Pokémon pressed against a wall on its sunny side draws in sun.
  Not measured in a frame (the sheet's tall species stand partly above the 1 m shade strip).
- **F208. Readability caps how dark a Pokémon may go in shade** [the owner, after play; `/design`]: the roster
  camouflage lint, with the lit sprite colours against the world in full shade, passes up to `shade` 0.25 on `meadow`
  and `basin`; at 0.30 Snorlax on a shaded station plate is 53.5 % camouflaged (line 50 %), and `basin` adds Geodude on
  rock sides (50.8 %). The `world` preset (0.65, the ground's own share) fails it: Geodude on a station plate on `meadow`
  and on cliff and wall sides on `basin` (50.8 %). The brief's Tynamo, Hariyama
  and Eternatus pass under every preset (worst: `world`, Tynamo on the `basin` floor in shade, 46.6 %). Going darker needs an aid
  (a floor on the card's brightness, the outline treatments of docs/ENVIRONMENT_ART.md 5.3, or a review of the lint's
  line in shade).
- **F209. Ground decals draw over the front of a card's lowest rows** [I2b's decals; small]: the oval (today) and the
  contact disc are depth-tested against the ground, so their front half darkens the card's feet where it stands in front
  of them (visible on Charmander's feet in the sheet's `today` frames). Pre-existing for the oval; the contact disc
  inherits it. Since EA2a-P (2026-12-03) the contact disc draws under every card within the shadow map's reach in every
  3D view, by default.


### Found in EA2b-R (2026-12-03)

- **F223. Mark 4 read no shadow at either written point** [the next EA2 sheet that marks the light]: (−26, −5.4) lies on
  the stair's cheek (the stairs stand at x −28 to −26), and the held-out (−13.3, −1.6) lies outside the rock's shadow
  under the concept sun. A corrected point, (−23, −5.3), 0.7 m from the terrace's south face, gives 0.519 of the sun's L\*
  (band 0.55 to 0.75) with a cool shift of 23.2. Near a wall the occlusion and the enclosed sky fill darken the shade
  beyond the light alone. The bench has no shadow on open ground except the Pokémon's own, so the light's open-ground
  ratio is not measured in a frame. Worked from the light's values: a flat open top under the concept light takes key 0.715
  and fill 0.42, a shade of about 0.37 of the lit luminance. A sheet with canopies (EA2c) has open-ground shade to measure. *(EA2c, 2026-12-03: measured under a crown on open grass: 0.527 of the open grass's L\*, F245.)*
- **F224. The contact and the damp at a wall's foot are measurable but hard to see at the gameplay camera** [owner, after
  the round's review; EA2c's plants at the foot]: taking either away moves 7.4 % and 3.6 % of the close view's pixels, but
  at the sheet's size neither reads as its own phenomenon. At 0.4 m from the wall the moss covers the damp (ΔE76 1.8,
  mark 5). The foot in the terrace's shade is dark: L\* 26 against 67 in open sun. By the owner's rule these two are
  incomplete. Plants at the foot are EA2c's; a stronger contact line darkens the foot further. *(EA2c, 2026-12-03: clumps and ferns now line the foot, under the decoration limit; 4.8 % of the close view's pixels change. The contact and the damp themselves are unchanged.)*
- **F225. The held-out pond pose puts the Pokémon over its bank rows** [the next sheet's poses]: at `h-pond-east` the card
  stands over the near bank's measuring rows, so mark 6 reads the card's orange there. The far bank shows the bands. A
  held-out pose needs its rows checked against the card's place before any frame.
- **F226. Geodude against rock sides in full shade sits on the camouflage line** [F208; the owner, if the shade changes]:
  under the concept light the row reads 50.8 % (line 50 %) at fills 1.05 to 1.15 and 1.25 to 1.3, and passes at 1.0 and
  1.2. One cluster of the sprite's pixels crosses the line. The shipped preset uses 1.2.
- **F227. Round 1 is kept for the comparison** [the task after the owner's ruling on round 2]: `envround=1` keeps round 1's
  per-vertex blend (`groundBlend`), the ground's refinement (`refine`, `groundCell`) and the hash noise reachable, with
  their tests. Remove them when the owner rules on round 2 (the tests whose subject is round 1's bake go with them, named
  in that task's brief).
- **F228. Mark 5's "wall terms off" clause misjudged the base** [the next sheet's marks]: with the wall's terms off, the
  wall's base still differs from 1.5 m up by ΔE76 9.2. In round 1 it is 10.4, from the profile's vertical gradient and the
  per-vertex occlusion. A clause that isolates the moss compares against that baseline, not against zero.
- **F229. The open meadow still reads as one field, and the concept light looks like today's on lit ground** [EA2c, EA2d,
  EA2f; owner after review]: the concept's sunlit grass is nearly uniform too (ΔE 3.8 across its clearing). Its variety
  comes from canopy shade, tufts, flowers and rocks, which the bench does not have (composition). On lit grass the warm key
  and the cooler fill nearly cancel. The light's difference shows in shade and in the long shadows, not in sun. *(EA2c, 2026-12-03: crowns' shade, sparse tufts and daisies in clumps; the meadow still reads mostly as one field at the gameplay camera: F244.)*
- **F233. The Pokémon's shadows and the pond's banks need refinement** [owner, 2026-12-03, D35 item 2; not blocking EA2c]:
  "The contact occlusion, damp bands, Pokémon shadows and pond banks still require refinement. Keep these items open, but do
  not block the vegetation work on them." The contact occlusion and the damp bands are F224. What the owner sees in the
  Pokémon's shadows was not said: ask before changing them (EA2a's `shade` is the owner's pick). The banks' shape is the
  water step's (D33 answer 3); their colour bands are EA2b-R's.

### Found in EA2b (2026-12-03)

- **F217. The sheet's mark 1 mistook the top rows for sky** [EA2c's sheet; `/design` if the owner wants it]: at the bench's
  poses the top 12 % of the frame holds trees and the terrace's wall, which the base is meant to reach, so "the top rows are
  identical" fails for `colour` (0.9 to 31 %) and for `ao` at the wall pose (9.7 %). A corrected mark masks the sky by its
  colour or by depth. Also its 2 % clause fails at the low Tynamo pose (1.2 % and 1.1 %), where the lens sees mostly sky and
  far ground. The marks stand as written (docs/looksheet/2026-12-03-envbase). *(EA2b-R, 2026-12-03: not applied there.
  Its brief asked for it, but its mark 8 was written before any frame with the same cut by row, and its measure was not
  changed after the frames: docs/looksheet/2026-12-03-envbase2 "Changes made after the marks were written". Still open,
  for EA2c's sheet.)*
- **F218. The camouflage lint was not rerun on the base's ground colours** — **done for round 2** (EA2b-R, 2026-12-03:
  `camouflage` takes extra ground tops; `tests/envart.test.ts` lints round 2's eight ground colours under the concept light
  and today's, in sun and in full shade; F226). [the next EA2 task that changes ground colours;
  docs/ENVIRONMENT_ART.md 6.7]: `scripts/lib/rangelint.ts` reads the range's model and bindings. The blend's four colours
  (moss green, bank soil, dirt) and the variation's extremes are new ground behind the roster; the brief named the lints
  (6.7). Mark 6 of the sheet: not run.
- **F219. Light and atmosphere are only partly data** — **narrowed** (EA2b-R, 2026-12-03: the sun's height and turn, its
  colour and strength, and the shade's colour and strength are data on the bench, `LightOverride`; the sky gradient and the
  aerial perspective curve remain the binding's) [EA2c or TD; F206]: `ATMOSPHERE` holds the map's fixed hour and a fog
  multiple. The sun's height (F206: a Pokémon's shadow lies almost under its feet at 11:00), the sky gradient and the aerial
  perspective curve remain the time-of-day table's and the binding's. Moving the sun is a look the owner decides.
- **F220. The ground refinement triples the ground's triangles and the shadow pass pays for it** — **gone in round 2**
  (EA2b-R, 2026-12-03: the ground is painted per pixel from the field, not refined, 23,301 triangles on the bench; round 1
  keeps it, F227) [EA2b+; any map that turns
  the base on]: 22,127 → 86,153 triangles on the bench at 0.75 m (+0.29 ms). The 80,000-triangle budgets of the model do not
  count render chunks, but the frame's 4.0 ms does. A bigger map, or the range with `?envart=1`, was not measured; the range
  has not been looked at with the base on (dev only, off by default).
- **F221. The bench marker draws with the `cover` role's lens dissolve** [EA2c when a family needs another role]: a prop
  between the lens and the Pokémon dissolves like the range's rocks; right for a scale marker, not necessarily for plants. *(EA2c, 2026-12-03: every plant slot dissolves as the prop roles do, the both rules near a low lens; no family needed another role.)*
- **F222. The base's occlusion is faint under the 11:00 sun without `aoDirect`** [owner, after play]: ambient-only occlusion
  moved a wall foot's lightness by 3.2 % (first run); with `aoDirect` 0.6, the default, 4.9 to 5.4 % on its own. Contact
  shadows in the concept are painted darker than the light model gives; whether to go further is a look.

### Found in EA2d (2026-12-03)

- **F240. The fit measure allows no visible detail on any face a Pokémon can take cover behind** [FM; D36]: measured on
  `main` `d14791e` with scripts/shapefit.ts's bodies on the test ground's `boulder` and `ledge-80`. Two causes:
  (1) take cover's and shoot past's size term, the cover room (keep-away 0.10 m less the smallest class's eye-to-top
  margin, `0.552 × (1 − eye fraction)`), is 0, so both tolerances fall to the 0.005 m floor; (2) shoot past reads
  ±Infinity wherever only one of the two shapes is hit, so any change to an outline fails, whatever its size. The drawn
  shape as the parts grown by 0.005 m already fails take cover (0.007 m against 0.005 m) and shoot past (Infinity);
  grown by 0.02 m it still passes stand on (0.020 against 0.028) and walk against (0.027 against 0.030). Shrunk by
  0.005 m, stand on and walk against also read Infinity at edges where the normal line misses the drawing. The owner's
  direction for the rebuild is D36.

### Found in `/design FM` (2026-12-03)

- **F241. Shots meet the world as a thin line but are drawn 0.4–0.9 m wide** [`/design`]: `rules.aim.worldRadius` and
  `beamWorldRadius` are 0, so a shot meets rocks by its centre line, while the bolt, orb and beam are drawn with radius
  0.4, 0.7 and 0.9 m (`rules.moves`). D37 answer 3 names "the projectile's visible physical core and intended collision
  volume". FM measures against today's rule and adds a visible core per attack kind as data; whether shots should meet
  the world with a real width is a game rule for a `/design` talk. *TW4 (2026-12-31, D70 item 2): the owner keeps the middle line for now ("if the crosshair sees past the corner, I can shoot past it"). The clearance is a number per kind and per move (`needs.room`, 0 today). Shots an equal width would lose at corners of the shape test ground: 6.2 % at 0.4 m, 12.0 % at 0.7 m, 16.8 % at 0.9 m (`scripts/aimmiss.ts corners`). Open only if playtests show the clipping looks worse than losing those shots.*

### Found in PC-R (2026-12-03)

- **F231. A dash's damage depends on how long the target stays in its hit zone** [open, balance; before PC's promotion]:
  the dash's hit zone strikes every Pokémon inside it at each 0.08 s check. With the flag off, Tauros' Tackle passes
  through a standing Rattata and strikes it twice (95 health), and a dash that grazes a Pokémon strikes it once. With
  Pokémon collision on, PC-R makes it one strike per Pokémon per charge (the owner's "One hit per Pokémon",
  2026-12-03), so a charge deals about half its flag-off damage to a target it passes through. The promotion brief
  decides whether one strike per charge becomes the rule everywhere and whether `KIT_TUNING` retunes dash damage.
  **Answered (2026-12-06, D49 item 1):** "Keep as played". One strike per Pokémon per charge becomes the 3D game's rule
  with PC-P, and dash damage does not change (the tile game, frozen, keeps its strikes until X1b). **Closed (PC-P,
  2026-12-07):** collision is on by default on the 3D stack, so every charge there strikes each Pokémon once.
- **F232. Collision probes that spawn a target and charge it at once hit inside its spawn grace** [open, small, tests]:
  `tests/collision.test.ts` `stand` and `tackle` (PC) spawn the target and start the dash in the same tick, so the
  first strikes fall inside the 0.25 s spawn grace (`hurtable`, `src/sim/combat.ts`) and deal nothing. PC's probes
  assert shoves and stops only, so they hold; PC-R's probes wait 20 ticks (`standSettled`). A measurement that reads
  damage must do the same (it misled PC-R's first question to the owner, docs/tasks/PC-R.md answer 3).

### Found in SH3 (2026-12-03)

- **F234. Feet under a deck found the deck where their own polygon is eroded** [SH3; done on the test ground; the
  natural range and G2a]: with `locate`'s 2 m layer tolerance (rules.nav.layer) and the root bridge 2.0 m over the
  lower path, feet within 0.5 m of either wall under the bridge (the narrow group's polygon eroded there) were located
  on the deck: 361 of 2,301 samples with feet at the ground (the narrow group, every 0.05 m under the bridge), 1,083 of
  6,903 with feet also 0.3 and 0.6 m up (docs/SHAPES.md 3.10 item 8). On the agent's own polygon
  `locate` never swapped. **The owner's answer (2026-12-03): "Keep the fix (Recommended)"**: on a map with stacked air
  spaces the tolerance is the least floor-to-floor gap less rules.nav.layerStack (0.61 m; src/nav/world.ts `layerOf`):
  1.39 m on the test ground, none located on the deck; the shipped maps keep 2 m. Open: a polygon reads its floor from
  its vertices (F78), 0.668 m off at worst on the test ground's slopes, so a slope directly under a deck 2.0 m up could
  still swap; and a body jumping more than 1.39 m over its own floor on such a map finds no polygon until it lands.
- **F235. A polygon joining a flat top and a slope can lie inside the slope** [open; nav, the natural range]: Recast
  joins a flat area and the slope that meets it into one polygon when both lie in one region, cut only at the 12.8 m
  tile seams; the polygon reads heights from its vertices, so a long strip of flat top joined to a slope puts the
  vertex average (and the floor read there) inside the slope's wedge. On the test ground a west terrace from z 3 (or
  6) put it 0.72 m inside, which `tests/shapeground.test.ts` refuses; from z 6.5 none. It depends on where the seams
  fall, so every natural map with slopes may meet it. Options: the detail mesh (F78: the wasm fails), three-sided
  polygons on shape maps (more polygons; moves no shipped navmesh if scoped), or a navmesh area per slope (Recast
  never joins areas).
- **F236. Class A's refusal cannot check a station in a narrow tunnel** [small; src/world/gen/gates.ts]: it routes to
  the goal snapped up to rules.nav.goalSnap (4 m), and a Large polygon 2 m outside the tunnel's wall meets it, so the
  tunnel's station names no `refuse`; the judges and `tests/shapestack.test.ts` check the refusal (no floor polygon of
  Large or Extra Large inside). A refusal that also asks for no polygon of the group within the station's space would
  check it.
- **F237. The test ground's watch: Extra Large walks back and forth in a crowd in the south-east corner** [diagnostic;
  PC's "Do crowds jam?"]: `npx tsx scripts/stuckwatch.ts mesh:shapeground 3 --physics rapier --nav navmesh` (PC off):
  no TRAPPED, but 7 player episodes, all Feraligatr beside the east slope's wall at (23.1, 18–19) with 91–118 enemies
  within 2.5 m, and one enemy (Sentret) stuck at the east slope's foot in the same crowd, over 9,499 enemy-seconds. SH2's
  half alone had none. The corner between the slope's wall and the map's edge is a pocket a crowd fills. On SH3's
  commit (the gate run, the west terrace from z 6.5): no TRAPPED, 3 player episodes among 60–112 enemies (two in that
  corner, one at (−6.6, 18.4)) and the same Sentret stuck at the east slope's foot, over 11,496 enemy-seconds.
- **F238. `chain` profiles are regular polygons** [the generators; EA2d, the natural range]: a chain's cross-section is
  `sides` points on a circle, so its underside sweeps every height over the ground under it (the point-wise clearance
  refuses it over walkable ground) and a flat walkable top 1.6 m wide needs a hexagon 2.8 m thick. SH3 built the root
  arch as a slab on tapered legs and the tunnel as walls and a roof. A profile parameter (a flat top and underside, or a
  given polygon) would let a root be a crest or a tunnel shell.
- **F239. The judges read a straight walk as round** [fixed in SH3; scripts/shapejudges.ts]: the field's distance over
  the open field's large polygons read the walks under the arch and through the tunnel 8 m longer than the straight
  line, past the 3 m detour, so every group read "round" there. The judge now also reads a group as through when its
  navmesh has a polygon within the climb of the ground at every 0.25 m of the line.

### Found in SH2-R (2026-12-03)

- **F230. Ground marks with no body under them read the ground from the sky down** [SH3, G2b (D48: G2a's walk runs no
  Hold)]: the objective's pad, the
  tide's warning, an own meteor's landing ring, a hostile area telegraph and a line attack's warning strip call
  `height(x, z)` with no reference (`src/render/signalfill.ts`; the 3D view's reaction rings and zone decals in
  `src/render/renderer.ts` too). Under an overhang, a roof or a deck on a mesh map, each lies on the top surface. None
  carries a height: the objective, the zones and the `telegraph` and `line` events have x and z only. Today none is
  reachable under a roof on a mesh map: the Hold, the tide and the throw are tile-only until G2a, and the meteor is the
  one exception (an aimed meteor can land under a roof; its damage ignores height, and a meteor from the sky landing
  on the roof is arguably right). Fix: give the objective, the zones and the two events a height in
  the sim (a contract change, outside a render task), then pass it as the reference. SH2-R decided not to guess one in
  render (a thrower's feet would put a 10 m strip under a terrace it crosses).

### Found in SH2 (2026-12-03)

- **F210. A route over a drop link can cut across a solid** [open; I3/I1c's drop links, docs/OVERHAUL_3D.md "Drop
  links"]: a drop link's portal is a stretch of the upper edge, and the route's next point after it can lie metres along
  the landing; on the test ground the straight line from the take-off (the field, beside the terraces' corner) to that
  point (in the hollow, 4 m on) crossed the terraces' corner, and an Extra Large trainer following it met the corner and
  stopped (scripts/worldcheck.ts, before the hollow was reshaped so its open edge faces the field squarely: docs/SHAPES.md
  3.9 item 4). The link's own check sweeps straight out from the edge, not along the route.
- **F211. The boulder's top has no navmesh** [open; the map, or a per-map region size]: the `rock` generator's top cap
  (about 1 m across on the 2.2 m boulder, less on the 1.45 m one) is under Recast's smallest region (`rules.nav`
  minRegionArea, 0.64 m²) once eroded by any group's radius, so no enemy routes onto it; the player stands on it (the
  validation set). A flatter top (a generator parameter) or a smaller region on shape maps would give it one.
- **F212. `?shapes=` names two things** [small; tooling]: the shape switch (`?shapes=1`) and G1c's dev shape language
  (`shapes=concept`, src/render/world3d/devlayer.ts). They never meet (`1` is no language), but one page cannot take both;
  a rename of either is a one-line change with its docs.
- **F213. The step band puts walls beside every slope and stair between levels** [`/design`, before the natural range]:
  a slope's or a stair's open side sweeps every rise from 0 to its height, so emit's band (docs/SHAPES.md 3.9 item 3;
  NATURAL_ENVIRONMENTS R2, kept as a hard rule) refuses it unless walls or rock stand beside it, as a ramp has cheeks.
  The test ground's slope and stair have walls. Natural terrace slopes in the pool basin will meet the same rule:
  whether R2 stays hard on a slope's side, or gives way to the judges' agreement (as R3 did for gaps), is the owner's.
- **F214. The small-part rule's height term never applies on the lattice** [small; SH1's rule, `rules.shapes.small`]:
  a part's top stands a whole number of 0.05 m cells over its support, and the rule drops a part lower than 0.05 m, so
  with the defaults only a part thinner than 0.10 m in plan is ever dropped (found writing SH2's test of the rule:
  `tests/shapeworld.test.ts`). `≤` one cell, or a height of 0.10 m, would let a one-cell lip drop; the walk (and EA2d's
  detail) decides whether that is wanted.

### Found in SH0 (2026-12-03)

- **F202. The controller's step-up passes only axis boxes** [SH2]: the roll (`src/physics/controller.ts` `roll`) leaves
  out of its carry only the axis boxes whose top lies within the step, so a body never steps onto a turned box, a convex
  part or a closed mesh, however low (G0b's Tiny that "rolled 0.30 m up" a 0.70 m block). Measured on `spike/sh0-shapes`
  (`npx tsx scripts/sh0/stack.ts`): before, Tiny, Medium and XL stop at a turned 0.45 m step; after giving every solid
  part a top, all three stand on it at 0.450000 m, as on an axis step; 16 of 16 replays as recorded. SH2 builds the fix
  (docs/SHAPES.md 3.3). **Built in SH2** (2026-12-03): every solid part's top in the roll's carry; Tiny, Medium and Extra Large stand on a turned box, an axis box and a hull 0.45 m high at 0.450000 m (`tests/shapeground.test.ts`); docs/SHAPES.md 3.9.
- **F203. `NavWorld.replace` rebuilds the whole navigation soup on every change** [SH4]: 1.1–2.1 ms on the range and the
  rockfield before the touched tiles are rebuilt (`scripts/sh0/change.ts`). SH4 replaces only the changed object's
  triangles (docs/SHAPES.md 5.4). **Built in SH4** (2026-12-09): a shape object's change leaves its start faces out of the
  map's soup (`NavSoup.kill`) and reads a small soup of the changed objects beside it (`NavWorld.setObjects`); the map's
  soup is never copied again (`tests/shapechange.test.ts`, F203's test). `NavWorld.replace` itself is unchanged.
- **F204. `NavGraph.locate` could swap close layers** [SH3]: it reads a polygon's floor from its vertices and picks the
  floor nearest the feet within the layer tolerance (2 m); two walkable layers closer than its read error could swap. On
  the stack yard both 3.6 m arch tops read 3.29 m (0.31 m low; not traced); the layers (3.6 m apart) did not swap. SH3
  tests an upper route 2.0 m over a lower one (docs/SHAPES.md 6.1). **Tested in SH3** (2026-12-03): on its own polygon an
  agent keeps its level on the bridge, under it, on the crest and on the slopes (`tests/shapestack.test.ts`); off it,
  beside the walls under the bridge, feet found the deck: F234 (fixed on maps with stacked spaces, the owner's answer).
- **F205. EA2d's fit envelope is wider than the shape system's** [`/design`, before EA2d]: EA2d assumes
  docs/ENVIRONMENT_ART.md 6.6 (one tolerance, 0.10 m; kit 0.05 m); docs/SHAPES.md section 4 sets per-function
  tolerances by Pokémon size and object scale (ceilings 0.03–0.05 m; 0.10 m stays the hard cap). Art that fits 6.6 can
  fail section 4 on a small rock a Tiny reaches. `/design` decides whether 6.6 adopts section 4.
  **Answered** (owner, 2026-12-03, D36): "Tight where Pokémon touch": section 4 replaces 6.6's single tolerance. The
  measure itself is rebuilt first (F240, task FM).

### Found in BR (2026-12-03)

- **F195. The step height is not a balance value** [open, needs an owner decision if wanted]: the 3D generator's rungs
  and bands (`src/rules/envelope.ts`), the navmesh climb (`rules.nav.walkableClimb`) and the controller's step all read
  the one `rules.player.stepHeight` (0.6 m). A per-Pokémon step above it would reach tops the maps do not plan for; below
  it a body could fail a required stair. Left out of `BALANCE_PARAMS` (docs/BALANCE_RULES.md "Values rules do not reach").
- **F196. Enemies' acceleration, jumps and dashes are not balance values** [open, T1]: enemies steer by the shared
  `rules.enemy.steerRate` and do not jump or dash, so `acceleration`, `jump speed` and the dash values reach players
  only. They can join when enemies move on the heroes' body step (pivot Q36).
- **F197. Body size and footprint are not balance values** [open]: the size class decides the navigation width group
  and the routes a body fits (docs/SIZING.md); changing it per rule would change a contract other systems read. A
  rule-driven size needs its own design (and PC's mass and resistance come first).

### Found in AR (2026-12-02)

- **F176. The tile view still draws the ground aim reticle** [**closed** by X1b-2, 2026-12-09: deleted with the tile stage]: the tile renderer
  (`src/render/renderer.ts`, its `tile` decal branch) keeps the ring at the crosshair's ground point and the Phase 2B
  shot-stop marker with their dots. AR removed them from the 3D view only; the tile game is frozen (D8), so they go
  when X1b deletes the tile stack.
- **F177. A move that lands at the ground point shows no mark before it is cast** [open, needs play]: lobs, meteors and
  the other moves placed at the crosshair's ground point (`aimX/aimZ`, 4–26 m from the Pokémon by `CHASE_CONFIG.aim`,
  then cut to the move's reach) were shown by the ground circle when the primary was not a direct shot (with a
  direct-shot primary the marker sat on the shot's point instead). Now the crosshair alone shows the point while it is
  on the ground within reach; aimed above the horizon, such a move lands at the far end of its range with no sign until
  its own telegraph (a meteor's zone) appears. Whether that needs a mark is the owner's call after play (`/design`).

### Found in the testing audit (2026-12-02)

The owner asked why test runs opened many Chrome windows, slowed the Mac and took long (branch `chore/test-audit`;
docs/TESTING.md holds the strategy that came out of it).

- **F175. Test runs opened windows and saturated the machine** [done]: seven tools launched headed Chromium for the real
  GPU (`three-signal`, a `render` gate, opened 10 to 20 windows per run, rerun by every review round). Chrome's new
  headless mode (`channel: 'chromium'`) has the real GPU on this Mac (ANGLE Metal, Apple M3 Max; WebGPU active;
  `three-signal` 10 of 10 ok in 8 s, no window), so every tool is headless and offers `--headed`. The gate runner used
  every core at normal priority: it now leaves four cores free, runs its parallel phase under `nice -n 10` (perf-sim alone
  at normal priority) and runs browser gates one at a time (F140). Guards: `tests/headless.test.ts`, `tests/gates.test.ts`.
  Process (owner, 2026-12-02): a gate profile is the done gate (no `npm run check` after it); the reviewer reuses a clean
  profile result of the same commit and reruns `base`; `npm run test:quick` skips the frozen tile suites while coding
  (28 s wall, 223 s CPU against `npm test`'s 110 s, 471 s, measured with other sessions running). Decided without
  asking (D10): four free cores (alternatives: half the cores, which slows `full` more; `taskpolicy -b`, which confines
  work to the 4 efficiency cores); nice 10 (the middle of POSIX's 0–19; perf-sim excluded so its gate stays valid).
  Follow-up: `tools/s2perf.mjs` numbers from the new default are not comparable with the recorded S2 / D14 ones; pass
  `--headed` when comparing. Deviations from the plan: tools keep a new page per variant (reusing one page only saved
  windows, which headless no longer opens); the movement profile was not run (the perf gate's alone path is unchanged
  and pinned by the scheduler test).

### Found in the deploy fix (2026-12-02)

The first push of G1a's tests (`d9dfad7`) failed both workflows. Fixed on `fix/ci-x64-nan-hashrule`.

- **F168. A ramp side drew a zero-area triangle, and x64 turned its normal into a Rapier panic** [done]: `RenderSink.wall`
  drew a ramp side as a quad, and where one end's top meets the base two corners coincide (the range slice: 2 cliff
  faces at x −28 and −26). `tests/worldgen.test.ts`'s outward check divides by the face's normal length, 0/0. V8 on x64
  makes that NaN with the sign bit set (`fff8…`), arm64 without (`7ff8…`); Rapier's `Cylinder` panics (`unreachable`)
  on any sign-negative half-height, `-NaN` included, so the test crashed on the x64 runner only (Node 22 and 24 alike;
  darwin-arm64 and linux-arm64 pass). `RenderSink.tri` now drops a face of no area at its f32 corners; render chunks
  are not in `gameplayHash`, so no golden moved. Pinned by "render chunks hold no zero-area face". Render triangles
  (worldcheck, `d9dfad7` → branch): `range` 2,868 → 2,864, `range-slice` 294 → 292; colliders, walkable faces and both
  goldens unchanged (the 2,868 in docs/NATURAL_ENVIRONMENTS.md and docs/tasks/G1a.md predates this). Decided without
  asking (D10): the skip sits in `tri`, before the chunk and skin bookkeeping. Rejected: one triangle from `wall()` where
  an end meets the base (covers only that caller), or a guard in the reader that normalises (leaves the bad face in the
  model). Why: one place covers every caller of `quad`, `flat` and `wall`, the `facesOf` ranges stay contiguous, and
  render chunks are not hashed.
- **F169. Physics queries take NaN, and on x64 a NaN size panics** [engineering]: `PhysicsWorld`
  passes sizes straight to Rapier's shape constructors (`cylinder(r, h)`, cached by `${r}|${h}`). A NaN radius or
  half-height crashes the run on x64 and passes on arm64, so a NaN reaching the sim is a platform-dependent crash, not a
  determinism report. Also: branch gates run on the owner's arm64 Mac only; x64 runs first at the deploy. Options: assert
  finite sizes at the seam (one branch per query), or add an x64 Node job to the gate profile.
- **F170. `scripts/hashrule.ts` judged a merge by its first parent** [done]: main's merge of G1a (`ad56e46`) brought
  `range` and `range-slice`, which `5d6aca9` had recorded with its reason line, and the rule failed the merge for the
  missing line. A record some parent holds at the same hash is no longer the commit's change; a merge that writes a hash
  no parent holds still owes the line and the bump (`tests/hashrule.test.ts`). Decided without asking (D10): such a
  record is measured against the first parent that holds the map, so it counts as "moved" (reason line plus a version
  bump or a new requirements stamp), not "recorded" (reason line only). Rejected: the looser "recorded" label against
  the first parent. Why: a hand-resolved fixture changes a hash a branch already justified, which is a move.

### Found in G0b (2026-12-02)

Found by the spike `spike/g0b-shapes` (docs/NATURAL_ENVIRONMENTS.md part 6). None affects a shipped map today: each
appears when a map uses a shape or a liquid bed the range does not use yet.

- **F164. A liquid's bed is walkable navmesh when the bed is terrain or a part** [N5 of docs/NATURAL_ENVIRONMENTS.md;
  I4]: G1a's D10-3 keeps the navmesh off a kit liquid space's floor box only. On the shape yard, the pool's floor is a
  terrain patch, and the navmesh has polygons on its bed under the level (y −0.53 to −0.78 under a level of −0.30 m).
  The 6 of 54 pursuits that did not arrive (to the hollow and the pool, beside it) ended with the enemy dead on the way:
  the likely cause is a route across the water, not traced pursuit by pursuit. The range's pond has box floors and is
  not affected. The fix generalises D10-3: no walkable face under a liquid deeper than the wade tier, on any bed.
- **F165. The lens passes box props only** [N1 or N2; the camera's owner]: `src/render/rigworld.ts` `PropIndex` reads
  colliders with `shape === 'box'`, so a non-box `cover`, `foliage` or `trunk` piece would stop the lens where a box one
  is passed and dissolved. **Closed by SH2** (2026-12-03): `PropIndex` reads hulls and closed meshes, and tests a turned box in its own frame (it turned the wrong way before; no shipped prop was turned).
- **F166. Floor occupancy is cut by rectangles** [N1]: `emit` keeps the navmesh out from under a solid by subtracting
  its rectangle from the floor's walkable faces (`topOf`). Recast fills no solid, so any non-box solid leaves walkable
  navmesh inside it for bodies shorter than it. The spike marks the inside of every closed part not walkable in the
  navmesh build instead: the build takes 34 % longer with 212 rocks (312 → 417 ms), and no polygon was left inside a rock. **Built in SH2** (2026-12-03): the inside rule in src/nav/build.ts (cross-sections for convex parts and turned boxes, column runs for closed meshes); `tests/shapeground.test.ts` checks every polygon of every group against every part.
- **F167. Turned necks are shut at their rung** [N3; G2a]: a 1.20 m neck turned 20° or 45° is shut to the narrow group
  (it opens at 1.25–1.34 m there); a nominal 1.60 m neck turned 20° (1.58 m on the lattice) is shut to Large.
  `tests/rungs.test.ts` pins straight necks only (D14, F145). It matters as soon as a generator turns a required route's
  neck (G2a's `embed`). The measured margin is +0.15 m on the rung.

### Found in DL (2026-12-01)

- **F150. docs/HEROES.md still offers a habitat version bump** [the next task that edits docs/HEROES.md; X1c at the latest]: "Which species are heroes" says that making a hero of one of the 54 `ready` species beyond the frozen trainer profile "needs a planned habitat version bump". D7 dropped that bump and D8 froze the generator (CLAUDE.md "Habitat maps" says it will not happen). On 3D maps the question is G1a's size-class rungs. DL listed it as an open question in the ledger's Heroes row and changed no subsystem doc (out of its scope).

### Found in AU (2026-11-28)

- **F142. Worktrees that a restart loses, and leftovers** [owner: housekeeping]: seven task worktrees are under `/private/tmp` (session scratchpads), which a restart deletes, and two more entries there have lost their folders. Live there: `feat/g1a-generator-core` (G1a, held), `chore/webgpu-tsl-skill` (2 unmerged commits, safe in git) and `chore/pk-done-gate-skills`, whose five files (the `project-knowledge` and `done-gate` skills, `docs/REQUIREMENTS.md`, its ROADMAP lines) were never committed and exist only there; AU replaces it, so they are lost on the next restart unless the owner wants them kept. Leftovers of merged branches: `/private/tmp` `i3`, `i2a`, `i1b`, `cl`; siblings `poke-watch-gr`, `-hud`, `-hudc`, `-i1c`, `-i2b` (all clean); the two entries whose folders are gone (`head`, `wt-survivor`, both detached at commits on `main`). Nothing was removed (`git worktree prune` is refused by the guard; the owner removes them, or names them for a task).
- **F143. Two report orders** [X1c]: CLAUDE.md "Working with the owner" keeps its "Report as" order (commits, gates, deviations, decided without asking, found-not-fixed, stop or next), and docs/PROCESS.md "Reports" gives the `/next-task` order (decisions first). AU changed only the CLAUDE.md lines its brief named. X1c, or the owner, makes CLAUDE.md point to PROCESS.md.
- **F144. Rows on unmerged branches use retired words** [the task that merges them]: `chore/webgpu-tsl-skill` adds queue row 9 as "review", and `feat/g1a-generator-core` sets G1a's row to "next" (both retired by the AU key). Each takes a state from the new key on rebase. **G1a (2026-11-28):** on its rebase G1a's row takes `done`, its end state (docs/PROCESS.md "Row states"), and its follow-ups are renumbered F145–F149 after AU's F142–F144 (F141 was already G1a's).

### Found in G1b (2026-12-01)

- **F151. Soft soil reads like the path and the floor on the meadow binding** [owner, before the burrow task turns the
  soil station active]: the affordance lint (Q16.7) finds `soil` (#c8ae80) camouflaged against `path` (#dcc596) and
  `floor` (#e8c890): ΔE 8.5 at base colour (7.8 as drawn). The colours were transcribed from the tile tables (I2a), not
  picked. The lint lists the pair by identity until the owner rules: a soil colour from frames, a non-colour cue (a
  furrow pattern), or both. Today the soil pen is a waiting station, drawn muted, with a plate and a message.
  **Owner, 2026-12-02: decide at burrowing** (the lint keeps the pair listed until then).
  **G1c (2026-12-02):** on the provisional `basin` binding the soil is the art's middle dirt tone (`#dc9462`) and the
  pair reads apart by colour with none exempt; a darker soil failed mark 1 against the stone beside it. The question
  stays the owner's at burrowing, on whichever binding the range then names. The concept look's worn ground is not
  drawn on `meadow`: its dirt tone is camouflaged against this soil (ΔL\* 4.8, ΔE 7.5). A binding draws worn ground only
  if it chooses it, and the lint then checks it against soil in a row of its own.
- **F152. Mist, steam and shaft emitters are not drawn** [the first task that writes one; SB, TD]: halos bake into the
  lamp channel; the other three reach the scene (`ThreeWorld.atmosphere`) and are dropped. No map writes any today.
  **G1c (2026-12-02):** still none. The concept look's waterfall has no `mist` emitter: its splash is solid shapes, as
  the concept art draws it.
- **F153. A damage number or a particle over a covered space stands on its roof** [X1a]: the mesh world's page reads
  answer `height(x, z)` without a reference height with the highest surface (the tile World answers the ground).
  **Done (X1a, 2026-12-07):** `src/render/ground.ts` effectGround: on a mesh world a page effect with no height of its
  own takes the surface at or below the player's feet, or the highest surface where the ground there stands above the
  feet; the tile World as before (`tests/ground.test.ts`). It covers the renderer's event effects, a steam zone's snow
  and the signal marks that pass no reference; a fast body's dust takes the body's height. A hit's damage number
  already stood at the hit's height. The aim's ground point, the rain and the ambient particles keep the highest
  surface on purpose (docs/tasks/X1a.md "Record", item 13).
- **F154. A tree's canopy can hide a body from a lens above 3.75 m** [the camera's owner; flight, after X1c]: the canopy
  is dressing above everything's clear height, and the phantom-concealment lint samples lenses up to 1.6 m over the
  ground. A large body's raised lens looking down, or a flyer, can look over a canopy at a body under it. The only tree on
  the range stands at the breakables station, off the practice route.
- **F155. The `hazard` group and the `climbable` cue are not drawn on the range** [I4; the climb task, after X1c]: no
  surface takes the `hazard` role (the timed hazard is a volume), and no surface carries a climbable cue (the climbing
  wall waits for climb), so the affordance lint lists both as not drawn and cannot check that they read apart. I4 draws
  its hazards; the climb task its cue.
- **F156. The shape block's values are provisional** [owner; no longer before X1a, D46: X1a ships them as stand-ins]: chamfer 0.05 m, irregularity 0.5, no strokes
  (docs/looksheet/2026-12-01-shape, b-neutral). The owner picks; the owner's offered asset sheet would steer the next
  round. Also provisional: the plate, glyph and blossom colours and the muted variant (docs/RENDER3D.md "Look values"). For
  I2c: the station plate already uses a hatched rim (three raised ticks per edge), so the signal patterns should not
  take it. **2026-12-02 (D25):** the owner gave the asset sheet and the concept art (docs/reference/range-concept); G1c
  builds the next sheet from them, and the pick is made there. **2026-12-02 (the owner's verdict on G1c's sheet): none
  of the four** ("d is the closest i sort of want but dont really like it much eiether"). Today's values stay
  provisional until the owner approves EA2's visual benchmark (D29).
  **G1c (2026-12-02): the sheet is docs/looksheet/2026-12-02-concept** (four variants, each passing its marks; the
  owner picks a variant, or parts of one: the binding, the shape language, each named variable). After the pick a
  promotion task makes it the default: the range names the picked binding, the picked shape language becomes the
  profile's, the unpicked language's builders and list go (`CONCEPT_BUILDERS` folds into `MESH_BUILDERS` or is
  deleted), and the structural asserts on the default range's builders and dressing follow (tests/presentation.test.ts,
  tests/dress.test.ts: the promotion brief names them).

- **F157. The rocks become natural formations with collision to match** [the next task after G1b: a brief from the
  planner or `/design`; before X1a] (owner, 2026-12-02, docs/tasks/G1b.md answers 5 and 6): G1b's faceted blocks are
  temporary development geometry. The redesign gives the cover rocks natural, irregular silhouettes with variation in
  height, slope, size and orientation, and collision that follows the drawn shape ("Do not treat the existing
  rectangular collision boundaries as permanent design constraints"), keeping cover, traversal, climbing and line of
  sight reliable. It is a planned map change: the archetypes' proxies change (G1a answer 3's cover and jump rules to be
  rechecked), `WORLD_VERSION` moves, and a hull collider shape would also move `MODEL_VERSION` (Q3d, Q15.2: up to four
  boxes per archetype are already in the contract). Costly to undo: settle the shape in a grilling first. Measured
  costs to start from: G1a "Measurements" ("Proxies").
  **2026-12-02 (D25): carried by three tasks, no longer "the next task after G1b".** G1c draws the rocks in the concept
  art's language inside today's envelope. G0b proposes collision that follows a drawn shape as a general capability, for
  the owner's review ("Avoid bespoke implementations for individual environmental objects"). G1d (on hold) places the
  natural formations with the layout. "Before X1a" is no longer fixed: the owner decides the timing with G1d.
  **G1c (2026-12-02):** drawn (the `formation` builder, `shapes=concept`). Inside the 0.10 m envelope a rock takes 13
  to 16 faces, bevels, leaning sides, a shoulder and a top tilted about 2°, and from play distance it still reads as a
  block with cut edges: the envelope's 0.20 m of relief is the limit, not the builder. The builder takes a list of
  convex pieces (`ConvexPiece`), so a collision shape of several hulls needs no new builder.

### Found in SM (2026-12-02)

- **F184. The 3D camera's low, close lens may make motion read as a lower frame rate** [the owner's checks A and B
  (docs/spikes/SM-smoothness.md "For the owner"), then `/design`]: the lens sits 0.81 m over the feet and 2.13 m
  behind them (the tile camera: 2.22 m and 3.43 m; both 64°, 11° down). Running, the ground in the lower screen moves
  about 2.7 times as far per frame (at 144 Hz as far as the tile range's at about 53 frames per second), and the own
  Pokémon is drawn 1.9 times as large with a 4-frame, 8.6 frames/s walk flipbook. The lens is where the camera law puts
  it (CL-Q4, CL-Q8 as amended; WORLDGEN3D Q15c), so a change is a design question. Proposed: SM-A (a dev switch for
  the lens, an A/B), SM-B (the own sprite's motion between flipbook steps), SM-C (ground detail near the lens, as an input
  to the environment art work, D29: EA1 to EA3). See also F172 (signal marks under the close lens).
- **F185. The two `?perf=1` overlays overlap on the 3D page** [any render task; SM-E, under an hour]: the three view's
  block (`render/three/view.ts` `overlay`) is drawn under the page's frame-time overlay (`src/ui/perfhud.ts`), both at
  the top right, so neither reads cleanly.
- **F186. The 3D page stalls on the first use of GPU pipelines** [SM-D, about half a day, gate profile `render`]: every
  match start drops one or two frames (one 33–50 ms frame at 0.03–0.05 s, with about 3 ms of main-loop JS; both
  backends; the tile page none), and on the WebGL 2 backend the three render stalled once per run for 81 ms and 159 ms during play.
  Likely first-use pipeline and shader compilation; preparing the materials before the match starts (three's
  `compileAsync`) is the expected fix. Measure again with `tools/smooth.mjs --warm=0` on the spike.
  **The owner (2026-12-07, D50): "Separate fix, right after".** X1a ships with it as a known gap; SM-D fixes it directly
  after X1a (docs/tasks/SM-D.md). **Closed by SM-D (2026-12-07):** the match waits under the loading line until its
  scene is prepared (docs/RENDER3D.md "Preparing the pipelines"). The WebGL 2 stall in play showed only on a cold shader
  cache: macOS keeps the test browser's compiled shaders outside its profile, and runs since the spike had warmed them
  (`tools/smoothstart.mjs --cold`). What is left on a cold cache is F276.
- **F187. Frame pacing at 120–144 Hz on the real display is not measured** [the owner's check B; SM-F only if it
  fails]: headless Chromium has no real display, so whether the 3D page holds the display's rate, and whether the
  WebGPU canvas presents at it, is unknown. Headless, both pages reach over 600 frames per second uncapped and present
  every frame.

### Found in I2c (2026-12-02)

- **F171. The signal look and the presets are provisional** [owner; no longer before X1a, D46: X1a ships them as
  stand-ins]: `SIGNAL_LOOK` (keyline 0.035, underlay
  0.35, stroke 0.06, the telegraph's chevrons, icon sizes) and the four presets' colours (`src/rules/teamcolours.ts`).
  The owner picks from docs/looksheet/2026-12-02-signals (8 variants: keyline, underlay, pattern) and the presets frame;
  the pick sets the numbers, and the lint and `tools/three-signal.mjs` run again on them.
- **F172. Signal marks are sized in metres** [the pick, or I2c's follow-up]: a screen-facing bracket on a hostile shot
  2 m from a low lens, or the rings around the own Pokémon under a close camera, fill a large share of the frame (the
  in-play frames of the sheet). A floor and a ceiling in screen pixels per kind may be wanted; a look question for the
  owner with the pick.
- **F173. The tile game keeps the proximity threat ring until X1b** [X1b; X1c for the docs; **code closed** by X1b-2, 2026-12-09: `Renderer.threatRing`, `ui.threatRing`, `RING` and `ringAdd` deleted; docs/THIRD_PERSON.md carries X1b-2's line]: the 3D view draws none
  (owner, 2026-12-02). X1b deletes `Renderer.threatRing`, `ui.threatRing`, `RING` and `ringAdd` with the tile stack
  (`tests/chase.test.ts` pins the last two; `bearingOf` stays, the objective arrow uses it). docs/THIRD_PERSON.md
  ("Awareness of what is off screen is the threat ring's job") no longer holds for the 3D game.
- **F174. No directional damage feedback** [the owner's playtest, then `/design`]: a hit from out of view shows the
  health bar and the own "−N" only; `playerHurt` carries no source position. The owner's rule (2026-12-02): add an
  indicator only for a demonstrated readability, fairness or accessibility problem, and keep enemy detection, incoming
  attack warnings, directional damage feedback and sound visualization separate systems.

### Found after CT (2026-12-03)

- **F198. The live site never had the 3D view's three.js file** — **done** (`fix/deploy-three`, 2026-12-03): the
  owner opened `https://k22kumar.github.io/poke-watch/?mesh=range` and it failed to start ("the three.js side file did
  not load: ./three/scene.17c3f7e4.js", 404). The deploy's stage step listed the build's side folders one by one
  (art, music, physics, nav) and never listed `three`, which S2 added as a side file; no check caught it, and every
  local run serves the whole build folder. The stage step now copies the whole of `dist` and fails when the
  three.js file the page names is missing; `tests/deploy.test.ts` holds that shape (it fails on the old workflow).
  Checked by staging a private build the new way, serving it, and loading `?mesh=range` headless: the title screen
  starts, three.js loads.

### Found in the doctor corrections (2026-12-03)

The `/doctor` run of 2026-12-03 (`246ad7c`) moved most of CLAUDE.md "Habitat maps" into `src/world/habitat/CLAUDE.md`
and cut `/next-task` step 0.1 to "grep the follow-ups for the task id and the brief's F-numbers". Two audits found that
the grep rule misses rows (F166 for SH2, F154 and F162 for EA2c, F190 for EA2b to EA2f, the range F199–F201), that it
ran before the task was picked, and that the nested file does not load for hazard, objective, gate or test work.
`chore/doctor-corrections` restores CLAUDE.md to `246ad7c^`, deletes the nested file, and splits `/next-task`: step 0.1
reads what decides eligibility (the Queue, the overhaul's Order line and its amendments, the note on old task names, the
task table, "Owner decisions"); step 1.4 retrieves the follow-ups the picked task needs (id, family, needed tasks,
subsystems, paths, symbols, old names, every F-number in the brief and its records with ranges expanded, rows on named
branches, each row in full, a wider search when a dependency stays unresolved).

Retrieval test (owner's merge condition): one fresh subagent per case and version, given only the procedure, the task id
and the repository, never the expected rows. "Read in full" and the ROADMAP bytes come from each run's transcript.

| Case | Expected | New text | Pre-doctor text |
|---|---|---|---|
| SH2 | F166, through docs/SHAPES.md | pass, 242 KB | pass, 264 KB |
| SH1 | F200, inside F199–F201 | pass, 140 KB | pass, 267 KB |
| EA2a (control) | F190, named by the brief | pass, 81 KB | pass, 262 KB |
| EA2c (exploratory) | F154, F162 | pass, 151 KB | pass, 254 KB |

Totals: 616 KB with the new text, 1,050 KB with the pre-doctor text. Every pre-doctor run read ROADMAP whole, as its
step 0.1 says.

- **F216. Follow-up retrieval: what the doctor-corrections test did not cover** [open; the next change to `/next-task`,
  through `/design`]: (1) branch lookup is untested: PC merged before the test, so F199–F201 were already on `main`;
  (2) the two notes on old task names in "The 3D overhaul" (P1 and P2 for WM and WS; G1 and G2 for G1a, G1b, G2a and
  G2b) cover those four names only, while G0b's step names N1–N7 tag F164–F167 (F166 is
  `[N1]`), and both SH runs found those rows only because they searched N1–N7 on their own; (3) "every F-number in the
  records it names" is wide when a brief names a whole document: SH2's brief names RENDER3D.md and CAMERA.md whole,
  which brought in about 80 rows, most unrelated to SH2, and 242 KB. A change to the retrieval rule reruns the four
  cases above.

### Found in PC (2026-12-03)

- **F199. Pokémon collision costs about 1.2 ms a tick in a 500-body crowd** — **closed** (PC-P, 2026-12-07: the cause, a
  held-up crowd piling onto the player and every mover checked against every teammate in reach, is fixed; 500 bodies,
  hazards on, min of 3: p95 7.917 → 1.890 ms; docs/COLLISION.md "Cost"; the rest is F271) [was: open, before PC's promotion; T1]: at 500
  enemies chasing the player on the 3D stack (`scripts/perf-sim.ts 500 --repeat 3 --physics rapier --nav navmesh
  --collide mass`, `PERF_RULES='{"hazards":{"enabled":false}}'`), p95 2.61 ms (B 2.64 ms) against 1.47 ms off, above the
  2 ms bar (p99 2.73 ms passes 3 ms). The cost is the detection's candidate loop in a packed jam (the grid gives whole
  3 m cells). Options for the promotion brief: reuse the soft spacing's neighbour query, a finer contact grid, skip the
  slide's second query when the first contact is a teammate in the queue. The range and the Hold have a few bodies. SH2 (2026-12-03) on the 48 × 40 m test ground: p95 3.68 ms with PC on against 1.27 ms off (3.84 against 1.19 ms on the same layout as axis boxes): denser than the range, the same cost (docs/SHAPES.md 9.4). **Measured again for PC-P (`/design`, 2026-12-07, main 5e3676a, the gate's command with hazards on, min of 3 p95 / p99 ms):** without collision 0.369 / 0.535 at 50 bodies, 0.518 / 0.682 at 100, 0.772 / 0.943 at 200, 1.546 / 1.870 at 500; with C 1.131 / 1.372 at 200 and 7.608 / 8.661 at 500 (C with hazards off 7.760 / 8.826; A with hazards on 4.655 / 7.164); at 50 and 100 the C runs ended (F200). Collision's added work per body grows 6.7 times from 200 to 500 bodies. The owner's direction: D49 item 2. PC-P investigates, fixes the fundamental causes and moves the budget to a realistic gate (docs/tasks/PC-P.md Scope items 1, 7 and 8).
- **F200. perf-sim's crowd ends a run under Pokémon collision** — **done** (PC-P, 2026-12-07: `scripts/lib/crowd.ts`
  `keepBotAlive` holds the bot's liquid clock at 0, in perf-sim and contactcost; the runs at 50 and 100 bodies complete
  with hazards on; the sim's hazard rules unchanged) [was: open, tooling]: with the flag on, a charger's shove
  (variant A: a heavier charger shoves the player) knocked the bot into a lethal liquid at 125 s (bulbasaur, seed 3);
  a hazard knockout passes the tool's health refill. Measure collision with hazards off (F199's command) until the tool
  keeps its bot out of hazards. With C (`/design`, 2026-12-07, main 5e3676a, hazards on) the runs end at 55.2 s with 50
  bodies and at 84.4 s with 100 (bulbasaur, in a liquid). PC-P fixes it in the tool (docs/tasks/PC-P.md Scope item 8).
- **F201. The exceptions are cached per run** [open, small]: `exceptionFor` keeps the list of exceptions that are on
  per `rules.collision.exceptions` object. A switch flipped during a match (no dev panel does it today) would not reach
  the cache until the next run.

### Found in CT (2026-12-02)

- **F188. The camera's shoulder still hops at a rock's corner** — **fixed** (CE, 2026-12-06): the lens is judged by
  what the eye sees, as proposed below, and moves as one point (docs/RENDER3D.md "Enclosed places"). Rock-1's 72
  approaches: no run moves the lens over 0.5 m in a frame (27 runs before CE), 0.33 m at most (1.19 m). As first
  written: [the camera's owner; with the owner's collision
  strategies, CT row]: after CT the shoulder's hand needs only what the eye reaches, so a graze no longer moves the
  lens; but where a corner crosses the shoulder's line (the eye cannot reach the hand), the shoulder comes in by a hop,
  up to its width: on rock-1's 72 approaches (Charmander, Tynamo, Tauros) 33 runs move the lens over 0.5 m in a frame,
  1.19 m at most (Tauros; before CT 51 runs, 1.79 m); a giant entering the 2.00 m terrace flight moves it 1.5 m
  (Hariyama's 2.38 m shoulder). Judging the lens by the line from the eye to the lens, rather than by the hand, would
  keep the shoulder where that line is clear (the lens behind a corner sees less, never more); it costs probes along
  the arm from a hand that may be inside a solid. `npx tsx scripts/camtight.ts 'rock-sweep*' --sweep` measures it
  (docs/RENDER3D.md "Tight places").
- **F189. The lowest eyes float just over the water, which stops their lens** [I4 (Q9's water rules)]: on the 3D range
  a body floats with its feet at the surface (D15), so Tynamo's eye is 0.08 m over the water. The surface stops the lens
  (`rigworld.ts LENS_MASK`), so the near plane meets the water and the arm comes in by a hop of about 1 m when Tynamo
  enters the pond (never faded over half). Whether the lens may pass under or along a liquid's surface is I4's, with
  wading, floating and diving.

### Found in EA1 (2026-12-02)

- **F190. The Pokémon cards ignore shade and ambient light** — **built, the default since EA2a-P** (EA2a, 2026-12-03;
  the owner picked `shade`, and EA2a-P made it every 3D view's default the same day: docs/RENDER3D.md "Pokémon in the
  world's light"). [EA2, after the owner's answer to docs/ENVIRONMENT_ART.md
  question 2]: `src/render/three/billboard.ts` multiplies the sprite by the key light's colour and the lamp channel only,
  so a Pokémon in a cliff's or a canopy's shadow draws as bright as in the sun, and no card casts a shadow (the blob
  decal stands in). EA1's frames (docs/environment-art/sprites) show the card's own cast shadow (a double-sided
  shadow pass and a sun-facing copy) making the sprite sit in the world; the light in shade is not shown yet.

### Found in G1c (2026-12-02)

- **F158. I2c's contrast lint runs again on the binding the owner picks** — **done** (I2c, 2026-12-02): the lint runs on every binding, `basin` included, in `npm test`, and passes (`basin` lowest keyline ratio 5.12:1, lava); a promotion that changes a binding is linted by the same test. [I2c, or the promotion task after the pick]:
  I2c's lint reads each map's lightest, darkest and most saturated ground. On `basin` the grounds are lighter and more
  saturated than `meadow`'s (grass `#aecb38`, paths `#efc080`, worn ground `#f0cd92`), so a signal treatment that passes
  on `meadow` is not shown to pass on `basin`.
- **F159. The play edge is a ledge with an unseen boundary** [G1d; owner]: a body is stopped at the plan's edge by
  nothing drawn, over a 5 m drop. The concept look keeps that reading (lower ground with a stream past the edge, cliffs
  at least 9.8 m out, beyond the camera keep-out) instead of ground at the field's level, which would read as walkable
  up to the cliffs. Closing the basin with cliffs a body meets is a layout change.
- **F160. The player's own Pokémon is drawn in its behind-the-world stipple with nothing in front of it, at some
  places** — **done** (I2c, 2026-12-02; cause not traced): gone with the silhouette pass (a 5 cm depth margin and the block rule): G1c's pond pose and Tynamo at (−30, 42) draw no stipple (docs/looksheet/2026-12-02-signals `silhouette-pond-main` against `silhouette-pond-i2c`). [I2c (F125) or the camera's owner; not traced]: seen in captures on `main`'s look as well as the concept
  look: Charmander at the pond pose (16, 16) looking at (26, 26), in G1b's own station frame too; Tynamo at (−30, 42)
  looking west. The capture tool moves the player and snaps the camera, so a pull-in or a dissolving prop near the lens
  (F125) may be the cause.
- **F161. The decoration limit assumes level ground** [G0b: the restriction review]: the limit (the lowest eye less
  0.10 m, G1a answer 4) keeps a plant under an eye standing on the plant's own ground. A body standing lower (in a
  pond, in a pit) can be covered by a plant on the bank above it: the concealment lint found one such lens and body pair
  of 12,252 (three of the body's points covered) with the concept look's shore plants. G1c lowers the limit beside a drop (the limit less the drop, eased over 5 m;
  src/world/gen/dressconcept.ts): a provisional rule that passes the lint, not a derived one. G1b's tufts pass without
  it only because they are thin and sparse.
  **G0b (2026-12-02):** answered for the owner's review in docs/NATURAL_ENVIRONMENTS.md R6: the limit is a validation
  criterion measured from the lowest walkable ground in view of the plant, and G1c's eased rule is the generation rule
  that meets it.
- **F162. The art's shade needs canopies in reach** [G1d]: seven of the nine concept scenes have a canopy's shadow
  across the foreground. The range has one tree (the breakables station), and a canopy in reach is a gameplay-tier
  piece with a trunk proxy. The concept look's canopy casts a shadow at no measurable cost.
- **F163. A capture after other scenes in the same browser run is not repeatable** [the next task that compares frames
  with `main`; tools]: `tools/cap.mjs` with three scenes in one run gave a `?mesh=range` frame and a tile
  `render=three` frame that differ from the same scenes captured alone, on `main` itself (`89df470`). Captured one scene
  to a run, each frame repeats (three runs of `?mesh=range` on each build, one hash). So the "same frames as `main`"
  gate must capture one scene to a browser run, or it reads a move that is not there. Cause not traced (the scene's
  state or its timing after an earlier page in the same browser).

### Found in G1a (2026-11-28)

- **F141. A tunnel that admits Tiny and Small only** [owner: a clearance decision; G1a]: no clear width separates Tiny (0.60 m footprint) from Small (0.80 m) or Small from Medium (0.92 m) with 0.10 m on both sides (WORLDGEN3D Q7, the three width groups), so G1a's small-only tunnel is the narrow group's (1.20 m, Tiny, Small and Medium; owner, 2026-11-28). A true Tiny/Small-only tunnel needs its own clearance decision: a new width rung for it, accepting a gap within 0.10 m of a body, or a height rung (Medium is 1.10–1.30 m tall).
- **F145. The Large rung does not admit Large on the navmesh** — **answered, widen** (owner, 2026-11-28: 1A, "set the shared Large doorway width to 1.60 m for generated maps and keep the current navigation clearance"; done in G1a, `720b740`: `tests/rungs.test.ts` holds it there and back at every offset, WORLD_VERSION 2) [G1a]: a 1.50 m gap (WORLDGEN3D Q7's Large rung) is shut to the 7-cell Large agent at every plan offset (`scripts/rungcheck.ts`: 1.50 − 2 × 0.70 leaves at most one 0.1 m cell, eroded away); 1.60 m is open at every offset and still refuses Extra Large (0.16 m from its 1.76 m footprint, 0.28 m over Large's 1.32 m). D14 answered the same question for the narrow rung ("widen"). Until it is answered the range's `gap-large` station fails worldcheck. Options: widen the rung to 1.60 m (`rules.gen.widths.large`; moves the range's golden: a WORLD_VERSION bump and a reason line), or a 6-cell Large agent on generated maps (0.60 m, under Large's 0.66 m footprint: a body would overhang the navmesh's edge by 6 cm, as Medium did at F77).
- **F146. Q22.4's 0.50 m step and 0.80 m wall are illegal under Q15.5** — **answered, keep 0.45 / 1.40 m** (owner, 2026-11-28: 2A; the station descriptions say what a player meets, and `tests/thresholds.test.ts` keeps the exact 0.50 / 0.80 m edges in kit fixtures that never ship) [G1a]: with Q7's tilt ranges no solid top may lie within 0.10 m of a body's height, so 0.50 m (the shortest Tiny is 0.552 m) and 0.80 m (the shortest Small is 0.828 m) cannot be built; the legal tops are ≤ 0.45, 1.40–1.45, 1.95–2.10 and ≥ 3.70 m. The range builds them at 0.45 m (a walked step) and 1.40 m (a wall to walkers, a jump clears it). Options: keep that; or exempt a station's step and wall from Q15.5 (they are not cover); or narrow Q15.5 to cover tops only.
- **F147. The page cannot open the mesh range yet** — **done** (G1b, 2026-12-01: `?mesh=range`; the plates and the station message) [G1b]: `rules.world.source = 'mesh'` runs headless (tests, worldcheck, perf-sim); the renderers read the tile World's map. G1b wires the page (a URL parameter, the WorldModel to the three.js scene) and draws the station cues (a waiting station's record names its task: owner, G1a answer 2).
- **F148. The kit draws hidden faces** — **done** (G1b, 2026-12-01: `FrontSide` on generated maps; a floor's buried sides are still drawn, depth-hidden, a few hundred triangles) [G1b]: a floor box's sides are drawn from the bounds floor, so most of them stand inside a neighbouring floor box (outward, never seen). With `emit`'s outward winding (F104) G1b can return world materials to FrontSide and cull them.
- **F149. Stacked spaces and outlines other than rectangles** [G2a]: the first kit nests spaces (a child's rectangle cuts its parent's floor) and builds no stacked space (a deck over a route), no polygon footprint and no cave; a parent's footprint in the model is its rectangle. *(SH3, 2026-12-03: formed spaces, whose floors and ceilings are shape objects' surfaces, may stack by interval and take a polygon footprint, with the minimum solid measured point by point (docs/SHAPES.md 3.10); the kit's own spaces are still rectangles that nest, and a generated stacked space is still G2a's.)*

### Found in I1c (2026-11-27)

- **F115. Q1's designs, measured** [record]: River Gorge seed 1 (`scripts/actorbench.ts`), per call: mesh test (locate) 0.09 µs, Rapier ground ray 1.41 µs, cylinder sweep 1.53 µs (S1's 0.3–0.7 ms was 500 kinematic bodies in step(), not sweeps). At 500 moving enemies the parts cost (a) clamp to the mesh 0.75 ms a tick, (b) collider sweep for every enemy 1.47 ms, (c) the hybrid 0.79 ms (5 % off the mesh) to 0.91 ms (20 %); drop links are (c) plus their build: 407 / 259 / 206 links (narrow / large / xl), 2,421 candidates checked on Rapier and 1,038 refused, 21.8 ms of generation and checks, the build +4.3 % (324.7 against 311.3 ms median). perf-sim 500 both flags, min of 3: with drop links p95 1.549 / p99 1.883 ms, without (rules.nav.drops.max 0, option c with ramps only) 1.533 / 1.844, so the links cost 0.016 ms of p95 and stay (the owner's fallback was not triggered). Before the ray reuse both failed the gate (2.119 and 2.076 ms p95: one ray per moving enemy per tick, about 535 a tick); the reuse saves 86 % of the rays on the two `-3d` tracks and every reused height equals a fresh ray. Stress (`scripts/dropstress.ts`, 500 enemies on the tops of 144 links toward the trainer, 20 s): 576 links taken, 574 landed, 573 rejoined, 0 put back, 0 timeouts, 466 came down; tick p95 2.22 ms, p99 3.56 ms (one pile of 500 on one spot; not the perf gate's crowd).
- **F116. River Gorge seed 3's pit is a known TRAPPED site** [X1b deletes it; **closed by X1b-3, 2026-12-09:** River Gorge went; tests/fixtures/stuckwatch-known.json lists no site]: owner (2026-11-27): a known-site list (`tests/fixtures/stuckwatch-known.json`, `stuckwatch --known`), since the map goes at X1b. The one-tile pit (floor 0.70 m, walled on three sides, 5.3 m below the 6 m plateau) is F1's: the bot walks off the lip while kiting the crowd; the tile game and the physics flag alone reproduce it; main with both flags missed it only by its crowd's path. Any other TRAPPED fails the gate.
- **F117. Enemy stuck episodes with both flags: 86 over 276,478 enemy-seconds** [T1, diagnostic]: against 65 on main with both flags (final run; 268 before the sloped-polygon fix, 145 of them at the lip of River Gorge seed 3's pit with the partner trapped in it, F116). Not gated (D8); sites not traced.
- **F118. navwalk's enemy walkers on the 3D stack clip into geometry** — **answered** (owner, 2026-11-27, option 3): an enemy walker passes navwalk on arrival alone with both flags, and its clipping depth is reported (per walk in its note, over the run as a histogram; `scripts/navwalk.ts`). Why it clips: a walking enemy has no sweep (Q1), so its footprint crosses the navmesh's approximations: corner chords of the eroded boundary (1–2 cm), Medium's 6 cm at adapter necks (F77), and Viridian Forest's terraced diagonal slopes, which the navmesh keeps walkable without the ledge filter (F80), 0.3 m and more into the next terrace's corner. Full run: all maps, 5 seeds (`navwalk all 5 --physics rapier --nav navmesh`, after the sloped-polygon fix): 32,612 of 1,222,889 grounded enemy-walker ticks clip (2.7 %); by depth ≤ 0.02 m 9,247, ≤ 0.06 m 8,248, ≤ 0.15 m 4,491, > 0.15 m 8,472, ≥ 0.5 m 2,154 (the measure's cap). Ticks deeper than 0.06 m are almost all on three maps: Viridian Forest (5,721 over its 5 seeds), Mt. Moon (4,143), Chargestone Cave (4,896); every other map has at most 48 per seed. The earlier run, before the fix and with the overlap still counted as a failure, saw 32,312 clipping ticks with the same shape. Fixing it showed 7 real arrival failures hidden behind the overlap notes (walkers stood on sloped terrace polygons, whose vertex floor is off by up to 1.6 m, F78, and a check meant for flat polygons refused their moves); the check now applies to flat polygons only. The target for the new maps is F120.
- **F120. Enemies on the new 3D maps clip at most 6 cm** [G1a, G2a; owner, 2026-11-27]: on every generated 3D map, a grounded enemy's footprint may clip at most 0.06 m into walls or ground (F77's 6 cm). Measured as navwalk's enemy clipping (F118) on the map's gate runs, extended to the ground under the step (today's diagnostic measures from a step over the feet, `World.fits`' rule); a map that clips deeper fails its gate. Ways to meet it are the task's (wider erosion, the ledge filter on continuous terrain, F80; no terraced diagonals, WORLDGEN3D Q6), not a sweep per walking enemy (Q1). **G1a (2026-11-28):** met on the 3D range: 86 pursuits, the deepest clip 0.025 m (was 0.09 m at convex wall corners before `rules.nav.funnelMargin`, generated maps only); measured by worldcheck on every gate run.
- **F119. Smaller differences on the 3D stack** [X1b, I4; **tile half closed by X1b-3, 2026-12-09:** the tile half went (the raised-water tiles against the tile model's collides); the off-mesh put-back stays as the 3D stack has it]: 36 raised-water tiles on River Gorge seed 3 where the tile model's `collides` calls the water's face solid and Rapier's `solid3` does not (a liquid is not a collider); a water-safe enemy may still leave the mesh into a liquid by choice (as on tiles) but no route crosses a liquid (none is navmesh-walkable on adapter maps); enemies grounded off the mesh beside it walk straight back to the nearest polygon (no route), and are put back with `place()` after 3 s with none within 4 m (2 and 3 of the perf runs' crowds; 0 in the stress run).
### Found in RP (2026-11-25)

- **F100. Where CL-Q9's fade rate is reported** — **answered and closed** (owner, 2026-11-25, the review of RP). I2b reports CL-Q9's fade rate on the 3D range (G1b's), split as CL-Q9 says. G2b repeats it on River Gorge before Hold returns. If fading while moving exceeds CL-Q9's line there, the 2.0 m free arm applies to River Gorge's required routes inside G2b; River Gorge has no shipped baseline yet. G2a does not wait. I2b needs G1b only for this report (owner, 2026-11-25, the review of fc6d310): if G1b has not merged when I2b's other work is done, I2b merges without the report, and the report moves to X1a, where the 3D range is played; no order change. Was: CL-Q9 had I2b report on G2's map, which D13's order does not give it. *(I2b, 2026-11-27: G1b had not merged when I2b's other work was done, so the report on the 3D range moves to X1a, as answered.)* *(X1a, 2026-12-07: reported, docs/RENDER3D.md "The 3D rig": fade while moving 4.4 %, stationary 0.1 %, over the range's five `-mesh` tracks; two tracks above the line, F272.)*
- **F101. Code comments and other docs that still say G1 or G2** [X1c]: `src/world/model.ts`, `src/world/adapter.ts`, `src/rules/framing.ts`, `src/rules/defaults.ts` and `src/physics/world.ts`; docs/LOCOMOTION.md, SIZING.md, CAMERA.md, THIRD_PERSON_IMPLEMENTATION.md and spikes/S1-physics.md. They read by D13's split until X1c rewrites them. `.claude/skills/README.md` still describes `/grilling` by a `HAB_VERSION` bump. Narrowed (owner, 2026-11-25, the review of RP): the CLAUDE.md lines this entry first listed (the perf-sim line, the habitat sentence on a planned `HAB_VERSION` bump, the `/grilling` examples) are fixed.
- **F102. Which task builds the SDF cave builder** — **answered and closed** (owner, 2026-11-25, the review of RP; it follows D9 and WORLDGEN3D Q14.10(c)). Layer 1 needs no cave. The SDF cave builder lands with the first River Gorge layer that needs one (the waterfall cave, layers 3 to 5, after X1c), and the range's SDF cave station waits for it. Was: WORLDGEN3D Q4 puts SDF caves at G2, and D13 lists the builder under neither G2a nor G2b.

### Found in housekeeping (2026-11-21)

- **F10. The determinism allow-list** (`tests/determinism.test.ts` since C1): 76 maths call sites (75 `Math.*`, one
  `**` with a non-literal exponent) and 4 timing clocks (8 until the classic generator went at C1), per file and function. It may shrink, not grow. P2b and P2c empty it.
- **F11. `x ** 2`** appears 111 times in the same scope. It is allowed: engines compute an integer-literal power
  exactly in practice, but the spec leaves `**` implementation-approximated like `Math.pow` [4]. Owner, 2026-11-21:
  P2b replaces all 111 with `x * x`, and the guard counts `** 2` from then on.
- **F12. The one `todo` test** (`tests/spatial.test.ts`, "World.sight (I2)"): the 0.5 m sampled sight line sees
  through a wall corner. Its note names Stage 7A (enemy line of fire on `segmentClear`, enemy hashes migrated once)
  [I1a]. Owner, 2026-11-21: part of T2 planning; hero bots must not see through wall corners. **Closed under Rapier
  (I1a, 2026-11-25):** on the physics flag the seam's `sight` is the exact segment and the same 50 phases are blocked
  (`tests/physics-parity.test.ts` "F12 on physics"). The tile World's sampled sight and its `todo` stay until X1b
  deletes them.

Closed in §11 since it was written: Hold off the title (`81e7050`), the empty title plaque (`03f7d4b`), the dead
survivor event paths (`5b6fcde`), the survivor scenes (Q45, `dacdda8`), the elite, alpha, boss and stampede roles
(`22e6f2a`).
