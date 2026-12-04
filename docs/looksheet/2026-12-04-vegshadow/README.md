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

## Attribution (step 2, 2026-12-04): the brief's premise does not hold

Five files in `perf/`, each of interleaved rounds (round 1 dropped), the orbit run, 1920 × 1080, WebGL 2, uncapped. Read
with `python3 docs/looksheet/2026-12-03-great-tree/perf/perfstats.py perf/<file> --drop 1 --pairs …`. The machine was
loaded throughout (load average 2.4 to 15.5; another browser rendered on the same GPU), so only differences inside one
file are read, never absolute values across files.

| Setup against setup (file) | GPU p50 difference, median (90 %) |
|---|---|
| all the vegetation against none (attr) | +1.84 (+1.79 to +1.88) |
| all against the same with `shadow=0` (attr) | +1.44 (+1.40 to +1.49) |
| the vegetation with `shadow=0` against none with `shadow=0` (attr) | +0.61 (+0.57 to +0.64) |
| the vegetation does not cast (`nocast=tall,gt`) (attr) | −0.17 (−0.12 to −0.22) |
| the tall families do not cast (`nocast=tall`) (attr) | +0.04 (−0.03 to +0.09): nothing |
| the vegetation does not read the shadow (`norecv=low,tall,gt`) (attr) | −0.10 (−0.03 to −0.13) |
| the vegetation neither casts nor reads it, against `shadow=0` (combo) | +1.16 (+0.46 to +1.31); in the split file +0.33 |
| nothing casts or reads, against `shadow=0` (combo) | +0.12 (+0.11 to +0.25) |
| the vegetation drawn before the world (`vegorder=-1`) or after it (`vegorder=1`) (order) | −0.01, −0.08: nothing |
| every batch culled to the view's frustum, against none culled (order) | −0.05 (−0.09 to +0.08) |
| one comparison a pixel (`shadowtype=basic`) (filter) | −0.14 (−0.13 to −0.16) |
| filter radius 0 (`alsoft=0`) (filter) | +0.02: nothing |
| a 1024² map, a 4096² map (filter) | −0.06; +0.10 |
| one cascade fitted to the view (`shadowmode=csm&cascades=1`); three cascades (filter) | +0.06; +0.25 |

What it shows:
- One shadow render a frame (`shadowPass.rendersMax` 1 in every run), so no repeated render.
- The cost needs the shadows on (+1.44 of the vegetation's +1.84), but it is **not** the vegetation's casting (0.17, and
  the tall families beyond the edge: none of it) nor its reading of the shadow (0.10), nor the map's size, filter or
  radius. With the vegetation neither casting nor reading, the shadows still cost +0.33 to +1.16 more than with no
  vegetation, and the same setup measured 1.5 or 2.5 ms in different runs: the cost is an interaction between the
  vegetation's presence and the shadow system, not a part that switches off.
- Per-pass times (the WebGPU backend's timestamps, `?passes=1`) do not separate it: on this tile-based GPU every pass,
  the post passes included, grows with the vegetation, so the passes' intervals overlap.
- So the brief's step 3 to 5 levers (culling the casters, a cheaper caster, a fitted box, cascades) act on parts that
  measure at most 0.17 ms here. The method of F253 holds within a file (rounds agree to ±0.05 ms), but not across
  files on this loaded machine.
