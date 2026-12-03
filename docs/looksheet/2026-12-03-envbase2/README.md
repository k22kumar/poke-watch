# The environment base, round 2: the sheet (task EA2b-R)

The owner reviews the round's contact sheets (docs/POOL_BASIN.md M2, round 2; D33). Claude builds the sheets and
measures them; it does not pick. Round 1 is docs/looksheet/2026-12-03-envbase (EA2b). The owner's review of round 1:
"the visual results remain too subtle compared with the concept art"; "Match the visual character and strength of these
effects, not merely their presence"; "If an effect is technically implemented but visually negligible, treat it as
incomplete" (docs/tasks/EA2b-R.md).

## The concept, measured

Measured before any frame of round 2, so the marks below are bands around the concept's own values, not around what the
build gives. `npx tsx tools/conceptmeasure.ts docs/looksheet/2026-12-03-envbase2/concept-samples.json
docs/looksheet/2026-12-03-envbase2` writes `concept-measures.json` and the sample boxes drawn on each picture
(`*-samples.jpg`). Boxes are 1672 × 941 px picture pixels, chosen by eye on a 25 px grid.

| Measure | 09 (central clearing) | 04 (pool) |
|---|---|---|
| Path against grass, both in sun (ΔE76) | 51.1 | 58.5 |
| A path's edge, 10 to 90 % across it (px; its ΔE76) | 5 (26.8) | 6 (52.0) |
| Grass, shade against sun: L\* ratio; cool shift (b\* sun − b\* shade) | 0.633; 28.6 | not sampled |
| Dirt, shade against sun: L\* ratio; cool shift | 0.634; 29.5 | 0.642; 38.2 |
| Sunlit grass across the clearing (three boxes): L\* range; largest ΔE76 | 1.5; 3.8 | — |

What it says: the concept's paths differ from grass by about ΔE 50 to 60 with edges a few pixels wide; its shade is
about 0.63 of the sun's lightness and clearly cooler; and its sunlit grass is nearly uniform across a clearing, so most
of its variety is light against shade and the ground's meeting places, not colour patches.

## Pass marks

Written 2026-12-03, before any frame of round 2 was captured, and committed on their own so the order is on record
(docs/looksheet/README.md method; docs/ENVIRONMENT_ART.md 7.3). Frames are 1280 × 720 with the HUD, capture mode, the
art bench (`?mesh=artbench`), Chrome's new headless mode on the real GPU. "After" is round 2 under the concept light
(the bench's default); "before" is round 1 under today's light (`envround=1&envlight=today`). Tuning poses: the four of
round 1 (`BENCH_POSES`) and the three close views (`BENCH_POSES_R2`, `close`). Held out: `h-path-west` and
`h-pond-east` (`holdout`), never rendered while tuning; their marks are read once, on the final build. The cameras:
small Tynamo, medium Charmander, large Hariyama (`BENCH_SPECIES`); a mark reads the medium camera unless it says
otherwise. The measures are `tools/benchsheet2.ts`'s (`results.json`).

0. **Nothing outside the bench moves.** The training range with no parameter, at the four poses of round 1's mark 0, is
   byte-identical to a build of `main` (`npx tsx tools/benchsheet.ts identity`). `dist/index.html` grows by at most
   40 KB.
1. **A path is exposed soil.** The path's centre against the grass beside it, after: ΔE76 between 41 and 70 (the
   concept's 51.1 and 58.5; 0.8 × the lower to 1.2 × the higher), at `b09-meadow` ((8, 9) against (8, 4)) and at the
   held-out `h-path-west` ((−4, 4) against (−1.4, 0.96)).
2. **Its edge is sharp.** At `c-path-edge`, after: of the 8 scans across the first path's edge (4 places, both sides),
   at least 6 cross from 10 % to 90 % within 10 px with a total ΔE76 of at least 25 (the concept: 5 to 6 px at 1672 px
   wide, about 4 to 5 px at 1280, across ΔE 27 to 52). Not all 8: a soft stretch in places is wanted ("Avoid uniform,
   excessively soft transitions", D33).
3. **Its width changes.** The 8 scans' 50 % crossings (metres from each scan's start) span at least 0.5 m, after.
4. **Warm sun, cool shade.** The same ground with the shadow map off against on (`shadow=0`), after: the L\* ratio
   shade / sun between 0.55 and 0.75 (the concept's 0.633 to 0.642), and the cool shift (b\* lit − b\* shaded) at least 12
   (the concept's 28.6 to 38.2; at least 12 because the sky's blue fill already carries part of it, and the camouflage
   lint caps how cool the Pokémon's shade may go, F208). At `b07-wall-foot` (−26, −5.4), in the terrace's shadow, and at
   the held-out `h-path-west` (−13.3, −1.6), in a rock's.
5. **A wall's foot is distinct phenomena.** At `c-wall-foot`, after (the foot (−24.5, −5.6), the wall's base 0.2 m and
   1.5 m up its south face):
   - contact alone: the foot's L\* with contact over without it at most 0.90;
   - damp alone: the foot moves by ΔE76 at least 4 when the damp term is taken away;
   - moss on the wall's base: the base against the face 1.5 m up at least ΔE76 12 with everything on, at most 5 with the
     wall's terms off (`envwallmoss=0&envdamp=0&envcontact=0`).
6. **A bank has bands.** At `c-bank`, at `b04-pool-bank` and at the held-out `h-pond-east`, after: in at least 2 of 3
   rows across the bank, grass against exposed soil at least ΔE76 15, exposed soil against wet soil at least 8, and wet
   soil against the water at least 10.
7. **Grass varies coherently, without noise.** At `b09-meadow`, after: the median L\* of the grass in the frame's
   lower tiles spreads by 6 to 30 (light, shade and the ground's meeting places, as the concept), and the median L\*
   deviation inside a 9 × 9 px box of grass is at most 3.5 (no procedural noise). Reported at every pose.
8. **Each round-2 term does something you can see.** Taking one term away (the path's ragged edge and width, the grass by
   its surroundings, contact, wall moss, damp, the bank, the light) moves at least 1 % of the frame's pixels below its
   top 12 % by ΔE76 ≥ 2, at the pose it is read at.
9. **The frame stays within budget.** GPU time with the base on is at most +0.35 ms at the median over `envart=0`, and
   at most 4.0 ms p95 (`src/rules/styles/budgets.ts`), by `tools/s2perf.mjs` at 1920 × 1080 on the WebGL 2 backend, S2's
   scene, on the bench, six runs each. The world build (bakes and the field included) takes at most 1.0 s in Chrome on
   the bench.
10. **Readability holds.** The roster camouflage lint passes on the round's new ground colours (soil, worn soil, lush
    grass, moss, a bank's two bands, damp grass) under the concept light and today's, in sun and in full shade, for the
    range's targets, the featured heroes and Tynamo, Hariyama and Eternatus (`tests/envart.test.ts`, F218). A failure is
    listed, never offered as acceptable.
11. **Seen, not only measured.** Every pose is compared in writing with its concept picture at the gameplay cameras.
    An effect that passes its mark but cannot be seen in play is reported as incomplete, with the frame.
