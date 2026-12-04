# The great tree, rounds 2 to 5 (task GT, 2026-12-03 and 04)

The great tree redrawn by the Blender script. The AI trial was dropped on the owner's word (F249, docs/environment-art/AI_TRIAL.md), so the
script is the method for this piece. **Round 5 is approved for this stage (D42)**: its structure and foliage, the trunk,
branching and buttress roots; the wider crown is preferred for the future map, subject to gameplay validation; the
remaining refinements (foliage colour and cel-shading, outline treatment, bark markings and moss, fine detail,
integration with the final terrain) go to the art and rendering tasks; the vegetation's shadow cost to task VS.

## Round 5 (this sheet): foliage identity, mass, and the frame-time question (D41)

The owner's verdict on round 4 (D41): the construction is approved; the look is not yet. The crown "has become overly
simplified": "smooth, faceted green domes rather than recognizable clusters of stylized leaves". The target is "a
controlled balance" between round 3's noise and round 4's domes. The tree must read as ancient and monumental, and the
frame-time margin must be investigated.

### What each visual characteristic is made with

| Characteristic | Made with | Why |
|---|---|---|
| Crown volumes (the big shapes) | geometry: a volume per limb, as round 4 | approved; the silhouette and the gaps are geometry |
| Secondary foliage forms | geometry: smaller clusters on each cluster's shoulders, merged into the shell | they change the outline, which only geometry can |
| Cluster outline | geometry: a few broad lobes of random size, small random corner offsets; no scalloped hem | the "uniformly rounded or scalloped" read was the outline itself |
| Leaf shapes | geometry: sprays of folded, pointed oval leaves (8 triangles) rooted on the shell by zone (tops, outer edges, undersides); rows along a rim overlap like shingles | a leaf's silhouette must show at the crown's outline; a texture or shader cannot change an outline, and the pipeline has no textures (EAM has no UVs) |
| Leaf against mass | vertex colour: a slot of its own (`gt-leaves`, a touch lighter and yellower), darker at the base, lighter at the tip | free at draw time; it reads at the gameplay distance |
| Fine surface detail (bumps, veins, bark scars) | deferred (F254) | decorative (D41: "defer fine decorative details") |
| The cel shading, the ink, the crown's lime | rendering, deferred (F251, F254) | material and light, not the asset |

### The foliage system (reusable by every tree family)

The crown is built by the vegetation script's foliage system:
- `FOLIAGE`: the styles, as data.
- `foliage_cluster`, `foliage_secondaries`, `shell_union`, `leaf_sprays`: the builders.
- `foliage_crown`: puts them together.

A family's own branching code gives the anchors (where the clusters sit, how big, which way). A style sets everything
artistic:
- the cluster's shape and lobes;
- the secondary forms' count and size;
- the leaf's outline, size and fold;
- each zone's density, arrangement (row or fan) and angles;
- the tones.

Universal requirements, true of every style and pinned by tests:
- the shell is closed and whole;
- every leaf starts on the shell.

`demo-broadleaf` (a younger tree in the `broadleaf` style: rounder clusters, small dense leaves) renders through the
same system (`presets.jpg`, right column) to show a second family's look. It is not baked.

### Trunk and limbs (the morphology)

- **Leaders:** three of the five limbs are heavy (0.78–0.9 of the crotch's radius); the rest are lighter.
- **Limbs:** they climb in S-bends and keep their mass well out before tapering.
- **Central leader:** it carries the top volume (no volume floats).
- **Trunk:**
  - The crotch is thicker (3.5 m against 3.0) and the lean stronger (1.7 m).
  - Flutes run up to the crotch.
  - Broad bulges up the girth.
- **Roots:** the approved spread. The sockets sit exactly where round 4's did; their widths are 3 % wider, because the
  trunk's foot is 6.6 m against 6.4.

### The numbers

| Preset | Triangles | Shell (pieces) | Leaves (groups) | Farthest leaf from the shell | Group pairs crossing |
|---|---|---|---|---|---|
| balanced | 22,052 | 7,378 (1) | 504 (459) | 0.30 m | 123 |
| wide | 26,909 | 8,798 (1) | 714 (663) | 0.30 m | 172 |
| tall | 16,529 | 4,410 (3) | 312 (293) | 0.30 m | 79 |
| demo-broadleaf | 3,378 | 2,338 (1) | 79 (49) | 0.12 m | 8 |

- **Heights:**

  | Preset | Crown top | Shell starts | Lowest hanging leaves |
  |---|---|---|---|
  | balanced | 32.4 m | 16.1 m | 15.1 m |
  | wide | 31.1 m | 15.9 m | 14.8 m |
  | tall | 38.8 m | 20.4 m | 19.0 m |

  The reference's approximate bands are 30–40 m for the canopy and 15–20 m where the crown starts. Two figures lie just
  outside the second: the wide preset's lowest leaves (0.2 m under) and the tall preset's shell (0.4 m over).
- **Leaves and groups:** a leaf is 8 triangles, so the leaves are the slot's triangles / 8. A group joins leaves that
  touch at a corner (a fan's leaves share their base). The diagnostics (`crown-diag-r5-*.json`) give both.
- **Group pairs crossing:** most are neighbours in a shingled row: each leaf lies a little higher than the last
  (`stack`) to keep them apart. Round 3: 1,086 pieces crossing.
- **Budget:** 28,000 triangles for a great tree, up from 20,000 (D10, measured below).
- **The file format:** the balanced file is 66,156 vertices, over the 16-bit index limit. It now carries 32-bit
  indices: the file's json says `index32`; every other file is unchanged (src/render/world3d/eam.ts).
- **Tests:** every preset's leaves start within 0.35 m of the shell, 8 triangles each, 150–900 per tree (mutation: the
  leaves floated 1.5 m off fail it). The crown test holds.

### The sheet

- `crown-r4-r5.jpg`: round 4 against round 5 at the same cameras, light and scale, in the game's slot colours
  (`tools/blender/gt_preview.py` reads them from src/rules/envart.ts). Views: front, side, elevated,
  underside, close. Modes: colour, neutral, wireframe.
- `contact.jpg`: the gameplay cameras of Tynamo, Charmander and Hariyama, round 4 ("reference") beside round 5 ("this
  build").
- `presets.jpg`: balanced, wide, tall and the demo broadleaf, front and elevated.
- Round 4's: `contact-r4.jpg`, `presets-r4.jpg`.

### Frame time: the investigation (D41)

**The finding: the instrument, not the trees.** The vegetation-cost mark (EA2c's: plants against none, GPU p50, at most
+0.6 ms) was measured with the frame capped at 60 fps (`perf/capped-8rounds-r4.jsonl`, 8 interleaved rounds):
- the same setup measured twice differed by −1.07 to +1.15 ms (the noise floor);
- the setup with everything ranged 1.51–2.73 ms in median;
- yet each run was consistent within itself (one population of frames: the `gpuHist` histograms, added to the report).

Capped, the GPU works a sixth of each frame and picks its clock afresh each run. Its timer then measures the clock as
much as the work. Round 4's 0.58 ms and the runs over 0.6 were draws from that spread. They establish nothing.

**The instrument that holds: uncapped** (`tools/s2perf.mjs --uncapped`: the GPU kept at full clock), interleaved rounds,
the first discarded as warm-up, medians with bootstrap intervals. Even with the machine loaded (load average 4–6), runs
of a setup agree within about ±0.05 ms.

How the files were made and read:
- `perf/runs.sh` holds the loops as run: the same setups, the same order, the same rounds (`capped`, `uncapped`,
  `r4r5`). Each file's line carried a few more fields than the script's line: `capped` load, p99 and frameP95;
  `uncapped` p25, p75, frames and frameP50 (and no tris); `r4r5` load. The analysis reads only round, cfg, p50 and p95.
- `perf/perfstats.py` reads any of them; its header gives the commands that print this section's numbers.
- The builds: round 4 is `3d662b2` with this round's `envskip` and `gpuHist` instrumentation; round 5 is `b1f460d`.

`perf/uncapped-r4-r5.jsonl`, 6 rounds, 1920 × 1080, WebGL 2, S2's crowd:

| Measure | Median | 90 % interval |
|---|---|---|
| Round 5 against round 4 | +0.02 ms | −0.03 to +0.05 |
| The great tree's group (tree, knoll, rocks) | 0.135 ms | 0.125 to 0.17 |
| All the vegetation, against none | 1.85 ms | 1.65 to 1.87 |
| Of it, the shadow pass | 1.54 ms | 1.54 to 1.56 |
| The frame's GPU p95 with everything, round 5 | median 3.29 ms, maximum 3.39 (6 runs) | budget 4.0 |
| The same, round 4 (`uncapped-attribution-r4.jsonl`) | median 3.20 ms, maximum 4.19; 2 of 9 runs over 4.0 (4.14, 4.19) | budget 4.0 |

So:
- The great tree costs little: 0.135 ms, and round 5 adds 0.02 ms over round 4.
- The frame budget holds at the median, but its margin at the tail is not established. The frame's p95 is inside 4.0 ms
  in every round 5 run (6 of 6) and in 19 of 21 runs with everything on across both uncapped files (after warm-up). The two over (4.14
  and 4.19 ms) were round 4's runs in rounds 2 and 3 of the attribution file, on a machine at load average 4–6. Their
  medians (2.61, 2.84 ms) are ordinary, so a few slow frames, not a slower frame, made the tail. Their cause is not shown.
- The vegetation's cost is mostly its shadows: the tall families beyond the edge cast into the shadow map (F255).
- Measured at full clock, EA2c's +0.6 ms mark is not met (1.85 ms). The mark was set and checked with the capped
  instrument (F253).

### Not done in round 5

- Decorative detail (F254): leaf bumps, veins, bark scars, claw marks.
- Rendering (F251, F254): the crown's lime, the banding on large facets, the ink on leaves.
- The vegetation's shadow cost (F255).
- The tree stays at its temporary test place (D40).

## Round 4: the crown (D39)

The owner's verdict on round 3 (D39): keep the roots (option A) and the structure; the crown "appears visually noisy,
irregular in an uncontrolled way, and composed of excessively overlapping angular geometry". Investigate the cause, then
rebuild the crown as a hierarchy of crown volumes, foliage clusters and simplified leaves organised round the branches.

### The cause

| Suspect | Evidence | Verdict |
|---|---|---|
| Foliage generation | Round 3's crown was 5,651 triangles in 1,088 separate pieces: 1,060 loose pentagon leaf plates (3 triangles each) over 28 coarse cores. 1,086 pieces cut through another (`crown-diag-r3.json`). | **The cause.** |
| Mesh construction, overlapping surfaces | Plates were placed on each mass's ellipsoid independently, so they cut through each other and through the cores. The noise shows the same in the plain-grey and wireframe renders as in colour (`diag-r3-colour-neutral-wire.jpg`). | Part of the cause. |
| Normals | Each plate faced its own way, so neighbouring plates took different light. Not a winding fault: the plates faced out. | Amplifies the cause. |
| Materials, lighting | The game's banded (cel) shading puts neighbouring plates in different bands; the crown draws darker than the reference's lime (F251). | Amplifies; not the cause. |
| Ink (the outline pass) | With `ink=0` the noise stays (`diag-ink-on-off-r3.jpg`, left on, right off). | Minor. |

### The fix: the crown generator, rebuilt

- **Crown volumes (the big shapes).** Each limb carries one crown volume, and a top volume sits over the crotch. The
  volumes stand at different heights and reaches. Gaps between them show the limbs.
- **Foliage clusters (the middle level).** Each cluster is a closed, faceted dome (`gt_puff`): a cap, two shoulders
  offset by half a step, the rim, and an underside drawn up into the cluster. It is longer along its branch and leans
  out along it, and its outline wanders by a slow wave, so no two are alike and none is a sphere.
- **Where the clusters sit:** at the limb's tip, at its side branches' tips, and above the limb short of its tip (so
  the limb passes under it, not through it). An upper layer is set back toward the trunk and higher, so each volume is
  layered and domed.
- **Simplified leaves (the finest level).** A hem of leaf tips hangs under each cluster's rim, long and short in turn.
- **One shell.** Blender's boolean union (the manifold solver) merges every cluster into one closed shell. Where
  clusters meet they join along a real seam; nothing cuts through anything. The union drops any sliver under 40
  triangles (`GT_MIN_PIECE`). Each volume keeps its own tone (±6 %), so the volumes still read apart.
- **Parameters per preset** (`GT_PRESETS[...]['crown']`): radius, base, rise, reach, cluster size, height over width,
  corners, outline wander, lean, hem, side branches, upper layer, top volume. The bake stays byte-deterministic.

Result (`crown-diag-r4.json`): the balanced crown is 5,512 foliage triangles in **1 piece**, 0 cutting through another
(round 3: 5,651 in 1,088). Every preset's crown is whole (`tests/envplants.test.ts`, mutation-checked: round 3's file
fails it).

### The numbers

| Preset | Crown top | Crown starts | Crown reach | Buttresses leave the trunk | Triangles |
|---|---|---|---|---|---|
| balanced | 32.1 m | 16.0 m | 23.2 m | 6.0–7.8 m | 15,683 |
| wide | 31.1 m | 15.3 m | 28.0 m | 6.0–7.5 m | 18,610 |
| tall | 38.0 m | 20.0 m | 19.2 m | 6.0–8.0 m | 11,952 |

These are inside the reference's ranges (docs/reference/great-tree/03: canopy 30–40 m, trunk 15–20 m, root spread 6–8 m,
which D39 reads as how high the buttresses climb). The trunk, roots, knoll, rocks and placement are round 3's.

### The sheet

- `crown-r3-r4.jpg`: round 3 and round 4 at the same cameras, light and scale (`tools/blender/gt_preview.py`, composed
  by `tools/gtcompare.ts`). Views: front, side, elevated, underside and a close view of the crown. Modes: colour,
  neutral grey, and wireframe.
- `contact.jpg`: the gameplay cameras of Tynamo, Charmander and Hariyama at four poses: round 3 ("reference") beside
  round 4 ("this build"), and the concept picture.
- `presets.jpg`: the three presets, front and elevated, at the same cameras.
- Round 3's sheet: `contact-r3.jpg` and `presets-r3.jpg`.

### Measured

`perf-r4-1080p.txt`: `tools/s2perf.mjs`, the bench, S2's crowd, WebGL 2, 1920 × 1080, three rounds. The machine was
quieter than round 3's run (load average about 3).

- The vegetation's cost (round 4, plants against none): 0.58, 0.69 and 0.56 ms; 0.58 at the median (EA2c's mark: at
  most +0.6 at the median; EA2c's own runs had one over too).
- GPU p95: at most 3.29 ms (budget 4.0).
- Round 4 against round 3: −0.03 ms at the median. Against round 1: +0.05 ms.
- This closes F253. *(Withdrawn in round 5: these were capped-frame runs, an instrument that swings by up to ±1 ms; see
  round 5's "Frame time: the investigation". F253 is answered there.)*

### Not done in round 4 (deferred, D39: "Defer purely decorative surface refinements")

- **Surface detail:** leaf bumps on the clusters' tops, bark scars, claw marks, moss tufts (F254).
- **The material side:**
  - The crown's colour against the reference's lime (F251).
  - The banded shading's look on large facets, and the ink's width on foliage: rendering, not geometry (F254).

## Round 3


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

### The sheet

- `contact-r3.jpg`: four poses (`BENCH_POSES_GT` and EA2c's `e-edge`), each at the gameplay cameras of Tynamo,
  Charmander and Hariyama. Round 2 (`cd03ef8`, "reference") beside round 3 ("this build"), and the concept picture.
  Made with `npx tsx tools/gtsheet.ts <build>/index.html <out> --ref <round 2 build>/index.html`.
- `presets-r3.jpg`: the three presets side by side in Blender (balanced, wide, tall), the same camera.
- `contact-r2.jpg`: round 2's sheet (round 1 beside round 2).

### Measured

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
    re-measure on a quiet machine is owed (F253).
- `perf-r2-720p.txt`: round 2's 1280 × 720 runs.

### What it does not do

- **The crown's shadow reaches into the bench (F252).** The concept sun stands east-south-east at 40°. The 22 m crown
  18–32 m up throws its shade 18–29 m west-north-west: over the bench's north-east corner, about x 30–48, z 10–40. The
  sheet's `gt-edge` frames stand in it. The pond and the main lanes are clear.
- **The band beyond the edge still stands over the haze (F250).** The knoll gives the tree ground. The rest of the band
  has none.
- **The crown is still darker than the reference's lime (F251).** The brighter slot colour helps, but the foliage
  role's ramp, the occlusion and the light dominate.
- **No den, no hollow, no claw marks, no water.** The den and the solid roots are EA2d's. Water is EA2e's and EA2f's.
  Marks are decals.

## Round 2 (2026-12-03, `cd03ef8`)

- A lobed trunk whose six lobes ran into six arching roots (9.0–10.2 m reach) with mossy backs and capped tips.
- Five thick limbs forked under leaf masses; fill masses between the limbs closed the crown into a tiered umbrella.
- 14,842 triangles. Placed at (72, 14), scale 1.2.
- The roots started inside the trunk at 4.6 m and left it at about 3 m.
- 1280 × 720: +0.09 ms GPU over round 1 at the median of three pairs.
