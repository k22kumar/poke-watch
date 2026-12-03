# The environment base: the sheet (task EA2b)

The owner reviews the first contact sheet of the art bench (docs/POOL_BASIN.md M2). Claude builds the sheet and measures
it; it does not pick. The treatments are the terms of `src/rules/envart.ts` (`ENV_TERMS`), switched on the page with
`?envart=<0|1>` and the overrides in docs/RENDER3D.md "Environment art (EA2b)". The bench is `?mesh=artbench`.

## Pass marks

Written 2026-12-03, before any frame of the sheet was captured, and committed on their own so the order is on record
(docs/looksheet/README.md method; docs/ENVIRONMENT_ART.md 7.3).

0. **Nothing outside the bench moves.** A frame of the training range with no `envart` parameter is byte-identical to
   the same pose captured from a build of `main` (064d337), at four poses (the spawn, the pond, the terrace, the cover
   rocks). `dist/index.html` grows by no more than 40 KB.
1. **Each term does something, and only where it is meant to.** At every bench pose, the frame with the base on differs
   from the frame with `envart=0` in at least 2 % of its pixels, and the top 12 % of the frame (the sky, above the
   horizon at these poses) is identical in both. Each term alone (`ao`, `blend`, `colour`: variation and lit tops)
   differs from `envart=0` on its own, so no term is dead.
2. **The ground carries a path.** On the pose `b09-meadow`, the median colour of the pixels on the path (the polyline's
   centre line, projected to the screen) differs from the median of the meadow beside it by ΔE76 ≥ 12 with the blend
   on, and by less than 6 with `envblend=0&envvar=0&envlit=0` (the path needs the blend, not the other terms).
3. **A wall's foot is darker than open ground.** On the pose `b07-wall-foot`, the median luminance of the ground within
   0.6 m of the wall's foot is lower than that of the ground 4 m from it by at least 6 % with `ao` on, and by less than 2 %
   with `envao=0`.
4. **The frame stays within budget.** GPU time with all terms on is at most +0.35 ms at the median over `envart=0`,
   and at most 4.0 ms p95 (`src/rules/styles/budgets.ts`), by `tools/s2perf.mjs` at 1920 × 1080 on the WebGL 2 backend,
   S2's scene, on the bench. The world build (bakes included) takes at most 1.0 s in Chrome on the bench
   (`report().world.ms`).
5. **The pipeline holds end to end.** The committed marker file is the one the pinned Blender writes (the script run
   again gives the same bytes), the page fetches it from `art/env/` (content-hashed), all six markers draw (the report's
   `envProps.placed`), and the file stays outside `dist/index.html`.
6. **Readability is rerun, not assumed.** The bench's frames keep the Pokémon identifiable: the roster camouflage lint
   (Q18.6) on the `basin` binding with the base's ground colours (the blend's four and the variation's extremes) passes
   in sun on the bench; any failure is listed and not offered as acceptable.
7. **A written comparison per pose**, by the owner's question: does the ground and the light read like the concept
   picture it stands for (04, 07, 09), and what is still missing?

## The grid

- **Variants** (columns): `off` (`envart=0`, the control), `ao`, `blend`, `colour`, `all` (the default of the bench).
- **Poses** (rows), `BENCH_POSES` in `src/rules/maps/artbench.ts`, at the fixed hour: `b04-pool-bank`, `b04-pool-low`
  (Tynamo), `b07-wall-foot`, `b09-meadow`. Tuned against: all four (the first round has no hold-out; EA2f's has).
- **The concept pictures** beside the frames: docs/reference/range-concept (04, 07, 09).

## Results (2026-12-03)

Build: `feat/ea2b-art-pipeline`; Apple M3 Max, Chrome's new headless mode on the real GPU (WebGPU for the frames), 1280 × 720
with the HUD. Frames: `npx tsx tools/benchsheet.ts frames <build>/index.html <out>` (marks 1 to 3, `results.json`, the
contact sheet `contact.jpg`: each pose in its five variants, the concept picture's place at the right: open the sheet from
this folder and the pictures resolve); mark 0: `npx tsx tools/benchsheet.ts identity <build> <main build> <out>`; GPU:
`node tools/s2perf.mjs <build>/index.html 'mesh=artbench&backend=webgl&res=1920x1080[&envart=0]' 8 3`, six runs per setting
(`perf-runs.jsonl`: the final ground spacing 0.75 m; `perf-runs-cell05.jsonl`: the first, 0.5 m). The frames are not committed.
The first round was tuned against all four poses (no hold-out): the base's strengths once (`ao` 0.55 → 0.8, `litTop` 0.22 →
0.3, `varValue` 0.10 → 0.18, `varHue` 0.05 → 0.08, `blendEdge` 1.1 → 0.8) after looking at two frames, `aoDirect` added after
mark 3 showed the ambient-only occlusion faint (4.9 % of the lightness, below the mark's 6 %; run 1), and the ground spacing
0.5 → 0.75 m after mark 4 failed on cost (+0.47 ms). Every mark below is from the final build.

| Mark | Result |
|---|---|
| 0 Nothing outside the bench moves | **pass.** The range at four poses, no parameter: byte-identical to `main` in all four, measured against 064d337 and again after the rebase against 47ba413 (EA2a-P). `dist/index.html` +1.9 KB (2,248,232 against 2,246,376 B) |
| 1 Each term does something, only where meant | **fail as written, two clauses.** (a) At the low pose `b04-pool-low` the `ao` and `blend` terms change 1.2 % and 1.1 % of the pixels (the mark says at least 2 %); at the other three poses each term alone changes 2.9 to 73 %. (b) The top 12 % of the frame is not identical: `colour` changes 0.9 to 31 % of it and `ao` 9.7 % at the wall pose, because at these poses the top rows hold the trees and the terrace's wall, which are world materials the terms are meant to reach. `ao` and `blend` leave those rows identical except the wall under `ao` (0.0 to 0.05 % otherwise). The mark mistook the top rows for sky; it is not changed after the fact, a corrected one (the sky pixels by their colour, not by row) is F-row material |
| 2 The ground carries a path | **pass.** ΔE76 of the path against the meadow beside it 31.2 with everything on, 33.8 with the blend alone, 0.0 with `ao` alone and 0.8 with `colour` alone (the mark: at least 12 with the blend, under 6 without it) |
| 3 A wall's foot is darker than open ground | **pass as written.** With everything on, the ground at the foot is 17.2 % darker (L\*) than 4 m from it (at least 6 %); with `envart=0` 0.8 % (under 2 %). The occlusion alone gives 5.4 %: most of the 17.2 % is the blend's moss colour and the lit-top term, which the mark does not separate |
| 4 The frame stays within budget | **pass at 0.75 m ground spacing; 0.5 m failed.** GPU median at 1920 × 1080 on WebGL 2, S2's scene: `envart=0` 1.40 ms (runs 1.40, 1.33, 1.46), all on 1.69 (1.69, 1.73, 1.59): **+0.29 ms** (the mark: at most +0.35); p95 1.99 ms (budget 4.0). At 0.5 m: 1.27 against 1.74, +0.47 ms: fail. Triangles 22,127 off, 86,153 on (ground refined; 154,253 at 0.5 m); draw calls 32 to 38. World build on the bench 145 ms in Chrome, the bakes 87 ms (mark: at most 1.0 s) |
| 5 The pipeline holds end to end | **pass.** The script run twice writes the same bytes (md5 equal); Blender 5.3.0 is the pinned one (a test pins it in the file); the page fetched `art/env/bench-marker.268e1d684b.eam` (6,956 B), `envProps.placed` 6 in 3 draws, 360 triangles; the file is a side file |
| 6 Readability is rerun | **not run.** The roster camouflage lint reads the range's model and bindings (`scripts/lib/rangelint.ts`), not the bench's; the bench's ground colours are the `basin` binding's plus the blend's. Left as a found-not-fixed row |
| 7 A written comparison per pose | for the owner on `contact.jpg`; what Claude sees: the path reads as worn dirt with a soft broken edge; patches of lighter and darker grass appear over the meadow; the wall's foot is darker with a green moss lean; the lit-top lean is a quiet warm shift; the bank soil at the water is weak in the first pose (the pond is far from the camera). Missing against the concept pictures: nothing that rocks, roots, plants and water (EA2c to EA2e) will add; the markers are small and few; the path's edge is soft all along rather than sharp in places |
