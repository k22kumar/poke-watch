# Pokémon asset pipeline

How species data, sprites, portraits and cries get into Poke-Watch. Every Pokémon in the game comes from three sources:

- **PokéAPI** (static `PokeAPI/api-data`): species, stats, types, level-up moves, evolution chains, the type chart.
- **PMD SpriteCollab**: `sprite/<dex4>/AnimData.xml`, `<Anim>-Anim.png`, `<Anim>-Shadow.png`, `credits.txt`; `portrait/<dex4>/Normal.png`; `credit_names.txt`.
- **PokeAPI/cries**: `cries/pokemon/latest/<id>.ogg` (with fallback to `legacy` when needed).
- **PokeAPI/sprites**: type badges and item icons listed in `content/icons.json`.

The reference catalogue (below) adds one more, read only for canonical facts:

- **PokéAPI's published CSV tables** (`PokeAPI/pokeapi`, `data/v2/csv` at the revision pinned in `content/catalogue.json`): record identities, type slots, listed measurements, form rows and species family edges.

The content is generated at build time and shipped inside the game; nothing is downloaded while playing.

## Architecture

```
 content/roster.json            who plays which role (partners, wild + behaviour, bosses + kit, regions)
        │
 scripts/fetch-sources.sh       sparse git checkouts of the three sources, limited to the roster  -> ../src-data
        │
 scripts/build-content.mjs      runs scripts/import-pack.mjs for partners (+1 evolution) and enemies,
        │                       sizes bosses, builds the type chart, then writes:
        ├─ src/content/pokedex.ts   species, moves, TYPE_CHART                    (imported by the sim)
        ├─ src/content/art.json     atlases, frames, anchors, portraits, cries, credits  (split into dist/art/ by the build)
        └─ content/report.json      every source file with URL + SHA-256; content/preview/ contact sheets

 content/catalogue.json         which PokéAPI identities the reference catalogue covers (269 records)
        │
 scripts/catalogue-pack.mjs     the reference lane: the pinned CSV tables -> validated records,
        │                       canonical families and form/region conditions (no art, cries, moves)
        ├─ src/content/catalogue.ts  read only through src/rules/catalogue.ts; not game species
        └─ src/content/lineage.ts    every species' baby flag, evolution stage, family, fully evolved (the snapshot's
                                     pokemon_species rows); read through src/rules/lineage.ts by the balance rules

 build:   scripts/lib/artfiles.mjs  art.json -> dist/art/: per species atlas PNG, frame table, portrait, cry;
                                   heroes.<hash>.png (PROTOTYPE portraits); manifest.<hash>.json
 runtime: src/assets/loader.ts   boot: manifest + hero sheet -> registry records, CryBank file names;
                                 a match's species (sim/matchart.ts) before it starts, a dev-spawned one on first
                                 sight: atlas + frames -> buildArt -> resolveClips (fallback table) -> renderer textures
          src/rules/*            SPECIES, MOVES, element chart and stages read pokedex.ts
```

| Responsibility | Module |
|---|---|
| Roster and roles | `content/roster.json` |
| Reference catalogue | `content/catalogue.json` → `catalogue-pack.mjs` (`defaultForm`, families, conditions) → `build-content.mjs --catalogue-only` → `src/content/catalogue.ts` → `rules/catalogue.ts` |
| Species data provider | importer (`importOne`, `toMoveRow`, `evolutionInfo`) → `build-content.mjs` → `src/content/pokedex.ts` → `rules/species.ts` |
| Visual asset provider | importer `importSprites` (PMD) → `art.json` → `scripts/lib/artfiles.mjs` (`dist/art/`) → `src/assets/loader.ts` / `pack.ts buildArt` |
| Audio provider | `src/assets/cries.ts` (`CryBank`: samples with loudness normalisation, synthesised calls as fallback) |
| Animation system | `src/assets/art.ts` (states, fallbacks, `frameAt`, `dirIndex`), `src/assets/clips.ts` (`resolveClips`), renderer animation controller |
| Combat and abilities | moves become `MoveData` rows; behaviour comes from `classify()` (hand-picked shapes for partner moves, then archetype hints from canonical targeting, then name rules) |
| Rendering integration | `Renderer.addArt` uploads any `CreatureArt`; `CREATURE_VS` draws per-frame rects with anchors; bosses at a whole-number scale |
| Manifest and registry | `dist/art/manifest.<hash>.json` (written from `art.json`) is the manifest; `src/assets/registry.ts` holds per-Pokémon records (source, licence, credits, clip mapping, cry, status, checksum) shown on the Credits screen |

## Rebuilding the content

Requirements: Node 18 or newer and git. No npm packages.

```bash
npm run fetch-sources   # bash scripts/fetch-sources.sh ../src-data
npm run content         # node scripts/build-content.mjs --clones ../src-data
npm run build
```

`npm run content:net` fetches the same files over HTTPS (pokeapi.co, raw.githubusercontent.com) instead of from checkouts; responses are cached in `.import-cache/`. Open `content/preview/index.html` to check every animation in 8 directions with anchors marked.

### The reference catalogue

`content/catalogue.json` pins 269 PokéAPI `pokemon` identities by numeric id (210 species defaults plus 59 varieties) and adds the two fields the source cannot supply: the research report's `formStatus` and `inclusion`. `scripts/catalogue-pack.mjs` derives everything else from the pinned CSV tables and refuses to write if any identity, type slot, measurement, form row or family edge fails validation.

```bash
node scripts/build-content.mjs --catalogue-only                      # -> src/content/catalogue.ts, src/content/lineage.ts
node scripts/build-content.mjs --catalogue-only --catalogue-out DIR   # isolated copy
```

- Identity is pinned by number, then confirmed by name. Nine species defaults have a slug that is not the species slug (`aegislash` → `aegislash-shield`, `tatsugiri` → `tatsugiri-curly`, …) and have no record at the species slug at all, so a name lookup cannot resolve them.
- Type order is the source's slot order and is display-visible; it is never sorted.
- Measurements stay in their raw units (decimetres, hectograms) with a qualifier each. A Gigantamax height is a published *minimum* and its 10,000 hg mass means "unknown"; Eternamax's 0 hg means "unknown". Read them through `heightMeters` and `weightKilograms`, which return the qualifier and `null` respectively, so a placeholder can never be read as a real mass.
- Families are complete chains walked from the root, keeping every branch (Tyrogue's three children, Applin's three plus Dipplin → Hydrapple, Nincada's Shedinja by-product). They are **canonical relationships only**: the game's paced progression stays in `evolvesTo` / `evolveLevel`, and a canonical edge never becomes an in-run evolution.
- Catalogue records are not game species. They get no sprite, cry, learnset, move row, spawn entry or role, nothing in `src/sim/`, `src/world/`, `src/render/` or `src/ui/` imports them, and they are tree-shaken out of the production bundle. A record that leaked into `SPECIES` would join `all-wild` spawn pools and the habitat navigation profiles (`profilesFor()`), changing which habitat layouts are accepted and every replay hash. `tests/catalogue.test.ts` asserts both the exact inventory and that isolation.

### Roles

- **Partners** get a starter move (an early same-type attack), six more moves on the game's pacing, and their first evolution at its real level (Charmander → Charmeleon at 16).
- **Wild Pokémon** take a behaviour (`chase`, `tank`, `swarm`, `ranged` with a shot element, `charger`, `healer`) and an optional `flying` flag (`false` grounds a Flying type such as Doduo). Both may be left out: the default role rule fills them in when the roster loads (`src/rules/roles.ts`, docs/SPECIES.md "Default roles"), and the content build keeps the importer's type-based `flying` only beside an authored behaviour. Every wild def carries `wild: true`; a `wave` entry imports after the bosses, so older species keep their registry index.
- **Where they spawn is not in the roster.** What stands on a map is set by the mode (docs/SPAWNING.md; the spawn pools were deleted at hero-shooter pivot step 9), so it needs no content rebuild. The generator no longer emits `STAGE_TABLES`.
- **Bosses** take a title, an attack kit (`slam`, `radial`, `summon`, `charge`, `spiral`, `volley`), HP phase thresholds and the Pokémon they summon. They're drawn at `clamp(round(bossPixelHeight / idleHeight), 2, 3)`× so the pixel grid stays whole; the hitbox follows the drawn height.

## What the importer does (per Pokémon)

1. **Identify**: `pokemon/<name>` → id, types, stats, height, moves, cry URL; `pokemon-species/<id>` → national dex number, English name, evolution chain.
2. **Normalise data**: types → Poke-Watch elements (fire→blaze, water→tide, …); stats → `hp/atk/def/spa/spd/spe`. Gameplay values are derived (hitbox height from the sprite, not the Pokédex height).
3. **Moves**: level-up moves are unioned across all official game versions, then move records are fetched one by one (`move/<name>`). If a learned level differs across versions, the earliest listed level is retained. Damage moves become rows with power, class, priority, accuracy, ailment and chance, drain and multi-hit. Weather moves become `weather`, self stat boosts `buff`, other status moves are dropped. **Archetype hints** come from canonical targeting: moves that hit every opponent become a radial `nova`, physical priority moves a `dash`; everything else goes through the runtime classifier.
4. **Learnsets**: partner lines use the curated `learnsets` in `content/roster.json` (a starter move plus `[gameLevel, move]` pairs). Every move is checked against all forms in the line across official games and attached to the earliest stage that learns it; unsupported moves stop the import. Poke-Watch's game levels are its own pacing. Other Pokémon get the automatic pacing: an early same-type attack, then six moves at Lv 3, 6, 9, 13, 18, 24. Moves of another type become **coverage** offers, gated by their earliest listed level. Cross-game abilities (including hidden abilities), merged level-up moves, the level-up moves with no game row (`levelUpOther`), evolution data, height and weight are written to `canon` and never edited by balancing. The content build adds `shape` and `special` (legendary or mythical) from the pinned catalogue snapshot. A Pokémon with no damaging level-up move imports with a warning and no starting move. `--learnsets <file>` overrides the roster's curated sets.
5. **Evolution**: the full chain is read, giving each stage and its level (Totodile → Croconaw at 18 → Feraligatr at 30). `partnerEvolutions` in the roster (or `--evolutions`) sets how many stages to include; the built-in roster uses 2. Each imported species also records its next form (`evoNext`: the species, its dex, how many branches), and `build-content.mjs` links every species whose single next form was imported too (`evolvesTo` with no `evolveLevel`: only a Breakthrough evolves it, never the survivor level trigger). A species with more than one next form (Snorunt, Tyrogue, Applin…) stays unlinked, and the build prints them. A roster `wild` entry's `wave` imports it after the bosses so earlier species keep their registry index (`catalogue`, and `heroes` for the prototype hero lines' later forms).
6. **Sprites**: `AnimData.xml` is parsed (CopyOf resolved). For Idle, Walk, Attack, Strike, Shoot, Charge, Hurt, Faint and Sleep, the importer decodes `<Anim>-Anim.png` and `<Anim>-Shadow.png`. Each frame is cropped to its opaque box; its feet anchor is the centroid of the shadow marker (or the lowest opaque row if the shadow sheet is missing). Identical frames are deduplicated and everything is shelf-packed into one atlas per species. Frame durations and Hit frames are kept exactly. A species needs Idle or Walk (with no Walk the game walks on Idle). One with no sprite folder, no `AnimData.xml`, or neither clip is **skipped and reported** (`report.json` `skipped`), never fatal. `spriteFolders` in the roster (`--sprite-folders`) pins a form subfolder for a species whose own folder is empty; `fetch-sources` checks it out.
7. **Portrait and credits**: `portrait/<dex4>/Normal.png` and the folder's credit list. Discord ids in `credits.txt` are resolved to artist names through `credit_names.txt`; ids with no public name are kept and labelled.
8. **Cry**: `cries/pokemon/<era>/<id>.ogg` for the chosen era (`--cry-era`, default `latest`), falling back to the other era when the file is missing or not a real OGG/WAV (upstream's `latest/25.ogg` is an MP3); `fetch-sources` checks out both eras. The content build adds an MP3 transcode (ffmpeg) and records loudness and length. The era actually used is stored per cry.
9. **Validate and report**: column/duration mismatch, missing direction rows, missing shadow sheets, missing cries or portraits are reported per species. The output has a preview contact sheet and `report.json` with every source URL and its SHA-256.

## The hit bodies

`npx tsx scripts/hitfit.ts --write` makes `src/content/hitbodies.ts` from the pictures (task HB2; the method: `scripts/lib/hitfit.ts`; what
the game does with it: docs/SIZING.md "The hit body"). It takes about a minute. The file holds three things:
- the fingerprint of the art it was made from;
- how long each standing and walking picture shows, for every Pokémon with art (the renderer reads this too);
- the hit bodies of the trial's Pokémon (`rules.hitBody.trial`).

**After an art change** `tests/hitbodies.test.ts` fails. Then:
1. Run `npx tsx scripts/hitfit.ts --write`.
2. Look at the bodies: `npx tsx tools/hitsheet.ts --out <a folder outside the repo>`. Red is body left outside, yellow is empty space inside.
3. Run the test again. A Pokémon that misses a mark needs its reason in `REASONS` (`scripts/lib/hitfit.ts`).

**The marks:** at most 12 % of the body outside and 18 % empty space inside (means over the pictures), at most 25 % outside on the worst
picture and side, at least 40 % of every piece with body behind it, and no piece that moves farther than its body part. The report also
prints HB's three stricter scores (the largest lump outside, what a 0.4 m shot misses, the least backing). They judge nothing yet.

**A flame is not body.** `FLAMES` names its colours for each Pokémon that has one.

**A still body where it works as well.** The script also fits one place for all the pictures. It writes that one when it meets the marks and
the moving one adds less than 0.03 of overlap ÷ union.

**To correct one by hand,** put its whole row in `HIT_FIXES` (`src/rules/hitbodies.ts`) and say why. Never edit the generated file.

## Runtime loading

`loadBuiltinArt` (src/assets/builtin.ts) decodes each atlas, builds clips with `resolveClips` (the fallback table fills any missing state and records which fallback was used), measures visible height, registers art, cry and provenance, and uploads a texture. A Pokémon with only a walk cycle still plays every state (bob, lunge, flash, sink overlays). The registry marks each state as native or substitute (`NATIVE_CLIP`). A cry that fails to decode as OGG tries the MP3, then falls back to a synthesised call; requests made while it decodes are queued.

`npm run content` also embeds the UI icons (`content/icons.json` → `src/content/icons.json`). The music is the adaptive score in `content/music/adaptive/`, bundled directly; the old licensed-music slots were removed (`docs/hero-shooter-pivot.md` Q51).

## Testing the pipeline offline

```bash
npm run fixtures         # tests/fixtures/mirror: PokéAPI-shaped JSON + SpriteCollab-layout sheets
npm run import:fixture   # packs/fixture/fixture.bonkpack.json
npm test                 # includes tests/pack.test.ts (end-to-end importer + validator + fallbacks)
```

The fixture mirror uses real stats, multi-version learnsets, evolution levels, move metadata, and the real SpriteCollab frame sizes and durations for 0004/0007/0158. Its pictures are placeholder blobs, and it contains two deliberate faults (Squirtle's Hurt has no shadow sheet; Totodile has no cry) so the reporting and fallbacks are exercised.

## Licensing

| Source | Licence of the repository | Rights in the content | Use in Poke-Watch |
|---|---|---|---|
| PMD SpriteCollab sprites and portraits | CC BY-NC 4.0 (contributors) | Underlying character designs © Nintendo / Creatures / GAME FREAK / The Pokémon Company | Built into the game; credited per Pokémon on the Credits screen and in `content/report.json`; non-commercial only |
| PokéAPI data | PokéAPI | Names, stats and move data are game data © the same companies | Built into the game |
| PokeAPI/cries | CC0 repository | Its LICENSE states the audio is © The Pokémon Company | Built into the game |
| PokeAPI/sprites (type badges, item icons) | CC0 repository | Its LICENCE states all image contents are © The Pokémon Company | Built into the UI |
| Pokémon Showdown | MIT (README: "distributed under the terms of the MIT License") | Game data © the same companies | Design reference only (schema of species, moves, learnsets); no code or data copied |
| Pokémon Essentials | CC BY-NC-SA 4.0 (LICENSE); an RPG Maker XP / Ruby kit | Same | Design reference only; its engine can't run in a browser, and ShareAlike would bind derived code |

Poke-Watch is a private, non-commercial fan project. Because the build now contains Pokémon sprites, cries and data, keep it private: don't sell it, monetise it or host it publicly.
