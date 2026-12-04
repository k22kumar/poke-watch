# The environment base, round 2: the sheet (task EA2b-R)

The owner reviews the round's contact sheets (docs/POOL_BASIN.md M2, round 2; D33). Claude builds the sheets and
measures them; it does not pick. Round 1 is docs/looksheet/2026-12-03-envbase (EA2b). The owner's review of round 1:
"the visual results remain too subtle compared with the concept art"; "Match the visual character and strength of these
effects, not merely their presence"; "If an effect is technically implemented but visually negligible, treat it as
incomplete" (below).

## The owner's review of round 1

Of docs/looksheet/2026-12-03-envbase/contact.jpg, 2026-12-03, in short (moved here from the task's brief, D33). The
owner's answers on the light, the order and the banks are D33 in docs/ROADMAP.md.

The verdict: refine. The owner's words:
- "The combined changes are an improvement, but the visual results remain too subtle compared with the concept art.
  Several effects are technically present but do not contribute enough to the overall visual quality."
- Dirt paths "resemble blurred colour gradients rather than exposed soil": "irregular material boundaries, natural
  variation in width, and organic transitions between grass and soil. Avoid uniform, excessively soft transitions."
- Grass: "Introduce coherent variation at multiple spatial scales without creating random blotches or visual noise.
  Where appropriate, relate the variation to shade, moisture, terrain elevation and surrounding environmental features."
- Wall foot: "Treat ambient occlusion, cast shadows, moss, moisture and vegetation as distinct visual phenomena that can
  interact naturally. Do not substitute one effect for another."
- Lighting: "Reproduce the warmer sunlit surfaces and cooler shaded surfaces visible in the concept art. Preserve
  consistency with the actual lighting direction, intensity and occlusion."
- Pond banks: "a visually distinct and organic transition between grass, exposed soil, damp soil and water", following
  "the shape and environmental conditions of the shoreline".
- "Match the visual character and strength of these effects, not merely their presence." "Do not introduce excessive
  texture detail, procedural noise, photorealism or visual clutter. Preserve combat readability."
- "Identify the underlying causes of the remaining visual discrepancies before making further changes." "Do not attempt
  to reproduce the entire appearance of the concept art through terrain shaders alone. Implement each improvement at the
  appropriate system layer." "Avoid hardcoded location-specific effects."
- "If an effect is technically implemented but visually negligible, treat it as incomplete."

## The concept, measured

Measured before any frame of round 2, so the marks below are bands around the concept's own values, not around what the
build gives. `npx tsx tools/conceptmeasure.ts docs/looksheet/2026-12-03-envbase2/concept-samples.json
docs/looksheet/2026-12-03-envbase2` writes `concept-measures.json` and the sample boxes drawn on each picture
(`*-samples.jpg`). Boxes are 1672 × 941 px picture pixels, chosen by eye on a 25 px grid.

| Measure | 09 (den, dam and waterfall) | 04 (pool and waterfall) |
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

## Changes made after the marks were written (none to a mark)

- **The close poses moved** while tuning (they are tuning poses; the held-out ones never moved): `c-path-edge` to (2, 13.5)
  looking at (6.5, 9.5), pitch 28°; `c-wall-foot` to (−22, −2.5) looking at (−25, −6), pitch 6°; `c-bank` to (11, 17.5)
  looking at (16.3, 15), pitch 12°. The first poses put the subject behind the Pokémon's card, stood on the second path,
  or looked too far ahead.
- **Mark 2's measure reads around the 50 % crossing**: the last sample under 10 % before it and the first over 90 % after
  it. Its first form took the first sample over 10 % anywhere on the scan, so a soil fleck near the scan's start read as a
  soft edge.
- **Mark 4's first point is on the stairs**: (−26, −5.4) lies on the stair's cheek (the stairs stand at x −28 to −26), so
  both frames read the wall. The sheet also reads (−23, −5.3), 0.7 m from the terrace's south face in its shadow, and
  both readings are given below.
- **The held-out poses were read twice.** They were read once on the build of `23918bb` (before the rebase: `99aaa54`).
  Mark 9 then failed on cost (+0.81 ms), and the noise moved into a tile (`44f0547`, before the rebase `655f9be`), which
  changes every noise pattern. The held-out marks below are from that final build. Nothing was tuned between the two
  reads.
- **Sheet B takes each term away; it does not show each term alone.** The brief asked for each new term alone on the
  before base. Round 2's terms read the field, which replaces round 1's per-vertex blend, so a term "alone on round 1"
  does not exist. "Alone on round 2 with the others off" would judge each term on a bare ground the owner never plays. Each
  term taken away from the finished look shows what it adds to what the owner sees, which is the owner's test ("visually
  negligible"). Mark 8 was written that way before any frame.
- **EA2b's mark 1 was not corrected (F217).** The brief asked to mask the sky by colour or depth, not by row. Mark 8
  still leaves out the frame's top 12 % by row, as round 1 did. It was written so before any frame, and changing a mark's
  measure after the frames was avoided. The sky's own pixels hold no ground term; only the light term and the trees reach
  the top rows. A sky mask stays F217's, for the next sheet (EA2c).

## Results (2026-12-03, the build of `44f0547`, before the rebase `655f9be`; the same code)

Apple M3 Max, Chrome's new headless mode on the real GPU (WebGPU for the frames), 1280 × 720 with the HUD. `npx tsx
tools/benchsheet2.ts <build>/index.html <out> --holdout`. The four sheets: `sheet-a.jpg` (before and after, three cameras,
six poses), `sheet-b.jpg` (each term taken away), `sheet-c.jpg` (close views), `sheet-d.jpg` (the light). The measures are
in `results.json`; the cost runs in `perf-runs.jsonl`.

| Mark | Result |
|---|---|
| 0 Nothing outside the bench moves | **pass.** The range at four poses with no parameter is byte-identical to a build of `main` `d39f60e`. `dist/index.html` is unchanged in size (2,282,659 B); the code is in the side file. Also, round 1 under today's light (`envround=1&envlight=today`, the sheet's "before") is byte-identical to EA2b's bench |
| 1 A path is exposed soil | **pass.** ΔE76 57.7 at `b09-meadow` and 58.8 at the held-out `h-path-west` (band 41 to 70; concept 51.1 and 58.5). Before: 31.2 and 37.6 |
| 2 Its edge is sharp | **pass, 6 of 8.** 9.2, 7.1, 8.1, 14.3, 4.1, 8.2, 29.3, 5.0 px (concept 5 to 6 px at 1672 px), totals ΔE 50 to 61. Before: 1 of 8 (7 to 135 px) |
| 3 Its width changes | **pass.** The crossings span 0.23 to 1.33 m, 1.10 m (at least 0.5) |
| 4 Warm sun, cool shade | **fail as written.** The written points read no shadow: (−26, −5.4) is on the stair's cheek, and the held-out (−13.3, −1.6) lies outside the rock's shadow (ratio 1.0 under both lights). At (−23, −5.3) the shade is 0.519 of the sun's L\* (band 0.55 to 0.75) with a cool shift of 23.2 (at least 12; concept 28.6 to 38.2). That point is 0.7 m from the wall, so the wall's occlusion and the enclosed sky fill darken its shade beyond the light alone. Today's light casts no shadow at either point (the sun stands 75° up) |
| 5 A wall's foot is distinct phenomena | **2 of 4 clauses.** Contact: L\* ratio 0.892 (at most 0.90): pass. Damp: ΔE76 1.8 (at least 4): fail; at 0.4 m from the wall the moss covers the damp band. Moss on the wall's base: ΔE76 41.0 against 1.5 m up (at least 12): pass. With the wall's terms off: 9.2 (at most 5): fail as written; the profile's vertical gradient and the per-vertex occlusion already separate the base from 1.5 m up by 10.4 in round 1 |
| 6 A bank has bands | **pass at the two tuning poses, fail at the held-out one.** `c-bank` and `b04-pool-bank`: 3 of 3 rows. `h-pond-east`: the Pokémon's card stands over the measured rows (the readings are the card's orange); the far bank shows the bands |
| 7 Grass varies coherently, without noise | **pass.** At `b09-meadow` the tiles' median L\* spreads 28.7 (6 to 30), and the noise inside 9 × 9 boxes is 0.0. Elsewhere: 26.4 at `b04-pool-bank`, 5.7 at `b07-wall-foot`, 1.9 and 0.5 at the held-out poses (open meadow under one light) |
| 8 Each term does something you can see | **pass as measured.** Pixels moved: path edge 1.6 %, grass 7.5 %, contact 7.4 %, wall moss 10.6 %, damp 3.6 %, bank 5.1 %, light 79 %. Seen at the sheet's size, though, the contact and the damp are hard to see (mark 11) |
| 9 The frame stays within budget | **pass.** GPU median over six runs each: `envart=0` 1.57 ms, round 2 1.79 ms, **+0.22 ms** (at most +0.35); worst p95 2.45 ms (at most 4.0). Triangles 23,301 (round 1: 86,153; the ground is no longer refined, F220). The bake is 130 to 138 ms, the field included. The first build, with hash noise, cost +0.81 ms and failed |
| 10 Readability holds | **pass.** `tests/envart.test.ts`: 8 new ground colours, the concept light and today's, in sun and in full shade, the range's targets, the featured heroes and Tynamo, Hariyama and Eternatus. Geodude against rock sides in full shade sits on the line, at 50.8 % for some shade fills (F226) |
| 11 Seen, not only measured | Below |

### What the frames show, pose by pose (mark 11)

- **`b09-meadow` (concept 09).** The path is now clearly exposed soil: warm, crisp-edged, wider and narrower along its
  length, with sparse worn flecks. The concept light gives every Pokémon a long shadow toward the camera, as in the
  concept. The open meadow still reads as one lime field. The concept's sunlit grass is nearly uniform too (ΔE 3.8 across
  its clearing), but its frame is full of shade from canopies, tufts, flowers and rocks, and the bench has none of these.
- **`b04-pool-bank` and `c-bank` (concept 04).** A band of exposed soil and a darker wet edge now ring the pond, and the
  grass grows greener toward the water. The shore is still a straight-sided rectangle with a flat teal surface. Its shape,
  rocks and water belong to the water step, EA2d and EA2e (D33 answer 3).
- **`b07-wall-foot` and `c-wall-foot` (concept 07).** The terrace's south face and foot are in shade under the concept
  light, cooler than the lit faces. Moss climbs the wall's base with a ragged top, and moss patches lie on the ground at
  its foot. The contact darkening and the damp band are measurable but **hard to see at the gameplay camera**: by the
  owner's rule they are incomplete. The foot in shade is dark: L\* 26 against 67 in the open.
- **`c-path-edge` (concept 09).** The edge is sharp and ragged at two scales. The "before" column is a soft gradient
  across the same edge.
- **The light (sheet D).** The concept light adds the long, cool shadows. The sunlit ground looks much as under today's
  light: the warm key and the cooler fill nearly cancel on lit grass. The difference shows in shade, not in sun.
  `envcard=neutral` (the cards take the key light's brightness but not its colour) is offered beside it.
- **Small, medium and large cameras (sheet A).** Each effect reads at all three. At Tynamo's low lens the ground's
  changes flatten toward the horizon, as in round 1.
