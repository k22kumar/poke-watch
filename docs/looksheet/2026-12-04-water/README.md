# The look of water: round 1 (task EA2e)

The owner reviews this round's contact sheets (docs/POOL_BASIN.md M6). Claude builds the sheets and measures them; it
does not judge the look. The concept art is the reference (D33: "Match the visual character and strength of these
effects, not merely their presence").

Scope (docs/tasks/EA2e.md, D43): the pool, the stream, the falls and the splash on the art bench (`?mesh=artbench`), from
the gameplay camera, with real water, stepped. The training range is unchanged.

## Pass marks

Written 2026-12-04, before any of the sheet's frames, and committed on their own so the order is on record.

**Before the marks.** While the look was built, exploratory frames were taken at four of the tuning poses (`w-pool`,
`w-fall`, `w-stream`, `w-foot`, at their positions but not always their pitch or Pokémon) and at two positions inside the
pond. The pool's colour was read once from one of them (L\* 64.2 to 65.9, a\* −22.8 to −24.3, b\* −20.7 to −21.8 at
`w-fall`). The held-out poses (`h-cliff`, `h-north`) have not been rendered.

**The concept's values** were measured first (`npx tsx tools/conceptmeasure.ts concept-samples.json .`; this folder's
`concept-measures.json` and the two annotated pictures):

| Sample | Picture | L\* a\* b\* |
|---|---|---|
| the pool's deep water | 04 | 55.3 −30.6 −8.1; 56.8 −25.2 −20.2 |
| the pool's shallow water | 04 | 67.9 −27.0 −25.8 |
| the bed's light stone, its seam | 04 | 71.9 −35.2 −17.6; 59.3 −26.4 −20.7 |
| the pool (picture 09) | 09 | 64.4 −25.3 −23.7 |
| the waterfall's sheet | 04, 09 | 76.3 −10.1 −32.4; 75.3 −9.9 −28.0 |
| a streak on the sheet | 04 | 72.6 −12.7 −35.7 |
| the splash | 04, 09 | 90.5 −5.5 −13.7; 95.2 −3.6 −5.8 |
| a cascade | 04, 09 | 95.3 −3.2 −6.1; 96.3 −2.1 −3.8 |

**The marks.** Each is read by `tools/watersheet.ts` on frames of 1280 × 720 in capture mode, Chrome's new headless mode
on the real GPU, WebGPU (WebGL 2 for the frame cost), at the poses `WATER_POSES` (src/rules/maps/artbench.ts). A colour
is the median L\*a\*b\* of an 11 × 11 pixel box at the screen point of a world point.

1. **The pool's colour.** At `w-pool` and `w-fall`, the pond's middle (24, −0.25, 15): L\* 52 to 72, a\* ≤ −15,
   b\* ≤ −10. (The concept's pool: L\* 55 to 68.)
2. **Depth reads.** At `w-fall`, the shallow water near the west bank (16.8, −0.25, 15; 0.3 m deep) is lighter than
   the middle by ΔL\* ≥ 4. (The concept: 67.9 against 56.8, ΔL\* 11.)
3. **Each effect is visible at the gameplay camera** (D33: "If an effect is technically implemented but visually
   negligible, treat it as incomplete"). Taking the effect away moves the colour of at least this share of the frame's
   pixels by ΔE76 ≥ 5, at the pose that reads it:
   - foam and ripple rings (`envwfoam=0&envwring=0`), at `w-bank`: ≥ 1.5 %;
   - the bed's stones (`envwbed=0`), at `w-bank`: ≥ 1.5 %;
   - flow streaks and white water (`envwstreak=0`), at `w-stream`: ≥ 1 %;
   - the splash (`envwsplash=0`), at `w-foot`: ≥ 1 %;
   - the mist (`envwmist=0`), at `w-foot`: ≥ 0.3 %;
   - the whole look against today's water (`envwater=0`), at `w-fall`: ≥ 5 %.
4. **The waterfall's sheet.** At `w-fall`, the sheet's middle (31.9, 2.5, 18): L\* 65 to 85, b\* ≤ −12. (The concept:
   L\* 75 to 76, b\* −28 to −32.)
5. **The splash is white.** At `w-foot`, the largest puff's centre: L\* ≥ 82. (The concept: 90.5 to 95.2.)
6. **Readability.** `tests/envwater.test.ts`'s camouflage test passes: the water's deep and shallow colours, its foam,
   the bed's light stone, the sheet and the splash leave no range target, featured hero, Tynamo, Hariyama, Eternatus,
   Squirtle or Totodile camouflaged, under the concept light and today's, in sun and in full shade.
7. **Deterministic.** `w-stream` captured twice gives the same frame, pixel for pixel (the water's clock is the sim's).
8. **The range is unchanged.** The range's spawn frame from this build equals the same frame from `main`'s build, pixel
   for pixel.
9. **The frame stays within budget.** `tools/s2perf.mjs` on the bench (WebGL 2, 1920 × 1080, S2's crowd, `--uncapped`,
   interleaved rounds, the first round dropped as warm-up):
   - with the water on, the bench's GPU p95 is ≤ 4.0 ms (`src/rules/styles/budgets.ts`);
   - the water's own cost, the median difference between `envwater=1` and `envwater=0`, is ≤ +0.35 ms (the environment
     base's limit, EA2b mark 4), at the crowd's orbit and at `w-fall` (the water filling the view).

A mark that fails is reported as failed; the frames are still shown.

## Hold-outs

`h-cliff` and `h-north` are rendered once, on the final build, after tuning, and their marks 1 to 5 are read where they
apply (each pose's own world points are listed in `tools/watersheet.ts`).

## Changes made after the marks were written

Each is named so the order stays on record. None changed a mark's threshold or what it measures.
- **The read points of marks 1 and 2 moved off the Pokémon's card.** The first run read the pond's middle and its
  shallow west edge at `w-fall` through Charmander's card (L\* 70.1 with a\* +3.1: the card's orange), the trap F225
  names. The points are now the pond at (26, −0.25, 18) and its shallow south edge at (26, −0.25, 21.6), right of the
  card. Mark 1 reads the moved middle point at both of its poses, `w-pool` and `w-fall` (as written it read (24, −0.25,
  15) at both). Mark 4's point, the sheet at (31.9, 2.5, 18), did not move.
- **`w-bank` moved and takes the medium Pokémon.** As written (Tynamo at (11, 17.5)) the low lens saw mostly grass, and
  the bank's lip hides the shore from a small Pokémon's camera (F258). It stands at (14.5, 18), looking at (22, 14),
  pitched 18°, with Charmander.
- **The bench changed during the round.** Two stepping stones in the pond (so the water has something to ring round),
  and, after EA2c merged, its trees and plants; the cliff now ends at z = 24 to keep EA2c's tree at (34, 26) clear.
  The new cliff (x 32 to 44, z 10 to 24, 5 m high) changes earlier bench sheets: EA2c's pose `e-edge` stands at (40, 14),
  inside it (so on its top), and GT's `gt-far` sightline from (6, 10) to (81, 14) crosses it. A rerun of those sheets on
  this bench does not reproduce their frames.
- **The held-out poses were rendered four times**, all on builds after tuning: once before the rebase onto EA2c, once
  when the capture did not wait for EA2c's trees and plants to load, once on 5a80a32, and the final time on f53ad69 (after
  GT merged; review round 1). No look value changed after the first of them.

## Results (2026-12-04)

Build: `feat/ea2e-water` on `main` f53ad69 (EA2c and GT merged), three 0.187, Apple M3 Max, Chrome's new headless mode on the
real GPU, WebGPU, frames 1280 × 720 with the HUD. Every number is in `results.json`
(`npx tsx tools/watersheet.ts <build>/index.html docs/looksheet/2026-12-04-water frames --holdout --ref <main build>`).

| Mark | Read | Result |
|---|---|---|
| 1. The pool's colour | `w-pool` 63.7 −19.9 −22.1; `w-fall` 60.9 −20.8 −22.6 | pass |
| 2. Depth reads | shallow 71.0 against middle 60.9: ΔL\* 10.1 (the concept: 11.1) | pass |
| 3. Foam and rings | 1.93 % of the pixels (≥ 1.5 %) | pass |
| 3. The bed's stones | 5.32 % (≥ 1.5 %) | pass |
| 3. Flow streaks and white water | 0.78 % (≥ 1 %) | **fail** (F257) |
| 3. The splash | 1.30 % (≥ 1 %) | pass |
| 3. The mist | 0.50 % (≥ 0.3 %) | pass |
| 3. The whole look | 7.09 % (≥ 5 %) | pass |
| 4. The waterfall's sheet | 68.6 −8.8 −25.1 (the concept: 75–76, b\* −28 to −32) | pass |
| 5. The splash is white | 89.3 −1.7 −9.5 (the concept: 90.5–95.2) | pass |
| 6. Readability | `tests/envwater.test.ts` | pass |
| 7. Deterministic | `w-stream` twice: identical | pass |
| 8. The range is unchanged | its spawn frame against `main`'s f53ad69: identical (0 pixels move) | pass |
| 9. The frame cost | bench p95 3.315 ms at the orbit (highest run 3.35; ≤ 4.0); the water's cost −0.015 ms at the orbit, +0.06 ms at `w-fall` (≤ +0.35) | pass |

**Hold-outs.** `h-cliff`: the pond 65.7 −21.8 −18.6, the head pool 65.1 −21.1 −19.0 (both inside mark 1's band).
`h-north`: both points read the ledge's rock face (59.0 +15.3 −5.0); the water is not in view (F256).

**The sheets.** `sheet-a.jpg`: each pose with today's water, the look, and the concept picture. `sheet-b.jpg`: each
effect taken away (mark 3). The frames are the `a-*.jpg` and `b-*.jpg` files.

**Mark 9** (`npx tsx tools/watersheet.ts <build>/index.html docs/looksheet/2026-12-04-water perf 7`; `perf.jsonl` holds
every run, `perf.json` the medians). WebGL 2, 1920 × 1080, S2's crowd of 240, uncapped, 7 interleaved rounds, round 1
dropped as warm-up, GPU time in ms:

| Setup | p50 with the look | p50 today's water | Paired difference (median) | p95 with the look (highest run) |
|---|---|---|---|---|
| The crowd's orbit | 2.795 | 2.81 | −0.015 | 3.315 (3.35) |
| The camera held at `w-fall` | 3.17 | 3.12 | +0.06 | 3.27 (3.32) |

At the orbit the draw calls are the same with and without the look (220): from the spawn the water is mostly out of
view, so the orbit says little about the water. The held pose is its measure: +8 draw calls and +5,160 triangles (236
calls, 383,087 triangles in round 2). Both include EA2c's vegetation and GT's round-5 great tree. (A first measure on
5a80a32, before GT merged, gave +0.065 ms at `w-fall` and a bench p95 of 3.175 ms; this table replaces it.)
