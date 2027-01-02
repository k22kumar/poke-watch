# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Deterministic, data-driven Pokémon hero shooter: TypeScript, esbuild, `node:test` via tsx. One Pokémon per player. The
shipped mode is the training range (`src/mods/index.ts`). The Hold returns with G2b; co-op waves (T1) and 3v3 hero bots
(T2) come after the 3D overhaul (decision D6). The overhaul's plan, decisions and task order: docs/OVERHAUL_3D.md.
- The game is the 3D range on the 3D stack: the mesh world (`src/sim/meshworld.ts`) on Rapier and the navmesh. Every run
  is a run of the 3D game.
- The rule defaults (`src/rules/defaults.ts`) are the shipped game. The page has no tile game: `?tiles=1` and the old
  flags `?physics=`, `?nav=`, `?render=` print a warning and change nothing (`src/rules/shipped.ts` pageSetup).
- New systems land behind flags that default off.
- `docs/archive/tile-maps.md` keeps a paragraph per old tile map.
- The build is a static site deployed to GitHub Pages (`.github/workflows/deploy.yml`). `dist/index.html` holds the code
  (≤ 3 MB; the build fails above it). The Pokémon art (`dist/art/`) and music (`dist/music/`) are fetched files, so
  serve the folder; browser tools open `file://` with `--allow-file-access-from-files` (`tools/README.md`).

The README has the full picture; this file lists only what a session needs up front. The work queue and its status:
`docs/ROADMAP.md`. The pivot from the survivor game: `docs/hero-shooter-pivot.md` (a closed record: decisions §10,
progress §11; its open items moved to the roadmap); the survivor game is on the `survivor-final` tag. Which task added,
retired or replaced what: the task's ROADMAP row and its record in `docs/tasks/`.

## Working with the owner
- One task per chat, on its own branch off `main`.
- Tasks run through `/next-task` (`.claude/skills/next-task/`). The working rules are in `docs/PROCESS.md`: worktrees,
  work types, row states, the stop list, asking the owner, the review, merging and pushing (D17, D20), recovery and the
  guards. Read its "The stop list" before you change code, and its "Asking the owner" before you ask the owner
  anything.
- An idea from the owner is not an instruction: take it to `/design` (D21), which writes docs, never game code.
- A message that starts with "Lab:" is a quick try (docs/PROCESS.md "Lab tries"): write the lab's try file, and nothing else.
- The owner's files are the owner's (D23): never delete, overwrite, revert, move or substantially change one without
  the owner's approval for that file. `docs/OWNER_PATHS` lists them, and the guard asks before every change to one.
- `npm run check` (or the brief's gate profile, which includes it) must pass with zero reds before work is called done.
- Testing: follow `docs/TESTING.md` (what runs when, the quick loop, browsers headless). Never open a visible browser
  window unless the owner asks.
- Engineering choices (decision D10, docs/ROADMAP.md "Owner decisions"): make one yourself when all three hold: it can
  be undone without moving a recorded decision, a contract other systems read, or a shipped baseline; a test or gate
  covers it; it has a measurable acceptance criterion. Record each such choice where the task's records go
  (alternatives, numbers, why).
- At the end of each task, update `docs/ROADMAP.md` (status, and any follow-up found).
- Report as: commits, gates (each command and its result), deviations from the brief, "Decided without asking" (the D10
  choices), found-not-fixed, then the stop or the next step. (A task run through `/next-task` uses the order of
  docs/PROCESS.md "Reports".)
- When the owner must do something (merge, push, view a page or capture, run a browser check, answer a question), put
  the steps under a heading `## For you to do`. Write them in the instructional style below. Give exact commands in
  code blocks, one command per block, with no inline `#` comments (zsh). When the owner must look at a file (an image,
  a capture, a page, a log), give its full absolute path and a command that opens it, for example
  `open /Users/.../shot.png`. If a page loads `art/` or `music/` and cannot open from `file://`, give the command that
  serves it instead (`tools/README.md`).

## Instructional writing style

Apply this style only when you write or edit instructional text: tutorials, procedures, prompts, requirements and
specifications for humans or AI systems. Write all other responses normally.

Use a plain technical style inspired by ASD-STE100 Simplified Technical English:
- Write short, direct sentences. Give one instruction per sentence.
- Use active voice and concrete, unambiguous words.
- Use the same term for the same concept throughout.
- Write naturally. Use formal language only when the task requires it.

State all necessary requirements clearly and precisely. Do not add constraints that are not necessary. Include context,
reasons or examples only when they help the reader do the task correctly. Remove unnecessary words, but keep all
technical detail, exact constraints and important nuance.

## Commands (repo root)
- One suite: `npx tsx --test tests/<name>.test.ts` (add `--test-name-pattern "<regex>"` to pick a single test).
- All tests: `npm test` (headless, no browser).
- Types: `npm run typecheck` (CI runs it too).
- Before calling work done: `npm run check` (typecheck, tests, production build; writes `dist/`). It must pass with no
  red: the deploy workflow runs `npm test` before its build, so any red test blocks the GitHub Pages deploy.
- Node: the version in `.nvmrc`, on this machine and in CI (`package.json` engines: ≥ 22.15).
- A task's gates in one command: `npx tsx scripts/gates.ts --profile <base|movement|nav|world|render|hazards|full>`
  (docs/tasks/GR.md). `--profile movement,render` runs several profiles in one run: each gate once, one summary per
  profile.
  - It runs the gates as parallel processes under `nice -n 10`, leaving four cores free (`--jobs` overrides), browser
    gates one at a time, then perf-sim alone at normal priority.
  - It prints a table and writes `.gates/<commit>-<profile>.json` (gitignored), with each gate's log under
    `.gates/<commit>-<profile>/logs/`. It keeps the private builds of the newest four runs only. It exits 1 on any
    failure. `--list` prints the commands.
  - `base` is typecheck, `npm test`, a private build and `checksum.ts all`; each other profile adds the gates of its
    kind of work, and `full` is all of them. The gates and profiles are data in `scripts/lib/gateprofiles.ts`.
  - A gate whose script a later task writes is "not built yet"; a browser gate with no browser is "skipped". Neither is
    a pass. The browser gates need `npm i --no-save playwright@1.65.0` and the `.venv` (`--python <path>` points at
    another one).
  - No gate has a flag-off reference today. The runner keeps the mechanism: a reference runs once per main commit in a
    snapshot of it, cached under `.gates/ref/<commit>/`, a diagnostic, never a pass or a fail; `--no-ref` skips them.
  - A profile includes everything `npm run check` runs, so it is the done gate: do not run `npm run check` again after
    it.
- Before a review: `npx tsx scripts/prereview.ts <ID>` in the task's worktree (docs/PROCESS.md "Review").
- Replay baseline: `npx tsx scripts/checksum.ts [scenario|all] [--update]`. It runs the scenarios of
  `tests/fixtures/scenarios.ts` (scripted input tracks; the file says what each covers) and compares their 10 s
  checkpoints and end hash with `tests/fixtures/replays.json`. `tests/replays.test.ts` asserts the same in `npm test`,
  plus each scenario's coverage counters.
  - A sim change that is not meant to change behaviour must print every scenario "as recorded"; a hash that moves is a
    stop, not something to re-record.
  - `--update` rewrites only the scenarios it ran, and the commit that changes the fixture says why.
  - A new feature may land flagged off with a scenario that must print the baseline; retire the flag and its off path
    once it defaults on and is accepted (docs/hero-shooter-pivot.md §7).
- Performance-sensitive sim changes: the crowd of `scripts/lib/crowd.ts` on the shipped 3D range (`--aim` adds the
  crosshair ray; the run prints physics' share). The budget holds at the realistic crowd (D49); the 500 run is the
  scalability benchmark, printed and never judged.
  - `npx tsx scripts/perf-sim.ts 50 mesh:range --aim --repeat 3 --gate` (gate `perf-sim-mesh-50`; baseline p95
    0.197 ms, p99 0.258 ms).
  - The 500 benchmark, one raw run without `--repeat` (gate `perf-sim-mesh`; p95 1.778 ms, p99 2.089 ms on
    2026-12-17).
  - `scripts/contactcost.ts` breaks collision's cost down by crowd size (docs/COLLISION.md "Cost").
- Physics (`src/physics/`, docs/OVERHAUL_3D.md "Physics (I1a)"): Rapier loads asynchronously once per process.
  - A test that builds a run imports `tests/setup/physics.ts` and `tests/setup/nav.ts`, and frees the run with
    `disposeRun(ctx)` (wasm memory never shrinks).
  - A test that needs a specific shape (a wall, a ledge, a slab overhead) plays a small test map of the G1a kit
    (`tests/fixtures/testmaps.ts`). It is also the cheap choice where a test makes many runs: a run starts in about
    0.01 s on a 24 m map, 0.35 s on the range.
  - A movement test that needs exact heights the kit refuses (a step of any height) moves a body on a box world
    (`tests/fixtures/boxworld.ts`: a mesh world on hand-made boxes, no run).
- Movement, collision or navigation changes:
  - `npx tsx scripts/worldcheck.ts` walks a trainer of every size class and an enemy of every width group to every
    station on every authored map (gate `worldcheck`).
  - The stuckwatch gate is no TRAPPED except at a listed site (`--known tests/fixtures/stuckwatch-known.json`). On the
    shipped 3D range: `npx tsx scripts/stuckwatch.ts mesh:range 3 120 --known tests/fixtures/stuckwatch-known.json`
    (gate `stuckwatch-mesh`; no site on the range is known; baseline, seeds 1–5: 0 TRAPPED, 15 pinned in the crowd
    pile, F270, 0 enemy episodes). Its enemy walkers pass on arrival, and their clipping depth is a diagnostic (F118;
    at most 6 cm on the new 3D maps, F120).
- The 3D generator (docs/WORLDGEN3D.md, docs/OVERHAUL_3D.md "World (G1a)"): `npx tsx scripts/worldcheck.ts` (every
  authored map: build, its golden `gameplayHash` in `tests/fixtures/worldhashes.json`, gate classes A and C, real
  walkers with F120's 6 cm clipping limit). A moved golden is a stop; a planned one bumps `WORLD_VERSION` or
  `MODEL_VERSION` and carries a `gameplayHash: <reason>` line (`scripts/hashrule.ts`). `npx tsx scripts/worldhash.ts`
  compares the fingerprints in Node and headless Chromium.
- Dev server: `npm run dev` (http://localhost:5173).

## Architecture rules (details in README §Architecture)
- Layering, enforced by `tests/imports.test.ts` (README §Architecture rule 1): `src/world/` never imports `src/sim/`,
  `render/`, `ui/`, `audio/`, `input/` or `assets/`, and `src/sim/` never imports `render/`, `ui/`, `audio/`, `input/`
  or `assets/`; both must run in Node. Only `src/physics/` imports Rapier (`@dimforge/*`), only `src/nav/` imports
  recast (`recast-navigation`, `@recast-navigation/*`), and `src/sim/`, `src/world/`, `src/physics/`, `src/nav/` and
  `src/core/` never import `three`.
- Fixed 1/60 s ticks, one RNG stream per system (spawn, combat, world, ai). No `Math.random`, and no clock in sim or
  worldgen output (`performance.now()` is used for timing metrics only).
- Tunable numbers live in `src/rules/` (`defaults.ts` and friends). Systems read `ctx.rules`, never literals. Kept
  switches are real tunables (`hazards.enabled`, `aim.foliageCover`, `aim.deviceAssist`, the `caps` sub-flags); do not
  add an off path for an accepted feature.
- The sim emits events. Render, audio and UI only react to them.
- Modes and mods (`src/mods/`): a `Mode` is rule overrides plus `Mod`s; a mod adds, removes or replaces systems.
  `MODES` (reachable by `?go=1&mode=`) is `[RANGE]`: the Hold is out of it until G2b (`?mode=hold` opens the range;
  tests import `HOLD` directly). The title offers `TITLE_MODES`, `[RANGE]`; `RANGE_SWAP` is the opt-in swap system's
  own mode. `RANGE` (with `solo`) is also the plain foundation tests and gates run on.
- Heroes: stats on the level-50 canon curve (`src/rules/stats.ts`), kits from `openingMove` / `heroKit` with authored
  `HERO_KITS`, the hero pick from `PROTOTYPE` / `FEATURED` (`src/rules/heroes.ts`, docs/HEROES.md). A `KIT_TUNING` test
  refuses a new unlogged power-0 damaging move in a kit.
- Each subsystem has a doc in `docs/` (HEROES, RANGE, SQUAD, SYSTEMIC, SPAWNING, SIZING, LOCOMOTION, CONTROLS, HAZARDS,
  HABITATS, LOCATIONS, THIRD_PERSON, CAMERA, AUDIO, STATUS, …). Read the matching doc before changing a subsystem, and update it
  when its rules or numbers change. `docs/HABITATS.md`, `docs/LOCATIONS.md` and the other habitat docs still describe
  the tile game, until X1c rewrites or removes them. `docs/CUSTOMISING.md` is the how-to for roster, size, map and
  target changes.
- Enemies come from target sets (`src/rules/targets.ts`, `src/sim/targets.ts`), the Hold's `RAID_PARTY`
  (`src/sim/modes/hold.ts`) and, in tests and gates only, `scripts/lib/crowd.ts` (not a game system; no replay scenario
  uses it). There are no spawn pools, no director and no elite, alpha or boss roles. The role bits are `raider` and
  `target` (set by the spawner) and `ranged`, `healer`, `swarm`, `flying` (set by `spawnEnemy` from the species).
  Per-species facts (preferences, restrictions, size pins) live in `src/rules/profiles.ts`, placement in
  `src/sim/placement.ts`. Sizes come from `rules.size` through `bodyOf` / `enemyRadius` / `partnerRadius` /
  `footprintOf` / `partnerFootprint` (`src/rules/sizing.ts`); never derive a body radius in the sim. A body's footprint
  is its capsule on the character controller (`WorldQuery.mover`), and wide footprints route with the wide navigation
  groups (`src/sim/navseam.ts`).

## Data first (docs/DATA.md)
- Put a value in data when the owner could want a different one and the code would not change. This covers numbers,
  content and the conditions of a rule.
- Find its home first (docs/DATA.md section 3). Extend that table. Do not make a second source.
- Keep mathematics, tolerances, capacities and file layouts in code.
- Do not compare a content name (`=== 'blaze'`) in `src/sim/`. Put the trait on that content's row.
- Change the data, its checks, its doc and its tests in one commit. A test pins a relation, never a tuned value (D22).
- A move to data does not change play: every replay prints "as recorded".

## The Hold on 3D maps
- The Hold's point is the map's first `contest` marker, and the Raid party starts at the `staging` marker named
  `stageB` (`src/sim/modes/hold.ts`; ROADMAP F296); no authored map has them yet.
- `rules.enemy.despawnDistance` (46) relocates any enemy that is not pinned farther than that from the player to a ring
  ahead of them; `src/sim/enemies.ts` pins every training target. Check that relocation before adding a far-spawned
  actor.

## Generated and oversized files
- Generated by `scripts/build-content.mjs`; do not hand-edit: `src/content/pokedex.ts`, `src/content/art.json`,
  `src/content/icons.json`, `src/content/catalogue.ts`, `src/content/lineage.ts` (also written by `--catalogue-only`),
  `content/report.json`.
- `src/content/catalogue.ts` (130 KB) is the reference catalogue, not game species: regenerate it alone with
  `node scripts/build-content.mjs --catalogue-only` (add `--catalogue-out <dir>` for an isolated copy). Authored input is
  `content/catalogue.json`; read it through `src/rules/catalogue.ts`. Nothing in `src/sim/`, `src/world/`,
  `src/render/`, `src/ui/` or `src/rules/species.ts` may import it: a catalogue record inside `SPECIES` takes a registry
  index and moves every replay hash. `tests/catalogue.test.ts` is the gate.
- Never read these whole. Use grep or targeted ranges: `src/content/art.json` (12.1 MB), `src/content/icons.json`
  (470 KB), `content/report.json` (1.6 MB), `docs/Pokemon_*_Specification.md` (90–230 KB). The `docs/*.xlsx` and
  `content/preview/*.png` files are binary.

## Browser checks
- `tools/*.mjs` and `tests/browser/*.py` drive headless Chromium, never a visible window: a window steals the owner's
  focus. A tool that needs the real GPU (WebGPU) launches Chrome's new headless mode (`channel: 'chromium'`); a visible
  window is only behind the tool's own `--headed` flag, used when the owner asks. `tests/headless.test.ts` enforces this
  (docs/TESTING.md "Browsers").
- Playwright is not a dependency: run `npm i --no-save playwright@1.65.0` first; the Python checks run from a `.venv`
  made from `tests/browser/requirements.txt` (setup in `tools/README.md` "Python checks"). Usage is in
  `tools/README.md`.
- `tests/browser/range.py` is the merge check (title, hero pick, fire at a dummy, a Breakthrough), run by hand, not in
  `npm run check`. It checks the shipped page (Rapier, recast, the generated 3D range, the three.js scene: gate
  `range-3d`). `tools/sitecheck.mjs` runs it on the staged site under a Pages-style subpath (gate `site-3d`);
  `tools/bootcheck.mjs` checks the boot failures (an engine refused, WebGL off: a plain message, nothing starts; gate
  `boot-3d`); `tools/gpugate.mjs` is the GPU release gate (gate `gpu-release`: WebGL 2 GPU p95 ≤ 4.0 ms at 1080p with
  50 Pokémon on the range).
- Capture mode (`?capture=1`): the sim only steps through `pokewatch.advance(seconds, {frames})`, which runs
  `round(seconds/frames/dt)` steps per frame. Pass `frames = seconds × 60` (one step per frame). Anything else silently
  under-steps (`advance(1.4, {frames: 70})` runs 1.17 s) and particles never appear.

## Parallel sessions
- Several Claude sessions often work in this checkout at once. Check `git status` before editing, and leave alone
  uncommitted changes you didn't make.
- `npm run build` and `npm run check` write `dist/`; `npm run dev` serves from memory and writes no file. For screenshot
  captures, build into a private directory instead: `node scripts/build.mjs --out <scratchpad dir>`, then pass its
  `index.html` to `tools/cap.mjs` (the page needs the `art/` and `music/` written beside it). This keeps you from
  overwriting another session's build.

## Agent skills
- `/grilling` before committing to a change with undecided design questions whose wrong answer is expensive to undo:
  for example a `WORLD_VERSION` or `MODEL_VERSION` bump, a regenerated baseline, moved replay hashes, or a contract other
  systems read (hazards × objectives × enemies). Not for mechanical work, where the decisions are made and only
  transcription is left.
- `diagnosing-bugs` for a bug or regression with no deterministic repro yet (wrong sim behaviour at a known seed, a hash
  that moved unexpectedly, a layout failing a gate, a `perf-sim --gate` regression). Not for a failing test that
  already names its cause.
- Both are vendored in `.claude/skills/`; see `.claude/skills/README.md` for provenance, local edits, and the plugin
  skills this project hides from the listing. Review stays the built-in `/code-review`.
