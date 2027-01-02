# G2a: River Gorge, the first generated match map: the layout (walk)

*2027-01-01 (D85): **stale, and the row is on hold** until stage 6, after a fight of one against one is fun.*

**Type:** production implementation (foundation). It ends "ready to play" for the owner's walk of River Gorge.

**Written:** 2026-12-06, main 1af5acd (`/design G2a brief`, the owner's answers recorded as D48).

**Assumes:**
- D48 (the owner's answers of 2026-12-06): this task starts after SH4's walk 3 and the owner's sign-off of the shape
  test ground; G2a is the first of two tasks and ends with the owner's walk; the river is real water with today's
  swimming.
- D9, D13 as amended by D48, D15, D25, D31 (items 2, 3, 5, 6 and 7), D32 (items 6 and 7), D46.
- docs/WORLDGEN3D.md Q1, Q5, Q7, Q11, Q12 (classes A and C), Q13 (items 1, 2 and 8), Q14, Q19.
- docs/SHAPES.md 3.5, 3.10 and 6, as built by SH1 to SH3, and SH4 as merged.
- docs/DESIGN.md rows "Hold" and "World generation".
- `/next-task` checks before it starts: the "World generation" row of docs/DESIGN.md records the owner's walk 3 and
  the sign-off of the shape test ground. Without both, this task does not start (D48 item 1).

## Goal

The generator lays out a whole match map by itself, from a recipe and a seed: River Gorge, layer 1 (the walking routes
and the river). The owner walks it before its judges are built on it.

The owner's words (2026-12-06), on the split: "Two tasks, walk after first". On the river: "Real water, today's
swimming". On the timing: "After walk 3 and sign-off".

The owner's long-term aim (D25): "a reusable procedural world-generation system capable of producing visually
cohesive, spatially rich, natural environments across different habitats." River Gorge is its first recipe, not a
one-off map.

## Scope

1. **Recipes as data** (Q14). Write the `Recipe` type and River Gorge's record, one file per recipe in
   `src/rules/recipes/`. Put the id unions of the closed registries (embedder, kit family, placement pattern, liquid,
   style) in `src/rules`, and their implementations as `Record<Id, Impl>` in `src/world`, so that a missing
   implementation fails the typecheck. Write `compile(recipe, rules, seed) → Requirements` with its resolution log
   (Q14.5, Q14.6), the knob table (`low | mid | high` to a target range and a threshold, Q14.4), and the hand-written
   `validateRecipe` (Q14.7), run in tests and as a dev-build assert. The species section stays empty (Q14e: nothing in
   the sim reads it, and layer 1 has no tertiary to serve).
2. **The Hold template as data** (Q11), apart from the recipe: five route roles per side, the three cross-link tiers,
   the objective node (role `objective`, mode kind `hold`, Q1(a)), the vertical arrival classes, the distances (the
   staging exit 33–47 m from the point, spawns at least 40 m apart, no approach beyond ±8 m of the objective floor),
   the rhythm (combat, transit, recovery pocket) and half-turn symmetry. Keep the template one of possible many: the
   vision's objectives are modular (docs/VISION.md 5.6, 14).
3. **`plan` and `check`** (Q1). `plan` turns (recipe, seed) into a zone graph. `check` (Tier 0) tests the template's
   roles, primaries node-disjoint between the staging exit and the objective entrance, no articulation node on required
   routes, at least 2 loops per side, retreat paths and rhythm. It computes the objective's betweenness share and
   reports it; the cap has no value yet (Q12.6; G2b calibrates it).
4. **`embed`** (Q1, Q5): River Gorge's embedder fits the zone graph into the gorge's landform (the floor, the benches
   on each wall, the rims, the river channel, the island).
   - Give the generator's own spaces polygon footprints and stacking by interval: the rest of F149. SH3's formed spaces
     are the precedent (docs/SHAPES.md 3.10).
   - Where one baseline route crosses over another or over the river, embed a bridge (Q5 stacking). Keep `layerOf` on
     the stacked parts (F234).
   - Plan the "over" and "under" tertiaries and reserve their envelopes. Nothing is built inside a reserved envelope, so
     layers 2 and 3 fill it without moving the baseline routes (Q11, Q14.10(c)).
   - Build side A and derive side B by the half-turn (negate x and z, Q11.8).
   - An embedder returns a typed failure, never a degraded layout, and never relaxes an edge requirement (Q1(c)).
5. **Geometry from the shape system** (D31 item 1, D32):
   - Build the gorge walls, benches, terraces, spurs and rocks as shape objects from SH1's generators (`rock`, `slab`,
     `terrace`, `cluster`, `chain`). Use the kit's boxes and ramps where they fit.
   - Cover in fight areas stands at the three ladder heights (D31 item 2). Elsewhere today's legal tops stand until the
     map checker's unclear-cover report lands ("until each step lands, today's restrictions stand", D31).
   - Required routes keep the clear-width rungs, with F167's margin on turned necks.
   - Keep `camera-clearance` on the primary routes and the combat and objective spaces. Tight spaces are allowed off
     them (D31 item 5, R9). Never enlarge geometry for the camera alone.
   - Passages that only some sizes fit are allowed and reported, never capped (D31 item 3). Main routes and the
     objective stay open to every size.
6. **The river** (D48 item 3):
   - Build it as level water volumes. Several levels are allowed, stepped like EA2e's stream; R11 (liquids are level
     rectangles) stands until the water-shapes step.
   - Water uses the tile model's liquid rule, as the range's pond does (D15). No navmesh lies under the surface (G1a
     D10-3).
   - No baseline route needs swimming (Q11: `swim` is never baseline). Baseline routes cross the river by bridge or on
     dry ground.
   - Every bank on a route has a place where a body climbs out. The objective disc is dry (Q11).
7. **`build` and `emit` for generated maps.** Use the same `emit`, with its skins (G1b) and its backstops. Write no
   dressing list: the walk uses the plain look.
8. **The failure ladder, without repairs** (Q13.1, Q13.2): up to 8 plan candidates, 4 embed sub-seeds per graph and 3
   graphs per seed. Count steps only, never time. After the ladder comes the fallback `curated[hash(seed) mod n]`
   (Q13.8). `meta` records the requested seed, the used seed and why.
9. **Validation on generated maps.** Classes A and C (Q12.4) run on every curated seed:
   - reach and return per width group, from both spawns to the objective and to every route space;
   - primaries disjoint as built, on the navmesh;
   - every planned link exists on the navmesh (Q1(e)); an unexpected link is reported (its fail rule needs chokepoints
     and is G2a-J's);
   - the objective disc at least 60 % clear for the Extra Large footprint, and one walkable level in the capture volume;
   - no pits;
   - F120's 6 cm clipping for enemy walkers of every size class;
   - the camera's clearance report per enclosed space (SH3's report).
10. **Curated seeds** (Q13.8, Q14.2). Find at least 3 with an offline seed-search script. Record each with its golden
    `gameplayHash` and its requirements stamp in `tests/fixtures/worldhashes.json`. `scripts/worldcheck.ts` builds and
    gates every curated seed of every recipe. `scripts/worldhash.ts` compares their fingerprints in Node and headless
    Chromium.
11. **Reports.** Write each in the task's record:
    - the five-route embed success rate against the staging distance (Q11's embedding check);
    - on a free-seed batch: the first-attempt pass rate, the mean attempts and the fallback rate (Q13.10; report only,
      G2b calibrates the threshold);
    - the baseline walk time of each route at the reference speed (Q11);
    - the generation time per seed (Q20).
12. **The walk** (D48 item 2).
    - Each curated seed opens at its own address on the 3D stack, with the range's rules: no Hold, no enemies, no fail
      state. It uses the plain look, and the shape switch if the map has parts other than axis boxes.
    - A script writes one route plan picture per curated seed, headless. Each is a top-down view with each route role
      in its own colour, the spawns, the objective, the river and the reserved envelopes.
    - Look at frames of each seed (headless) before the report.

## Out of scope

- Classes B, D and E, and the repairs: G2a-J.
- The Hold's rules on a mesh map, the team spawn barrier, `holdplay`, the Hold scenarios and the calibrations of
  "Numbers that G2 measures": G2b. Hold stays out of `MODES` (D9).
- Q9's depth tiers, wading, diving and depth damage: G2b and I4. Timed hazards and breakables: G2b.
- Layers 2 to 5 (flight, climbing, burrowing, diving, stateful features, concealment): after X1c. Caves: F102.
- The look, dressing and art: the environment art tasks. The range: G1d.
- F230 (marks with no body under them, such as the objective's pad): G2b, where the Hold first runs on a mesh map.
- A replay scenario: G2b records River Gorge's first scenarios (D9). Every existing scenario prints "as recorded".

## Records to read

- docs/WORLDGEN3D.md: Q1, Q5, Q7, Q11 (all of it, with the embedding check), Q12, Q13, Q14, Q19; "What G1a built and
  settled"; "What G1b built and settled"; "Open items" ("Numbers that G2 measures or calibrates").
- docs/SHAPES.md: 3.5 (generators), 3.9 and 3.10 (the integration, over and under), 6 (stacked surfaces), 12 (the
  switches).
- docs/NATURAL_ENVIRONMENTS.md: part 4 (R1, R3, R4, R9, R11), part 8 ("The validation strategy", "The implementation
  sequence"), part 9 (the owner's answers).
- docs/ROADMAP.md: D9, D13, D15, D25, D31, D32, D46, D48; F94, F99, F120, F138, F149, F167, F234.
- docs/tasks/G1a.md (the IR, `emit`, the gates, D10-1 to D10-9).
- `src/world/ir.ts`, `src/world/gen/`, `src/world/shapes/`, `src/rules/maps/`, `scripts/worldcheck.ts`.
- River Gorge's canon. The tile recipe (`src/world/habitat/recipes.ts`, `RIVER_GORGE`) is frozen, and X1b may delete
  it before this task starts: read it then at `git show 1af5acd:src/world/habitat/recipes.ts`. Its summary: "A forested
  river gorge: a river on the plateau falls over a lip into a plunge pool, splits around a rock island that carries a
  ruined shrine on a raised terrace, and runs on downstream. Adaptation of Hoenn Route 119 (river, waterfall, tall
  grass) and Ilex Forest (dense forest around a small shrine)." Re-author it (Q14.10); do not port its kernel.

## Open questions

- **Decide now:** none. D48 answered the three questions of 2026-12-06.
- **Before code, with `/grilling`** (costly to undo; CLAUDE.md "Agent skills"):
  - the recipe schema and the zone graph's types, which later recipes, layers 2 to 5 and T1 and T2 read;
  - the generated map's record (recipe, seed, curated record), and how a run and the page name one;
  - the reserved envelopes of the tertiaries, which layers 2 and 3 read;
  - whether polygon kit spaces need a `MODEL_VERSION` or `WORLD_VERSION` change. The range's and the test ground's
    goldens must not move.
- **Can wait:**
  - The staging-distance band. If the template rarely embeds below 40 m, report the rates and ask at the end, with the
    numbers (Q11: the owner's decision).
  - Route marks in the world on the walk, as a dev parameter. The plan picture is required; the marks are optional.
  - Whether free seeds open on the page. Only the curated seeds must open.
- **Needs play:** the walk (below).

## What to look for (the walk)

- From your side's start, can you find the direct way, the covered way and the long way round to the middle, and does
  each feel like a real choice?
- With a small Pokémon and a big one, do the gorge, its cliffs, the bridges and the river feel the right size? Is any
  main way too cramped, or anywhere you get stuck?
- Do the three versions (seeds) differ in ways you notice, and is one clearly worse?

## Gate profile

`world`. Also run `npx tsx scripts/worldhash.ts` (Node against Chromium) on the curated seeds. Every replay scenario
prints "as recorded". The range's and the test ground's goldens do not move.

## Stop conditions

As CLAUDE.md. Also stop and report when:
- a replay, or the range's or the test ground's golden, moves;
- a gate passes only if a requirement is relaxed (Q1(c));
- the template cannot embed at all inside 33–47 m;
- the work needs a shape step that has not landed (water as shaped volumes, tall-grass screens, run-time change beyond
  SH4's);
- a contract changes beyond what the grilling settled.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md). At writing: F266 and
D49.

Set the row to its end state on the branch.
