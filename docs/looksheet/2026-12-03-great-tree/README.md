# The great tree, rounds 2 and 3 (task GT, 2026-12-03)

The great tree redrawn by the Blender script. The AI trial is parked (docs/environment-art/AI_TRIAL.md), so the script
stays the method for this piece. The owner judges the sheet.

## Round 3 (this sheet)

The owner's verdict on round 2 (D38): keep its direction, but the tree "still resembles an enlarged ordinary tree". The
owner's design reference (docs/reference/great-tree) sets the targets: a canopy 30–40 m high, the main crown at
15–20 m, the buttresses rising 6–8 m up the trunk, and three variation options. The owner's answer on the ground: a knoll
and rocks now, as temporary context; the tree, the knoll and the rocks modular and independently configurable; thick,
irregular, tapered buttress roots that enter the ground gradually; no root arches, tunnels, dens or passages; root
traversal, water and collision deferred.

What changed against round 2:

- **Three pieces, each a family of its own:**
  - the tree (`great-tree`, `great-tree-wide`, `great-tree-tall`: the reference's balanced, wider-crown and taller-open
    options, one file each);
  - the knoll (`gt-knoll`);
  - the boulders (`gt-boulder`, four variants).
  The bench places them as one group (`GREAT_TREE` in src/rules/envart.ts). Nothing in the tree depends on the knoll.
- **The tree at true scale, 30.6 m high** (round 2: about 24 m at a placement scale of 1.2). The tree is placed at
  scale 1. The presets: wide 30.5 m, tall 33.9 m; crown bases 18, 16 and 20 m; all inside the reference's ranges.
- **Trunk:** 6.4 m in radius at the foot, flaring hard into the roots; 3.9 m at 4 m; 3.0 m at the crotch (13 m), where it
  swells and rounds off into the limbs. Its section is lobed toward the buttresses. Shallow flutes twist up to the
  crotch. It leans in an S-curve and is uneven round its girth.
- **Buttress roots:** six on the balanced tree. Each ridge leaves the trunk 6.0–7.8 m up, falls steeply, then runs out
  low (1.5 m) and meets the ground 12.7–14.5 m from the axis (the sockets), then sinks.
  - The section is a bell: a rounded back that flares to the ground and reaches 0.8 m under it. So a root always meets
    the ground: no arch, no gap under it.
  - Each buttress throws two smaller roots off its sides at 55–68 % of its length.
  - Five minor roots surface between the buttresses.
  - Moss lies in patches on the roots' backs.
- **Limbs:** five, out of the crotch, curving and spreading; each sends a side branch toward the middle tier.
- **Crown:** 22 m in radius, in three tiers (outer, middle, top) of leaf masses of varied size. Each mass has a dark,
  coarse core under pentagon leaf plates that follow its surface, lighter on top and outside.
- **Colours from the design reference:** the tree's own slots `gt-bark` (c8875a), `gt-leaf` (b6e04a) and `gt-moss`
  (b4d846). The knoll's grass and soil and the rocks' stone are the basin's own.
- **The knoll:** a near-level top (1.0 m, a 0.2 m dome, bumps of at most 0.12 m, so every root's bottom stays buried) of
  uneven outline 16–18 m out. A rounded 6 m shoulder down to the bench's ground, then a fall to 3 m under it at 32 m.
- **Rocks:** six faceted boulders 2.6–4.8 m across, set between the roots and sunk into the knoll.
- **Placement:** the group at (81, 14), 9 m farther east than round 2, so the knoll reaches the camera keep-out only at
  or under the bench's ground. The band beyond the edge keeps 24 m off the group (its tall families would stand in the
  knoll).

Triangles: balanced 15,447, wide 18,399, tall 12,587 (budget 20,000 each); knoll 1,512 (budget 2,000); boulder 80 each.
Files: 603 KB, 718 KB, 492 KB; 59 KB; 13 KB. The bench fetches the balanced tree, the knoll and the boulders only.

## The sheet

- `contact.jpg`: four poses (`BENCH_POSES_GT` and EA2c's `e-edge`), each at the gameplay cameras of Tynamo,
  Charmander and Hariyama. Round 2 (`cd03ef8`, "reference") beside round 3 ("this build"), and the concept picture.
  Made with `npx tsx tools/gtsheet.ts <build>/index.html <out> --ref <round 2 build>/index.html`.
- `presets.jpg`: the three presets side by side in Blender (balanced, wide, tall), the same camera.
- `contact-r2.jpg`: round 2's sheet (round 1 beside round 2).

## Measured

`perf-1080p.txt`: `tools/s2perf.mjs`, the bench, S2's 240-actor crowd, WebGL 2, 1920 × 1080 (EA2c's mark 1). Three
rounds of five runs: round 1 (`877d796`) without plants and with them, round 2, round 3 without plants and with them.

- **GT's own cost:**
  - Against round 1 (GPU p50): −0.08, +0.05, +0.07 ms; +0.05 ms at the median.
  - Against round 2: +0.02 ms at the median.
  - Triangles in the frame with the shadow pass: 338.1k (round 1 329.9k, round 2 347.3k). Draw calls: 215 (201).
- **The absolute limits, on a loaded machine:**
  - The machine was busy during these runs (load average 3.5–5.6; the window server, a Python job and Chrome).
  - Round 1, unchanged since EA2c's sheet, measures a vegetation cost of 0.43, 0.84 and 0.80 ms (EA2c's sheet: +0.50 at
    the median) and a GPU p95 of 4.28, 3.35 and 4.19 ms (EA2c's sheet: 3.03–3.05).
  - Round 3 measures a vegetation cost of 0.95, 0.77 and 1.01 ms (limit +0.6 ms) and a p95 of 3.70, 3.67 and 4.31 ms
    (budget 4.0).
  - Both limits fail for round 1 as well as round 3 in these runs. They cannot be judged from this machine state. A
    re-measure on a quiet machine is owed (F252).
- `perf-r2-720p.txt`: round 2's 1280 × 720 runs.

## What it does not do

- **The crown's shadow reaches into the bench (F251).** The concept sun stands east-south-east at 40°. The 22 m crown
  18–32 m up throws its shade 18–29 m west-north-west: over the bench's north-east corner, about x 30–48, z 10–40. The
  sheet's `gt-edge` frames stand in it. The pond and the main lanes are clear.
- **The band beyond the edge still stands over the haze (F249).** The knoll gives the tree ground. The rest of the band
  has none.
- **The crown is still darker than the reference's lime (F250).** The brighter slot colour helps, but the foliage
  role's ramp, the occlusion and the light dominate.
- **No den, no hollow, no claw marks, no water.** The den and the solid roots are EA2d's. Water is EA2e's and EA2f's.
  Marks are decals.

## Round 2 (2026-12-03, `cd03ef8`)

- A lobed trunk whose six lobes ran into six arching roots (9.0–10.2 m reach) with mossy backs and capped tips.
- Five thick limbs forked under leaf masses; fill masses between the limbs closed the crown into a tiered umbrella.
- 14,842 triangles. Placed at (72, 14), scale 1.2.
- The roots started inside the trunk at 4.6 m and left it at about 3 m.
- 1280 × 720: +0.09 ms GPU over round 1 at the median of three pairs.
