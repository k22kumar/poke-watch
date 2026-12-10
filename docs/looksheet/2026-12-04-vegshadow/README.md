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

## Attribution corrected (2026-12-10): the cost was three's uniform path for the batches' matrices

The section above read only the GPU timer queries. The uncapped frame interval in the same files tells another story:
all the vegetation 7.10 ms a frame, the vegetation not casting 4.59 ms, no shadows 2.80 ms, no vegetation 1.74 ms
(`attr-orbit.jsonl`: 8 s over the median frame count of the six kept rounds). The timer queries of this tile-based GPU miss most of
it, because the frame was bound by the CPU: in two single `tools/s2perf.mjs` orbit runs on the rebased build
(2026-12-09, not kept as files), the scene's own `cpuRenderMs` p50 was 5.5 ms with the vegetation casting and 1.5 ms
without.

How it was found (the scratch scripts are not kept; the method is):
- A CPU profile of the page (Chrome DevTools protocol, headless) put about 80 % of the main thread in three's render,
  the hot spots in the binding updates (`Bindings._update`, `updateBinding`, `bufferSubData`), not in the shadow pass
  alone: the view's draws cost twice as much when the vegetation also cast.
- Shadow-only twins of the batches (their own objects, the same geometry, matrices and material, on a layer only the
  shadow camera sees) changed nothing, so a uniform buffer written twice a frame was not the cause.
- The same batches drawing one triangle per instance changed nothing; drawing one instance per batch saved about
  1 ms. The cost followed the instance count, not triangles, the filter or the map's size.
- three 0.187 (`nodes/accessors/Instance.js`) keeps a batch's matrices in a uniform buffer when they fit the renderer's
  limit (64 KB: up to 1024 instances), and compares the whole array value by value at every draw of every pass. Every
  vegetation batch is under 1024 instances, so each paid it in the view and again in the shadow map.

The fix: each batch gets room for one matrix more than the limit holds (its draw count unchanged), so three reads the
matrices as an instanced vertex attribute (`src/rules/shadows.ts` `VEG_BATCHING.matrices`; `vegmatrices=uniform` keeps
the old path). No pixel changes:

**Mark 1 (met).** `npx tsx tools/vssheet.ts <out> before=<build>?vegmatrices=uniform after=<build> --ui-off`: at all
seven poses `changed` 0.000 % (largest channel difference 0 at six poses, 1 at one pixel of the great tree's side); the
motions' `unstable` shares equal (orbit 20.23 %, walk 12.58 %, pitch 7.25 %). Without `--ui-off` the map's name banner
and a screen-edge band differed (they run on the wall clock). Against main itself (the build before VS, after the
batch cells, culling and order were removed): five poses 0.000 %, the meadow and the pond 1.637 %, all of it in the
top-right region of the map's name banner, which the page draws inside the canvas; the motions' shares equal.

**Mark 2 (the cost).** `perf/fix-orbit.jsonl` (6 rounds), `perf/fix-walk.jsonl` (5), `perf/fix-range.jsonl` (6), round 1
dropped, uncapped, 1920 × 1080, WebGL 2. The machine was loaded throughout (load average 4 to 23; other sessions ran
gates), so only the differences inside a file are read. No margin claim is made: the owner's quiet-machine run waits
("Decide later", 2026-12-10).

| Pair (file) | GPU p50 difference, median (range) |
|---|---|
| all the vegetation against none (orbit) | **+0.52** (+0.45 to +0.78); 2 of 5 rounds over 0.6 |
| the same before the fix (`vegmatrices=uniform`) against none (orbit) | +1.35 (+1.21 to +1.67) |
| main (the build before VS) against none (orbit) | +1.46 (+1.01 to +1.73) |
| before the fix against main (orbit) | −0.07 (−0.12 to +0.20): the same |
| all the vegetation against none (walk) | **+0.75** (+0.73 to +0.84) |
| the same before the fix against none (walk) | +1.65 (+1.62 to +1.68) |
| the 3D range, this build against main | +0.03 (−0.01 to +0.12): the same |

| Setup (orbit unless named) | Frame interval, median | Frame p95 | GPU p95 | GPU max |
|---|---|---|---|---|
| none | 1.94 ms | 2.5 | 2.41 | 2.98 |
| all, after the fix | 3.16 ms | 3.6 | 2.49 | 3.54 |
| all, before the fix | 6.73 ms | 8.2 | 3.30 | 3.42 |
| walk: all, after the fix | — | 4.3 | 2.65 | 3.80 |
| walk: all, before the fix | — | 8.5 | 3.26 | 3.47 |

The frame's GPU p95 stays under 4.0 ms in every run of the default (worst 2.98 ms, orbit; 2.66 ms in the cascades'
walk file). Its GPU maximum, over every kept file, reached 4.45 ms (`csm-walk.jsonl` `box`, round 4, load 5 to 9);
before the fix it was 3.47 ms in these files. Single frames under load; the tail needs the owner's quiet run (F305). The vegetation's mark (+0.6 ms)
is met on the orbit at the median and missed on the walk (+0.75). What is left of the shadows' share (all against
`shadow=0`: +0.60, which includes the world's own shadow) is mostly the shadow lookup and the caster pass that the
earlier switches measured at 0.10 and 0.17 ms: the shadow-only proxies of the brief's step 4 could save at most that,
so the owner chose to skip them (2026-12-10, "Test split shadows only").

## The cascades (step 5, 2026-12-10)

`npx tsx tools/vssheet.ts <out> box=<build> csm2=<build>?shadowmode=csm&cascades=2 csm3=… csm4=… --ui-off`, then
`perf/csm-orbit.jsonl` (6 rounds) and `perf/csm-walk.jsonl` (5), round 1 dropped, against the fixed box. The frames:
`cascades/contact.jpg`, and four poses side by side (`box-*.jpg`, `csm2-*.jpg`); `cascades/metrics.json`.

| | GPU p50 against the box, orbit | walk | GPU p95, walk (median, max) | changed (7 poses) | unstable (orbit, walk, pitch) |
|---|---|---|---|---|---|
| box | — | — | 2.62, 2.66 | — | 20.23, 12.58, 7.25 % |
| 2 cascades | +0.56 | +0.34 | 3.46, 3.51 | 2.0 to 4.1 % | 20.01, 12.36, 7.14 % |
| 3 cascades | +0.44 | +0.46 | 4.02, 4.11 | 2.3 to 6.4 % | 20.14, 12.55, 7.21 % |
| 4 cascades | +0.65 | +0.81 | 4.53, 4.67 | 2.4 to 5.0 % | 20.08, 12.25, 6.98 % |

Marks: 3 (no flicker, at most the reference plus 0.5 points) holds for all three. The 4.0 ms p95 fails for three and four
on the walk. What changes: the Pokémon's own shadow near the camera is crisper, far shadows a little softer. The owner's
verdict (2026-12-10): "Keep today's shadow (Recommended)". The box stays the default; the cascades stay a dev switch,
two by default. The cards' marks, the lints at several hours and every Pokémon size were not checked for the cascades,
since none was adopted; a task that adopts them owes those checks.
