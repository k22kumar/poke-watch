# The vegetation's shadow cost (task VS, 2026-12-04)

The brief: docs/tasks/VS.md (D42 item 4, D44). The record: docs/RENDER3D.md "Shadows (VS)". This folder holds the marks,
the frames, the motion measures and the cost tables. The tools: `tools/vssheet.ts` (frames and motion),
`tools/vsperf.mjs` (interleaved cost rounds through `tools/s2perf.mjs --uncapped`), and GT round 5's
`docs/looksheet/2026-12-03-great-tree/perf/perfstats.py` (the medians and bootstrap intervals).

## Marks (written before the frames, 2026-12-04)

The reference is the build before VS (main `09a1914`) or, equally, this build with `vegcull=0` and the box.

1. **The optimised baseline changes no pixel.** At every fixed pose (meadow, pond, under a canopy, the great tree's side,
   a Pokémon in shade, beyond the edge, far across the bench), the baseline's frame equals the reference's: `changed`
   (pixels whose largest channel difference is over 6) is 0. Through every motion (orbit, walk, pitch sweep), its
   `unstable` share equals the reference's.
2. **The cost.** On the bench, uncapped, 1920 × 1080, WebGL 2, the medians over interleaved rounds (round 1 dropped):
   - all the vegetation against none: at most +0.6 ms GPU median (the orbit run, S2's crowd);
   - the frame's GPU p95: at most 4.0 ms in every run of the walk and of the orbit; the p99 and the maximum reported
     against the reference's;
   - the 3D range: no slower than the reference, within about ±0.05 ms.
   A margin claim on the tail needs runs at a load average under 2.
3. **A visible candidate** (cascades, a fitted map, a shadow level of detail) is shown, never made the default, until the
   owner approves it (D44). It must also hold:
   - **no flicker, shimmer or seam under motion:** its `unstable` share is at most the reference's plus 0.5 percentage
     points in each motion;
   - **shadows where play happens:** under a canopy and at the terrace's foot (the canopy and shade poses), the ground in
     shade stays in shade: the frames show the same shaded areas, judged on the sheet;
   - **the cards (EA2a):** no self-shadow on a card in sun, and the cast keeps the sprite's shape (the actor-light
     sheet's marks 1 and 2 with the candidate's query);
   - **the lints:** `npx tsx scripts/signallint.ts` and `npx tsx scripts/toplint.ts --range` pass;
   - **the oval:** where the candidate's shadow ends, the oval takes over at the reach derived from it (the far pose).
