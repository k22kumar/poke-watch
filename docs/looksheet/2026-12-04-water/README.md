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
