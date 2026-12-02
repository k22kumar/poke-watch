# The concept sheet (task G1c, 2026-12-02)

The 3D training range drawn in the language of the owner's concept art (docs/reference/range-concept), on today's
layout and collision, for the owner to pick from. The owner picks; Claude never picks. Until the pick, `?mesh=range`
draws what it drew before this task, and each variant is reached by dev URL parameters.

The criteria are the style notes: [STYLE_NOTES.md](STYLE_NOTES.md), written from the pictures before any builder work.

## Pass marks (written and committed before any capture)

A variant passes only when every mark holds. Marks 1 to 4 are G1b's (docs/looksheet/2026-12-01-shape), run on the
variant's own colour binding. Marks 5 to 9 are new.

1. **Mark 1:** every exposed top reads apart from its sides, ΔL\* ≥ 12, for every role and every top treatment the
   variant draws, muted variants included (`npx tsx scripts/toplint.ts --range` with the variant's parameters).
2. **The signal check reads** sRGB (255, 102, 32) within ±2 in every run, on both backends
   (`node tools/three-signal.mjs <build>/index.html --query '<variant>'`).
3. **The frame stays within 4.0 ms p95** of GPU time on the WebGL 2 backend at 1920 × 1080, S2's 240-actor crowd
   (`node tools/s2perf.mjs <build>/index.html '<variant>&backend=webgl&res=1920x1080'`).
4. **The phantom-cover lint passes:** every gameplay-tier and kit piece is drawn within its tolerance of its proxy.
5. **The affordance lint passes with no new exempt pair.** On the `meadow` binding the known pair stays the known pair
   (walkable against soil, ROADMAP F151). On the new binding no pair is exempt.
6. **Roster camouflage stays under G1b's line:** for every range target and featured hero, against every role it can
   stand before, under half of the sprite's opaque pixels are camouflaged (ΔL\* < 12 and ΔE < 20).
7. **Phantom concealment is 0:** no body is hidden on screen that the sim sees, and dressing covers no body point.
8. **Dressing faults are 0:** no decoration in reachable space is taller than the decoration limit (0.23 m today), none
   stands in a keep-out, and no backdrop piece stands within 9.30 m of the play edge.
9. **Each triangle budget holds:** world ≤ 150,000, dressing ≤ 250,000 and ≤ 6,000 instances, backdrop ≤ 150,000,
   strokes ≤ 120,000 (`RENDER_BUDGET`, WORLDGEN3D Q20).

Also checked for every variant, as the task's gates: the map fingerprints do not move (`range` 6170447a390f2134,
`range-slice` c2dcd2c4864ab720), and the page without variant parameters draws the same frames as `main`.

A variant that fails a mark is still shown, marked fail.

## Variants (one variable at a time)

| Id | What changes |
|---|---|
| a-today | nothing: `b-neutral` on `meadow`, the control |
| b-colour | the new binding's colour and light on today's shapes |
| c-shape | the new builders and dressing on today's colours |
| d-concept | everything: colour, light, shapes, plants, backdrop, water, shadows, wear marks |

`d-concept` is the variant the owner asked for. `b-colour` and `c-shape` show which change does what.

Named variables, each shown on `d-concept` with and without: the ink, the water's opacity (the owner's 0.78 against the
art's), worn ground, and the key share (the owner's 0.65 against the art's 0.72).

## Frames

The game camera at 11:00 with a creature in frame, 1280 × 720.

- Poses: the cover rocks, the terrace and the south waiting stations (G1b's three), the pond, the spawn looking at the
  firing field, and one view toward the backdrop.
- Every variant with Charmander. `d-concept` also with Tynamo (the lowest eye) and Hariyama.
- A contact sheet puts each `d-concept` frame beside the nearest concept picture.

## How to see each variant

Serve a build (`node scripts/build.mjs --out <dir>`, then a static server on `<dir>`), then open the page with these
parameters. `go=1&mode=range` starts the range at once; `species=` picks the Pokémon.

| Id | Address (after `http://localhost:<port>/index.html`) |
|---|---|
| a-today | `?mesh=range&go=1&mode=range` |
| b-colour | `?mesh=range&art=basin&go=1&mode=range` |
| c-shape | `?mesh=range&shapes=concept&irr=1&strokes=0.55&go=1&mode=range` |
| d-concept | `?mesh=range&look=concept&go=1&mode=range` |

`look=concept` stands for `art=basin&shapes=concept&irr=1&strokes=0.55`. Add one of these to `d-concept` for a named
variable: `&ink=0` (no ink), `&wopacity=0.62` (the art's water), `&worn=0` (no worn ground), `&key=0.72` (the art's
deeper shadows), `&canopyshadow=0` (no canopy shadow).

## Results

Measured 2026-12-02 on the reference machine (Apple M3 Max, headed Chrome for Testing), branch
`feat/g1c-concept-look`. Commands: `npx tsx scripts/toplint.ts --range --variant <id>`, `npx tsx scripts/rangelint.ts
--variant <id>`, `node tools/three-signal.mjs <build>/index.html --query '<parameters>'`, `node tools/s2perf.mjs
<build>/index.html '<parameters>&backend=webgl&res=1920x1080'`, `npx tsx scripts/rangebuild.ts [--shapes concept]`,
`npx tsx --test tests/conceptlook.test.ts tests/dress.test.ts`.

| Mark | a-today | b-colour | c-shape | d-concept |
|---|---|---|---|---|
| 1. Mark 1, lowest ΔL\* (≥ 12) | 12.8 (trunk on trunk), 18 pairs | 13.8 (muted soil on cliff), 18 pairs | 12.8 (trunk on trunk), 21 pairs | 13.8 (muted soil on cliff), 26 pairs |
| 2. Signal (10 runs, both backends) | 10 of 10 | 10 of 10 | 10 of 10 | 10 of 10 |
| 3. GPU p95, WebGL 2, 1080p (≤ 4.0 ms), run 2 (run 1) | 2.28 ms (1.49) | 2.13 ms (1.56) | 2.41 ms (1.75) | 2.33 ms (1.66) |
| 4. Phantom cover | pass, 153 pieces | pass, 153 | pass, 153 | pass, 153 |
| 5. Affordance | pass; the known pair only (walkable against soil, F151) | pass; no pair exempt | pass; the known pair only; no worn ground is drawn | pass; no pair exempt; worn ground against soil ΔL\* 15.3, ΔE 21.6 |
| 6. Roster camouflage, worst (< 50 %) | 29 % (Snorlax, rock sides) | 36 % (Charmander, soil top) | 29 % | 36 % (Charmander, soil top) |
| 7. Phantom concealment | 0 of 12,252 pairs; dressing covers 0 | 0; 0 | 0; 0 | 0; 0 |
| 8. Dressing faults | 0 (865 in reach, 48 backdrop) | 0 | 0 (578 in reach, 286 backdrop) | 0 |
| 9. Triangles: world / dressing / backdrop / strokes | 4,535 / 18,124 / 8,660 / 0 | the same | 34,652 / 19,806 / 39,724 / 214 | 35,067 / 19,806 / 39,724 / 214 |
| Passes | yes | yes | yes | yes |

Every variant passes every mark. Budgets: world 150,000, dressing 250,000 (and 6,000 instances), backdrop 150,000,
strokes 120,000. The map fingerprints did not move.

**Worn ground and moss are a binding's choice** (its top treatments). `basin` chooses both. `meadow` chooses neither, so
`c-shape` draws no worn ground and no moss: on `meadow` a dirt tone reads as soft soil (worn against soil ΔL\* 4.8, ΔE
7.5: camouflaged) and no green clears mark 1 against its pale rock (gap 4.0). Worn ground is linted against soil in a
row of its own, so it cannot pass under the known pair of mark 5.

**The same frames as `main`.** The page with no variant parameter was captured on a build of `main` (`89df470`) and on a
build of this branch: the page with every flag off, the tile `render=three` page, and `?mesh=range`. Each pair of PNGs
is byte-identical. Method: `node tools/cap.mjs <build>/index.html <scenes.json> <out> <scene>`, **one scene to a browser
run**. Captured after other scenes in the same run, the `?mesh=range` and the tile `render=three` frames differ from
their lone captures on `main` itself, so a comparison made that way reads a move that is not there (ROADMAP F163).

**Frame time** (`tools/s2perf.mjs`, S2's 240-actor crowd, GPU ms p50 / p95; the budget is 4.0 ms p95 on WebGL 2 at
1080p). Two runs, both on the reference machine:

- **Run 2** ([perf-run2.jsonl](perf-run2.jsonl)) is the build of commit `ec147df`, which draws what the branch's last
  commit draws (`4ae914d` changes only how the world build times itself). The machine was not quiet: when the
  run ended its screen saver was drawing on the same GPU. Every p95 is higher than run 1's, today's look included.
- **Run 1** ([perf-run1.jsonl](perf-run1.jsonl)) is a quiet machine and the build of commit `876964a`: before `e16901a`
  tilted the rocks' whole tops (36 fewer triangles on the four rocks) and lightened the world build, and before
  `ec147df` took worn ground off `c-shape` (342 triangles).

Read each run across its own rows: the concept look against today's look in the same conditions.

| Run 2 (`ec147df`) | WebGL 2, 1920 × 1080 | WebGPU, 1920 × 1080 | WebGL 2, 2560 × 1440 | WebGPU, 2560 × 1440 | Draw calls, triangles |
|---|---|---|---|---|---|
| a-today | 1.29 / 2.28 | 1.11 / 2.62 | 1.68 / 3.04 | 2.17 / 4.11 | 58, 43,627 |
| d-concept | 1.34 / 2.33 | 1.26 / 2.70 | 1.61 / 3.00 | 1.61 / 4.24 | 74, 135,070 |

| Run 1 (`876964a`, quiet machine) | WebGL 2, 1920 × 1080 | WebGPU, 1920 × 1080 | WebGL 2, 2560 × 1440 | WebGPU, 2560 × 1440 | Draw calls, triangles |
|---|---|---|---|---|---|
| a-today | 1.15 / 1.49 | 1.61 / 1.86 | 1.81 / 2.38 | 2.25 / 3.25 | 56, 43,619 |
| d-concept | 1.24 / 1.66 | 1.89 / 2.04 | 1.76 / 2.35 | 2.34 / 3.57 | 76, 135,146 |

- On the budget's baseline (WebGL 2, 1080p) the concept look costs 0.05 ms (run 2) to 0.17 ms (run 1) of p95 over
  today's look, and every variant is under 4.0 ms in both runs.
- WebGPU at 2560 × 1440 read over 4.0 ms in run 2 for today's look and the concept look alike (4.11 and 4.24); in run 1
  both were under (3.25 and 3.57). That figure is listed, not budgeted (ROADMAP F123).
- The canopy's shadow costs nothing measurable: 2.33 ms without it and with it (run 2), 1.65 and 1.66 (run 1).
- G1b measured a-today at 1.41 ms (WebGL 2) and 1.84 ms (WebGPU) at 1080p.

**Load** (Chrome, WebGPU; the world build, from this sheet's `report.json`, `boot.world` and `world.ms`):

| | World build | Top field | Builders | Normals | Bakes |
|---|---|---|---|---|---|
| a-today | 105 ms | 3.6 | 19.5 | 20.8 | 56.5 |
| d-concept | 224 ms | 3.3 | 60.1 | 51.6 | 103.3 |

"Builders" is the skins' chunk triangles removed and the builders' parts made (`world.ms.parts`); "normals" is
everything after that but the bakes. The four parts add up to the build but for a few milliseconds outside it. In Node
(`npx tsx scripts/rangebuild.ts [--shapes concept]`) the builders take about 24 ms for today's look and 69 ms for the
concept look. A probe of `main` (`89df470`) with `tools/range3d.mjs … probe` on the same day gave 131 ms for today's
look: this task stopped building a table the flat normals never read.

**Bytes:** `dist/index.html` 2,144,097 → 2,166,863 B (+22,766; the limit is 3 MB). The three side file 914,807 →
945,967 B (+31,160).

## Frames

Four contact sheets (open the `.html` for full-size frames, or the `.jpg` for one picture):

- [contact.html](contact.html) ([contact.jpg](contact.jpg)): each `d-concept` frame beside the nearest concept picture.
- [variants.html](variants.html) ([variants.jpg](variants.jpg)): every pose in the four variants.
- [species.html](species.html) ([species.jpg](species.jpg)): `d-concept` with Tynamo, Charmander and Hariyama.
- [variables.html](variables.html) ([variables.jpg](variables.jpg)): each named variable, without and with.

File names: `<variant>-<pose>.jpg` (Charmander), `d-concept-<pose>-<species>.jpg`, `d-concept-<variable>-<pose>.jpg`.
Poses: `cover-rocks`, `terrace`, `waiting-flight` (the south waiting stations), `pond`, `spawn-north` (the spawn,
looking at the firing field), `backdrop` (toward the west cliffs and the waterfall), and `tree` for the canopy's
shadow. Commands: `node tools/range3d.mjs <build>/index.html <this folder> concept`, then
`node tools/conceptsheet.mjs <this folder>`.

## The frames against the style notes

Each line of STYLE_NOTES "What to call wrong in a frame", after the last capture:

1. No grey or black shadow: shadowed stone is violet, shadowed grass a deep green, shadowed dirt brown.
2. Stone reads mauve under the new colours (`b-colour`, `d-concept`). On `c-shape` it keeps `meadow`'s grey and tan,
   as that variant is meant to.
3. **Rocks: met as far as the envelope allows, and not further.** A rock has 13 to 16 faces and a shoulder of 9 or 10
   more, bevels on three or four sides, leaning sides, no two parallel, and a top tilted about 2° (the rock sheet's
   tops tilt 5° to 15°). Its relief is 0.20 m on a 2.0 m block, so from play distance it still reads as a block with
   cut edges. The art's rocks need collision that follows the drawn shape (ROADMAP F157).
4. No two rocks share a silhouette (tested).
5. Wear marks stand on the cover rocks near the targets only: 90 triangles in all. (The stroke count of mark 9, 214,
   adds the 124 triangles of ring strokes on the cut ends of the stump and the log.)
6. Ledges are rows of blocks in one to three bands.
7. A grass top hangs an uneven lip over its stone. From above its edge is still the collider's straight line.
8. Plants gather at feet (rocks, ledges, shores); the open field carries few.
9. No plant, mark or lip hides a body (mark 7). Beside water and pits the plants are lower still.
10. Water is turquoise with lighter shallows and a foam line.
11. The backdrop is uneven in depth and height and fades to the sky's blue. On `c-shape` it fades to `meadow`'s pale
    haze.
12. Sprites: see "What to look for".

One thing the frames show that is not this task's: at the `pond` pose the player's own Pokémon is drawn partly in its
behind-the-world stipple in every variant, `a-today` included (G1b's frame of the same pose shows it too). ROADMAP F160.

## What today's rules did not allow

The concept art shows these; this sheet cannot, on today's layout and collision:

- natural rock silhouettes, tall rocks, layered rocks (F157);
- the great tree's roots, dens, root bridges, stick dams, lean-tos and frames in reach (they need collision and a
  layout: G0b, G1d);
- foxgloves, bamboo, bushes and reeds in reach (taller than the 0.23 m decoration limit): they stand in the backdrop;
- dappled shade over the field: the range has one tree, at the breakables station;
- a basin closed by cliffs at the play edge: the edge is today's ledge, and the cliffs stand at least 9.8 m beyond it
  (the camera keep-out), across lower ground with a stream;
- continuous dirt paths: worn ground keeps 2 m clear of every target, station and throwable, so a path is a chain of
  patches.

## Notes for the pick

- `b-colour` against `a-today` shows what colour and light do alone: the mauve stone, the lime grass, the blue sky, the
  violet shadows.
- `c-shape` against `a-today` shows what shapes, plants and the backdrop do alone.
- Parts can be picked apart: the binding, the shape language, and each named variable.
- These values are provisional and the owner's to change: every `basin` colour, its shadow tints, how far the side
  light leans toward the sun, the soil's tone (F151 stays open), the plate's pale blue-grey, the canopy's size, the
  plant density, how much moss.
- The owner's values are unchanged in every variant: 11:00, key share 0.65, facet tone ±0.06, the paint set, the ink,
  the water's opacity 0.78.
- After the pick, I2c's contrast lint must run again on the binding picked (F158).

## What to look for in play

- Do the pixel Pokémon read against the new colours? Look at Charmander on warm dirt and soil (the lint's closest
  pair: 36 % of its pixels) and at a purple Pokémon before the mauve stone.
- From Tynamo's low camera, do the ground plants hide anything that matters?
- Does the range now read as a place that belongs to Pokémon, even with today's blocks under it?

## The owner's pick

Not yet made. Until then `?mesh=range` draws `a-today`.
