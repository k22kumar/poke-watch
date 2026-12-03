# Environment art: investigation and production proposal (task EA1)

The study the owner asked for after the G1c concept sheet (ROADMAP D29, 2026-12-02): why the 3D range looks like a
blockout rather than the concept art, which methods and tools can close the gap, how the pixel Pokémon can belong to a
painted 3D world, and how to produce the art. It changes nothing in the game. Brief: docs/tasks/EA1.md. The samples,
frames and tools live on the spike branch `spike/ea1-environment-art` (pushed, never merged); the frames are copied
into docs/environment-art/.

## Contents

1. In short
2. The owner's answers during the study
3. The gap analysis
4. The methods and tools
5. Sprite cohesion
6. The production approach
7. The test scene plan (EA2)
8. An outline of the art standards (EA3)
9. What applies from the owner's references
10. Prerequisites and permissions
11. The owner's questions
12. Method notes, decided without asking, found not fixed

## 1. In short

- **The biggest gap is composition, not polygons.** From the gameplay camera, about half or more of every range frame (judged by eye) is one flat
  green ground with nothing on it, and the Pokémon fills a quarter of the frame height. The concept frames are full:
  a path, a pool, rocks of every size at the edges of things, plants where two surfaces meet, a canopy overhead and
  monumental shapes (the great tree, cliffs, roots) close to the eye. G1c's `d-concept` changed colours and shapes but
  kept today's layout, so its frames still read as an empty field (docs/environment-art/gap/contact.jpg).
- **Second: the asset families are missing or primitive.** Rocks are boxes within 0.10 m of their collider (R5), trees
  are a trunk and a few cubes, and there are no roots, bushes, ferns, bamboo, flowers in reach, dams or dens. Most of
  that comes from recorded restrictions, not from the renderer (part 3 names each one).
- **Third: the ground and the light.** The ground is one colour per role with no blend between grass, dirt and moss
  and no painterly variation. Nothing darkens where objects meet the ground (no ambient occlusion). These are
  rendering and material work, and small.
- **The material model is not the limit.** The game's material family already does warm key light and cool tinted
  shadows. The samples use the same model plus three additions (baked ambient occlusion, ground blend weights,
  world-space colour variation) and read much closer to the concept. Extend I2a's family; do not replace it.
- **Methods tried** (docs/environment-art/samples/contact.jpg): shapes made in code at run time, shapes made offline in
  Blender by script (installed with the owner's approval), code-made ground and water shaders in TSL on both backends.
  All three work in the game's renderer. The rock sample shows that **the algorithm matters more than the tool**: a box
  cut by planes and bevelled reads like the rock sheet in Blender and can be written in code the same way. Blender is
  better where the shape must be fused and closed (canopies, a trunk with roots) and for baking ambient occlusion.
- **None of the samples reaches the concept yet**, and the brief forbids calling working geometry a visual success.
  What they show: every concept family can be made by the AI with free tools inside the engine's budget; the remaining
  distance is design iteration (leaf-cluster canopies, root mass fused into the trunk, warmer lit tops, plant density,
  water detail), which is what EA2's rounds are for.
- **AI generation tools were researched, not run** (part 4.4). They are strongest for organic hero shapes and weakest at
  the clean, few-faced planes the concept asks for. Free local models that run on the owner's Mac exist; testing them
  needs large downloads, which is the owner's first question.
- **Pokémon cohesion** (docs/environment-art/sprites/contact.jpg): a real cast shadow of the sprite's own pixel
  silhouette, in place of today's grey oval, is the change the frames show: it makes the sprite stand on the path
  without changing the art. The scene-light tint keeps the sprite's colours in sun within about 2 % (a faint cool lean);
  its value is in shade, which the frames do not show (the card does not read the shadow map yet: F190). A contact
  darkening under the feet was tried and is not visible in the frames.
  A rim light read as a grey halo; drawing the world at low resolution made things worse; an outline helps readability,
  not cohesion. The one fundamental difference is the sprites' black outline against an outline-free world (part 5.3).
- **Measured cost:** the sample vignette (64,000 triangles, shadows, the water and ground shaders, AO) draws in 1.0 ms
  at the median and 1.3–1.5 ms at p95 on WebGL 2 at 1080p; G1c's concept look leaves 1.67 ms of the 4.0 ms budget.
  Ambient occlusion baked in the browser took 4.3–5.8 s for 28,700 vertices, so it must be baked offline.

## 2. The owner's answers during the study (2026-12-02)

Asked before any sample was made (the brief's stop condition: new software, AI tools).

1. **Blender.** "Install it now (Recommended)". Blender 5.3.0 was installed with Homebrew (`brew install --cask blender`)
   for the offline-modelling samples.
2. **AI generation tools.** The owner's answer, as given:

   > Research AI-assisted 3D asset generation and texture generation tools before selecting a production workflow.
   >
   > Investigate both local and cloud-based tools. Compare them against procedural, manual and AI-assisted Blender
   > workflows.
   >
   > Evaluate each approach based on:
   >
   > - Fidelity to the reference concept art.
   > - Control over geometry, silhouette, proportions and stylization.
   > - Topology and polygon efficiency.
   > - UV mapping and texture quality.
   > - Editability and compatibility with Blender and the game engine.
   > - Consistency across multiple assets.
   > - Ability to produce reusable asset variations.
   > - Automation and reproducibility.
   > - Hardware requirements and macOS compatibility.
   > - Generation time and required manual cleanup.
   > - Licensing, commercial usage rights and costs.
   >
   > Use published benchmarks, demonstrations, independent evaluations and practitioner experiences where available.
   >
   > If the research identifies promising free tools that can run on my hardware, conduct representative practical
   > tests. Compare the results against equivalent Blender-generated assets.
   >
   > Request approval before making large downloads, creating accounts, using paid services or incurring costs.
   >
   > Do not assume that AI-generated assets must be production-ready. Investigate whether AI is useful for intermediate
   > stages, such as generating base geometry, reference material, textures or asset variations.
   >
   > Recommend the best workflow for each asset category based on the evidence and test results. Do not commit to a
   > particular tool or production method prematurely.

   How the study followed it: part 4.4 compares the tools on the owner's criteria from published sources. Free local
   tools that run on the owner's Mac were found; the practical test needs downloads of tens of gigabytes, so it waits
   for the owner's approval (question 1).

## 3. The gap analysis

**Frames.** docs/environment-art/gap/contact.jpg puts each concept painting beside today's range (`a-today`) and G1c's
concept look (`d-concept`) from the gameplay camera, 64° field of view, 1280 × 720, the HUD hidden. Eight poses are
matched as closely as the range allows (docs/environment-art/poses.json; tool `tools/ea1cap.mjs` on the spike):

| Pose | Concept | Where | Pokémon |
|---|---|---|---|
| p01-rock | 01 rock sheet | the cover rocks, close | Charmander |
| p05-clearing-high | 05 central clearing | the terrace top, looking over the field, pitched 12° down | Charmander |
| p04-pool, p04-pool-low | 04 pool and waterfall | the pond's shore | Charmander, Tynamo |
| p07-tree-low | 07 root arches | beside the range's tree | Tynamo |
| p06-terraces | 06 terraces and ruins | the field, looking at the terrace | Charmander |
| p03-basin-above | 03 basin from above | the climbing shelf, pitched 18° down | Charmander |
| p02-backdrop | 02 root den and pool | toward the west cliffs and the waterfall | Charmander |

The range cannot match the paintings' content: it has no pool against a cliff, no great tree and no stream. The poses
match the viewpoint type (low eye, standing eye, elevated) and the subject where the range has one.

**Classes.** **A** new assets, **R** rendering or material work, **C** composition. A restriction that causes a
discrepancy is named by its record (G0b's R-numbers, docs/NATURAL_ENVIRONMENTS.md part 4; WORLDGEN3D Q-numbers).

### 3.1 Geometry and mesh quality

| Discrepancy | Frames | Class | Restriction |
|---|---|---|---|
| Rocks read as boxes with cut edges: 13–16 faces, relief at most 0.20 m on a 2 m block, tops tilted about 2° (the sheet's tilt 5–15°), no tall or layered rocks | p01, p06 | A | R5: the drawn shape stays within 0.10 m of a 1–4 box proxy (F157) |
| Cliffs and ledges are rows of rectangular blocks; the concept's cliffs are broad leaning masses with grass lips | p02, p05, p06 | A | R4 rectangles and quarter turns; the kit's 0.05 m tolerance |
| Trees are a straight trunk and three to five cubes; the concept's trunks are short and flared, the canopies layered clusters of large leaf facets | p02, p07 | A | none: a builder choice (G1c) |
| No roots, root arches, dens, logs in reach, stick dams or lean-tos | all | A | R5, R7 (a tall object must be a gameplay kind), R8 |

### 3.2 Organic modelling and procedural geometry generation

| Discrepancy | Class | Restriction |
|---|---|---|
| The builders extrude and chamfer boxes. There is no generator for a swept curve (roots, logs, streams), a convex hull (natural rocks), a closed organic mass (canopies, a flared trunk) or a fused join (roots into a trunk) | A (and a builder capability) | Q15.7 envelope and Q23 "none moves a model vertex": a visual shape may not leave its proxy by more than the tolerance |
| Terrain is a height grid with no overhangs, so an arch, a den mouth or an undercut bank cannot be ground | A | R10 |

G0b's convex parts (C1) and its generator registry (`rock`, `log`, `chain` along a curve) are the gameplay side of the
same need. The visual side is part 6.

### 3.3 Terrain modelling and material blending

| Discrepancy | Frames | Class | Restriction |
|---|---|---|---|
| The ground is one flat colour per role over most of the frame; the concept's grass varies in value and hue in large soft patches | every frame | R | none |
| No blend between grass, dirt and moss; worn ground is separate patches | p05, p03 | R | worn ground keeps 2 m clear of every target, station and throwable (G1c: "a path is a chain of patches") |
| The field is flat at 0 m over 128 m; the concept's basin rises to cliffs and steps down to water | p03, p05 | C | the range's layout (G1d, on hold); R2 step and slope bands |

### 3.4 Stylized materials, textures and shaders

| Discrepancy | Class | Restriction |
|---|---|---|
| No darkening where objects meet the ground or each other (ambient occlusion). The concept darkens every rock foot, root and canopy underside. The per-vertex sky visibility (src/render/world3d/bake.ts) searches the horizon on the top field from 0.6 m out, so it measures enclosure, not contact, and it does not see dressing | R | none |
| Moss and green tops only as a binding's top treatment on whole tops; the concept's moss follows up-facing parts of rocks and roots with a broken edge | R | Q23.3 treatments are a closed list (add one; not a restriction) |
| No authored textures | none | Q23.6: no authored image textures for world surfaces; code-made ones are allowed. The concept asks for "minimal texture complexity", and the samples needed none. Not a blocker |

The material family itself (warm key, cool ambient cube, tinted shadows, facet tone, gradient, strata) already does what
the concept's light does. The samples kept it and added three terms (part 6.3).

### 3.5 Vegetation modelling and distribution

| Discrepancy | Frames | Class | Restriction |
|---|---|---|---|
| In reach only low tufts, ferns and daisies (≤ 0.23 m); bushes, foxgloves, bamboo and reeds only beyond the backdrop line | p04, p07 | A, C | R6: decoration ≤ 0.23 m where bodies go; R7: taller vegetation must be a gameplay kind |
| One tree on the range; no canopy over play, so no dappled shade | p05, p07 | C | the layout (G1d) |
| Plants are spread thinly; the concept gathers them densely where two things meet (rock and grass, water and bank, path and meadow) | every frame | C | R6 also limits density near bodies (the phantom-concealment lint) |

### 3.6 Water and waterfall rendering

| Discrepancy | Frames | Class | Restriction |
|---|---|---|---|
| Water is a level rectangle with straight shores | p04 | C, A | R11: liquids are level rectangles (G0b question 6) |
| Depth colour and a foam line exist in `d-concept`; no foam ring round rocks, no ripple arcs, no visible bed | p04 | R | none |
| The waterfall is a flat sheet in the backdrop with no pool at its foot | p02 | C, R | camera keep-out: backdrop at least 9.30 m beyond the play edge |

### 3.7 Lighting, shadows and atmospheric rendering

| Discrepancy | Class | Restriction |
|---|---|---|
| No contact shading (see 3.4) | R | none |
| Few cast shadows in frame: little stands in the field to cast them. The shadow map is fine enough (2048² over ±40 m, 3.9 cm a texel, src/render/three/view.ts) | C | none |
| The sky is six dithered bands; the concept's sky is a smooth gradient with flat-bottomed clouds | R | none |
| Aerial perspective exists (fog toward the sky's blue) but there is little at distance to show it inside the play space | C | camera keep-out |
| The Pokémon card takes the key light's colour and the local lamp but no ambient and no shadow: a Pokémon in a cliff's shadow draws as bright as in the sun (src/render/three/billboard.ts; ROADMAP F190) | R | none |

### 3.8 Environmental composition and asset integration

| Discrepancy | Frames | Class | Restriction |
|---|---|---|---|
| About half or more of each gameplay frame is open ground (judged by eye); there is no foreground framing (rock or plant at a frame edge, a canopy overhead) | every frame | C | R9: combat rooms at least 10.18 m on the short side and 3.66 m high; the layout |
| Monumental shapes are absent or far: the cliffs stand 9.8 m or more beyond the play edge, across lower ground | p02, p05 | C | camera keep-out (9.30 m) |
| Objects sit on the ground with a hard seam: no grass at their feet, no moss on their tops, no darkening | p01, p06 | R, A | R6 near bodies |
| Stations read as a test facility (rings, labels, isolated props) rather than habitat features | p05, p03 | C | D25 item 4 (G1d, on hold) |

### 3.9 Asset scale, proportions and visual consistency

| Discrepancy | Frames | Class | Restriction |
|---|---|---|---|
| The Pokémon fills about a quarter of the frame height; the world's objects are small beside it and far away. The concept's frames have monumental objects at mid distance | every frame | C | the camera law (CL, Rig3D: the camera is the game's) |
| From Tynamo's low eye the frame is mostly ground and the own-Pokémon ring | p04-low, p07-low | C | the ring is I2c's signal (not this study's) |
| `d-concept` mixes faceted mauve blocks with cube trees: two shape languages in one frame | p02, p05 | A | none |

### 3.10 Rendering performance and combat readability

| Item | Measured | Source |
|---|---|---|
| GPU budget | 4.0 ms p95, WebGL 2, 1920 × 1080, S2's 240-actor crowd | WORLDGEN3D Q20, RENDER3D |
| `d-concept` against the budget | 2.33 ms p95 (run 2), 1.66 ms (run 1, quiet machine): 1.67–2.34 ms of headroom | docs/looksheet/2026-12-02-concept |
| Triangle budgets | world 150,000; dressing 250,000 and 6,000 instances; backdrop 150,000; strokes 120,000. `d-concept` uses 35,067 / 19,806 / 39,724 / 214 | the same |
| Readability lints | top against side (ΔL\* ≥ 12), affordance, roster camouflage (worst 36 %, Charmander on soil), signal check 10 of 10 on both backends | the same; I2c |

Readability is not what holds the look back today; the lints pass. They must run again on any new binding (F158).

### 3.11 What needs which kind of work

| Kind | The discrepancies |
|---|---|
| **Composition** (the largest) | a dense, framed, layered layout with monumental shapes near play; plants gathered at edges; paths as continuous worn ground; canopies over play; water against a cliff. Most need G1d and G0b's review of R6, R7, R9, R11 and the keep-out |
| **New assets** | natural rocks and cliff masses, flared trunks, leaf-cluster canopies, roots and root arches, bushes, ferns, flowers, bamboo, reeds, logs, stick dams, nests, lean-tos, a few far ruins |
| **Rendering and material** | baked ambient occlusion; ground blend weights and world-space variation; moss on up-facing parts; water detail (rock rings, ripples, bed); a smooth sky; the Pokémon lit by the scene with its own shadow |

## 4. The methods and tools

### 4.1 The samples

One page on the game's renderer (three.js 0.187 `WebGPURenderer` and TSL, both backends): `spike/ea1/samples.ts`, built
by `spike/ea1/build.mjs`, captured by `spike/ea1/cap.mjs`. It draws a vignette after picture 04 (a path, a pool under
a cliff band with a small fall, rocks of every size, a root arch, trees, plants at edges, Charmander on the path) and
close shots of each sample. Two sets: `code` (every shape made in code when the page loads) and `blender` (the rocks,
the root and the tree loaded from `.glb` files that `spike/ea1/blender/make.py` writes with Blender headless). Ground,
water, plants and placement are code in both. Frames: docs/environment-art/samples/contact.jpg.

| Sample | Code (run time) | Blender (offline, Python) |
|---|---|---|
| Rock (01) | a convex hull of jittered corner points with cut corners and a tilted top; 12–16 faces | a box cut by 7–11 planes (bisect, keep the inside), one tilted top plane, a shoulder notch on some, a one-segment bevel on edges over 30°; 1,028 triangles for ten rocks |
| Arching root (07) | a 7-sided tube along a five-point curve, flared ends, flattened section, jittered radius | a Bézier curve with a bevel profile and tapered radius, converted to a mesh, displaced by coarse noise; 332 triangles |
| Canopy (05) | 5–7 flattened, jittered icosahedra; a tube trunk with a flare | six ellipsoids joined by a voxel remesh into one closed crown, reduced by a collapse decimate, displaced; 376 triangles with the trunk |
| Ground transition | a TSL shader: per-vertex weights for dirt (a path with a noise-broken edge), moss (a band at the edge) and the pool bank; two low-frequency world-space fields shift grass value and hue | the same shader (no Blender step needed) |
| Water and a small fall | a TSL shader: turquoise by depth, a foam line at the shore and round each rock, a ripple arc, the bed as large cells; a bent sheet with scrolling streaks; chunky white splash solids | the same |
| Ambient occlusion | rays from each vertex in the browser, 20–24 per vertex | Cycles bakes it into a per-vertex attribute (`_AO`) at export |

**What the frames show** (judged against STYLE_NOTES "What to call wrong in a frame", not as success):

- **Rock.** The Blender rocks have broad top planes, bevels and cut corners, and read closest to the rock sheet. The code
  hulls read as rounded lumps with too many similar faces. The cause is the algorithm (plane cuts and a bevel against
  scattered hull points), not the tool: the plane-cut algorithm is a few dozen lines in code. Both lack the sheet's warm
  peach tops: the lit-top tint must be stronger than the sun alone gives (a paint term).
- **Root.** Both read as a pipe, not as the concept's massive, moss-topped root that grows out of a trunk. The concept's
  roots need a root system fused into the trunk with a large flare: a closed mass, which Blender's remesh can make and
  code cannot easily make.
- **Canopy.** Both read as dark olive blobs. The concept's canopies are clusters of large leaf-shaped facets, bright
  lime, lighter at the top, with light passing through. This needs a different shape (leaf-facet clusters) and a
  material term (wrap or translucency on leaves). The Blender crown is the better base: one closed mass with no
  intersecting shells.
- **Ground.** The blend and the soft value variation read as painted ground; the dirt path's broken edge and moss band
  read as in the concept. The variation fields are too regular in places. Baked ambient occlusion is subtle on the
  ground but visible at rock feet.
- **Water.** The turquoise depth ramp and the foam line round the shore and rocks read as the concept's. The bed cells
  are too faint, the fall is thin, and the splash is small. All three are tuning.
- **The vignette as a whole** is far closer to the concept than any range frame, mostly because of composition: a path,
  water, rocks at edges, a canopy at the frame edge, a cliff band behind. That is the same finding as part 3.

### 4.2 Measured

| Measure | Result | How |
|---|---|---|
| GPU, the code vignette, sprite lit + shadow, 1920 × 1080 | WebGL 2: p50 0.97–1.05 ms, p95 1.32–1.35 ms (two runs); WebGPU: p50 1.05, p95 1.20 ms | 400 frames, GPU timestamps (`cap.mjs --perf 400`), Apple M3 Max |
| GPU, the same with today's sprite treatment | WebGL 2: p50 0.98, p95 1.50 ms | the same |
| GPU, no shadows and no AO | WebGL 2: p50 0.63, p95 0.90 ms: the shadow pass costs about 0.35–0.45 ms here | the same |
| GPU, the Blender vignette | WebGL 2: p50 0.96, p95 1.16 ms | the same |
| Vignette size | 63,916 triangles in 56 meshes (code), 63,674 in 38 (Blender); the ground grid is 37,000 of them and the water 21,600 | scene count |
| AO baked in the browser | 28,699 vertices in 4.3–5.8 s on the main thread (code set, 50 runs); 19,993 vertices in 0.55–0.64 s (Blender set, whose assets carry their own AO) | `aoBake` in the page report |
| AO baked by Blender | under 0.1 s for each file (Cycles, 64 samples, CPU) | `make.py` report |
| Blender modelling time | 0.02–0.03 s per file | the same |
| `.glb` sizes (positions, normals, AO as 32-bit floats) | rocks 97,140 B (23,553 gzip), root 30,028 B (8,125), tree 45,876 B (11,349) | `spike/ea1/loadersize.mjs` |
| three's glTF loader | 47,870 B minified (14,274 gzip) in the three side file, not in `dist/index.html` | the same |
| `.glb` load and parse | 14–36 ms for the three files (six runs) | `glbLoadMs` |

The vignette is not the range with S2's crowd: its numbers bound the techniques' cost, not the game's frame. The
budget question is answered in EA2, on the game's own measure (`tools/s2perf.mjs`, WebGL 2, 1080p, 240 actors).

### 4.3 The methods against the brief's criteria

| | Code at run time | Code offline (Node writes asset files) | Blender by script | Procedural textures and vertex colour | TSL shaders | AI 3D generation | AI texture generation |
|---|---|---|---|---|---|---|---|
| Tried | yes | no (the same code, run at build) | yes | yes (vertex colour per face; no texture was needed) | yes | researched (4.4) | researched (4.4) |
| Quality against the concept | rocks: as good as its algorithm; closed organic masses: weak | as code | best of the tried for closed masses and bevels; AO bake | carries the palette; enough with AO | ground, water, moss, variation: the only method for these | published results: strong organic silhouettes, weak clean planes | n/a: the concept is flat colour |
| Reuse, automation, data | seeds and parameters as data; unlimited variants | as code, plus files | scripts and parameters as data; a library of variants | full | full | prompt or image per asset; consistency across a set is the weak point | as AI 3D |
| Determinism and the hash | seeded; presentation only, never hashed | files, unhashed | files, unhashed; pin the Blender version, since output can change between versions | seeded | yes | not reproducible across runs or versions: keep the files, not the prompt | as AI 3D |
| Download size | none (code) | files | files (about 10 KB gzip per tree; less with quantized attributes) | none | none | files, usually far larger before reduction | textures: forbidden on world surfaces today (Q23.6) |
| GPU cost | the triangles placed | the same | the same | none | measured above | dense meshes need reduction | n/a |
| Both backends | yes (measured) | yes | yes (loaded through the same renderer) | yes | yes (measured) | yes after export | n/a |
| Licence | ours | ours | Blender is GPL; its outputs are ours | ours | ours | per tool (4.4) | per tool |
| Prerequisites | none | a build step | Blender 5.3 (installed), a loader | none | none | downloads or accounts (question 1) | Q23.6 would need to change |

### 4.4 AI generation tools (researched; not run)

Sources: the tools' own pages and comparisons (listed at the end of this part). Most comparisons are published by the
vendors themselves, so the table marks what is a vendor's claim.

| Tool | Runs where | Licence and cost | What the sources say about fit |
|---|---|---|---|
| TRELLIS.2 (Microsoft) | local; Apple Silicon through community Metal or MLX ports (needs full Xcode to compile kernels; 32 GB memory recommended) | MIT for the code and weights; some bundled components (DINOv3, a background remover) carry their own terms | strong organic shapes; dense meshes that need reduction; 15–35 min per asset on Apple Silicon by one project's unmeasured estimate |
| Hunyuan3D 2.x (Tencent) | local; Apple Silicon through an MLX port | Tencent community licence: not valid in the EU, the UK or South Korea; commercial use by request and at Tencent's discretion for 2.1 | as TRELLIS.2; about 9 min per asset (unmeasured estimate) |
| Stable Fast 3D (Stability) | local; Apple Silicon (MPS) | Stability community licence: free under US $1M annual revenue; gated download (an account) | fast, low detail; aimed at quick props |
| Meshy | cloud | paid tiers from about US $20 a month; terms per plan | a low-poly mode; vendor's own comparison ranks others ahead on topology |
| Tripo | cloud | paid tiers | a low-poly mode (500–20,000 faces); called the best "stylized / hand-painted" look in one hands-on test |
| Rodin (Hyper3D) | cloud | about US $29–30 a month (sources differ) | the highest geometric fidelity; the densest meshes, the most cleanup |
| Image generators (for textures or references) | local or cloud | per tool | painted textures would conflict with Q23.6 and with the concept's flat colour; useful for reference sheets |

Against the owner's criteria, from the sources: **fidelity** is best for organic hero shapes and worst for the concept's
broad clean planes and controlled faceting; **control** over silhouette and proportion is indirect (a prompt or an
image); **topology** is dense and triangulated and needs reduction (decimate or retopology) in every case; **UVs and
textures** come baked from the picture, which the concept's flat colour does not need; **editability** is good (every
tool exports `.glb` or `.obj`, which Blender opens); **consistency across a set** is the weakest point; **variants**
come from re-rolling, not from parameters; **reproducibility** is poor (keep the files); **hardware**: the local tools
need large downloads and Xcode on this Mac; **time** is minutes per asset plus cleanup; **licences** range from MIT to
territory-restricted.

**Where AI is most likely useful**, to be proved by a test: a base mass for one-off organic hero pieces (the great tree
with its roots and den, a root bridge) that a Blender script then reduces, re-facets and recolours to the kit's rules;
reference turnarounds of a concept object; a first pass at variants that the script normalises. **Where it is least
likely useful:** rocks, cliffs, plants and ground, where the samples already show the scripted methods reach the
shape language with full control.

**The practical test** the owner asked for, if approved (question 1): TRELLIS.2 and Hunyuan3D through a local Apple
Silicon pipeline; inputs: crops of the concept's great tree with its roots (picture 02) and one rock (picture 01);
compared with the Blender versions on the same frames, on faces, cleanup steps and time.

Sources: [openmeshy](https://github.com/grumpyburton/openmeshy), [AssetFurnace](https://github.com/Bingeljell/image-to-3dlab),
[TRELLIS.2 licence](https://huggingface.co/microsoft/TRELLIS.2-4B/blob/main/README.md),
[Hunyuan3D 2.1](https://huggingface.co/tencent/Hunyuan3D-2.1), [Stable Fast 3D](https://stability.ai/news/introducing-stable-fast-3d),
[Stability licence](https://stability.ai/license), [Meshy's comparison](https://www.meshy.ai/blog/best-ai-3d-agent),
[StraySpark comparison](https://www.strayspark.studio/blog/generative-3d-tools-comparison-meshy-rodin-tripo-csm-2026),
[Oryn comparison](https://oryn.dev/blog/meshy-vs-tripo), [Tripo on low-poly](https://www.tripo3d.ai/blog/best-rodin-alternatives-stylized-low-poly-mobile-assets).

### 4.5 The recommended method per asset family

Recommendations, not commitments: EA2's rounds test them.

| Family | Method | Why |
|---|---|---|
| Rocks, boulders, standing stones, cliff masses, ledge blocks | code generators with the plane-cut and bevel algorithm, seeded | G0b's convex parts (C1) are generators with seeds; the same parts can be the collider and the base of the drawn shape; no files; unlimited variants |
| Trees (flared trunk, leaf-cluster canopy), bushes, berry trees | Blender scripts: a library of variants with baked AO | closed organic masses and fused joins; AO bake |
| The great tree, its roots, the den, root arches and bridges | Blender scripts; AI as a possible base mass (if question 1's test proves it) | hero pieces; one-off shapes |
| Low plants: tufts, broad-leaf clumps, ferns, daisies, foxgloves, reeds, bamboo | Blender scripts for the meshes; code for placement (rules: where two things meet) | small meshes, instanced thousands of times |
| Logs, stumps, stick dams, nests, lean-tos, frames | Blender scripts (sticks are swept curves) | many small parts, one file each |
| Ground, paths, moss, banks | code: TSL shader with per-vertex weights | the only method |
| Water, streams, falls, splash | code: TSL shaders and code-made solids | the only method; animated |
| Far ruins (a small handful) | Blender scripts | few, far |

## 5. Sprite cohesion

### 5.1 Games that combine 2D sprites with 3D worlds

| Game or technique | What it does | What applies |
|---|---|---|
| HD-2D (Octopath Traveler, Triangle Strategy) | pixel sprites on cards in detailed 3D dioramas; directional and point lights tint the sprites; sprites cast soft shadows; strong depth of field (tilt-shift), bloom and vignette | scene light on the card and a real shadow; depth of field is a diorama device that blurs combat at range (rejected for a shooter) |
| Pokémon Black and White | low-poly world with pixel-art textures; sprites at 1:1 pixel scale near screen centre; a very low internal resolution | the world's texel density matched to the sprites'; the low resolution suits a fixed overhead camera, not a free 64° camera |
| Indie billboard games (80.lv "mixing 2D billboards and 3D environments") | atlas sprites, a top-down light map that tints sprites and carries cloud shadows, colour grading, bloom, vignette | light and shade on sprites from the world's own light |
| Deferred-lit sprite pipelines (HD-2D recreations) | hand-painted normal maps on sprites; screen-space contact shadows | contact shadows ground a card; normal maps on pixel art look poor unless hand-painted (not available for 1,000-species art) |

### 5.2 The owner's nine points, tested on the gameplay-like camera

Frames: docs/environment-art/sprites/contact.jpg (one Charmander frame, chase camera at 64°, the code vignette; crops at
1:1). One technique at a time against "change nothing" (today: an unlit card and a blob shadow).

| Point | Tested | Finding | Recommendation |
|---|---|---|---|
| Lighting, shading and colour integration | `lit`: the card is tinted by 72 % key light (warm) and 28 % sky ambient (cool), the tint normalised to luminance 1.0, so in full sun the sprite keeps its brightness | measured on the sprite's pixels against `flat`: R ×1.005, G ×0.995, B ×1.021, so in sun the colours stay as drawn within about 2 % with a faint cool lean, too small to see; it does not yet darken in shade, because the card does not read the shadow map, and that is where its value lies | **adopt**, and make it take shade too (F190) |
| Sprite resolution, scale and filtering | `pixel` (the frame at 1/3 resolution, upscaled without filtering) and `texel` (a value speckle on the ground at the sprite's 1/16 m grid) | at this distance one sprite texel covers about 13 screen pixels; a 1/3 world is still four times finer and only blurs the world's edges. Because both shrink with distance, the ratio holds only on a texel grid in the world, not on the screen. The speckle unifies the grain but fights the concept's smooth painted ground | keep today's nearest filtering and the sprites' scale; **do not** pixelate the world; the texel speckle is an option for the owner to see, not recommended |
| Shadows and contact with surfaces | `cast` (the card's own pixel silhouette casts a real shadow) and `full` (lit + cast + a soft contact darkening under the feet) | the real shadow grounds the sprite better than the blob: on the path it is at about 0.43 of the unshadowed brightness, against about 0.86 for today's grey oval (median luminance, c-cast against c-lit and c-flat; measured by the reviewer); the contact darkening is not visible in the frames (near the feet at most about 7 % darker in 20 × 10-pixel cells, c-full against c-cast; a likely fault in the sample's falloff), so it is untested; the shadow needs a double-sided shadow pass (a front-facing card is culled from the sun's view) and a sun-facing copy so it does not swing with the camera | **adopt** the cast shadow; try the contact darkening again in EA2; keep the blob only where the shadow map does not reach |
| Camera perspective and depth perception | the chase camera at 64° | depth reads from overlap, the shadow and the ground's variation; nothing in the sprite itself carries depth | no sprite change; the world must give depth (composition) |
| Environmental texture detail and hierarchy | the vignette | the concept's world is broad flat colour; the sprite is the most detailed thing on screen, which suits a hero | keep world surfaces low in detail near play |
| Outlines, rim light and readability | `outline` (a white keyline) and `rim` (sun-side edge texels brightened) | the outline separates the sprite strongly but pastes it on, the opposite of cohesion; the rim read as a grey halo on pixel art | outline only as the readability fix Q18.6(c) names; rim rejected in this form |
| Atmospheric effects and post-processing | the scene's fog applies to the card (`fog = true`) | the card fades with the world at distance; no grading difference | keep; signals stay outside the grade (Q23 point 6) |
| Animation and combat effects | not tested in the vignette | the effect sprites are I2b's; a lit world asks for lit or emissive effects that read against it | EA2 checks effects against the new ground in play |
| Physically present, not pasted on | `full` against `flat` | the own shadow makes the sprite sit on the path (the tint and the contact plane add nothing visible in sun); the black outline is what still reads as "drawn" | the own shadow now; the light in shade in EA2 |

### 5.3 A fundamental difference, and the alternatives

**The sprites carry a black outline and their own baked top-left shading; the concept's world has neither.** Lighting
the card cannot remove the outline. This is visible in every crop. It is not a blocker: the concept's own style notes
count it a fault when a sprite is hard to pick out against the ground or the stone behind it (STYLE_NOTES §12, item
12), and the outline prevents that.

Alternatives, for the owner's consideration only (no change to D3 or the art direction without approval):
1. **Keep the outline** (recommended): it is readability, and the world can meet the sprite halfway with lighting and
   shadow.
2. **Tint the outline toward the sprite's darkest colour, or the scene's shadow colour**, at render time. The canon
   colours inside stay; only the outline pixels change. Q18.6(c) says canon sprite colours are never altered, so this
   needs the owner's ruling.
3. **Fewer black pixels by distance**: thin the outline at range. Costly to make look right; not tried.

## 6. The production approach

### 6.1 The pipeline

1. **Specification as data.** Each asset family is a record in `src/rules/` (the art kit, 6.2): its generator, its
   parameters, its budget, its palette roles, its placement rules. Records are presentation; they are never hashed.
2. **Generation.** Code generators (rocks, cliffs, ground, water) run at build or load. Blender scripts (trees, plants,
   roots, sticks, ruins) run offline from a repository script, with a pinned Blender version and seeds, and write one
   file per family with every variant inside.
3. **Files.** The Blender outputs are committed and copied to `dist/art/env/`, content-hashed like A1's art and fetched
   at load. They never enter `dist/index.html`. Their attributes are quantized (16-bit positions, 8-bit normals and AO)
   before shipping; the spike's 32-bit files are 2–4 times larger than needed (estimate, to measure in EA2).
4. **Loading.** Either three's glTF loader (47,870 B minified in the three side file, measured) or a small binary mesh
   format with a loader of our own (a few hundred lines). D10 choice for EA2, by measured size and load time.
5. **The presentation record** (WORLDGEN3D Q23; `presentAuthored`) gains asset ids and seeded placements per dressing
   instance. The renderer draws them as instanced meshes, as it draws dressing today.
6. **Collision never comes from the visual mesh.** A gameplay-tier piece is a proxy of convex parts (G0b C1); its drawn
   shape is the visual asset fitted to the parts within the tolerance, checked by the phantom-cover lint. Visual-only
   pieces have no collider and obey the decoration rules (R6) unless G0b's review changes them.

### 6.2 The art kit (asset families the concept needs)

| Family | Variants (first estimate) | Triangles each (sample measure) | Notes |
|---|---|---|---|
| Boulders and rocks, small to large, with shoulders | 12 shapes × seeds | 80–150 (Blender rocks: 103 average) | some with claw marks or cracks (G1c's wear marks, sparse) |
| Standing stones, cracked standing rock | 3 | 100–200 | |
| Cliff masses and ledge blocks with grass lips | 8 | 150–300 | stacked in bands |
| Stepping stones, flat slabs, stone ring stones | 6 | 20–60 | |
| Trees: flared trunk + leaf-cluster canopy | 6 | 400–1,500 | the samples' 376 is too coarse for leaf clusters |
| Berry tree, berry bush, broad-leaf bush | 3 each | 200–600 | red dots as vertex colour |
| Bamboo stand | 3 | 300–800 | |
| The great tree with roots and den | 1 | 5,000–15,000 | hero piece |
| Roots, root arches, root bridges | 4 | 300–1,200 | |
| Logs, stumps (pale cut ends, ring strokes) | 4 | 60–200 | |
| Low plants: tufts, broad-leaf clumps, ferns, daisies, foxgloves, reeds | 4 each | 8–60 | instanced |
| Pokémon-made: twig nests, stick dams, lean-tos, frames, hanging charms | 2 each | 100–600 | |
| Far ruins: pillars, an arch | 3 | 100–400 | a small handful, far (owner) |
| Far mountains and clouds | 3 | backdrop | |

### 6.3 The material system

Extend I2a's one world material family (WORLDGEN3D Q18.2 as superseded by Q23); it stays one shading model:
- **Ambient occlusion** as a per-vertex attribute that scales the ambient term (as the samples do). Assets carry it
  from Blender's bake; ground and placement AO is baked at build in Node (not in the browser: 4.3–5.8 s measured).
- **A lit-top tint**: up-facing faces lean toward the material's lit colour (the rock sheet's peach tops), a paint term
  beside facet tone.
- **World-space variation**: two low-frequency code-made fields that shift value and hue within a role (the ground's
  painterly patches; Q23.6 allows code-made patterns).
- **Blend weights** for the ground: grass, dirt, moss and bank as per-vertex weights, with a noise-broken edge.
- **Moss on up-facing parts** of rocks and roots: a top treatment added to Q23.3's closed list.
- **Leaf wrap or translucency** for canopies: light reaching the shadow side of leaf clusters.
- The liquid kind gains the rock foam rings, ripple arcs and the bed pattern.

**Against `storybook` (SB, D11):** this is the `lowpoly` profile's family with new terms; `storybook` stays its own
task. The terms are parameters, so `storybook` can use them too. Nothing here asks to change D11.

### 6.4 Lighting and atmosphere

- Keep one sun at 11:00 with its 2048² map over ±40 m (3.9 cm a texel): fine enough for crisp shadows and for the
  sprite's own shadow.
- Ambient occlusion as above.
- **Dappled shade comes from real canopies over play**, which the layout must place (composition), not from a texture.
- A smooth sky gradient in place of six bands, with chunky flat-bottomed clouds as backdrop geometry.
- Aerial perspective: the existing fog curve toward the sky's low blue, tuned on the new layout's distances.
- Water as 6.3. The waterfall's foot as solid splash shapes (STYLE_NOTES §10), plus the planned mist emitter (F152).

### 6.5 Composition rules (proposed; the restrictions they meet are G0b's to review)

1. Every gameplay frame holds a near, a middle and a far plane: a frame-edge element near (a rock, a plant clump, a
   canopy), the play space in the middle, a monumental shape far.
2. Plants and small rocks gather where two surfaces meet; open ground stays open (the concept's clearings).
3. Paths are continuous worn ground between places.
4. Object scale runs from pebble to monument within one view.
5. Water sits against rock: pools under cliffs, streams in stepped beds.
6. Canopies stand over parts of the play space, for shade and framing.
7. Stations become habitat features (D25 item 4; G1d).

The recorded restrictions these rules meet, for G0b's review (this study decides none):

| Rule | Restriction | Where it is reviewed |
|---|---|---|
| 1, 4 (monuments near play) | camera keep-out 9.30 m; R9 combat room size | G0b question 5; F138 |
| 2 (plants at edges), 6 (canopies) | R6 decoration ≤ 0.23 m near bodies; R7 tall vegetation must be a gameplay kind | G0b question 4 (tall grass as a screen) |
| natural rocks, roots, arches | R5 proxies of 1–4 boxes; R4 rectangles | G0b question 1 |
| natural cover heights | R1 the cover ladder | G0b question 2 |
| gaps between natural rocks | R3 gap rungs | G0b question 3 |
| 5 (water shapes) | R11 level rectangles | G0b question 6 |
| 3 (paths) | worn ground 2 m clear of stations | G1c's own rule; G1d |
| undercut banks, den mouths | R10 no overhangs in terrain | G0b (C1 parts; SDF caves later, Q4) |

### 6.6 Visual geometry and gameplay collision

- The collider is the proxy (G0b C1 parts). The visual asset is fitted to it.
- The tolerance (0.10 m; kit 0.05 m) and the phantom-cover lint guard the fit. A visual asset that cannot fit is
  either a gameplay kind with its own parts or stays visual-only below the decoration limit.
- Foliage that hides a Pokémon must be a `screen` volume in the sim (G0b question 4), or it is phantom concealment
  (Q15.8).
- VISION section "Environments": each material state looks like what it is. Assets that can burn, freeze or break need
  a visual per state (G0b C5 states); the kit records which families have states.

### 6.7 Readability

- Rerun every lint on the new binding: top against side, affordance, roster camouflage, phantom cover, phantom
  concealment, dressing faults and the signal check on both backends (F158).
- New risks to watch: dense plants near bodies (concealment), lime grass behind yellow and green Pokémon, warm dirt
  behind orange ones (Charmander was the worst pair at 36 %), the Pokémon now lit and shadowed (the camouflage lint
  must use the lit sprite colours).
- The signals stay outside grading and fog (Q23 point 6); nothing in this proposal touches them.

### 6.8 Performance

- Headroom measured today: 1.67–2.34 ms of the 4.0 ms p95 budget (G1c's runs).
- The samples bound the techniques: shadows about 0.35–0.45 ms at 64,000 triangles; the ground and water shaders and
  AO fit inside a 1.0 ms median frame.
- Not yet validated, and not to be assumed (D25 item 5): the full kit at the range's density with S2's crowd. EA2
  measures it with `tools/s2perf.mjs` at WebGL 2, 1080p, on every round, against the 4.0 ms budget and the triangle
  budgets.

## 7. The test scene plan (EA2)

### 7.1 The section

**The pool basin**, from pictures 04, 02, 07 and 09: a deep pool under a cliff band 5–6 m high with a waterfall; a
stream that steps down twice with a stick dam; the great tree's roots on one side with the den and a root arch over the
path; a dirt path along the pool; rocks of every size, stepping stones in the water; bushes, a bamboo stand, a berry
tree, foxgloves; a low terrace of ledges for elevation.

It covers the owner's checklist (EA2 row): terrain, elevation and natural formations (the cliff band, the terrace, the
stepped stream); rocks, vegetation, trees, roots and water (all present); materials, lighting, shadows and atmosphere
(stone, bark, leaves, dirt, moss, water; the canopy's shade; the fall's splash; distance haze over the basin); palette
and detail; the Pokémon (targets and the player on paths, rocks and the shore); readability and depth; movement,
combat and effects (a fight around the pool, cover on rocks, a jump over the stream).

### 7.2 The map

- A separate authored map with its own address, `?mesh=grove` (name to confirm in the EA2 brief), playable with the
  gameplay camera, the controls, combat and range targets. The training range does not change.
- About 48 × 48 m of play space with the cliffs and the backdrop around it.
- **The collision question** (question 3): natural rocks, roots and the arch need colliders that follow the drawn shape,
  which is G0b's first step (C1). Without it, the scene keeps box proxies and its rocks stay blocky.

### 7.3 The evaluation method (docs/looksheet/README.md)

1. **Pass marks committed before any capture**: the STYLE_NOTES "What to call wrong in a frame" list, the readability
   lints, the GPU budget, the triangle budgets, and a written comparison per pose.
2. **Fixed poses** from the gameplay camera, matched to pictures 04, 02, 07 and 09 (four tuning poses), with
   Charmander, Tynamo and Hariyama.
3. **Hold-out poses**: two poses never tuned against (from pictures 05 and 06's viewpoint types), captured only at the
   end of each round.
4. **Side by side**: a contact sheet per round with each concept picture beside its pose.
5. **A written discrepancy list per round**, by the ten areas of part 3, each item classed and either fixed or carried.
6. **Play**: the owner moves and fights in the scene; feel notes are recorded (VISION; D20).
7. **The owner's approval is the only success.** A round that passes every mark is "ready for the owner", not done.

## 8. An outline of the art standards (EA3 writes them from the approved benchmark)

1. The shape language: faces per object size, bevel widths, top tilts, leans, symmetry rules, chunky minimums.
2. The palette: each material's lit, middle and shadow colours; the warm-cool rule; saturation limits; value steps
   between neighbours.
3. The material parameters: the family's terms per role (AO strength, lit-top tint, variation, moss, wrap).
4. The asset families: generator, variant count, triangle budget, wear marks, states, collision kind.
5. The composition rules (6.5) and density figures per area type.
6. Lighting and atmosphere values per map.
7. Pokémon integration values (lit share, shadow, contact).
8. Readability: the lints and their thresholds.
9. Performance: the frame and triangle budgets per area.
10. The pipeline: tool versions, scripts, file formats, review steps.

## 9. What applies from the owner's references

| Reference | What it says | What applies here |
|---|---|---|
| [Turning 2D concept art into a painterly 3D world](https://80.lv/articles/turning-2d-concept-art-into-a-detailed-painterly-3d-world) | blockout first for composition and scale; mid-poly modular assets from Blender; reusable procedural materials with brush-stroke variation; foreground, middle and background with detail falling off with distance; the focal point gets the most contrast and complexity; fog cards soften busy areas | composition before assets (part 3's main finding); variation as procedural material terms; detail hierarchy by distance |
| [Studying a hand-painted stylized environment](https://80.lv/articles/004adk-studying-a-hand-painted-stylized-environment) | stylization comes mainly from deforming simple shapes; a whole scene of about 13,000 triangles; light direction guides colour; pieces checked side by side for proportion | low triangle counts are enough; shape before detail; a side-by-side kit sheet for proportions (EA3) |
| [Riot: better living through materials](https://www.riotgames.com/en/news/better-living-through-materials) | a material bundles its whole render state, built once, referenced by name; materials are data, cloned with changes; effects must serve gameplay clarity and run on any hardware | the kit and the material terms as data in `src/rules/`; one material family, cloned per role |
| [Riot: environment art](https://www.riotgames.com/en/artedu/environment-art) | the environment communicates combat and non-combat areas and points of interest; artists work with designers; every decision is a trade-off for the intended experience | stations as habitat features that still read (G1d); readability lints stay gates |
| [The stages of environment art](https://80.lv/articles/the-stages-of-environment-art-in-gamedev) | brief, key art and layouts, blockout, proxies accurate to concepts, production concepts, final assets, set dressing, lighting passes reacting to feedback | the order EA1 → EA2 → EA3 follows it: the range is at "blockout"; EA2 is proxies and final assets for one section; lighting is tuned per round |

## 10. Prerequisites and permissions

| Item | Status | Cost |
|---|---|---|
| Blender 5.3.0 | installed (owner's approval, 2026-12-02) | free; GPL for the tool, the outputs are ours |
| A loader for asset files | three's glTF loader (in the three package) or our own format | 47,870 B minified in the three side file, or a few hundred lines of our own |
| A Node step for build-time AO | none to install | build time |
| Pinning Blender's version for reproducible outputs | to record in EA2 | none |
| AI practical test: full Xcode (Metal kernels), Python environments, model weights | **not done; needs approval** (question 1) | tens of gigabytes of downloads; a free Hugging Face account for gated models; hours |
| Paid AI services | not used; not recommended now | US $20–30 a month each |
| External assets (asset stores) | not used | none |

## 11. The owner's questions

Recommended option first. Each says what it costs.

**1. Try the free AI model makers on your Mac?**

You asked for a hands-on test if a free tool can run on your Mac. Two can (one from Microsoft, one from Tencent), but
they need a big download first. Example test: I give each a crop of the great tree with its roots from your concept,
and compare what comes out with the Blender version on the same game camera.
- **A (recommended): not now; test them in the test scene for the great tree only.** Why: rocks, plants, ground and
  water already work without AI, so the test scene can start; the great tree is where AI is most likely to help.
  Cost: none now.
- **B: download and test now.** Cost: tens of gigabytes (a large Apple developer tool plus the models), a free account
  on a model website for one of them, and several hours.
- **C: leave AI out.** Cost: hero pieces like the great tree are made by script only, which may take more rounds.

*For the record:* part 4.4; TRELLIS.2 (MIT), Hunyuan3D (territory-restricted licence), Stable Fast 3D (gated, free
under US $1M revenue); full Xcode.

**2. How should Pokémon sit in the painted world?**

Today Charmander looks pasted on: equally bright in sun and shade, with a grey oval under it. In the frames, with its
own shadow on the ground (the shape of its pixels, not an oval), it looks like it stands on the path, and its colours
in sunlight stay as drawn. The other half of the idea is that it gets darker in shade, under a tree or a cliff, as the
world does; the frames do not show that yet, and it would be built and checked in the test scene.
- **A (recommended): its own shadow now, and darker in shade, built in the test scene.** Why: the shadow is the
  strongest effect in the frames, with no change to the art. Cost: about a day in the test scene; a small extra cost per frame, measured there.
- **B: keep today's look.** Cost: none; the Pokémon keep looking pasted on.
- **C: A, plus a white outline.** Cost: easier to see, but it looks more like a sticker.

*For the record:* part 5.2; ROADMAP F190; the outline tint (part 5.3) is not asked: it changes how the sprites look and
would need its own decision.

**3. The test scene's rocks and roots: wait for collision that matches their shape?**

The concept's rocks lean and overhang, and roots arch over paths. Today the game can only make blocky rocks, because
what you bump into must match what you see. The shape system the natural environments study proposed fixes that.
- **A (recommended): build the test scene after the shape system's first step.** Why: the rocks and roots can then look
  like the concept and still block exactly where they are drawn. Cost: the test scene starts after about 3–4 days of
  shape-system work, which needs your answer to that study's first question.
- **B: build the test scene now with today's blocks under the shapes.** Cost: rocks stay blocky and roots cannot arch
  over the path, so the scene can judge colour, light, plants and water but not the rock and root shapes; those are
  redone later.
- **Decide later**: the asset work (trees, plants, materials, water) can start either way.

*For the record:* G0b question 1 (C1, R5, F157); part 7.2.

**4. Which part of the concept should the test scene be?**

- **A (recommended): the pool basin** (pictures 04, 02, 07, 09): the pool under a waterfall, the great tree's roots and
  den, a root arch over the path, stepped streams with a dam. Why: it holds every item on your list in one place.
  Cost: the largest scene of the three; it needs water shapes (that study's question 6).
- **B: the central clearing** (picture 05). Cost: less water and fewer roots; easier to build.
- **C: the terraces** (picture 06). Cost: mostly stone; weak on water and vegetation.

### The owner's answers (2026-12-03)

All four: option A. The owner's words, as given:

1. **AI-assisted asset generation: A.** "Defer practical AI generation tests until EA2. Do not exclude AI-assisted
   workflows or commit to a specific production method prematurely. Investigate AI-assisted generation where it could
   provide meaningful advantages over procedural or scripted Blender workflows, particularly for complex organic assets
   such as the great tree and its root system. Before making large downloads, provide the expected storage
   requirements, dependencies, hardware requirements, licensing conditions and proposed evaluation method. Select the
   production method for each asset category based on comparative results."
2. **Pokémon visual integration: A.** "Implement sprite-shaped cast shadows and investigate environmental lighting and
   shading for Pokémon. Preserve the original sprite artwork, outlines, colours, pixel resolution and filtering.
   Environmental lighting may affect their rendered appearance, but it must not unnecessarily compromise Pokémon
   identification, visibility or combat readability. Make the relevant lighting, shading and shadow parameters
   data-driven and configurable so that we can test and compare different treatments."
3. **Natural geometry and collision: A.** "Implement the necessary natural-shape collision foundation before
   integrating rocks, roots and other complex natural formations into the playable test scene. Gameplay-relevant
   collision geometry must correspond closely enough to visual geometry that players can reliably predict physical
   interactions from the appearance of environmental objects. Use simplified collision geometry where appropriate for
   performance, provided it preserves the intended gameplay interactions. Independent asset generation, material
   development and other work that does not depend on the collision system can proceed in parallel."
4. **Test scene: A.** "Build the pool basin as the test scene. Treat it as a playable vertical slice of the intended
   environment rather than a static visual demonstration. Use it to evaluate visual fidelity, environmental
   composition, asset quality, Pokémon integration, movement, traversal, collision, cover, combat, camera behaviour,
   readability and performance together. Prioritize reusable, modular, data-driven environmental systems and asset
   families rather than solutions specific to this scene. Identify existing restrictions that prevent the intended
   environmental design. Investigate why those restrictions exist and whether better solutions can preserve their
   underlying gameplay and technical requirements. Do not preserve arbitrary restrictions merely because they already
   exist. Do not remove necessary gameplay safeguards simply to improve visual fidelity. Keep the existing training
   range unchanged during this investigation. Use the approved test scene to establish the benchmark for future
   environment production and art standards. Do not consider the test scene successful solely because its technical
   checks pass. It must also satisfy the intended visual direction and gameplay experience."

Not yet decided by these answers, for `/design` when it writes EA2's briefs: answer 3 bears on G0b's question 1 (one
shared shape system; marked costly to undo, for a grilling), and answer 4 on G0b's questions 2–6 (the restrictions the
pool basin meets, part 6.5). Answer 2 is the work F190 names.

## 12. Method notes, decided without asking, found not fixed

**Method notes.**
- Frames: Apple M3 Max, Chrome's new headless mode (`channel: 'chromium'`, real GPU), 1280 × 720, JPEG 85–86; the game
  frames from a private build of `main` 79fbd99 + AR (76748fa); the HUD hidden by a style rule (the map-name banner
  stays in a few frames).
- GPU times from `WebGPURenderer` timestamp queries over 400 frames; one machine; the S2 crowd is not in the vignette.
- The samples' palette is STYLE_NOTES §1, slightly deepened for the light rig; it is not a proposed binding.

- Spike-only method choices (they ship nothing): the frames use their own poses (docs/environment-art/poses.json) and
  a capture tool on the spike (`tools/ea1cap.mjs`), not G1c's, because the brief asked for poses matched to the
  paintings; the samples run on a standalone page on the game's renderer, not behind a dev flag in the game, because
  the brief scoped samples, not a test scene; the Blender outputs are 32-bit and unquantized, enough to measure the
  method (EA2 measures quantization).

**Decided without asking (D10).** None: the study changed no shipped code, contract or baseline.

**Found, not fixed.**
- **F190** The Pokémon cards ignore shadow and ambient light: a Pokémon in a cliff's or a canopy's shadow draws as
  bright as in the sun (src/render/three/billboard.ts takes the key light's colour and the lamp channel only). For EA2
  (question 2).
- Sprite cards cast no shadow unless the shadow pass draws both sides: noted for whoever builds question 2's answer
  (part 5.2), not a fault in the game (it draws blob shadows).

## Frames and files

| What | Where |
|---|---|
| The gap analysis | docs/environment-art/gap/contact.jpg (each frame beside it; poses in docs/environment-art/poses.json) |
| The method samples | docs/environment-art/samples/contact.jpg |
| Sprite cohesion | docs/environment-art/sprites/contact.jpg |
| The sample page, Blender script, capture tools | spike branch `spike/ea1-environment-art`: `spike/ea1/`, `tools/ea1cap.mjs`, `tools/ea1sheet.mjs` |
| Timings | `spike/ea1/reports/*.json` on the spike (each capture run's page report: GPU times, AO bake, load times, counts) |
