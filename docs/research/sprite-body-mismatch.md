# Sprite, movement body and hit shape mismatch: research report

Research for the owner's brief of 2026-12-19 ("Investigate a mismatch between sprite artwork, movement collision, and hit
detection"). Written on branch `research/sprite-body-mismatch` off `main` 4aab869. No game code, test, script or existing
doc was changed. This is a research record, not a decision: every recommendation below needs the owner's go.

## Summary

The reported 1.1–3.8× figure is real: it is exactly the range of the heroes' measured sprite outline (idle and walk, all
eight directions) over their movement footprint. Across all 240 species with art, the median is 2.00× and 120 species
are at 2× or more. Better collision shapes cannot remove the slicing. A camera-facing card sweeps a disc as wide as its
half-width when the camera turns. No collision shape avoids that disc unless it is as wide as the sprite, and then a
Large hero becomes about 2.8 m wide and an Extra Large one about 3.5 m, against 3.0–3.7 m doors. A shape that follows
the card would depend on each viewer's camera, which breaks requirement 4. The slicing is therefore a rendering problem,
and so is the related leak through thin cover. TW1's depth pull fixes oblique views. A top-down model of the shader rule
shows three limits. It leaves 15–35 % of the card width cut when the camera looks along the wall. Its effect shrinks with
distance, so enemies seen at 6–15 m are cut almost as much as with no pull. Behind thin cover (0.15–0.3 m) it lets
14–36 % of the card width show through at 20–60° views.

**Recommendation.** Keep the bodies and the pixel art. Change only the card's depth rule, in the renderer. Inside the
body's width, a pixel takes the depth of the front of the body's cylinder. Outside it, a pixel takes the occlusion of
the body's edge at the same height, so a wall beside the body never hides a wing, and a wall that hides the body's edge
also hides the wing beyond it. In the same model this rule removes all slicing and all leaks in every tested case. It
is render-only, so replay hashes cannot move. Separately, and only if the owner wants shots to agree with the art, fit a
view-independent hit shape per species from the sprite's eight directions: an ellipse oriented on the Pokémon's facing.
It matches the drawn width with a 3–4 % median error, against 27–28 % for today's cylinder, and is the same for every
viewer. That second step is a gameplay change, because it enlarges hit areas (median radius about 1.3× today's).

## Method note

- **Code read** (worktree at 4aab869): `src/render/three/billboard.ts` (the card shader, `cardNodes`),
  `src/render/renderer.ts` (`cardPull`), `src/rules/framing.ts` (`FRAMING.cardDepth`), `src/rules/sizing.ts`,
  `src/rules/defaults.ts` (size, nav and controller rules), `src/sim/spatial.ts` (hit cylinders),
  `scripts/lib/silhouette.ts`, `src/render/airfeet.ts`, `src/render/three/passes.ts`; docs SIZING, RENDER3D ("Cards at
  the body's front", "Feet on the surface"), VISIBILITY, anatomy-lint, tasks TW1 and TW1-R, the ROADMAP TW rows, the
  2026-12-17 test-ground playtest.
- **Measured** with scratch scripts that import the game's own outline measurement (`scripts/lib/silhouette.ts`, the
  numbers the camera rig uses) and sizing functions. They are kept outside the repo, in
  `/private/tmp/claude-501/s/647732623058/scratchpad/`. Each number below names its command.
- **Modelled, not measured in the game:** the card-against-wall geometry. It is a top-down 2D model of the card shader's
  vertex rule. It assumes walls taller than the Pokémon and an opaque card from edge to edge, which is the worst case.
  It does not use the real map geometry or a real render. Step 5 gives the harness that would measure the same
  quantities in the game.
- **Not measured:** any GPU cost, any frame. No browser was opened and no build was made (the brief forbade both).
  Every cost below is an estimate and says how to measure it.
- **Sources:** web search, plus page fetches where they worked. The doomwiki.org page returned HTTP 403, so the Doom
  claims rest on search snippets of Doomworld and doomwiki pages. Ryan Brucks' octahedral-impostor post did not load
  (the fetch returned only a tag list), so impostor claims cite secondary implementations. Claims from memory that could
  not be checked are marked **unverified**.
- **The brief was cut off** after Step 3A ("Use it when you understand the problem but competing ..."). Steps 3B, 4 and
  5 below follow the brief's stated intent: develop the untried combinations, score them against the five requirements,
  recommend, then plan the validation.
- **Labels.** **Established** means documented, shipped or published, and the claim cites its source. **Speculative**
  means this report's proposal. **Measured** means a number from a command in this repo. **Modelled** means a number
  from the top-down model.

## Step 1: First principles

### 1.1 Assumptions in the problem statement, questioned

1. *"The sprite is 1.1–3.8× wider than the body."* **Measured, and confirmed.** The heroes' outline half-width over the
   footprint runs from 1.11 (Togetic) to 3.80 (Dugtrio). That is the brief's range exactly. The figure depends on what
   "wider" means, as the table shows. The outline is the largest reach over idle and walk and all eight directions. In
   any one frame, a viewer sees one direction row. The idle front frame is narrower, at a 1.46× median.
2. *"The movement body is clear of the wall."* True by construction. The Rapier controller keeps a 0.01 m skin
   (`src/rules/defaults.ts:51-52`). A body can still stand 1 cm from a wall while its card reaches 0.5–3.5 m sideways.
3. *"Correct occlusion versus unwanted clipping" assumes a ground truth.* A billboard has no volume beyond the body, so
   "correct" needs a definition. This report uses the owner's: **a solid hides a part of the picture when it stands
   between the camera and the body, and never only because it stands beside the body.** Operationally: a card pixel
   should be hidden exactly when the line from the camera to the body point at the same height, at the same sideways
   offset clamped to the body's width, is blocked. Section 2 calls this the reference.
4. *"The renderer already moves sprite depth toward the camera."* True (TW1, `src/render/three/billboard.ts:74-79`,
   `src/render/renderer.ts:885-890`). The pull is the footprint radius, at most half the distance to the eye. The shader
   moves every corner along its own line of sight by the same share of its distance, `pull / anchor distance`, capped
   at 0.9. Two consequences follow, and the TW1 record does not state either. (a) The share is `r / D`, so the pull
   matters less the farther the Pokémon is. (b) Every pixel moves forward by the same amount, including pixels outside
   the body, where nothing stands to be "the front of the body".
5. *"Damage areas should agree with the visible Pokémon."* The visible Pokémon depends on the viewer, because the
   direction row is chosen from facing minus camera yaw (`src/render/renderer.ts:761`). "Agree" must therefore mean
   agreement with a view-independent summary of the art, or requirement 4 breaks.
6. *"Full-sprite collision" and "draw over walls" as fixes.* Both are evaluated in Steps 2–4. The first fails
   requirements 1 and 4. The second fails requirement 3.

### 1.2 Fundamental requirements, restated as testable properties

- **R1 movement:** collision bodies stay the class footprints, or within the nav width groups (radius 0.5 / 0.7 / 0.9 m,
  `src/rules/defaults.ts:127-137`) and the 3.0–3.7 m doors (`src/rules/defaults.ts:588`).
- **R2 damage:** the hit shape's horizontal extent per direction is close to the drawn half-span per direction.
- **R3 occlusion:** no slice, meaning no pixel hidden while its reference is visible. No leak, meaning no pixel visible
  while its reference is hidden.
- **R4 invariance:** every gameplay quantity is a function of sim state only, never of a viewer's camera.
- **R5 cost:** per-frame GPU cost inside the GPU gate (WebGL 2 p95 ≤ 4.0 ms at 1080p with 50 Pokémon, `CLAUDE.md`).
  Sim cost inside the perf-sim gate (p95 0.197 ms at 50). Per-species authoring is automatic or a short review.

### 1.3 Possible causes of the clipping, and the evidence that separates them

| Cause | Mechanism | Evidence that would show it |
|---|---|---|
| Body sizing (width mismatch) | The picture claims a wider creature than the body. Any part of the picture past `r` can stand inside a wall the body touches. | Slicing that stays at the grazing angle (camera looking along the wall) whatever the depth rule. Slicing that scales with `h/r`. |
| Billboard geometry | The card turns with the camera. A wall beside the body crosses the card when `h·|cos φ| > r`, where φ is the angle between the card plane and the wall normal. The crossing is largest when the camera looks along the wall. | Slicing that varies with camera yaw for a fixed body pose, and is zero with the wall behind the body. |
| Depth handling | Which depth the crossing pixels get: the axis (no pull), TW1's constant pull, or something else. | Slicing that changes with the pull at mid angles (30–75°). Slicing that grows with distance at a fixed angle, because the share is `r/D`. Leaks behind cover. |
| Combination | All three together. | All of the above. |

**Measured evidence.** Command: `npx tsx /private/tmp/claude-501/s/647732623058/scratchpad/widths.mts`, run from the
worktree. It covers 240 species with art (non-authored), 58 of them heroes (`PROTOTYPE`). Footprint is
`partnerFootprint` for heroes and `footprintOf(sp, 1)` otherwise.

| Ratio (half-width ÷ footprint radius) | All species: min / p10 / median / p90 / max | Heroes: min / median / max |
|---|---|---|
| Idle, front-facing frame | 0.51 / 0.96 / 1.46 / 2.03 / 2.92 | 0.51 / 1.52 / 2.21 |
| Idle, widest direction row | 0.69 / 1.13 / 1.78 / 2.51 / 4.98 | 0.96 / 1.79 / 3.51 |
| Outline (idle + walk, 8 rows; what `logrest.ts` and the camera use) | 0.78 / 1.29 / **2.00** / 2.79 / 4.98 | **1.11 / 2.05 / 3.80** |
| Widest frame of any gameplay clip (incl. attack) | 0.94 / 1.86 / 2.48 / 3.48 / 4.98 | 1.53 / 2.57 / 4.61 |
| Outline ÷ hurt radius (not footprint) | 0.69 / 1.13 / 1.81 / 2.64 / 4.57 | 0.77 / 1.78 / 3.57 |
| Widest row ÷ narrowest row (idle) | 1.00 / 1.14 / 1.36 / 1.88 / 3.25 | 1.00 / 1.33 / 2.80 |

More results from the same run:

- By class, outline ÷ footprint has a median of 1.51 for Tiny, 1.69 for Small, 2.11 for Medium, 2.08 for Large and
  2.38 for Extra Large.
- 120 of 240 species are at 2× or more, 13 at 3× or more, and 7 at 3.5× or more.
- The extremes are Guzzlord 4.98, Cetitan 4.50, Gouging Fire 4.49, Eternatus 3.97 and Dugtrio 3.80. Then come the heroes
  Avalugg 3.51 and Quilava 3.48: the brief's "about 3.5×".
- The overhang in metres (outline minus footprint) has a median of 0.48 m and a p90 of 1.22 m.

Opaque pixels sit beyond the footprint, in the idle frame 0 of each row, counting both sides. Command:
`npx tsx /private/tmp/claude-501/s/647732623058/scratchpad/opaque.mts`.

- All species: a median of 14 % of the opaque pixels (p90 34 %), and 23 % in the widest row.
- Heroes: a median of 18 % (p90 29 %).
- Highest: Quilava 49 % (68 % in its widest row), Avalugg 47 %, Venusaur 41 %, Dugtrio 39 %.

A wall on one side can hide only that side's share. This is the most a wall beside the body can slice at a grazing
angle.

**Modelled evidence: the card against a wall.** Command:
`node /private/tmp/claude-501/s/647732623058/scratchpad/cardwall.mjs`.

- The body touches a straight wall (Case A), the camera is at horizontal distance D and yaw α (0° looks at the wall past
  the body, 90° looks along it).
- Four depth rules are compared: `axis` (no pull), `pull_r` (TW1 today), `pull_h` (pull by the drawn half-width:
  "draw over walls") and `clamp` (the proposal in Step 3).
- Numbers are the share of card width hidden. In Case A all of it is unwanted.

| Case A, share of card width hidden | α 45° | α 60° | α 75° | α 90° |
|---|---|---|---|---|
| Large-like (r 0.66, h 1.40), D 2 m: axis / TW1 / pull h / clamp | 16 / 0 / 0 / 0 % | 22 / 0 / 0 / 0 % | 25 / 4 / 0 / 0 % | 26 / 14 / 2 / 0 % |
| same, D 6 m | 16 / 0 / 0 / 0 % | 22 / 4 / 0 / 0 % | 25 / 15 / 0 / 0 % | 26 / 23 / 19 / 0 % |
| same, D 15 m | 16 / 0 / 0 / 0 % | 22 / 7 / 0 / 0 % | 25 / 17 / 8 / 0 % | 26 / 25 / 24 / 0 % |
| Quilava-like (r 0.46, h 1.60, 3.5×), D 15 m | 29 / 14 / 0 / 0 % | 33 / 24 / 0 / 0 % | 35 / 30 / 18 / 0 % | 35 / 35 / 34 / 0 % |
| Feraligatr (r 0.88, h 1.77), D 6 m | 14 / 0 / 0 / 0 % | 21 / 0 / 0 / 0 % | 24 / 12 / 0 / 0 % | 25 / 21 / 14 / 0 % |

What separates the causes:

1. **Depth handling is part of the cause.** At 45–60°, the axis depth slices 14–33 % and TW1's pull slices 0–24 %.
2. **The width mismatch is the irreducible part.** At 90°, the pulled point slides along the wall. No forward pull of
   the same share removes the slice unless the share approaches 1, which is drawing over everything. The slice is then
   about `(h − r) / 2h`, which is 26 % for a 2× sprite and 35 % for a 3.5× sprite.
3. **Distance is a hidden factor.** TW1's share is `r/D`. At 15 m (another player's Pokémon in a fight), TW1 removes
   almost nothing at 75–90°. TW1's own frames put the hero 2 cm from a wall with the lens near the wall, so D was small
   (`docs/tasks/TW1.md:197-199`, `:227-228`). They tested the case where the pull works best.

**Modelled evidence: a regression behind thin cover.** Commands: `cardwall.mjs` (Case B, cover 0.6 m thick) and
`node /private/tmp/claude-501/s/647732623058/scratchpad/cardwall_thin.mjs` (0.15 and 0.3 m). A body hugs the far face of
a cover wall, and the camera is on the other side. Every visible card pixel is a leak through cover.

| Case B, share of card width visible through the cover | α 20° | α 30° | α 45° | α 60° |
|---|---|---|---|---|
| Large, cover 0.15 m, D 10: axis / TW1 | 0 / 28 % | 0 / 31 % | 9 / 31 % | 16 / 28 % |
| Medium 3.5×, cover 0.15 m, D 10: axis / TW1 | 0 / 32 % | 11 / 35 % | 23 / 36 % | 28 / 35 % |
| Large, cover 0.3 m, D 10: axis / TW1 | 0 / 11 % | 0 / 20 % | 1 / 23 % | 10 / 22 % |
| Large, cover 0.6 m, D 8: axis / TW1 / pull h | 0 / 0 / 56 % | 0 / 0 / 45 % | 0 / 6 / 33 % | 0 / 8 / 22 % |

The flat card already pokes through cover at oblique views when it is wider than the body ("axis" column). TW1's
uniform pull moves the wing pixels' depth in front of thin cover, so more of the card shows. A player behind a fence or
a plank with an enemy hugging it could see that enemy's side through it. That is an information leak in a shooter, not
only a look problem. "Draw over walls" (`pull_h`) shows 100 % of the card head-on through 0.6 m of cover. The
generator's slabs are at least 0.6 m (`rules.gen.slab`, `src/rules/defaults.ts:584`). Thin cover comes from props and
the shape kit. None of this was captured in a frame (see Step 5).

**Corners** (Case C in `cardwall.mjs`: a wall end beside the body, camera orbiting at 3 and 10 m). TW1 has a mean
slice of 2–10 % over the orbit and a worst case of 25–35 %. Its worst leak is up to 36 % at some angles. The clamp
rule's worst slice is 0 %, and its worst leak is 6 %. That run used TW1's constant inner pull. The cylinder inner depth
of Step 3B removed such leaks in Case B, but the corner case was not re-run with it.

**The earlier session's probe** found that hidden card samples come from ground-level solids beside the body, not from
the body. That fits this analysis: the solids that slice are the ones beside the body. It was not re-run.

**Conclusion of Step 1:** the cause is a **combination**.

- The width mismatch is the necessary condition (no mismatch, no slice).
- The billboard geometry decides when the slice happens: it peaks with the camera along the wall.
- The depth rule decides how much survives at mid angles, at range, and behind thin cover.

## Step 2: General Morphological Analysis

### 2.1 Parameters and options

| Parameter | Options |
|---|---|
| P1 Movement shape | (a) class capsule, today · (b) per-species capsule = drawn half-width · (c) per-species capsule = idle front half-width · (d) facing-oriented compound capsules · (e) a separate wall-only "presence" radius (soft standoff in the sim) · (f) render-only standoff (the card drawn pushed off the wall) |
| P2 Hit shape | (a) class cylinder, today · (b) per-species fitted cylinder · (c) facing-oriented ellipse or two capsules · (d) height profile (stacked discs) · (e) per-viewer sprite alpha test (shooter's view) · (f) max over the 8 directions (a disc of the widest reach) |
| P3 Sprite geometry | (a) flat cylindrical billboard at the axis, today · (b) spherical billboard · (c) card bent into a few vertical strips with per-column depth · (d) depth layers or slices · (e) voxel extrusion or mesh · (f) octahedral impostor · (g) card shifted or squashed near walls |
| P4 Depth handling | (a) axis depth · (b) constant pull, today · (c) pull = drawn half-width · (d) per-pixel cylinder depth · (e) edge-column occlusion (clamp) · (f) depth sprite (per-pixel depth map) · (g) no depth test · (h) stencil or second pass showing hidden parts as a silhouette (x-ray) |
| P5 Asset preprocessing | (a) none · (b) per-species outline numbers (exist: `scripts/lib/silhouette.ts`, anatomy lint) · (c) per-row widths turned into hit-shape data · (d) generated depth maps (silhouette inflation) · (e) voxel models · (f) drawn-width cap per species (scale or width normalisation) |
| P6 Camera | (a) as today · (b) keep-out that avoids grazing views · (c) dissolve walls near the lens (exists, `docs/CAMERA.md`) |

### 2.2 Combinations removed, with the reason

- P1(b) or (c) with any option: a Large hero becomes 2.0–2.8 m wide and an Extra Large one up to 3.5 m. That is beyond
  the nav width groups and close to or above the 3.0–3.7 m doors. It breaks R1.
- P1(d) driven by the viewer's direction row: breaks R4 (Q4 below).
- P2(e), the per-viewer alpha test, under any rule where a target's hittable volume must be the same for every viewer:
  breaks R4. It survives only as a "favour the shooter" variant (Step 3B).
- P4(c) or (g), drawing over walls: leaks the full card through cover head-on (Case B). Breaks R3.
- P3(e) or (f) combined with the "keep the pixel art" preference: a voxel model or an impostor replaces or re-bakes the
  art. Kept only as the architectural alternative.
- P4(f) depth sprites alone: true per-pixel depth puts the wing inside the wall, where it is then correctly hidden. That
  is the slice again (contradiction C5).

### 2.3 Output A: contradictions (to Step 3A)

- **C1.** The body must be as wide as the sprite (no wall crossing) and as narrow as the class footprint (passages).
- **C2.** The card's depth must be far forward (a wall beside it does not hide it) and not forward (thin cover in front
  still hides it).
- **C3.** The hit shape must match what the shooter sees (R2) and must be the same for every viewer (R4).
- **C4.** More 3D fidelity (depth maps, voxels, impostors) against authoring and runtime cost and the art preference
  (R5).
- **C5.** True volume makes the wing-in-wall hiding *correct*, so more depth realism means more slicing.
- **C6.** Larger hit areas that match the art (R2) against today's balance, and the question whether a wing seen past
  cover is hittable when shots stop at walls (TW4).
- **C7.** Per-direction shapes are accurate, but the drawn width jumps at each 45° row change (a median of 1.36×
  between the widest and narrowest rows). A shape that follows the rows would pop.

### 2.4 Output B: untried workable combinations (to Step 3B and Step 4)

- **W1.** P1(a) + P3(a) + P4(d+e): the class capsule, the flat card, depth by body cylinder inside and edge-column
  occlusion outside. Render-only.
- **W2.** W1 + P2(c) + P5(c): adds the view-independent facing-oriented hit ellipse from preprocessed row widths.
- **W3.** P1(f) + P4(b): render-only push-out of the card from walls, with today's pull.
- **W4.** P3(c) + P4(d): the card bent into strips by vertex pull alone. A cheap partial W1 with no depth texture.
- **W5.** P5(f): cap the drawn half-width at about 2.5× the footprint for outliers. An asset or scale change.
- **W6.** P3(e/f) + P1(d) + P2(c): the architectural route, with voxel or impostor Pokémon and real 3D volume.
- **W7.** P4(h) added to any of these: show the wing that a wall hides as a silhouette. The x-ray already exists for the
  own Pokémon (`creatureMaterial`, `GreaterDepth`).

## Step 3A: TRIZ on each contradiction

Each entry names the contradiction type and the inventive principles used. Principle numbers are Altshuller's 40
principles. **Unverified:** from memory, and their numbering was not checked against a source in this session.

- **C1 (physical contradiction: the body is wide and narrow).** Separation **between system levels**: the sim body stays
  narrow, and only the presentation behaves as if the creature were "wide but compressible". Separation **by
  condition**: wide only against walls (presence radius, P1(e)), narrow against passages. The second still changes
  movement (a body stands off walls by up to 1 m), so it fails R1 in corridors. **Result:** solve C1 at the presentation
  level (W1, W3), not in the sim. *Speculative.*
- **C2 (physical: depth forward and not forward).** Separation **in space**, with segmentation (#1) and local quality
  (#3). Inside the body's width the depth is the body's own front: the cylinder, not a constant. Outside it, the
  decision is made at the body's edge, not along the pixel's own ray. Separation **by condition**: "is the body's edge
  at this height seen from the camera?" decides the wing. An intermediary (#24): the body proxy stands in for the
  missing 3D wing. **Result:** the clamp rule (W1). The model shows it removes the C2 conflict entirely in Cases A–C.
  *Speculative.*
- **C3 (technical: accuracy against invariance).** Taking out (#2) the view-dependent part: build the hit shape from
  something every viewer shares, the Pokémon's facing (sim state). Another dimension (#17): orient the shape. Prior
  action (#10): compute it offline from the eight rows. **Result:** a facing-oriented ellipse (W2). *Speculative,
  measured fit below.*
- **C4 (technical: fidelity against cost).** Copying (#26) and cheap short-lived objects (#27): approximate volume by a
  few vertex columns (W4) or a generated depth map, rather than authored 3D. **Result:** W4 as the cheap first step,
  voxels only as the far option.
- **C5 (physical: volume needed for intersections, harmful against walls).** Separation in space: volume only inside the
  body's cylinder (W1's inner rule), flat outside. **Result:** folded into W1.
- **C6 (technical: hit agreement against balance).** Partial or excessive action (#16): a larger hit shape with balance
  re-tuned through the existing per-class radius rules. Or a graded zone, where hits on the outer band count for less.
  **Result:** an owner decision. Report the numbers, do not decide. *Speculative.*
- **C7 (technical: per-row accuracy against popping).** Dynamics (#15) and continuity: an ellipse is continuous in the
  angle, so it does not pop with the rows. **Result:** W2 uses the ellipse, not per-row shapes.

## Step 3B: Developing the untried combinations, with analogies

**W1, edge-column occlusion with cylinder depth (Speculative).** Each card pixel has a sideways offset `s` (its card x
in metres, which the shader has: `lx` in `cardNodes`) and a height `y`.

- **Inside (|s| ≤ r):** pull the pixel by `√(r² − s²)`, the front of the body cylinder at that offset, instead of TW1's
  constant `r`.
- **Outside (|s| > r):** the pixel is hidden exactly when the world hides the body's edge point at `(sign(s)·r, y)` on
  the axis plane. The shader projects that point to the screen, reads the world-only depth there, and compares.

Results in the model (`node /private/tmp/claude-501/s/647732623058/scratchpad/cardwall2.mjs`):

- Slice 0 % in Case A at 60–90° and 3–10 m.
- Leak 0 % behind cover 0.15, 0.3 and 0.6 m at 20–60°.
- With TW1's constant inner pull the clamp still leaked up to 36 % behind 0.15 m cover. The cylinder depth is what
  removes that.

Basis:

- Reading the scene's depth in a fragment shader to decide a particle's visibility is the established soft-particles
  technique (**Established**: NVIDIA, *Soft Particles* whitepaper, 2007,
  https://developer.download.nvidia.com/whitepapers/2007/SDK10/SoftParticles_hi.pdf; GPU Gems 3 ch. 23,
  https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-23-high-speed-screen-particles).
- three.js TSL exposes the viewport depth as a node (**Established**: `ViewportDepthTextureNode`,
  https://threejs.org/docs/pages/ViewportDepthTextureNode.html; `ViewportDepthNode`,
  https://threejs.org/docs/pages/ViewportDepthNode.html).
- The cards need the *world's* depth without other cards. The repo already composes the own silhouette from a second
  depth (`src/render/three/passes.ts:158-165`) and records that "a pass costs about 1 ms on WebGPU at 1080p, measured
  2026-12-02" (`src/render/three/passes.ts:129-131`).
- **Unverified:** whether three's viewport depth copy can be taken between the world and the cards inside one pass.
  That decides whether W1 costs a depth copy or a pass. A spike settles it.

Known limits:

- A thin pole standing in front of a wing, but not in front of the body, will not hide the wing.
- The vertical analogue (a deck or tunnel ceiling below the sprite's top) needs the same clamp in height: the drawn top
  is a median 1.32× the sim height (`docs/anatomy-lint.md` summary), and headroom uses the sim height.
- At exactly 90° the wall face is edge-on at the edge column. Sample slightly inside the edge (for example 0.9 r) for
  depth precision.

**W4, strips by vertex pull alone (Speculative).** Split the quad into 5–7 vertical strips. Give each vertex column the
pull `√(r² − clamp(s, −r, r)²)`, and the largest share the camera distance allows for columns past `r`. That needs no
depth texture and no fragment depth (TW1 rejected a fragment depth because the shadow pass reads it:
`docs/tasks/TW1.md:222-226`). It fixes oblique leaks better than TW1, but it cannot fix the 90° case: no depth along the
pixel's ray can. Use it as a fallback if W1's pass is too costly.

**W3, render-only push-out (Speculative).** Each frame, probe sideways along the card's right axis from the body with
the render side's world raycast (`src/render/rigworld.ts:110` shows the render side already raycasts the world). Shift
the drawn card away from the wall by up to `h − r`. This needs no GPU work. But the shift is large (median 0.48 m, p90
1.22 m by the measured overhang), it moves the picture off the ring and hit cylinder (R2), and it shakes as the camera
turns. Rejected as the main fix. A small capped shift (for example ≤ 0.1 m) could hide z-fighting only.

**W2, facing-oriented hit ellipse (Speculative design, measured fit).** For each species, take the idle frame 0 of each
row. Row k is seen from 45k° off the facing. Its half-span `(l + r)/2` is the creature's half-extent across that view.
Fit `a` (along the facing) as the mean of rows 2 and 6 (side views) and `b` (across) as the mean of rows 0 and 4 (front
and back). The shape's half-extent seen from angle θ is `√(a² sin²θ + b² cos²θ)`. Results
(`npx tsx /private/tmp/claude-501/s/647732623058/scratchpad/hitfit.mts`; error = mean |shape − drawn| ÷ drawn over the
8 rows):

| Hit shape | All 240: median / p90 error | Heroes: median / p90 |
|---|---|---|
| Today's hurt cylinder | 28 % / 50 % | 27 % / 50 % |
| Fitted cylinder (mean of the 8 rows) | 8 % / 18 % | 7 % / 15 % |
| Facing-oriented ellipse | **4 % / 8 %** | **3 % / 7 %** |

The fitted cylinder's radius is a median 1.31× today's hurt radius (p10 0.84, p90 1.92).

Notes on W2:

- Both fitted shapes are view-independent. The ellipse uses `E.facing` / `P.facing` (sim state, `src/sim/types.ts:183`;
  the renderer derives the row from it, `src/render/renderer.ts:761`).
- If facing does not enter the state hash today, it must once it decides hits.
- The sim must not read the art (`docs/anatomy-lint.md:3`). The fitted numbers would be generated into a rules table by
  the content build, the way the anatomy table is data.
- Spatial hits are cylinder Minkowski sums (`src/sim/spatial.ts:11-16`). An ellipse needs a new exact test, or an
  approximation by two capsules along the facing.
- Cost estimate: a few more flops per candidate after the grid broad phase. Measure with
  `npx tsx scripts/perf-sim.ts 50 mesh:range --aim --repeat 3 --gate` (baseline p95 0.197 ms).
- The half-span is the frame's bounding box, so sparse wings and tails make it generous. A per-height profile (P2(d))
  would tighten it at more data per species.

**Analogies from shipped games and engines.**

- **Doom (Established, via search snippets).** Sprites have a single depth and are clipped by wall segments nearer than
  the sprite. Players have long reported parts of sprites cut where "part of the sprite pokes into the sides of a hole
  when it is wider than its hitbox". That is the same width mismatch. The suggested fix was padding the sprite so the
  monster sits centred, so that "little bits cannot stick out" past the clipping check: in effect, clipping decided at a
  wider proxy (doomwiki "Sprites improperly clipped" talk page,
  https://doomwiki.org/wiki/Talk:Sprites_improperly_clipped; Doomworld thread, https://www.doomworld.com/forum/post/1006637).
  The page itself returned HTTP 403, so the snippet wording is unverified in full.
- **GZDoom (Established).** Its hardware renderer cannot draw sprites over the floor as the software renderer did, so
  `gl_spriteclip` (Never / Smart / Always / Smarter) moves sprites upward instead. That is the same family as TW1-R's
  `edgeLift` (https://www.zdoom.org/wiki/OpenGL_options). Users report thin-wall clipping in its "forced perspective"
  mode (https://forum.zdoom.org/viewtopic.php?p=1107835).
- **HD-2D, Octopath Traveler II (Established).** Characters are 2D pixel sprites "like thin paper" in 3D backgrounds.
  The developers describe how far the camera could rotate "without compromising graphical fidelity" (UE developer
  interview,
  https://www.unrealengine.com/en-US/developer-interviews/octopath-traveler-ii-builds-a-bigger-bolder-world-in-its-stunning-hd-2d-style).
  Their answer partly constrains the camera, which a free third-person shooter cannot do.
- **Unreal Paper2D (Established).** Sprite collision is preprocessed from alpha (tight bounding box, shrink-wrapped) and
  extruded by a "Collision Thickness" for 3D physics
  (https://dev.epicgames.com/documentation/en-us/unreal-engine/paper-2d-sprite-collision-in-unreal-engine). For a
  camera-facing card that extruded slab turns with the camera, so it cannot be a gameplay body here (R4). The
  preprocessing idea transfers to W2.
- **Depth sprites (Established).** "2D images that provide an additional z-value at each pixel for depth testing". The
  fragment shader replaces the quad's z with the texture's (GPU Gems 2 ch. 15.1.3,
  https://developer.nvidia.com/gpugems/gpugems2/part-ii-shading-lighting-and-shadows/chapter-15-blueprint-rendering-and-sketchy).
- **Octahedral impostors (Established, secondary sources).** Bake a mesh from many directions and write depth, so they
  intersect correctly (meep engine README,
  https://unpkg.com/@woosh/meep-engine@2.124.2/src/engine/graphics/impostors/octahedral/README.md; three.js forum
  implementation, https://discourse.threejs.org/t/octahedral-impostors-for-three-js/80318). They need a 3D source
  model. This roster has 8-direction pixel sprites only.
- **Billboard positioning problems (Established, developer blog).** A sprite game's developer notes that rotated
  billboard sprites "appear to be taller or shorter" and cause positioning problems against 3D objects
  (https://www.patreon.com/posts/15903174).
- **Engines' "draw on top" switches (Established).** Godot's `SpriteBase3D.no_depth_test` "disables the depth test, so
  this object is drawn on top of all others"
  (https://docs.godotengine.org/en/stable/classes/class_spritebase3d.html). three.js has `Material.depthTest`,
  `depthWrite`, `polygonOffset` and `renderOrder` (https://threejs.org/docs/pages/Material.html). These are the "draw
  over walls" family, which fails R3 (Case B, `pull_h`).
- **Rapier's controller (Established).** It accepts any Rapier shape, recommends a cuboid, ball or capsule, and keeps a
  small offset gap (https://rapier.rs/docs/user_guides/javascript/character_controller). A per-species compound body is
  possible but discouraged, and it does not address the card (Q1).

## Step 4: Evaluation and recommendation

Scores run from 1 (fails) to 5 (fully meets). The reason sits beside each score where it is not obvious.

| Candidate | R1 movement | R2 damage | R3 occlusion | R4 same for all viewers | R5 cost and authoring | Notes |
|---|---|---|---|---|---|---|
| Today (class capsule, TW1 pull) | 5 | 2 (cylinder error 28 %) | 2 (A: up to 35 % slice at grazing and range; B: up to 36 % leak behind thin cover) | 5 | 5 | the baseline |
| Wider per-species capsule (P1b) | 1 (2.8–3.5 m bodies) | 3 | 3 (fixes beside-wall slicing only at the cost of movement) | 5 | 3 (nav groups and maps change) | rejected |
| Wall-only presence radius (P1e) | 2 (bodies stand off walls up to ~1 m, corridors narrow) | 2 | 3 | 5 | 3 | rejected |
| Render-only push-out (W3) | 5 | 2 (picture moves off the hit body) | 3 | 5 | 4 | small capped shift at most |
| Draw over walls (`pull_h`, no depth test) | 5 | 2 | 1 (100 % leak head-on) | 5 | 5 | rejected |
| **Edge-column occlusion + cylinder depth (W1)** | 5 | 2 | **5 in the model** (0 slice, 0 leak in A–C); a pole in front of a wing is the known gap | 5 (render-only) | 4 (one depth read per card pixel plus a world depth: copy or pass, about 1 ms if a pass; to measure) | **recommended, stage 1** |
| Strip mesh with vertex pulls (W4) | 5 | 2 | 3 (fixes oblique leaks, not the 90° slice) | 5 | 5 | fallback if W1's pass is too costly |
| **Facing-oriented hit ellipse (W2)** | 5 | **4** (3–4 % median error) | n/a | 5 | 4 (generated data, a new exact test) | **recommended, stage 2, owner's call** |
| Fitted hit cylinder (P2b) | 5 | 3 (7–8 %) | n/a | 5 | 5 | simpler stage 2 |
| Per-viewer alpha hit test (P2e) | 5 | 5 for the shooter | n/a | 2 (the target's volume depends on the shooter's angle; the sim must read art or a pose) | 2 | only as "favour the shooter" |
| Depth sprites (generated depth) | 5 | 2 | 3 (logs and ground better; wing-in-wall slices "correctly") | 5 | 2 (8 rows × frames of depth, fragment depth) | not for this problem |
| Voxel or impostor Pokémon (W6) | 5 with a matching body | 4 | 4 (true volume; the art must match the body or it slices) | 5 | 1 (per-species 3D asset work, look changes) | architectural option only |
| Drawn-width cap for outliers (W5) | 5 | 3 | 3 (reduces h/r; slicing remains, smaller) | 5 | 4 (a scale rule, owner look review) | complement for the 13 species ≥ 3× |
| Camera keep-out of grazing views (P6b) | 5 | n/a | 2 (only the own camera; other players' views unaffected) | 5 | 4 | does not help the opponent's view |

**Narrowing.** Only W1 meets R3 without costing R1 or R4, and it is the only candidate that also fixes the
thin-cover leak. W2 is the only candidate that meets R2 while keeping R4. They are independent: W1 is presentation and
W2 is gameplay.

**Staged plan (smallest change first).**

1. **Stage 0, measure in the game (no behaviour change).** Build the harness in Step 5 on the card shader's CPU twin
   (`tests/feetsurface.test.ts` already probes it) with real map geometry. Confirm or refute the model's Cases A–C with
   real sprites, real walls and real camera distances. Capture frames of the three named situations below. If the
   in-game slice at grazing angles at 10 m is under about 5 % of opaque pixels, stop: the problem is smaller than the
   model says.
2. **Stage 1a, cylinder inner depth by vertex columns (W4's inner part).** Replace the constant pull with
   `√(r² − s²)` for columns inside the body. This is render-only and needs no new pass. It removes the thin-cover leak
   for the body columns.
3. **Stage 1b, edge-column occlusion for the outer columns (W1).** Spike first: a world-only depth read in the card
   material (three's viewport depth copy, or the cards in a second pass composed by depth as the own silhouette is).
   Measure the GPU gate. Extend the clamp vertically for ceilings.
4. **Stage 2 (owner decision), view-independent hit shape.** Generate per-species ellipse (or fitted-cylinder) data at
   the content build. Use it for shots only, coordinated with TW4 ("the hit check matches what the crosshair is on").
   Movement footprints stay the class values. Replays move by design: re-record once with the reason (D8).
5. **Stage 3 (optional, owner's look call).** Review the 13 species at ≥ 3× outline over footprint (Guzzlord, Cetitan,
   Gouging Fire, Eternatus, Dugtrio, Onix, Avalugg, Quilava, Sizzlipede, Centiskorch, Stakataka, Dudunsparce, …) for a
   drawn-width cap or Wide normalisation (`rules.size.wideRatio`).

## Step 5: Validation plan

**Metrics (a new headless harness; Speculative design).** For each hero × each named site × camera yaw 0–355° in 5°
steps × distance {own follow distance, 8 m, 15 m} × 8 facings:

- Sample the card's opaque pixels (the real alpha, at the drawn scale, through the shader's CPU twin: `cardPoint` in
  `src/render/framing.ts` and the pull).
- For each sample, cast from the camera to the sample's depth point and to its reference point (Step 1.1 item 3) with
  the physics world (`WorldQuery.raycast`).
- **Slice share** = opaque samples hidden while their reference is visible, divided by opaque samples.
- **Leak share** = opaque samples visible while their reference is hidden.
- Report p50, p95, p99 and max, per site and per distance, for: axis, TW1 and the candidate.

**Named sites.**

- The shape test ground's slope south wall: TW1's `corner-wall` site.
- A wall corner on the range terrace.
- Cover pieces of each thickness the kit makes: thin props, 0.3 m and 0.6 m slabs.
- The log: TW1-R's feet marks must still hold.
- A deck or tunnel ceiling for the vertical case.
- Two Pokémon overlapping.

**Proposed pass marks** (to be agreed with the owner before tuning, per the visual-work rule "criteria before tuning"):

- Slice p99 ≤ 2 % of opaque pixels at every site and distance.
- Leak = 0 at cover ≥ 0.15 m.
- TW1-R's four feet marks unchanged.
- Open-ground frames pixel-identical to `main` (`tools/framecheck.mjs`).

**Visual tests.** Extend `tools/tw1frames.mjs` (headless) with these frame sets:

- `corner-wall` at yaw 60°, 75° and 90°, at the own camera and at 10 m from a second viewer. The second viewer is a
  capture camera on a target dummy, because the model says range is where TW1 fails.
- `cover-hug` at 30° and 45° behind thin cover.
- `ceiling`.
- A full-yaw sweep strip (one frame per 15°) for Quilava, Avalugg, Feraligatr and Togetic (the extremes).

The owner looks at the frames. Give the paths as `open <abs path>`.

**Determinism.** Stage 1 is render-only. `npx tsx scripts/checksum.ts all` must print every scenario "as recorded".
`tests/imports.test.ts` must stay green: no `three` in the sim. Stage 2 moves hashes by design. Each moved scenario is
re-recorded once with the reason, and `worldcheck` and `stuckwatch-mesh` must be unchanged, because footprints do not
change.

**Performance.**

- Stage 1: `node tools/gpugate.mjs` (WebGL 2 GPU p95 ≤ 4.0 ms at 1080p, 50 Pokémon), before and after. Measure on
  WebGPU too, since a pass costs about 1 ms there per `passes.ts:129-131`.
- Stage 2: `npx tsx scripts/perf-sim.ts 50 mesh:range --aim --repeat 3 --gate` against p95 0.197 ms, and the 500
  benchmark printed.

**What would falsify the recommendation.**

1. The in-game harness shows slicing at grazing angles under about 5 % at combat range. W1's complexity is then not
   justified: keep TW1 and do Stage 1a only.
2. W1 still slices or leaks above the marks in the game. Likely causes: sprite asymmetry (`l ≠ r`), the anchor offset,
   the lean or the stretch.
3. The world depth read costs more than the GPU gate allows.
4. The owner judges the wing drawn over the wall face beside the body (the W1 look at 45–75°) as wrong.

If 3 or 4 happens, fall back to W4 plus Stage 3 (narrower outliers), and accept residual grazing-angle slicing.

## Answers to the five questions

**Q1. What can better collision shapes solve, and what needs rendering or asset changes?**

Collision shapes can solve hit agreement (R2), provided the shape is view-independent. A facing-oriented ellipse fitted
offline from the eight rows matches the drawn width with a 3–4 % median error, against 28 % today. Collision shapes
cannot solve the slicing.

- The card sweeps a disc of radius h (median 2× the footprint) as the camera turns. A body that keeps that disc out of
  walls is 2.8–3.5 m wide for Large and Extra Large heroes, which breaks passages.
- A body that follows the card follows the viewer, which breaks R4.

The slicing at wall sides, the leak through thin cover and the vertical ceiling case are rendering problems. The
extreme outliers are an asset or scale question.

**Q2. What solutions exist, from small to architectural?**

From small to large:

- Tune TW1's pull (limited: it cannot fix the 90° case, and it worsens thin-cover leaks).
- A cylinder-shaped inner depth by vertex columns.
- Edge-column occlusion (a world depth read).
- A small render-only push-out.
- A drawn-width cap for outliers.
- Fitted view-independent hit shapes (cylinder or ellipse).
- Depth sprites from generated depth maps.
- Voxel or impostor Pokémon with matching compound bodies.

Camera-side measures help only the own view.

**Q3. Can preprocessing or a few species-specific primitives give a good accuracy-to-cost ratio?**

Yes, for hits.

- A per-species fitted cylinder cuts the width error from 28 % to 8 %.
- A facing-oriented ellipse cuts it to 4 %.
- Both come from data the repo already measures (`scripts/lib/silhouette.ts`).
- Authoring is zero beyond a review of outliers.
- Run time is a few flops per candidate after the grid.

For rendering, the only preprocessing needed is r (the body radius) and the card offsets the shader already has.
Per-direction primitive sets for movement are not worth it: they would pop at row changes (median 1.36×, max 3.25×
between rows), and movement must not depend on art.

**Q4. What limits come from camera-facing sprites having no true 3D volume?**

- The card has one depth plane, so any per-pixel depth is invented.
- Its world footprint depends on the viewer: a segment that sweeps a disc of radius h as the camera orbits.
- Each viewer sees a different direction row, so "the visible Pokémon" is not one shape.
- The eight rows quantise the shape: widths jump by a median 1.36× at row changes.
- Intersections with ground, logs and walls are straight lines, not contours.
- Giving the sprite true depth (depth sprites, voxels) makes the wing-in-wall hiding *correct*, so it increases
  slicing unless the body also widens.

The consequence: occlusion must be decided against a proxy (the body), not against the picture's own invented depth.

**Q5. Which approach is recommended, and what validates it?**

Keep the class footprints and the pixel art. First measure in the game (Stage 0). Then, render-only:

- the body-cylinder depth inside the body's width;
- edge-column occlusion outside it (W1), with W4 as the cheaper fallback.

As a separate owner decision, add a view-independent fitted hit shape (W2) for shots, coordinated with TW4. Validate
with:

- the slice and leak harness over yaw, distance, facing and named sites (p99 slice ≤ 2 %, zero leak at cover
  ≥ 0.15 m);
- frame sets at the named sites, including a 10 m second viewer;
- unchanged replays for Stage 1;
- the GPU gate and perf-sim gate.

The falsification conditions are listed at the end of Step 5.

## Measured numbers and their commands

All commands run from `/Users/kajanthkumar/Projects/vibecode/poke-watch-sprite-research`. The scripts live outside the
repo.

| Quantity | Command |
|---|---|
| Half-width ÷ footprint and ÷ hurt radius, per class, top species, all heroes | `npx tsx /private/tmp/claude-501/s/647732623058/scratchpad/widths.mts` (output: `.../scratchpad/widths.out`) |
| Opaque pixels beyond the footprint | `npx tsx /private/tmp/claude-501/s/647732623058/scratchpad/opaque.mts` |
| Hit-shape fit errors | `npx tsx /private/tmp/claude-501/s/647732623058/scratchpad/hitfit.mts` |
| Card-against-wall model, Cases A–C | `node /private/tmp/claude-501/s/647732623058/scratchpad/cardwall.mjs` |
| Thin-cover leak | `node /private/tmp/claude-501/s/647732623058/scratchpad/cardwall_thin.mjs` |
| Clamp rule with constant against cylinder inner depth | `node /private/tmp/claude-501/s/647732623058/scratchpad/cardwall2.mjs` |

## Sources

Repo (at 4aab869):

- `src/render/three/billboard.ts:74-79`
- `src/render/renderer.ts:885-890` and `:761`
- `src/rules/framing.ts:72-79`
- `src/rules/defaults.ts:51-52`, `:127-137`, `:584`, `:588`
- `src/sim/spatial.ts:11-16`
- `src/sim/types.ts:183`
- `src/render/three/passes.ts:129-131` and `:158-165`
- `src/render/rigworld.ts:110`
- `docs/SIZING.md:15` and `:79`
- `docs/RENDER3D.md:1023-1049`
- `docs/tasks/TW1.md:168-173`, `:197-199`, `:222-228`
- `docs/anatomy-lint.md:3`
- `docs/VISIBILITY.md`
- `docs/ROADMAP.md` TW1–TW9 rows

Web:

- NVIDIA, Soft Particles (2007): https://developer.download.nvidia.com/whitepapers/2007/SDK10/SoftParticles_hi.pdf
- GPU Gems 3, ch. 23, High-Speed, Off-Screen Particles: https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-23-high-speed-screen-particles
- GPU Gems 2, ch. 15, Blueprint Rendering and "Sketchy Drawings" (depth sprites, 15.1.3): https://developer.nvidia.com/gpugems/gpugems2/part-ii-shading-lighting-and-shadows/chapter-15-blueprint-rendering-and-sketchy
- three.js Material: https://threejs.org/docs/pages/Material.html
- three.js ViewportDepthTextureNode: https://threejs.org/docs/pages/ViewportDepthTextureNode.html
- three.js ViewportDepthNode: https://threejs.org/docs/pages/ViewportDepthNode.html
- Rapier character controller (JS): https://rapier.rs/docs/user_guides/javascript/character_controller
- Rapier issue #613 (offset applied to cast distance): https://github.com/dimforge/rapier/issues/613
- Godot SpriteBase3D: https://docs.godotengine.org/en/stable/classes/class_spritebase3d.html
- Unreal Paper2D sprite collision: https://dev.epicgames.com/documentation/en-us/unreal-engine/paper-2d-sprite-collision-in-unreal-engine
- Octopath Traveler II, UE developer interview: https://www.unrealengine.com/en-US/developer-interviews/octopath-traveler-ii-builds-a-bigger-bolder-world-in-its-stunning-hd-2d-style
- doomwiki, Talk: Sprites improperly clipped: https://doomwiki.org/wiki/Talk:Sprites_improperly_clipped (search snippet only; HTTP 403 on fetch)
- Doomworld thread on sprite clipping: https://www.doomworld.com/forum/post/1006637 (search snippet only)
- ZDoom wiki, OpenGL options (`gl_spriteclip`): https://www.zdoom.org/wiki/OpenGL_options
- ZDoom forum, OpenGL/Vulkan sprite clipping: https://forum.zdoom.org/viewtopic.php?p=1107835
- meep engine octahedral impostor README: https://unpkg.com/@woosh/meep-engine@2.124.2/src/engine/graphics/impostors/octahedral/README.md
- three.js forum, octahedral impostors: https://discourse.threejs.org/t/octahedral-impostors-for-three-js/80318
- "Sprites in a Model's World" (Starmancer developer): https://www.patreon.com/posts/15903174

**Unverified:**

- Altshuller's principle numbering (from memory).
- Whether three's viewport depth copy works between the world and the cards inside one pass.
- Ryan Brucks' original octahedral-impostor post (did not load).
- The full text of the Doom pages (snippets only).
- Whether partner and enemy facing are in today's state hash.
