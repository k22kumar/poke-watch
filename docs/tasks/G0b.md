# Task G0b: natural environments: capabilities and restrictions (investigation and design)

**Type:** technical investigation with a design proposal. Docs and a spike only. The spike branch (`spike/g0b-shapes`)
is pushed and never merged. The record goes to `main` as one document. No production code.

**Written:** 2026-12-02, main `09082e2`, by `/design`.

**Assumes:** D1, D2, D8, D9, D10, D13, D21, D24, D25; docs/WORLDGEN3D.md Q1–Q23 as the design under review (this task
changes none of them); G1a answers 1–7 (docs/tasks/G1a.md); G1b answers 3, 5 and 6 (docs/tasks/G1b.md); F90, F94, F97,
F102, F120, F138, F141, F145, F146, F149, F157; docs/VISION.md §4, §5.4 and §10; `docs/DESIGN.md` rows "World
generation", "The training range", "Traversal in 3D", "Hazards", "Camera".

## Goal

The owner gets one proposal to review before any foundational change is built: the smallest set of reusable
capabilities that lets the generator make natural, spatially rich habitats, and a ruling proposed for each geometric
restriction of today's generator.

Experience goal, in the owner's words (2026-12-02):

> The long-term objective is not to create one visually impressive practice range. It is to develop a reusable
> procedural world-generation system capable of producing visually cohesive, spatially rich, natural environments
> across different habitats.
>
> Treat the practice range as a reference implementation and validation environment for these capabilities.

## The owner's direction (2026-12-02, as given)

> **2. Foundational world-generation capabilities**
>
> Investigate the smallest sufficiently expressive set of reusable, composable architectural capabilities needed to
> support:
>
> - Irregular environmental geometry and shape-aware collision.
> - Natural slopes, arches, tunnels, hollows and overlapping traversable spaces.
> - Non-rectangular terrain, water regions and environmental boundaries.
> - Natural obstacle arrangements and size-dependent traversability.
> - Environmental objects with independently configurable physical, visual and gameplay properties.
> - Multiple elevations and interconnected traversal routes.
> - Future movement abilities and environmental interactions.
>
> Avoid bespoke implementations for individual environmental objects when a general capability can support multiple use
> cases.
>
> Use first-principles thinking and subtractive design to minimize architectural complexity while maximizing expressive
> power.
>
> **3. Reevaluate existing restrictions**
>
> Distinguish essential gameplay guarantees from restrictions introduced by the current implementation.
>
> Investigate whether the following need to remain hard architectural constraints or can instead become design
> guidelines, generation constraints or validation criteria:
>
> - Fixed obstacle heights.
> - Fixed obstacle gap widths.
> - Rectangular spatial footprints.
> - Maximum decorative object height.
> - Mandatory collision for taller vegetation and environmental objects.
> - Other geometric restrictions that prevent natural environmental composition.
>
> Preserve predictable movement, combat readability, accurate collision, camera usability and fair gameplay.
>
> Do not remove existing restrictions without understanding their rationale, dependencies, consequences and suitable
> alternatives.
>
> For each restriction, explain the original problem, whether it remains relevant, alternative approaches,
> implementation costs, performance implications and recommended long-term direction.
>
> **4. Practice range layout**
>
> [...] Preserve the functional coverage of all 37 practice stations. Investigate how to integrate their functions
> naturally into a cohesive habitat rather than requiring the environment to resemble an artificial collection of
> testing stations.
>
> **5. Implementation planning**
>
> Coordinate the proposed improvements with existing and planned work, including collision, caves, stacked spaces,
> camera handling, environmental hazards, burrowing and signal language.
>
> Identify shared dependencies and opportunities to avoid redundant implementations.
>
> Distinguish work that is foundational, work that is habitat-specific, and work that is purely visual.
>
> Before implementing the foundational architectural changes, present the proposed architecture, alternatives,
> trade-offs, migration implications, validation strategy and recommended implementation sequence.
>
> Do not assume the existing estimates or performance headroom are sufficient without validation.
>
> [...] Keep irreversible architectural and layout decisions subject to review.

## Scope

The deliverable is `docs/NATURAL_ENVIRONMENTS.md`. Write its parts in the order below.

1. **The use cases.** List the environment features the generator must be able to express. For each, write what it
   needs: its shape, how bodies cross it, what it does to shots and sight, and what abilities act on it. Take them from:
   - the concept (docs/reference/range-concept);
   - the 37 stations of the range (src/rules/maps/range.ts, docs/RANGE.md);
   - River Gorge's layers (WORLDGEN3D Q11, Q14.10) and the other habitat recipes (docs/HABITATS.md; the frozen tile
     code is evidence of what a habitat needs, read only);
   - the future abilities (Q8 flight, Q9 swimming and diving, Q10 burrowing, concealment and stateful features,
     climbing) and I4 (hazards, surface states, destructibles; Q21).
2. **What is decided but not built.** WORLDGEN3D already accepts yawed boxes (Q15.2), sweeps as trimesh pieces for
   "ramps, stairs, bridges, arches, tunnel shells" (Q3), SDF caves (Q4), and a measurement of hull proxies (Q3d, Q15.2b).
   G1a built the first kit only: axis-aligned boxes, wedges and terrain patches, with rectangular spaces (F149). Sort
   every use case into: built today, decided and not built, or needing a new decision.
3. **The capabilities.** Propose the smallest set that covers the use cases.
   - Start from the owner's seven bullets. Name candidate capabilities for each.
   - Show a table of use cases against capabilities. Remove a capability when others cover its use cases. Merge two
     when one general form serves both.
   - For each capability kept, state its data (what a map or a recipe writes), what `build` and `emit` make of it, what
     physics, navigation, sight, the camera and the renderer read, and how it is validated.
   - Consider at least these questions. They are prompts, not answers.
     - Can one shape description (for example a list of convex pieces, with a box as the simplest case) serve rocks,
       roots, arches, dens, logs and built pieces, and be both the collider and the drawn shape?
     - Does an environmental object need separate records for its shape, its physical kind (what it stops), its
       material, its states and its interactions, so one does not force another? Compare Q15 (proxy, envelope, kind),
       Q10f and Q21.
     - What makes overlapping walkable spaces work for physics, the navmesh, sight and the camera at once: stacked
       spaces, overhead pieces, sweeps, SDF volumes, or one of them alone?
     - What bounds a region that is not a rectangle: a polygon, a curve rasterised to the lattice, terrain cut by a
       water plane?
     - How does a body's size decide where it fits when gaps are not on a fixed ladder?
4. **The restrictions.** Write one record per restriction with these headings: the original problem (quote the record
   that set it), is it still relevant, essential guarantee or implementation restriction, alternatives, implementation
   cost, performance (measured where scope item 6 can measure it), recommended long-term direction (hard constraint,
   generation constraint, validation criterion, design guideline, or drop). Cover at least:

   | Restriction | Set by |
   |---|---|
   | Cover tops only on the ladder (1.45, 2.00, 3.70 m) and the legal tops (≤ 0.45, 1.40–1.45, 1.95–2.10, ≥ 3.70 m) | Q15.5, Q15b (provisional since Q15c); docs/tasks/G1a.md "Facts"; F90, F94, F146 |
   | The step band (≤ 0.50 or ≥ 0.80 m) and the slope band (≤ 40° or ≥ 50°) | Q6; tests/envelope.test.ts |
   | Gaps only on the rungs (1.20, 1.60, 2.00, 5.00 m), nothing within 0.10 m of a size threshold | Q6.4, Q7; D14; F141, F145; tests/rungs.test.ts |
   | Rectangular spaces, axis-aligned colliders, quarter turns only | G1a answer 6; F149; src/rules/archetypes.ts (its header) |
   | A proxy is 1–4 boxes; colliders come from proxies only; the drawn shape stays within 0.10 m (kit pieces 0.05 m) | Q15.2, Q15.3, Q15.7; docs/tasks/G1b.md "Decided without asking" 5 and 6 |
   | Decoration at most 0.23 m where bodies go; taller only 9.30 m beyond reach | Q15.9, Q17.5; G1a answer 4; F97; CL-Q8 |
   | A tall plant or object must be a gameplay kind | Q17.2; Q15.4 (note the `screen` kind: bodies and shots pass, sight stops) |
   | Gameplay pieces only in `cover-zone` spaces, on the lattice, from registry patterns | Q17.3 |
   | Combat rooms at least 10.18 m on the short side and 3.66 m high for the camera | CL-Q8; F138 |
   | Terrain is height-grid patches (no overhangs); the collision trimesh cap of 80,000 triangles | Q3, Q20 |
   | Liquids are level rectangles | Q9; G1a's kit |
   | The 0.05 m lattice; the 128 m plan ceiling; the dressing keep-outs | Q1, Q6.1; G1a answer 1; Q17.5 |

   Add any other restriction the use cases run into.
   - State the guarantees that every proposal keeps: predictable movement, combat readability, accurate collision (what
     is drawn is what stops a body, a shot and sight), camera usability, fair gameplay, determinism (D2), and maps as
     validated data.
   - Do not propose dropping a restriction until its record names what replaces the guarantee it gave.
5. **The stations as habitat features.** Make a table with one row per station (all 37): the rule it teaches or tests,
   one or more natural features that could carry that rule, the capabilities the feature needs, and whether today's kit
   can build it. This is a study. Write no positions and no layout. The layout is G1d's, after the owner's evaluation.
6. **Measure. Do not assume.** Run each measurement on the spike branch, on the reference machine. Put the command and
   the raw numbers in the document. Start from the recorded numbers (docs/tasks/G1a.md "Measurements", "Proxies";
   docs/tasks/G1b.md "Measurements") and say where a new number disagrees with one.
   - **Collision cost** of each candidate shape kind at realistic counts: a ray, a ball cast and a controller sweep per
     body-tick; `perf-sim` at 500 with the physics flag on a test map of irregular obstacles against the same map in
     boxes (p95, p99, physics' share).
   - **Movement** on irregular shapes, with walkers of every size class: stuck episodes, jitter, snags at seams, the
     slope band on tilted faces.
   - **The two judges.** For gaps from 0.60 to 2.20 m in 0.05 m steps, at several angles, record where the navmesh and
     the physics body disagree for each size group. This re-measures the problem the rungs were made for.
   - **Enemy clipping** (F120's 0.06 m) on irregular obstacles.
   - **The camera** in arches, tunnels and under overlapping spaces, per size class: lens clearance and how often it
     pulls in.
   - **Cover at in-between heights:** for each size class, how much of a body shows over a top of each height. Propose
     a measure for "unclear cover".
   - **Low eyes:** from Tynamo's eye, what the near-lens fade (F97) already solves, and what taller decoration with the
     fade hides.
   - **Determinism:** each new shape kind gives the same fingerprint in Node and in headless Chromium.
   - **Budgets:** generation time, load time, memory, and render triangles for shapes drawn true to their collision.
   - **A playable check for the owner.** Build a small "shape yard" on the spike: one of each candidate (a leaning
     rock, a rock cluster with uneven gaps, an arch, a tunnel, a hollow, a curved pool shore, cover at in-between
     heights, each plant kind). The owner opens it by a dev URL and walks, jumps, shoots and looks with a small and a
     large Pokémon. Play comes before analysis (docs/VISION.md §10.9).
7. **Coordination.** Make a table of every existing or planned item that shares a dependency with the proposal. For
   each, name the shared dependency, who builds it once, and what the others reuse. Cover at least:
   - collision and rocks: F157;
   - caves: F102, Q4;
   - stacked spaces and footprints: F149, G2a;
   - the camera: F138, F154, docs/CAMERA.md;
   - scale and cover: F90, F94;
   - hazards, surface states, destructibles, liquids, concealment: I4, Q9, Q21, F95, F155;
   - burrowing, climbing, flight, diving: Q8–Q10, F141, F151;
   - the signal language: I2c (what hides a signal on screen is what blocks sight in the sim, Q15.8);
   - the look: G1c (its builders take shapes as data), F152;
   - the order: G2a (it builds `plan` and `embed` on the vocabulary this task reviews), X1a and X1b (the replay
     baseline is re-recorded at X1a), G1d.
8. **The proposal.**
   - The architecture, with its data shapes in outline.
   - The alternatives. Include at least: keep today's box kit and add special cases; convex shapes only; the whole
     environment as one triangle mesh; the recommended design. Give the trade-offs of each.
   - Label every piece of work as foundational (reusable across habitats), habitat-specific, or purely visual.
   - The migration: each contract that changes (the WorldModel, the space IR, `MODEL_VERSION`, `WORLD_VERSION`, the
     goldens), each test whose assertions would change and which ones (tests/rungs, thresholds, envelope, worldgen,
     meshrange, worldmodel, dress, presentation, rangelint), each gate, each doc, and the timing against X1a's replay
     baseline.
   - The validation strategy: for each restriction that becomes a validation criterion, the gate that checks it.
   - The recommended implementation sequence as task-sized steps with their dependencies. Give each step a cost and the
     measured number that cost rests on.
   - The amendments the proposal would make to docs/WORLDGEN3D.md, listed. Do not apply them.
9. **The owner's questions**, in one batch, in game terms (docs/PROCESS.md "Asking the owner"). Mark the ones that are
   costly to undo: they go to a `/grilling` after the review and before any implementation brief.

## Out of scope

- Production code. Any change on `main` other than `docs/NATURAL_ENVIRONMENTS.md`, the ROADMAP rows and follow-ups, and
  `docs/DESIGN.md` status text.
- Changing docs/WORLDGEN3D.md, a contract, a version, a golden or a test. They change only after the owner's review, in
  the tasks the review approves.
- The range's layout (G1d, on hold). The range's look (G1c).
- The frozen tile generators (D8): read only.
- Merging the spike branch.

## Records to read

- CLAUDE.md; docs/PROCESS.md; docs/VISION.md §4, §5.4, §8, §10.
- docs/reference/range-concept/README.md and every picture.
- docs/ROADMAP.md: D25; "Order (D13)"; D8–D16; the G1a, G1b, G1c, G1d, G2a, I4, I2c, X1a and X1b rows; the F-rows on the
  Assumes line and in scope item 7.
- docs/WORLDGEN3D.md: all of it. Q1–Q7, Q9, Q10, Q12, Q15 (with Q15b and Q15c), Q17, Q19, Q20, Q21 and Q22 carry the
  restrictions and their reasons; "What G1a built and settled"; "Open items".
- docs/tasks/G1a.md ("Facts found while listing them", "Answers", "Decided without asking", "Measurements");
  docs/tasks/G1b.md ("Answers" 5 and 6, "Decided without asking", "Measurements").
- docs/spikes/S1-physics.md (controller and collider costs, O1–O9); docs/OVERHAUL_3D.md ("Physics", "Movement",
  "Navigation", "Actors"); docs/SIZING.md; docs/LOCOMOTION.md; docs/CAMERA.md; docs/HAZARDS.md; docs/HABITATS.md.
- Code: src/world/ir.ts, src/world/model.ts, src/world/gen/, src/world/hash.ts, src/rules/archetypes.ts,
  src/rules/envelope.ts, src/rules/maps/range.ts, src/physics/, src/nav/, src/sim/meshworld.ts, src/render/rig3d.ts,
  src/render/world3d/{builders,solid}.ts, scripts/worldcheck.ts, scripts/rungcheck.ts, scripts/perf-sim.ts.

## Open questions

### Decide now

None. The owner's direction of 2026-12-02 starts the investigation.

### Can wait

Every design choice. The proposal lists them for the owner's review (scope item 9).

### Needs play (the owner, on the shape yard; "what to look for")

- Does a body move predictably along and over an irregular rock, with no snag and no slide you did not expect?
- Standing behind a rock of an in-between height, can you tell whether you are hidden?
- At an uneven gap, can you tell before you try whether your Pokémon fits?
- Under an arch and in a hollow, does the camera stay usable for a small and for a large Pokémon?
- Walking through a tall plant that does not stop you, does the screen still tell you what can see you?

## Gate profile

- The document's branch: `npx tsx scripts/gates.ts --profile base` before the merge. Every hash stays as recorded.
- The spike branch has no gate. Each measurement names its command.

## Stop conditions

Stop and report for anything on the stop list in docs/PROCESS.md, and also when:
- a measurement needs a change on `main`;
- a measurement contradicts a recorded number in a way that changes a shipped decision (report both numbers);
- the smallest capability set cannot keep one of the guarantees in scope item 4;
- the proposal would need a decision that this brief leaves to the review.

## F-number note

On main `09082e2` plus the `/design` commit of 2026-12-02, the last numbers are F157 and D25. Take the next free numbers
at the time of writing (docs/PROCESS.md "F-numbers and D-numbers"); G1c may run at the same time.

## For the report

Put the owner's questions first, in game terms. Add a `## For you to do` section: the command that serves the spike
build, the page address of the shape yard, and the path of `docs/NATURAL_ENVIRONMENTS.md` with a command that opens it.

Set the row to its end state on the branch.
