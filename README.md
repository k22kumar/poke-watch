# Poke-Watch

A browser Pokémon hero shooter in a DS-era 2.5D presentation: Pokémon as animated PMD pixel sprites standing in a 3D world, a third-person camera with a crosshair, and procedural match maps. One Pokémon per player, picked from a prototype list of about 60 forms; today you play it against training targets on a range, or take and hold a point on a habitat map against a raid party. Co-op waves and 3v3 matches against hero bots come next (`docs/hero-shooter-pivot.md`).

The Pokémon are built in, generated from four sources by `scripts/build-content.mjs`:

- **PokéAPI**: species, stats, types, abilities, level-up moves merged across official game versions, evolutions and the official type chart.
- **PMD SpriteCollab**: animated sprites in 8 directions (idle, walk, attack, shoot, charge, hurt, faint, sleep), shadow anchors and portraits.
- **PokeAPI/cries**: each Pokémon's latest available recorded cry.
- **PokeAPI/sprites**: Pokémon type badges and item icons for the UI.

- Zero runtime dependencies: TypeScript + a hand-written WebGL2 renderer.
- Deterministic fixed-step simulation (60 Hz, seeded RNG streams): the same seed and inputs always give the same match, so it runs headless in Node for tests, replay hashes and bots.
- The output is a static site: `dist/index.html` (the code, under 3 MB) with the Pokémon art in `dist/art/` and the music in `dist/music/`, fetched as needed. Serve the folder (GitHub Pages does; `npm run dev` serves a build of its own from memory); opened from `file://` the browser refuses the fetches.

> **Fan-made, non-commercial project. Not affiliated with Nintendo, Creatures, GAME FREAK or The Pokémon Company.** Pokémon names, designs, cries and data are © those companies. The sprites are CC BY-NC 4.0 (most are credited to CHUNSOFT, from the Pokémon Mystery Dungeon games). Do not sell or monetise it. Read [Licensing and takedown](#licensing-and-takedown) before sharing it.

The survivor game this grew out of (waves, XP gems, cards, bosses, stages) is on the `survivor-final` tag; the live site may still run it until `hero-core` is merged.

## Play

**Play in your browser: https://k22kumar.github.io/poke-watch/**

Or run it yourself: `npm ci && npm run build`, then serve the `dist/` folder (it fetches its Pokémon art, music, physics, navigation and 3D renderer files; for example `python3 -m http.server -d dist 8000`, then open http://localhost:8000/) in Chrome (WebGL 2 required, keyboard / mouse, gamepad or touch). For live editing use `npm run dev`. The game is the 3D training range on the 3D stack (task X1a); since X1b-1 the page has no tile game: `?tiles=1` and the old flags print a warning and change nothing. Settings → Display → Graphics picks Automatic (WebGPU where the browser has it) or Compatibility mode (WebGL 2), applied at the next page load; `?backend=webgl` forces WebGL 2 over the saved choice. Settings → Display also sets the render scale (100 % is the display's own resolution, high-DPI included), the anti-aliasing (Off, FXAA, SMAA, MSAA) and dynamic resolution (off, or hold 60 or 120 fps), applied live, and Show FPS (On by default: a frame-rate counter in the top-right corner during a run; task FPS); the tuning panel (`` ` ``) holds the picture's testing values (task TW2, docs/RENDER3D.md "The clean picture (TW2)").

Title → **Training range** → hero pick (the prototype list, featured lines first: `PROTOTYPE` and `FEATURED` in `src/rules/heroes.ts`) → the match. The range has no fail state and no end: targets stand, patrol and strafe, respawn on fixed tick counts, and a fainted hero comes back at the spawn after 3 s (`docs/RANGE.md`). **Hold** left the game at the 3D cutover (X1a) and returns with River Gorge (G2b); `?mode=hold` opens the range. Its tile form (`src/sim/modes/hold.ts`, `docs/HABITATS.md`) stays for the tests until X1b.

| Action | Keys |
|---|---|
| Move | WASD / arrows / left stick |
| Aim | Mouse / right stick |
| Primary (hold to repeat) | Left mouse (J) · RT |
| Ability 1 / Ability 2 (hold to repeat) | Right mouse (K) / R · LT / RB |
| Signature / Tag | Q · Y (Tag only in a mode with a loadout above one) |
| Guard (tap: deflect or parry; hold: brace) | E (L) · LB |
| Dash (brief invulnerability) | Shift / B |
| Jump (onto rocks, logs, bushes; flyers glide while holding). A press jumps once (buffered just before landing, still allowed just after walking off a ledge); holding does not jump again | Space / A |
| Descend (reserved for flight, which arrives later; does nothing yet) | V · left-stick click (provisional; X can be bound instead) |
| Touch; held 0.4 s on the range: Breakthrough (evolve on the spot) | F |
| Menus | Arrows / Tab to move, Enter / Space to choose, Esc / Backspace to go back; gamepad d-pad, A, B, Start |
| Pause | Esc / P |
| Tuning panel | ` (backtick) |
| Mute | M |
| Change any key or button | Settings → Controls → Bindings (saved in the browser) |

Maps: the page plays the generated 3D range; `?mesh=<map>` plays another authored 3D map (Settings → World and the tile maps went with the tile game, X1b-1 and X1b-2). The camera is the third-person 3D rig, the only camera (`docs/CAMERA.md` "The game's camera"; the fixed views retired at X1a and their code went at X1b-2). Settings → Controls → Combat picks Aimed (default), Assist (the primary aims at the nearest enemy) or Auto (every move fires on its own). Trees and cliffs block the way; bluffs have stairs, ledges can be hopped; water and lava can be entered but only Water types swim safely, and open edges can be fallen from (`docs/HAZARDS.md`).

### Changing the roster

Edit `content/roster.json` (partner lines, wild Pokémon with their behaviour), then:

```bash
npm run fetch-sources    # sparse git checkouts of PokeAPI/api-data, SpriteCollab and PokeAPI/cries -> ../src-data
npm run content          # -> src/content/pokedex.ts + src/content/art.json (+ content/preview, content/report.json)
npm run build
```

`npm run content:net` reads the same sources over HTTPS instead. See `docs/PIPELINE.md`. A hero's stats, top speed and kit come from its species (`docs/HEROES.md`); what stands on a map comes from the mode (target sets, the Hold's raid party: `docs/SPAWNING.md`); how big each Pokémon is comes from its size class (`docs/SIZING.md`). `docs/CUSTOMISING.md` walks through adding a Pokémon, changing its size class, target sets, maps and more.

### URL parameters (testing)

`index.html?go=1&species=charmander&mode=range&seed=42` starts a match immediately (`mode` is `range`). Also: `mesh=<map>` (another authored 3D map), `evolve=N` (a Breakthrough after N s), `autoplay=1` (the bot), `speed=4`, `combat=aimed|assist|auto`, `dev=1` (the hero pick lists every species, graded: `docs/PLAYABILITY.md`), `debug=caps`, `capture=1` (the sim only advances through `pokewatch.advance(seconds, {frames})`, for deterministic screenshots; see `tools/README.md`). The tile game's parameters (`tiles`, `loc`, `map`, `world`, `stage`, `stageTime`, `tp`, `cam`, `physics`, `nav`, `render`) print a warning and change nothing (`src/rules/shipped.ts` pageSetup).

## Combat

- **Aimed combat.** Every slot fires on its button: the primary (left mouse / RT) shoots along your aim, even with nothing there; holding repeats it on its cooldown and releasing starts nothing new (a wind-up already under way still lands). A click up to 0.15 s before it is ready is buffered and fires once the moment it is ready (`rules.combat.fireBuffer`). Aimed attacks leave the Pokémon from their own origin and fly straight to the point under the crosshair, with no magnetism and no lead; the first thing in between stops them. The crosshair turns red on an enemy the attack reaches and has its own shape when something blocks it (`docs/THIRD_PERSON.md` "Aiming and attacks"). With a gamepad or touch, only thrown, placed and around-the-body moves still bend toward a visible enemy near the aim line (`rules.aim.deviceAssist`; ROADMAP F354).
- **Kit.** Primary is the species' opening move; Ability 1 (Q) the first learnset move in canonical order; Ability 2 (E) empty in a match and the next learnset move on the range; the Ultimate slot is unbound. Featured lines have authored kits (`HERO_KITS`, `docs/HEROES.md`).
- **Stats.** A level-50 canon curve with no levels: `m = ((base + 20) / 100) ^ 0.6`, health `250 × ((HP + 75) / 155) ^ 0.6`; physical and special channels on both sides; top speed a logistic band in Speed around 6 m/s (`src/rules/stats.ts`, `docs/HEROES.md`).
- **Breakthrough.** Holding F on the range evolves the hero on the spot: about 2 s rooted and invulnerable, status cleared, full heal, then the next form (`src/sim/evolution.ts`).
- **Reflex charges.** Two charges, 1.8 s each, shared by Dash and Guard. Guard's first 0.15 s deflects shots back along your aim and parries attackers no heavier than you; holding it braces (half damage, no knockback, 40 % speed, a charge every 2 s). A tap that catches nothing locks Guard and Dash for 0.35 s.
- **Weight and Power.** Every creature and body has a Weight class from PokéAPI kilograms (under 1 kg Weightless, under 10 Light, under 50 Medium, under 200 Heavy, else Massive). Water moves, physical Fighting/Rock/Ground moves, special Flying moves and dash moves Push with Power 1–3 by base power; Vine Whip, Wrap, Confusion and Psychic Hold. Power ≥ Weight moves it; less only slows it; two pushes within 0.2 s and 45° add one Power.
- **One capability resolver** (`sim/capabilities.ts`, `docs/SYSTEMIC.md`) settles Hit, Push, Hold, Deflect, Apply and Create for creatures, bodies, projectiles and tiles by the same Power-against-Weight rules. Projectiles are light bodies: a Push deflects an enemy shot, a Hold catches one and throws it along your aim, opposing shots cancel by Weight. A Hold suspends its target in front of you, then throws it. Bodies moving at 5 m/s or more strike what they run into. Burning tiles cost 8× in the enemy flow field. The death recap names the rule that decided each hit (`pokewatch.debug('caps')`, `?debug=caps`).
- **Bodies** (`sim/bodies.ts`, `rules/materials.ts`): loose Medium rocks on every route, Light throwables on the range, rubble. They take type-chart damage, break, hit enemies when moving, block enemy shots, and can be deflected by a Guard heavy enough. Any enemy behaviour can wind up and throw a boulder (`sim/actions.ts`).
- **Surface states and coats** (`sim/cells.ts`, `sim/coats.ts`, `docs/SQUAD.md`): Heat lights tall grass, Wet soaks ground, Cold freezes water, Charge floods connected wet cells. The four agents also coat creatures (light from the primary, deep from Abilities and tiles) and react: Steam, Freeze then Shatter, Conduct, Overload, Cancel.
- **Swap** is a system a mode opts into (`sim/swap.ts`, the `swap` Mod): a loadout of three, Tag Actions, grey health and the bench. No shipped title-screen mode registers it; `RANGE_SWAP` and its replay scenario keep it alive (`docs/SQUAD.md`).
- **Determinism.** Replays match within one JS engine (Node and Chromium are both V8). Cross-engine matching is not claimed yet: `core/detmath.ts` (fdlibm kernels) carries most sim maths, but 8 sim and rules call sites (P2b) and 68 habitat-generator ones (P2c, a `HAB_VERSION` bump) still call `Math.hypot`, `sin`, `cos`, `tan`, `atan2`, `exp`, `log` or pow, which engines may round differently (`docs/ROADMAP.md`). `tests/worldgen.test.ts` holds the allow-list, which can only shrink.

## Water, lava and open edges

`docs/HAZARDS.md` has the rules, the numbers, the tested map seeds and the known gaps.

- **Liquids can be entered.** Water types (and a Pokémon that knows Surf) swim safely. Any other Pokémon loses 20 % of its max HP per second in water and is knocked out after 5 s; lava drains 33⅓ % per second and knocks out after 3 s. Reaching dry ground ends the exposure. An exposed Pokémon wades slowly and cannot jump.
- **Edges are real.** Open air is open air: walk, dash or get knocked over a lip and you fall; below the map's lowest floor less `killDepth` you are knocked out.
- **Creatures** in a liquid head for the shore, on the same clock (on the 3D stack nothing yet stops them walking over a lip on their own: ROADMAP F294).
- `rules.hazards.enabled: false` turns liquid contact and the kill depth off. The tile maps' hazard cases are named skips for I4 (`tests/x1bskips.test.ts`), and `tests/hazards.test.ts` checks the 3D range's pond and falls.

## Build

The project needs Node 22.15+ (the Rapier loader uses `module.registerHooks`), three dev tools (esbuild, TypeScript and tsx) and one dependency, `@dimforge/rapier3d-deterministic` (pinned exactly; docs/OVERHAUL_3D.md "Physics (I1a)").

```bash
npm install          # esbuild, typescript, tsx
npm run build        # -> dist/index.html (code, UI icons, font), dist/art/ (sprites, portraits, cries), dist/music/, dist/physics/ (the Rapier wasm); fails if the page is over 3 MB
npm run dev          # rebuild-on-change server at http://localhost:5173
npm run check        # typecheck, tests, and production build
npm test             # every tests/*.test.ts suite (headless, deterministic); one suite: npx tsx --test tests/<name>.test.ts
npx tsx scripts/checksum.ts [scenario|all] [--update]   # the replay baseline (below)
npx tsx scripts/perf-sim.ts 50 mesh:range --aim --repeat 3 --gate   # sim cost per tick at 50 Pokémon on the 3D range (the test crowd, scripts/lib/crowd.ts); fails if p95 > 2 ms or p99 > 3 ms (D49); 500 is the benchmark, printed and never judged
npx tsx scripts/worldcheck.ts                           # the authored maps: build, golden hash, gates, and a walker of every size class to every station (X1b-1: the tile maps' navwalk left)
npx tsx scripts/stuckwatch.ts mesh:range 3 120 --known tests/fixtures/stuckwatch-known.json   # live movement-deadlock watch (bot + crowd) on the 3D range
npx tsx scripts/shotbench.ts --gate                     # player shots over a ~475-enemy crowd: planar vs 3D swept
npm run typecheck
npm run fixtures && npm run import:fixture              # offline importer run on the test mirror
```

**Replay baseline.** `tests/fixtures/scenarios.ts` holds seven scripted scenarios: five of 60 s on the generated 3D range on the shipped game: Charmander, Caterpie, Tauros, Mewtwo and the swap squad (task X1a; recorded with ids ending `-mesh`, which X1b-1 dropped); `range-kinds` (task TW4), 45 s with three Pokémon whose moves cover the aimed kinds; and `shapes-change` (task SH4), 40 s on the shape test ground's change yard with the shape switch on. The tile scenarios went at X1b-1: deleted, or named skips for G2a, G2b and I4 (`tests/x1bskips.test.ts`). Each is hashed every 10 s and at the end (`replayHash`, `src/sim/checksum.ts`) against `tests/fixtures/replays.json`, and must reach the coverage it names; `tests/replays.test.ts` asserts both in `npm test`. `scripts/checksum.ts` runs them by name and prints MOVED for a hash that changed; `--update` rewrites the fixture, and a commit that moves a hash says why.

## Architecture

```
src/
  core/      rng (mulberry32 + FNV-1a), uniform grid (counting sort), detmath, deep-merge utils
  content/   GENERATED: pokedex.ts (species, moves, type chart) and art.json (atlases, frames, portraits, cries,
             credits) from scripts/build-content.mjs; catalogue.ts (reference catalogue, not game species)
  rules/     ALL tunable data: defaults.ts (every number), stats.ts (the canon curve), heroes.ts (kits, PROTOTYPE),
             targets.ts (target sets), sizing.ts, elements.ts, moves.ts, capabilities.ts, profiles.ts, traversal.ts,
             species.ts (the roster), stages.ts
  world/     the 3D world: model.ts (the WorldModel contract), ir.ts and gen/ (the generator: authored maps to
             models), shapes/ (the shape system), hash.ts, sight.ts (the contact kinds and flags the queries share)
  physics/   the only importer of Rapier (I1a): rapier.ts / node.ts / web.ts (loading), world.ts (PhysicsWorld: static
             colliders from a WorldModel, rays, sweeps, overlaps, support, liquids, snapshots, dispose)
  sim/       renderer-free deterministic simulation: run.ts, worldquery.ts (the world seam: WorldQuery, worldOf),
             meshworld.ts (the run's world), physseam.ts (the physics bridge), navseam.ts (the navigation bridge),
             enemy3d.ts, locomotion.ts, player.ts,
             enemies.ts (behaviours, navigation), targets.ts, modes/hold.ts, evolution.ts (Breakthrough), swap.ts,
             moves.ts, aim.ts and spatial.ts (3D aim and queries), effects.ts, combat.ts, bodies.ts, capabilities.ts,
             caplog.ts, carry.ts, actions.ts, cells.ts (the ground grid), coats.ts, hazards.ts, weather.ts, placement.ts,
             contacts.ts, checksum.ts, bot.ts
  mods/      Mode and Mod: RANGE and HOLD (MODES; the title offers TITLE_MODES, the range), RANGE_SWAP; the mods
  assets/    creature asset layer: art.ts (CreatureArt, 8 states, fallback table), clips.ts, builtin.ts, pack.ts, cries.ts
  render/    the page's frame model (renderer.ts: the 3D rig, the HUD's projection, the scene's instance lists; no WebGL
             of its own since X1b-2), rig3d.ts (the game's camera), camera.ts, framing.ts, threeload.ts, three/ (the
             three.js scene), world3d/ (its world meshes), …
  ui/        DOM overlay: title, hero pick, HUD (health and status effects left, the actions and stamina right; docs/COMBAT_HUD.md), settings, bindings, pause, tuning
  audio/     mixer and the adaptive score (adaptive.ts); recorded cries; no synthesised sounds
  input/     keyboard / gamepad / touch action map and bindings
scripts/     build, dev server, gates and benches, fetch-sources.sh, build-content.mjs, lib/ (crowd, aimbot, …)
content/     roster.json (who plays which role), catalogue.json, report.json (provenance), music/, preview/
tests/       node:test suites, fixtures/ (replay scenarios and hashes), browser/ (Playwright checks)
docs/        one doc per subsystem (below)
```

The rules that keep it modular:

1. Layering, enforced by `tests/imports.test.ts` (it parses every import under `src/`, type-only and dynamic ones
   included, and names the file, line and import that break a rule):
   - `world/` never imports `sim/`, `render/`, `ui/`, `audio/`, `input/` or `assets/`;
   - `sim/` never imports `render/`, `ui/`, `audio/`, `input/` or `assets/`;
   so both run in Node. For the 3D overhaul (docs/OVERHAUL_3D.md "Target layout"): only `physics/` imports
   `@dimforge/*` (Rapier), only `nav/` imports `recast-navigation` / `@recast-navigation/*`, and `sim/`, `world/`,
   `physics/`, `nav/` and `core/` never import `three`.
2. The sim advances in fixed 1/60 s ticks with one RNG stream per system (spawn, combat, world, ai).
3. Systems read `ctx.rules`, never literals. Rules are deep-merged as `defaults ← mode ← mods ← overrides`.
4. The sim emits events (hit, kill, cast, evolveStart, objective, …). Rendering, audio and UI only react to them.
5. Every creature, whatever its source, is a `CreatureArt` (atlas + 8 clips with per-frame anchors). Nothing downstream branches on where art came from.
6. Sim systems reach the world only through `worldOf(ctx)` and ask it `WorldQuery`'s 3D questions (`src/sim/worldquery.ts`); tile-only state is read as `W.tiles.*`. Only `world.ts`, `spatial.ts`, `run.ts` and `types.ts` name the `World` type. `tests/worldseam.test.ts` enforces both (docs/OVERHAUL_3D.md "World seam").

## Customising

**Change a number.** Edit `src/rules/defaults.ts`, or use the in-game tuning panel (backtick) for live changes to the current match.

**Add a Pokémon.** Add it to `content/roster.json` (as a partner line, or as a wild Pokémon with a behaviour: chase, tank, swarm, ranged, charger, healer), then `npm run fetch-sources && npm run content`. It is playable at once in the dev hero pick (`?dev=1`); put it in a target set (`src/rules/targets.ts`) to meet it on the range, or in `PROTOTYPE` (`src/rules/heroes.ts`) to offer it as a hero. Missing animation states come from the fallback table in `src/assets/art.ts`. Step by step: `docs/CUSTOMISING.md`.

**Sizes, preferences.** `src/rules/profiles.ts` (habitat preferences and restrictions, size-class pins, traversal templates per species: `traversalOf`), `rules.size` in `src/rules/defaults.ts` (size-class targets). See `docs/SPAWNING.md` and `docs/SIZING.md`.

**Moves.** Moves are the roster's level-up moves from PokéAPI. The classifier in `src/rules/moves.ts` picks each move's behaviour from its key, class, power, hits and drain. To force a behaviour, add the key to `archetypeOverrides`; to give a hero a kit of its own, add it to `HERO_KITS`.

**Add a behaviour (archetype).** Add a template to `defaultRules.archetypes` and an implementation to `ARCHETYPES` in `src/sim/moves.ts`, then map moves to it.

**Write a mod.**

```ts
export const lifesteal: Mod = {
  id: 'lifesteal', name: 'Lifesteal',
  rules: { damage: { critChance: 0.2 } },                 // rule overrides
  hooks: {                                                 // gameplay hooks (src/mods/types.ts)
    modifyDamage(ctx, hit) { if (hit.effectiveness > 1) hit.amount *= 1.5; },
    onKill(ctx, e) { /* ... */ },
  },
  systems: (list) => list.filter((s) => s.name !== 'weather'), // remove / replace systems
};
```

**Add a mode.** Add a `Mode` to `MODES` in `src/mods/index.ts` with rule overrides and a list of mods (reached with `?go=1&mode=<id>`), and to `TITLE_MODES` to offer it on the title screen.

**Reskin.** The 3D maps' palettes are the style bindings (`src/rules/styles/`, docs/RENDER3D.md); the tile game's palettes and prop art (`src/render/tileart.ts`) went at X1b-2.

## Docs

- `docs/DATA.md`: the data standard: what is data, where each kind lives, the fixed order of the layers, and the steps for every task.
- `docs/OVERHAUL_3D.md`: the 3D overhaul: decisions D1–D7, the WorldModel contract, the migration rules and the tasks.
- `docs/hero-shooter-pivot.md`: the pivot from the survivor game: inventory, decisions (Q1–Q51), the removal order and progress.
- `docs/HEROES.md`: stats, speed band, kits, the prototype list. `docs/STATS_GROWTH_TARGET.md`: the stats and growth design.
- `docs/RANGE.md`: modes, the range arena, target sets, respawns, Breakthrough, the replay scenarios.
- `docs/SQUAD.md`: the loadout, the opt-in swap module, Tag Actions, coats and reactions.
- `docs/SYSTEMIC.md`: capabilities, interception, Hold, bodies and prop materials.
- `docs/SPAWNING.md`: where enemies come from (target sets, the raid party, the test crowd) and placement.
- `docs/SIZING.md`: size classes: drawn size, sim bodies, footprints, headroom, wall tops, wide-body navigation.
- `docs/LOCOMOTION.md`, `docs/CONTROLS.md`, `docs/CONTROL_SCHEME_TARGET.md`: the shared body step, traversal capabilities, bindings and the control scheme.
- `docs/HAZARDS.md`, `docs/HABITAT_STATES.md`: liquids, edges, vents, ice and tide.
- `docs/HABITATS.md`, `docs/HABITAT_AUDIT.md`, `docs/HABITAT_PLAYTEST.md`: habitat recipes, their gates and audits, and the tactical playtest record.
- `docs/LOCATIONS.md`: the Pokémon-location generator.
- `docs/CAMERA.md` (the game's camera), `docs/CAMERA_GUIDE.md` (every setting in plain words), `docs/THIRD_PERSON.md`, `docs/THIRD_PERSON_IMPLEMENTATION.md`: the third-person camera, the tile game's, and the spatial roadmap ledger.
- `docs/AUDIO.md`: cries, the adaptive score, mixing.
- `docs/SPECIES.md`, `docs/POKEMON_FIRST.md`, `docs/PIPELINE.md`, `docs/ICONS.md`, `docs/ASSETS.md`: species identity, the content pipeline, icons, assets and licensing.
- `docs/PLAYABILITY.md`: the developer roster and readiness grading. `docs/CUSTOMISING.md`: how-to for roster, size, map and target changes.
- `docs/ART_BIBLE.md`, `docs/ART_DIRECTION.md`: visual standards.
- `docs/ROADMAP.md`: the work queue and its status.
- Historical, in `docs/archive/`: `ANALYSIS.md`, `FIDELITY.md` (the survivor build against PokéBonk), `size-extremes-*.md`, `pokemon-integration-*.md`. The survivor game is at tag `survivor-final`; the Maplebrook overworld, the original creatures and the classic generator at tag `maplebrook-final`.

## The tile game's maps

The tile game built match maps from **Pokémon locations** (Viridian Forest, Mt. Moon, Chargestone Cave: canon facts as
data and a lore-driven generator) and **habitat recipes** (Shrine Gorge, Cinder Crater, Shoal Grotto, Memorial Ridge,
Cascade Lagoon, Spear Sanctuary: procedural match maps around a shared control point). They went with the tile World at
X1b-3; `docs/archive/tile-maps.md` keeps a paragraph per map and where to read its code, as input for the 3D maps
(River Gorge, G2a). docs/LOCATIONS.md and docs/HABITATS.md describe them until X1c.

## Deploying (GitHub Pages)

The game is a static site: `dist/index.html` (about 1.4 MB: code, UI icons and the font), `dist/art/` (every Pokémon's atlas, frame table, portrait and cry, plus a manifest and the hero pick's portrait sheet, all content-hashed) `dist/music/` (the adaptive score) and `dist/physics/` (the Rapier wasm, fetched only with `?physics=rapier` until the cutover). The page fetches the manifest and the hero sheet at boot and a match's Pokémon before the match starts (docs/ROADMAP.md "Item 3: A1 plan"). It has no backend, so GitHub Pages hosts it for free.

`.github/workflows/deploy.yml` runs on every push to `main`: `npm ci`, `npm test`, `npm run build`, then publishes `index.html`, `art/`, `music/` and `physics/`. One-time setup: repository **Settings → Pages → Build and deployment → Source: GitHub Actions**. Progress shows under the **Actions** tab. To publish an update: commit and `git push`.

`dist/` is not committed; CI rebuilds it.

## Checks

```bash
npm test          # deterministic node:test suites, the replay baseline among them
npm run typecheck
npm audit
```

The gates for movement, maps and performance are listed under [Build](#build) and in `CLAUDE.md`. The browser merge check is `tests/browser/range.py` (title, hero pick, fire at a dummy, a Breakthrough), run by hand with Playwright, not in `npm run check` (`tools/README.md`).

Known limitations: desktop keyboard and mouse still feel best, touch controls are supported on portable screens, and gamepad works; needs WebGL2; audio starts after the first click; combat and UI sounds are silent until recorded ones are added; settings are stored in the browser's localStorage only. There is no multiplayer and no server.

## Licensing and takedown

The code in this repository is the author's. The game content is not:

- Pokémon names, designs, cries, sprites and data belong to Nintendo, Creatures, GAME FREAK and The Pokémon Company. No licence in this repository grants rights in them.
- Sprites come from [PMD SpriteCollab](https://github.com/PMDCollab/SpriteCollab) (CC BY-NC 4.0, attribution required, non-commercial only). Most are official Pokémon Mystery Dungeon art credited to CHUNSOFT.
- Cries and icons come from PokeAPI repositories whose own licence is CC0, but whose contents are © The Pokémon Company.
- Per-asset provenance and credits: [docs/ASSETS.md](docs/ASSETS.md), the in-game Credits screen, and `content/report.json`.
- Fonts: Pixelify Sans, SIL OFL 1.1 (`content/fonts/PixelifySans-OFL.txt`); Source Sans 3, SIL OFL 1.1 (`content/fonts/SourceSans3-OFL.txt`).

Hosting these assets publicly is redistribution of third-party intellectual property, and rights holders can ask for removal. If you are a rights holder and want something taken down, open an issue and it will be removed promptly.
