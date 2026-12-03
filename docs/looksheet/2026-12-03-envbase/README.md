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
