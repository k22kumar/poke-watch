# VS: The vegetation's shadow cost

**Type:** production implementation (rendering performance: the sun's shadows), shown on the art bench. It ends with the
owner's review of every visible change on a sheet.

**Written:** 2026-12-04, main f9f785a.

**Assumes:** D42 item 4 (the owner's performance instruction); D44 (the owner's answers on this brief); D40 (the great
tree is the future map's central landmark); D12 (one time-of-day path; the queued cycle, TD); EA2a's card shadows and
oval (docs/RENDER3D.md "Pokémon in the world's light (EA2a)"; D10 items 38–42); the render budget (docs/RENDER3D.md
"Budgets", `src/rules/styles/budgets.ts`); the uncapped, interleaved measuring method (GT round 5, F253).

## Goal

The vegetation costs at most +0.6 ms of GPU time, and the frame stays within its budget under gameplay conditions. The
shadows keep their quality where play happens and on landmarks. The owner's words (2026-12-04, D42 item 4): "Evaluate
reusable, configurable shadow optimization methods that preserve visual quality, gameplay readability and consistent
lighting. Avoid indiscriminately disabling vegetation shadows or reducing geometry quality." D44 adds the method, the
cascades and the order of work.

Today: all the vegetation costs 1.85 ms (uncapped, 1080p, WebGL 2, the bench), and 1.54 ms of it appears only with
shadows on (F255). One sun shadow map (2048², PCF, radius 2, a ±40 m box that follows the player) serves the world, the
Pokémon cards and the vegetation (`src/render/three/view.ts`). The vegetation draws as one instanced batch per family,
variant and slot, with `frustumCulled = false` (`src/render/three/envassets.ts`). So every casting instance is drawn into
the shadow map each frame, also outside the shadow box. The 1.54 ms is not yet split between drawing the casters and
the shadow lookup in the vegetation's own pixels.

## Scope

Do the steps in this order. Measure each optimisation alone and in combination (D44).

1. **Instruments.**
   - Add dev parameters that turn casting and receiving on and off separately, per family class (the low plants, the
     tall families, the great tree's group, the world, the cards).
   - Report how many times the shadow map renders per frame, and the triangles and draw calls of the shadow pass.
   - Add a representative gameplay run to `tools/s2perf.mjs` or a tool beside it: a scripted camera walk on the bench
     through the trees, the meadow and the great tree's side, with the live crowd. Keep S2's orbit as the second run.
   - Report the GPU median, p95, p99 and maximum, and the frame interval's p95 and maximum. Record the load average
     with each run.
2. **Attribution.** Split the 1.54 ms into the caster pass, the lookup and filter in receivers, and any repeated
   shadow render, per family class. Measure the 3D range too: it has the canopy casters and no vegetation.
3. **The optimised baseline, with the existing single shadow map.** Optimisations that preserve visual quality come
   first (D44). For example:
   - cull casters to the shadow camera: spatial chunks for the instanced vegetation, or culling per instance;
   - cull the main view to its frustum (frustum culling only, never culling by distance);
   - a depth-only caster material where the full material runs in the shadow pass today;
   - a shadow box fitted to what the camera sees, stable under camera motion.
   Record the baseline: the frames, the cost and the frame-time tail.
4. **Shadow level of detail, if step 3 misses the target** (D44). Build it configurable, as data in `src/rules/`:
   - simplified caster geometry: a shadow-only proxy per family, made by the family's own script. The visible mesh
     keeps its full geometry;
   - adaptive filtering: the filter's quality chosen by the receiver's distance;
   - the detail level chosen by camera distance, projected screen size and visual importance, not by the arena's
     edges alone. Importance is data per family or placement. A landmark (the great tree's group) keeps full detail;
   - no visible popping, flicker or abrupt change while the camera moves: use hysteresis or a blended transition.
5. **Cascaded shadow maps** (D44), a configurable, reusable capability.
   - Evaluate two-, three- and four-cascade configurations against the optimised baseline of step 3.
   - Determine by profiling and visual comparison: the cascade count, the resolution, the split distances, the shadow
     distance, the filtering per cascade, and the caster level of detail per cascade.
   - Integrate the cascades with the optimisations of steps 3 and 4.
   - Do not assume cascades are faster (D44). Measure them.
   - Prevent visible cascade transitions, flicker, shimmer and unstable shadows while the camera moves. For example:
     texel snapping, bounds fitted to spheres, blend bands.
   - Keep compatibility with:
     - every Pokémon size (Falinks 0.5 m to the giants), and the cards' cast and receive nodes (EA2a);
     - every camera configuration: the 3D rig, the pitch envelope to ±89°, tight places;
     - every environment scale: the bench, the 3D range, a Hold map;
     - any sun direction (D12, TD). Check several `?tod=` hours.
   - Three.js 0.187 ships `CSMShadowNode` (`three/examples/jsm/csm/`). Use it, or build your own if it fails these
     requirements. Record the choice (D10).
6. **The oval's reach.** EA2a's oval stands in for a Pokémon's shadow beyond `ACTOR_LIGHT.shadowReach` (38 m), because
   the shadow box reaches 40 m. If the adopted shadow distance changes, derive the reach from the shadow configuration,
   not a second literal. A different switch distance is a visible change: show it on the sheet.
7. **Selection.** Compare the configurations by visual quality, median GPU frame time and worst-case frame time under
   the representative run. Adopt the configuration with the best demonstrated balance of visual quality, GPU cost and
   frame-time stability (D44). Keep only optimisations with a demonstrated performance gain and an acceptable visual
   trade-off. Remove the code of the ones not kept. Keep the kept ones' parameters as data.
8. **The sheet.** Write the marks before the frames (the look-sheet practice). The sheet holds:
   - fixed poses before and after: the meadow, the pond, under a canopy, the great tree's side, a Pokémon in shade,
     beyond the edge;
   - frame sequences under camera motion (an orbit, a walk, a pitch sweep) for popping, flicker, shimmer and cascade
     seams. Measure them: for example, the share of pixels on still ground whose shadow changes between frames while
     only the camera moves, against the baseline;
   - the cost table of every configuration measured.
   Show every visible change to the owner for approval before it becomes the default (D44). Until the owner approves,
   a visible change stays selectable by a dev parameter, and the default is the optimised baseline of step 3.

## Target (decided without asking, D10)

- All the vegetation against none: at most +0.6 ms GPU median, uncapped, 1920 × 1080, WebGL 2, the bench. This is
  EA2c's mark, measured by the method that holds (F253).
- The frame's GPU p95: at most 4.0 ms in every run of the representative gameplay run and of S2's orbit. Report the
  p99 and the maximum, and compare them with the baseline.
- The 3D range: no slower than today, paired and interleaved, within the noise of the method (about ±0.05 ms).
- A margin claim needs runs at a load average under 2. If the machine cannot reach that, say so and ask the owner for
  a quiet-machine window (F253).

## Out of scope

- Reducing the shadow update frequency, and cached or static shadow maps (D44: "Do not reduce shadow update frequency
  at this stage").
- Switching off the vegetation's shadows wholesale, and lowering the geometry of any visible mesh (D42).
- Culling or level of detail of visible geometry by distance (F248 beyond frustum culling: EA2f or a larger map).
- The great tree's look, colours, cel bands and ink (F251, F254), and any other colour or material work.
- The time-of-day cycle itself (TD). Compatibility with a moving sun is in scope.
- The sim, the world model, physics and navigation. No replay or `gameplayHash` may move.

## Records to read

- docs/RENDER3D.md: "Budgets", "Pass order", "Look values" (key light), "Pokémon in the world's light (EA2a)",
  "Environment art (EA2c)" and "The great tree (GT)", "Measuring", "Decided without asking (D10)" items 6 and 38–42.
- docs/looksheet/2026-12-03-great-tree/README.md "Frame time: the investigation", and its `perf/` folder (`runs.sh`,
  `perfstats.py`).
- docs/ROADMAP.md: D12, D40, D42, D44; F248, F252, F253, F255.
- Code: `src/render/three/view.ts` (the sun and its shadow), `src/render/three/envassets.ts` (the batches),
  `src/render/three/billboard.ts` (the cards' cast and receive nodes), `src/render/three/passes.ts`,
  `src/render/world3d/actorlists.ts` and `src/rules/actorlight.ts` (the oval), `src/rules/envart.ts` (`VEG_FAMILIES`,
  `castShadow`, `ENV_PLANTING`, `GREAT_TREE`), `src/rules/styles/budgets.ts`, `tools/s2perf.mjs`.
- docs/TESTING.md "Browsers": headless only. GPU runs use Chrome's new headless mode (`channel: 'chromium'`).

## Open questions

- **Decide now:** none. D44 answers the method, the cascades and the timing.
- **Can wait:**
  - the adopted configuration: the sheet decides it, and the default stays the optimised baseline until the owner
    approves;
  - the WebGPU backend's numbers: a diagnostic beside the WebGL 2 reference.
- **Needs the owner:** the sheet's visible changes, the motion sequences included; a quiet-machine window if one is
  needed for the margin claim.

## Gate profile

`render`. Also run, on the adopted configuration:
- `npx tsx scripts/signallint.ts` and `npx tsx scripts/toplint.ts --range`. The shadow changes the tones in shade.
- the checks of EA2a's sheet that read shadows: no self-shadow on a card, and the cast's shape.

## Stop conditions

- A method that needs a different renderer, shading language or backend default.
- Attribution shows that the cost is not mainly shadows, or that the method of F253 does not hold: report it before
  you optimise.
- A configuration breaks the cards' shadows (EA2a), the signal lint or the camouflage lint in full shade.
- The target cannot be met with an acceptable visual trade-off: stop, and report the best measured trade-offs.
- A visible change would become the default without the owner's approval.
- Any replay hash or `gameplayHash` moves.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md). On 2026-12-04 these were
F263 and D45.

Set the row to its end state on the branch.
