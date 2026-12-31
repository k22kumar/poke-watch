# Natural environments: capabilities and restrictions (G0b)

The investigation and design proposal of task G0b (docs/tasks/G0b.md; ROADMAP D25, workstreams 2, 3 and 5). It is for
the owner's review before any foundational change is built. It changes no decision, contract, version, golden or test:
every restriction in docs/WORLDGEN3D.md stands until the owner's review rules otherwise (D25).

Written 2026-12-02 on `main` `89df470`. The measurements ran on the spike branch `spike/g0b-shapes` (pushed at `4997c50`,
never merged) on the reference machine (Apple M3 Max, Node 24). Each one names its command; the raw output is in
`docs/g0b/` on the spike branch.

## Contents

1. The use cases
2. What is decided but not built
3. The capabilities
4. The restrictions
5. The stations as habitat features
6. Measurements
7. Coordination
8. The proposal
9. The owner's questions

## In short

- **One shape language.** Every solid and every rule volume becomes a list of convex parts. A box is the simplest part.
  One part list is the collider, the navmesh obstacle, the sight blocker, the camera's obstacle and the base of the drawn
  shape. Rocks, roots, arches, tunnel shells, logs, dams, terrace edges, ramps and tall-grass screens are all part
  lists. Sweeps become an authoring form that writes parts. Terrain stays a height grid.
- **Five capabilities** cover every use case found: convex parts (C1), stacked spaces with polygon outlines (C2),
  regions as convex prisms for liquids, soil and screens (C3, a use of C1), measured fit (C4) and face and volume
  properties as data (C5).
- **The restrictions split in two.** The guarantees behind them (predictable movement, readable cover, honest
  collision, a usable camera, fair routes, determinism) stay hard. Most of the fixed numbers that enforce them today
  (box-only proxies, rectangles, quarter turns, the cover ladder everywhere, gaps only on rungs everywhere) become
  generation targets on required routes and validation criteria elsewhere, checked by the game's own judges.
- **Measured on the spike** (part 6): 212 irregular rocks as hulls cost the crowd's tick 4 % at p95 against the same
  rocks as boxes (1.274 against 1.223 ms; the gate is 2 ms); the navmesh never routed a group through a gap its body
  could not take (0 of 198 gaps); enemies clipped 0.000 m (the limit is 0.06 m); every map gave the same fingerprint in
  Node and Chromium. The yard is playable at `?mesh=shapeyard` on the spike build.
- **Seven questions** for the owner close the document (part 9); three are costly to undo and go to a grilling.

## 1. The use cases

What a generated habitat must be able to express. Sources: the concept (docs/reference/range-concept, pictures 01–10
and the concept text), the 37 stations of the range (src/rules/maps/range.ts, docs/RANGE.md), River Gorge's layers
(WORLDGEN3D Q11, Q14.10), the frozen habitat recipes (docs/HABITATS.md, read only: Gorge, Crater, Shoal Grotto,
Memorial Ridge, Cascade Lagoon, Spear Sanctuary) and the future abilities (Q8 flight, Q9 swimming and diving, Q10
burrowing, concealment and stateful features, climbing, I4 and Q21).

"Bodies" is how a body crosses it; "shots, sight" what it does to a shot and to the sim's sight; "abilities" what acts
on it. The kinds are Q15.4's: `solid` (stops bodies, shots and sight), `foliage` (bodies and sight), `grate` (bodies),
`screen` (sight only), `dressing` (nothing).

| # | Feature | Sources | Shape | Bodies | Shots, sight | Abilities |
|---|---|---|---|---|---|---|
| U1 | Faceted boulders, 0.3–3 m, scattered | concept 01, 02, 05, 06; cover-rocks, cover-rungs | convex or nearly convex solids, any yaw, tilted tops | stop; a low one is a step, 1.4–1.85 m a jump | solid | break (tier), push (Q10f), climb (tall) |
| U2 | Rock clusters and outcrops with uneven gaps | concept 01 (the stacked rocks), 05, 06; Gorge's rims | several convex parts touching; gaps that vary with height | through a gap by size | solid | as U1 |
| U3 | Leaning rocks and overhangs, shelters | concept 02, 05; Crater's shelves | a part whose top overhangs walkable ground | under it by height | solid | as U1 |
| U4 | Cliffs, ledges, elevated rock formations | concept 02, 05, 09, 10; Gorge, Ridge | near-vertical faces, walkable tops at many heights | stop; drop off; climb up | solid | climb, fly to the top |
| U5 | Stone terraces as an amphitheatre, worn stairs | concept 06, 10; terrace, ramp, step, wall | plateaus with irregular, curved edges; stairs and ramps between | walk, step, drop | solid | high ground (Q11) |
| U6 | The great tree: trunk, exposed roots, root arches | concept 02, 03, 05, 07, 09 | curved tubes rising from the ground and arching back | stop at a root; walk under an arch; walk along a root top | solid | climb, burn (trunk: no; I4) |
| U7 | Dens, hollows and small caves | concept 02, 07, 09 ("sheltered hollows and small caves"); cave, low-ceiling, narrow-tunnel; Gorge's waterfall cave | a small space with a ceiling, a low entrance | by size | the walls are solid | conceal, shelter (Q10g) |
| U8 | Natural bridges: roots, fallen trees, rock arches | concept 02, 08, 09; Lagoon's canopy path | a walkable span over a stream or a route | on top and underneath (stacked spaces) | solid | break (a fallen tree: feature) |
| U9 | Tunnels and arches through rock | concept 06, 08; narrow-tunnel, camera-corridor | a passage with a ceiling, curved in plan | by width and height | solid walls | conceal |
| U10 | Open ground: slopes, hills, basins, hollows | concept 03, 10; hills | a height field, slopes up to 40° | walk | ground | burrow in soil |
| U11 | A waterfall into a deep pool | concept 02, 04, 09, 10; pond tiers | a liquid with depth tiers and a curved shore, a falling sheet | wade, swim, dive | the sheet hides (screen) | dive, freeze (Q10f) |
| U12 | Winding streams, cascades, Pokémon-built dams | concept 03, 04, 09, 10; Lagoon, Grotto's tide | narrow liquid regions at stepped levels, small falls; dams across them | wade, step across, swim | the dam: grate or solid | break a dam (feature: the level falls) |
| U13 | Stepping stones in water | concept 02, 03, 10 | small flat-topped rocks standing out of a liquid | walk or jump stone to stone | solid | — |
| U14 | Shores, beaches, banks | Q9 bank bands; pond-wade | terrain into the water, a wading strip, a bank wall | wade out, climb out (0.8 m) | — | — |
| U15 | Tall grass, reeds, bamboo groves | concept 05, 06; tall-grass; Ridge's hedges | a region with an irregular outline; bamboo as stalks | pass (grass), between stalks (bamboo) | grass: screen; stalks: grate | burn (Fire), cut |
| U16 | Bushes, berry bushes, hedges | concept 05; Ridge | rounded clumps | stop (hedge) or pass (low bush) | foliage or screen | burn, items (berries) |
| U17 | Trees: trunks and canopies | concept all; breakables | a trunk and a canopy overhead | stop at the trunk | solid trunk; canopy roofs flyers (Q15.9c) | break (tier 3), climb |
| U18 | Fallen logs | concept 07; breakables | a horizontal log, any yaw | stop, step or jump onto | solid | break, roll (push) |
| U19 | Small structures from natural materials: lean-tos, frames, stone rings, nests | concept 03, 05, 09 | thin poles, a sloped roof, a low ring | through frames; under a lean-to | poles: grate | break, burn |
| U20 | Ruins: pillars, arches, a fence (a small handful) | concept 06, 08 (owner: "a small handful is ok") | blocks at any yaw, an arch, a fence | as U1, U9 | solid; fence: grate | break |
| U21 | Paths and ground variety | concept all | surface roles and blends on the ground | walk | — | wet, burn (surface states, Q21) |
| U22 | Soft soil | soft-soil, burrow-exit; Q10 | a non-rectangular patch of walkable ground | walk; burrow under | — | burrow |
| U23 | Climbing surfaces and resting ledges | concept text; climb | a steep face with a ledge on top | climb | solid | climb |
| U24 | Flight: perches, canopies, the flight cap | flight-course, flight-perch; Q8 | tops only flyers reach; roofs over flyers | fly | — | fly |
| U25 | Hazards, surface states, destructibles, features | timed-hazard, lethal-edge, breakables, feature, sandbox; Q21; I4 | volumes, kill volumes with rails, per-state shapes | as each | as each | every element |
| U26 | Natural boundaries: cliffs ringing the basin | concept 03, 10 ("environmental boundaries") | impassable terrain and cliffs at the edge | stop | solid | fly up to the cap |
| U27 | Size-gated passages | gap-narrow, gap-large, gap-any, low-ceiling, narrow-tunnel; F141 | gaps and ceilings at a size threshold | by size | — | — |
| U28 | Rooms the camera fits in | camera-room, camera-corridor; CL-Q8 | enclosed space with clearance | walk | — | — |
| U29 | Concealment in general: a waterfall sheet, a curtain of vines | Q10g, Q12.9; F95 | a sight-only volume of any outline | pass | screen | burn, freeze |
| U30 | The team spawn barrier | spawn-barrier; Q8h | a team volume | stops the other team | passes | — |

## 2. What is decided but not built

WORLDGEN3D already accepts more than G1a built. G1a's kit (src/world/gen/build.ts) builds axis-aligned boxes, ramp and
stair wedges and terrain patches, over rectangular spaces nested in each other, with quarter turns only (F149). Each use
case is sorted here.

| Status | Use cases | What it rests on |
|---|---|---|
| **Built today** | U10 (terrain patches), U21 (surface roles; the two-role blend is in the model, unused), U27 and U28 (as rectangles), U25 and U30 (as rectangular geometry, inert until I4 and G2b: D15), U1 (one box at 1.45 m), U17 (a box trunk, a dressing canopy), U18 (a box log), U20 (a box pillar), U5 (a rectangular terrace with straight stairs) | G1a, G1b |
| **Decided, not built** | yawed boxes (Q15.2: "1–4 yawed boxes"; `BoxCollider.yaw` exists, physics refuses it); sweeps for arches, bridges, tunnel shells and ramps as trimesh pieces (Q3); SDF caves (Q4, after X1c: F102); hull and cylinder proxies, measured (Q3d, Q15.2b: G1a measured them and kept boxes); polygon footprints and stacked spaces (Q2a, Q5.3: F149, G2a); the `screen` sim rule (Q12.9, I4); depth tiers, banks, typed liquids, wade and dive (Q9, I4); soft-soil regions and burrow edges (Q10); the flight cap and fly-only spaces (Q8); stateful features and `when` (Q10f, Q21); breakables' per-state shapes (Q15.10, Q21); the `climb` link (vocabulary only) | WORLDGEN3D Q2–Q10, Q15, Q21 |
| **Needs a new decision** | U1–U4, U6, U13, U18 with collision that follows the drawn shape (F157; Q3d made a hull "conditional on G1's measurement"); U2 and U27 with gaps off the rungs; U1 and U5 with cover tops off the ladder; U11, U12 and U14 with curved shores, stepped streams and dams (Q9 has level rectangles); U3 and U6 with shelters under a solid part (not a roof slab over a space); walkable tops on gameplay pieces for the navmesh (rocks are not navmesh today: `walk: false`); the camera passing non-box props (rigworld.ts PropIndex reads boxes only); U15 and U29 with screens of any outline before I4; U26 natural boundaries | this document |

Two implementation details found while building the spike also need a ruling, because they are where an irregular shape
first breaks today's code:
- **Floor occupancy (F166).** `emit` keeps the navmesh out from under a box by subtracting the box's rectangle from the floor's
  walkable face (src/world/gen/emit.ts `topOf`). Recast fills no solid, so a floor under any other shape stays walkable
  navmesh to a body shorter than the shape. The spike marks the inside of every closed convex part as not walkable in
  the navmesh build (src/nav/build.ts on the spike); "Measurements" has its cost.
- **The camera's props (F165).** The lens passes props (`cover`, `foliage`, `trunk`) only when they are boxes
  (src/render/rigworld.ts `PropIndex`), so a convex cover piece would stop the lens where a box one is passed.

## 3. The capabilities

### Candidates, from the owner's seven bullets

| Bullet (owner, 2026-12-02) | Candidates considered |
|---|---|
| Irregular geometry and shape-aware collision | yawed boxes; convex hulls; compounds of convex parts; closed triangle meshes; cylinders; one merged mesh for the whole map |
| Natural slopes, arches, tunnels, hollows, overlapping traversable spaces | terrain (exists); sweeps (Q3); SDF volumes (Q4); stacked spaces (Q5.3); convex parts with walkable tops; overhead pieces |
| Non-rectangular terrain, water regions, boundaries | polygon footprints (Q2a); a curve rasterised to the lattice; terrain cut by a water plane; convex prisms |
| Natural obstacle arrangements, size-dependent traversability | placement patterns (Q17.3); seeded shape variants; the clear-width ladder (Q7); measured fit with the game's own judges |
| Objects with independent physical, visual and gameplay properties | separate records for shape, kind, material, states and presentation (Q15, Q16, Q10f, Q21) |
| Multiple elevations, interconnected routes | stacked spaces; links (Q5.4); walkable tops on any piece |
| Future movement abilities and interactions | face properties (climbable, burrowable) from material and slope; volume rules (screen, liquid, barrier); per-state shapes (`when`) |

### The use cases against the capabilities

The smallest set that covers every use case of part 1. A mark means the use case needs that capability.

| Use case | C1 convex parts | C2 stacked spaces, polygon outlines | C3 regions as convex prisms | C4 measured fit | C5 properties as data | Terrain (exists) |
|---|---|---|---|---|---|---|
| U1 boulders | x | | | x (cover) | x (breakable) | |
| U2 clusters, uneven gaps | x | | | x | | |
| U3 leaning rocks, shelters | x | | | x (height) | | |
| U4 cliffs, ledges | x | | | | x (climbable) | x |
| U5 terraces | x | x | | | | x |
| U6 roots, root arches | x | x | | x | | |
| U7 dens, hollows, small caves | x | x | | x | x (concealment) | x |
| U8 natural bridges | x | x | | | x (states) | |
| U9 tunnels, arches | x | x | | x | | |
| U10 open ground | | | | | | x |
| U11 waterfall pool | x (the sheet) | | x | | x (depth tiers) | x |
| U12 streams, cascades, dams | x (dams) | | x | | x (states) | x |
| U13 stepping stones | x | | | | | |
| U14 shores, banks | | | x | | | x |
| U15 tall grass, bamboo | x (stalks) | | x (screen) | | x | |
| U16 bushes, hedges | x | | | | x | |
| U17 trees | x | | | | x | |
| U18 logs | x | | | | x | |
| U19 lean-tos, frames, rings | x | | | | x | |
| U20 ruins | x | | | | x | |
| U21 paths, ground variety | | | | | x (surface roles) | x |
| U22 soft soil | | | x (outline) | | x (burrowable) | x |
| U23 climbing surfaces | x | | | | x (climbable) | |
| U24 flight perches, canopies | x | x | | | x | |
| U25 hazards, destructibles | x | | x | | x | |
| U26 natural boundaries | x | | | | | x |
| U27 size-gated passages | x | | | x | | |
| U28 camera rooms | x | x | | x (camera) | | |
| U29 concealment | | | x (screen) | | x | |
| U30 spawn barrier | | | x | | | |

Removed or merged on the way:
- **Yawed boxes** are a convex part with eight points. They stay only as the cheapest case of C1: Rapier's cuboid costs
  less than the same box as a hull ("Measurements").
- **Sweeps** (Q3: ramps, stairs, bridges, arches, tunnel shells) become an authoring form. A builder walks a centreline
  and writes convex parts along it; there is no sweep collider. A ramp or stair wedge is one part; a root arch or a
  tunnel shell is a chain of parts (the yard's arch has five, its tunnel eighteen).
- **Closed triangle meshes for solids** are dropped. They cost 4–5 times a hull per shape cast and 3 times per
  controller move at p95 (measured), and Rapier treats them as surfaces, not solids. Triangle meshes stay for terrain
  (from a height grid) and for later SDF caves (Q4).
- **Cylinders** are dropped. G1a measured 4 times a box's ray; a hull of 8–16 points covers a trunk or a log.
- **Polygon regions** for liquids, soil, screens and hazards merge into C3, which is C1 applied to volumes: a convex
  part between two heights. A non-convex outline is several parts.
- **SDF caves** stay as decided (Q4) and are not in the smallest set. A cave is a space with a ceiling (C2); its builder
  may write convex parts (Q4d's kit-chamber fallback) or a closed SDF surface later.
- **One merged mesh for the whole map** is an alternative in part 8. It loses the per-piece kind, material and state.

### C1 Convex parts: one shape description

**Data.** A gameplay-tier piece (an archetype instance or a kit piece) carries a list of convex parts. A part is a set of
points on the 0.05 m lattice (whole cells): plan positions absolute, heights above the piece's floor. A box is eight
points, a wedge six, a rock 10–30. `build` computes the convex hull of each part exactly, in integers
(src/world/gen/hull.ts on the spike: every product stays under 2^53 inside the 128 m plan, so the hull is the same in
every engine with no rounding). An archetype gives its parts as a function of its parameters and a seed from the
`cover` stream (Q19.2), so two rocks of one archetype differ (the owner's "natural variation") and the map stays
deterministic.

**`build` and `emit`.** One collider per part: Rapier's cuboid when the part is a box (axis-aligned or yawed), else its
convex hull (`HullCollider`: the hull's vertices and its outward triangles). When the piece is walkable, the part's
up-facing faces within the slope band's walk angle are navInput. Every face is a render face; its role comes from the
archetype (top or side by the face's slope). The kind's three flags (Q15.4) are the piece's, as today.

**Who reads it.**
- Physics: the hull collider. The controller's 64-bit heights and fit read the hull's triangles (F70's exact mesh), as
  they read a box's f64 bounds.
- Navigation: the triangles are rasterised as solids, and the inside of every closed part is marked not walkable (the
  floor-occupancy rule of part 2). The ground under an overhang stays walkable, judged by the clearance above it.
- Sight and shots: rays and sweeps meet the collider; `blocksShots` and `blocksSight` as today.
- The camera: the lens probe casts against colliders. The prop list (`PropIndex`) must accept parts, not only boxes.
- The renderer: the builders draw from the part list (G1c already writes its rock builder "from a list of convex
  pieces"). The visual envelope is the part grown and shrunk by the archetype's tolerance (Q15.7). G1b's
  `envelopeCut` cuts between box envelopes only; G1c's `cutBetween` (src/render/world3d/solid.ts) cuts between any two
  convex point sets, so it serves parts.
- The hash: the points (integers) and the triangles' indices.

**Validation.** The hull is exact; a part with fewer than four points off one plane is a typed failure. Determinism: the
fingerprint in Node and in Chromium (measured equal). The phantom-cover lint compares the drawn shape with the part.
The seam test (Q3b) walks controllers across part joins.

### C2 Stacked spaces with polygon outlines

**Data.** WORLDGEN3D Q2 and Q5 as decided: a space's footprint is a polygon, and two spaces may overlap in plan with
disjoint floor-to-ceiling intervals and solid between them (Q5.3). Not new: F149 and G2a own it. G0b adds one reading:
the solid between two stacked spaces may be convex parts (a root arch, a rock slab, a fallen log), not only a 0.6 m
slab. Q5.3's slab thickness becomes the minimum solid, measured point-wise through the parts.

**Readers.** Navigation needs nothing: the navmesh already holds several walkable layers. The sim reads a space's role
and tags. The camera's clearance (CL-Q8) and the point-wise clearance backstop (Q5a) read the spaces. The renderer reads
them for culling and the lints.

**Validation.** Class A reach per layer; point-wise clearance under every overhead part; the camera probe per enclosed
space.

### C3 Regions as convex prisms

**Data.** A volume (liquid, concealment screen, hazard, kill, barrier, a soft-soil outline) is a list of convex prisms:
a convex plan polygon between two heights (C1's points, extruded). A liquid region keeps one flat level, because Q9's
contact rule needs a level. Its bed is the terrain or the parts under it, so its shore is where the ground rises
through the level (the yard's pool). A stream with cascades is several regions at stepped levels; a fall between them
is a `drop` (Q5.4) or a terrain ramp. A dam is a piece (C1) between two regions, with a state (C5) that lowers the upper
level.

**Readers.** Physics: query-only colliders per prism, as today's liquid boxes. Navigation: a walkable face under a
liquid region deeper than the wade tier is not walkable for a non-swimmer. This is D10-3 generalised: on the spike, the
navmesh has polygons on the yard pool's terrain bed under its level (F164). The sim: contact by
point in prism and under the level. The renderer: the liquid surface is the region's polygon at its level.

**Validation.** Q9's bank bands, sampled along the shore line (where the terrain crosses the level); depth tiers per
region.

### C4 Measured fit

**Data.** None new. The rungs (Q7) stay as generation targets for required routes and declared size gates.

**What it is.** The validator measures every gap and every overhead clearance with the game's own two judges, per size
class and width group: the navmesh (is the group routed through?) and the body (does the controller carry the class's
capsule through?). The Probe (Q12.2) already has the navmesh path and the body sweep. A gap is classified by what it
admits. It is "unclear" where a judge lies inside the keep-away of its threshold, or where the judges disagree in the
dangerous direction (the navmesh routes a group through a gap one of its classes cannot pass). Part 6 measured that the
navmesh never did that in 198 gaps; every disagreement was the safe kind (the body passes, its group's navmesh is shut).

**Validation.** Class A gains "fit agreement" on required routes and declared gates. The exclusive-access share (Q7d)
counts the space a class reaches and its group's enemies cannot.

### C5 Properties as data, apart from the shape

**Data.** An archetype record keeps separate fields for:
- its shape (C1 parts, with a seed);
- its kind (`solid`, `foliage`, `grate`, `screen`, `dressing`: what it stops);
- its material roles per face group (Q16: the physical binding gives each a `MaterialId`, whose properties say
  burnable, burrowable, climbable);
- its states (Q15.10, Q21: a part list per state, `when`);
- its presentation (the builder id and the skin; never hashed: G1b answer 3).

None forces another. A bush can be a `foliage` clump of `leaf` in a rock's shape; a reed bed a `screen` region; a dam a
`grate` of `wood` with two states. `climbable` and `burrowable` come from the material and the face's slope, never from
a new role (Q16.6c).

**Readers.** As today: physics and navigation read the flags and the area bytes; the sim reads `MaterialId` and the
states; the renderer reads the presentation.

**Validation.** The archetype and recipe validator (Q14.7's `validateRecipe`) refuses a field that names no registry
entry, and a kind that contradicts its material (a `screen` whose material stops bodies). The phantom-concealment lint
(Q15.8) checks that a `screen` or `foliage` piece hides on screen what it blocks in the sim. Every state is validated as
Q10f says (all base, all changed, each single), with R2's bands on each state's parts.

### The brief's prompts, answered

- **Can one shape description serve rocks, roots, arches, dens, logs and built pieces, as the collider and the drawn
  shape?** Yes: convex parts. The drawn shape is the parts' faces plus visual-only bevels and facets inside the
  tolerance (Q15.7); the collider is the parts. On the spike, rocks, a leaning rock, a six-rock cluster, a five-part
  arch, an eighteen-part tunnel, a three-part den, wedges and blocks all build, collide, route and draw from the same
  lists.
- **Does an object need separate records for shape, kind, material, states and interactions?** Yes (C5). Q15 (proxy,
  envelope, kind), Q16 (roles and bindings), Q10f and Q21 (states) already separate them in the design. The kit couples
  them today only because a proxy is boxes and a kind is fixed per archetype.
- **What makes overlapping walkable spaces work for physics, the navmesh, sight and the camera at once?** Overhead
  convex parts with stacked spaces (C1 + C2). Physics and sight need nothing beyond the colliders. The navmesh handles
  layers by height once the inside of solids is marked. The camera needs the space's clearance and pull-in; part 6
  measures where it suffers (the tunnel and the den). SDF volumes are one builder of such spaces, not a requirement.
- **What bounds a region that is not a rectangle?** Convex prisms (C3), from the same points as C1. Terrain cut by a
  water plane makes the visible and physical shore; the region only has to contain it.
- **How does a body's size decide where it fits when gaps are not on a fixed ladder?** By measurement with both judges
  (C4). Part 6: the navmesh opens a group's gap 0.20–0.70 m wider than the group's smallest class needs, always on the
  safe side, and turning a gap moves the navmesh's threshold by up to +0.19 m (the narrow group: 1.15 m straight, 1.34 m
  at 45°).

## 4. The restrictions

### The guarantees every proposal keeps

These are not up for review. Each restriction below is judged by whether it still serves one of them, and none is
proposed for dropping until its record names what keeps the guarantee instead.

| Guarantee | What it means here |
|---|---|
| Predictable movement | the navmesh and the body agree about where a body can go, and a body moves without snags, kicks or jitter |
| Combat readability | a player can tell whether they are covered, seen, or able to fit, by looking |
| Accurate collision | what is drawn is what stops a body, a shot and sight (Q15.3, Q15.7, Q15.8) |
| Camera usability | the lens keeps its clearance; pull-in and fade stay rare on the routes a player must take |
| Fair gameplay | required routes admit every body; exclusive space is budgeted and has counterplay (Q7, Q11) |
| Determinism (D2) | the same recipe, seed and versions give the same map, byte for byte, in every engine |
| Maps as validated data | every map passes its gates before it is played; a moved fingerprint is a stop (Q19.6) |

The recommended directions use five words: **hard constraint** (the generator never emits it; a typed failure),
**generation constraint** (the builders aim for it where it matters; validation confirms), **validation criterion** (a
gate measures it on the finished map), **design guideline** (authors follow it; no gate), **drop**.

### R1 Cover tops only on the ladder (1.45, 2.00, 3.70 m) and the legal tops

- **Set by:** Q15.5, Q15b (provisional since Q15c); docs/tasks/G1a.md "Facts"; F90, F94, F146.
- **Original problem.** Q15.5: "Cover heights are a ladder with dead-bands ... No cover top lies within 0.10 m of a class
  height." A top just under or over a body leaves it "hidden by a hair" or "showing by a hair": nobody can tell which.
  With the tilt ranges (G1a "Facts") the legal tops shrank to "≤ 0.45, 1.40–1.45, 1.95–2.10 and ≥ 3.70 m".
- **Still relevant?** The ambiguity is real. Measured (part 6, cover study): for 240 species, the share whose body top
  or eye lies within ±0.10 m of a cover top is 13 % at 1.45 m, 5 % at 2.00 m and 0 % at 3.70 m, but 40–43 % of the
  heroes (29–35 % of all species) at 0.90–1.05 m. But Q15c asks for the opposite of a ladder: "Support partial exposure, partial concealment and
  partial cover rather than unnecessarily binary states", "standardize physical rules, not physical outcomes". And the
  rule applies to every solid's top, so a natural rock cannot be 1.2 m tall.
- **Guarantee or implementation?** The guarantee is readability (can I tell if I am covered?). The ladder is one way to
  get it, by forbidding every height where the answer is unclear.
- **Alternatives.**
  1. Keep the ladder everywhere (today).
  2. Ladder for designated cover pieces in combat spaces (`cover-zone`), free heights for everything else, with an
     "unclear cover" validation criterion per combat space (the share of sight samples whose answer flips within
     ±0.10 m of a body or eye height) under a tunable cap.
  3. Free heights everywhere, and make exposure readable in play: a signal that tells a player they are seen (I2c's
     language) and partial cover (F90) so a hair's difference is a hair's effect, not a binary flip.
- **Implementation cost.** 2: the metric is a class D gate over sampled lines (the cover study's method on a map's
  samples): about a day with C4. 3: F90's partial cover is I4 and sim work; the signal is I2c's.
- **Performance.** None at run time for 1 and 2 (generation only). 3 adds partial-cover samples to the shot check (F90:
  unmeasured).
- **Recommended direction.** Generation constraint for designated cover (keep the ladder as the target there), and a
  validation criterion ("unclear cover" share) for every combat space; drop it as a hard rule for other solids. Move
  toward alternative 3 as F90 and I2c land; the ladder can then be retired.

### R2 The step band (≤ 0.50 or ≥ 0.80 m) and the slope band (≤ 40° or ≥ 50°)

- **Set by:** Q6; tests/envelope.test.ts.
- **Original problem.** Q6: "The controller (exact numbers) and the navmesh (heights rounded to 0.05 m cells) are two
  judges of where a body can go. A value close to a limit can be judged differently by each: the tile maps have 227
  rises in (0.5, 0.6] m."
- **Still relevant?** Yes, and the spike shows it on irregular shapes:
  - A 0.70 m cover block (inside the step dead band) made a Tiny jitter on 5 ticks and climb 0.30 m partway before
    being stopped (part 6, "lines").
  - A wedge authored at 45° became 45.9° once its base was buried 5 cm. Every body walked up it (the controller's limit
    is 46°) while the navmesh refused it (45.5°). That is the exact disagreement the slope band exists to prevent.
- **Guarantee or implementation?** A guarantee (predictable movement): the two judges must agree.
- **Alternatives.**
  1. Keep both bands as hard constraints, checked on emitted faces (today's `band` backstop), extended to convex parts.
  2. One judge: navmesh walkability per triangle from the same slope test the controller uses. Narrows the slope band
     to about 1°, but the step band stays (it comes from the cells).
  3. Snap by construction: the rock builder clamps any face a body can touch from walkable ground out of (40°, 50°).
- **Implementation cost.** 1: the backstop samples convex faces and their rises against neighbours (about a day, with
  C1). 3: a builder rule, part of the archetype generator.
- **Performance.** Generation only.
- **Recommended direction.** Hard constraint, kept, applied to every emitted face including convex parts (1), with the
  builders satisfying it by construction (3). Natural rocks keep their freedom above 50° and below 40°.

### R3 Gaps only on the rungs (1.20, 1.60, 2.00, 5.00 m); nothing within 0.10 m of a size threshold

- **Set by:** Q6.4, Q7; D14; F141, F145; tests/rungs.test.ts.
- **Original problem.** The same two judges: a gap near a threshold may be open to one and shut to the other. D14 and
  F145 found the Q7 rungs themselves shut to the navmesh agents (1.10 m, 1.50 m) and widened them.
- **Still relevant?** Partly. Measured (part 6, "the two judges"), 198 gaps from 0.60 to 2.20 m, flat and bulging faces,
  turned 0°, 20° and 45°:
  - The navmesh was never more permissive than the body: no gap routed a group through where one of its classes could
    not pass.
  - In 134 gaps the body passed and its group's navmesh was shut. A body passes at about its footprint diameter (flat
    faces: Tiny 0.60–0.64, Small 0.80–0.85, Medium 0.92–0.95, Large 1.34–1.36, Extra Large 1.71–1.77 m; a bulge lets a
    Small through at 0.64–0.68 m); the navmesh opens for the narrow group at 1.15–1.34 m, for Large at 1.56–1.63 m and
    for Extra Large at 1.95–2.05 m. In that band a player passes and
    the enemies of their group cannot follow.
  - Turning the gap moves the navmesh's threshold: a 1.20 m neck (the narrow rung) is open straight and shut at 20° and
    45° (the narrow group opens at 1.25–1.34 m there); a nominal 1.60 m neck turned 20° (1.58 m on the lattice) is shut
    to Large.
- **Guarantee or implementation?** Two guarantees: fair routes (the navmesh never sends an enemy into a gap it cannot
  take; required routes fit every body) and readability (can I tell if I fit?). The rung ladder is the implementation.
- **Alternatives.**
  1. Rungs everywhere (today): natural clusters must leave gaps of exactly 1.20, 1.60, 2.00 m or seal them.
  2. Rungs as generation targets on required routes and declared size gates; any width elsewhere, classified by
     measured fit (C4): what each judge admits, and "unclear" when the dangerous disagreement appears or a judge is
     within the keep-away. The safe disagreement band counts as exclusive space (Q7d).
  3. Seal every gap under 2.00 m off required routes (no size gates in nature).
- **Implementation cost.** 2: the Probe's navmesh path and body sweep per gap: about two days (finding gaps between
  parts, sampling them, the class A gate). 3: a placement rule; it loses the size-dependent routes Q10(a) wants.
- **Performance.** Validation only: one navmesh query per group and one body sweep per class for each gap, on the map's
  own navmesh and physics world (the judges script built a fixture per gap; a map builds both once).
- **Recommended direction.** Validation criterion (2), with the rungs kept as generation targets where routes are
  required or gated. A turned gap on a required route adds 0.15 m to its rung (measured; F167), or is measured; it is never assumed.

### R4 Rectangular spaces, axis-aligned colliders, quarter turns only

- **Set by:** G1a answer 6 ("rectangles are enough for the first kit"); F149; src/rules/archetypes.ts header ("the
  physics world builds no yawed box").
- **Original problem.** Scope: the first kit only. Rectangles keep `emit`'s floor cuts, gap checks and skins simple.
- **Still relevant?** No as a rule; yes as a cheap case.
- **Guarantee or implementation?** Implementation restriction. No guarantee rests on it.
- **Alternatives.** Yawed boxes (the model already has `yaw`; physics refuses it today); convex parts (C1); polygon
  space outlines (C2).
- **Implementation cost.** Physics: build hulls (a few lines on the spike) and, if kept, yawed cuboids (not built: the
  spike's physics still refuses a yawed box; yawed cuboids were measured on their own in Rapier, scripts/g0b/
  shapecost.ts); the controller's exact path reads hull triangles (F70's mesh: done on the spike). Navigation: the inside marking (done on the spike). `emit`:
  floor cuts and the gap backstop generalised from rectangles (C1, C4). The camera's prop list. About two days.
- **Performance.** Measured: a yawed box costs 1.1 times an axis-aligned box per ray, 1.3–1.4 times per shape cast.
- **Recommended direction.** Drop. Replaced by C1 and C2; rectangles stay as their simplest case.

### R5 A proxy is 1–4 boxes; colliders come from proxies only; the drawn shape stays within 0.10 m (kit 0.05 m)

- **Set by:** Q15.2, Q15.3, Q15.7; docs/tasks/G1b.md "Decided without asking" 5 and 6; F157.
- **Original problem.** Q15.3: "Colliders come from semantics only ... No collider ever comes from a visual mesh." Q15.7:
  the render mesh "must fill the shrunk proxy and stay inside the grown one", so a shot never stops in clear air and
  never passes visible rock (G1b's option C, "shots stop up to 25 cm in visible air").
- **Still relevant?** The guarantee is essential: the owner asks for exactly it ("Prioritize consistency between the
  visible geometry and collision geometry", G1b answer 5). "1–4 boxes" is what makes rocks look like blocks.
- **Guarantee or implementation?** "Colliders from proxies" and the tolerance: guarantee. "Boxes": implementation.
- **Alternatives.** Convex parts as proxies (C1); a closed mesh per object (rejected: measured 4–5 times a hull per
  shape cast); a merged map mesh (part 8).
- **Implementation cost.** C1, plus the phantom-cover lint over parts (G1b's lint casts rays at the proxy: it needs the
  part's planes, an hour or two).
- **Performance.** Measured: a 16-point hull costs 1.8 times a box per ray and 1.5–1.6 times per shape cast; on the
  rockfield the crowd's tick p95 rose 4 % (1.223 → 1.274 ms; perf-sim.txt), and the partner's resolver rose too (mean
  15.6 → 16.2 µs, p95 24.1 → 27.8 µs; perf-sim.txt). The six bench walkers' controller cost fell (17.1 → 14.8 µs a
  body-tick; shapecost.txt): rocks are smaller than their boxes, so fewer of those walkers' moves meet one.
- **Recommended direction.** Hard constraint, kept: colliders from proxies, the drawn shape within the tolerance. The
  proxy becomes convex parts with a budget per piece (proposed: at most 8 parts and 32 points per part, a class C
  count) instead of 1–4 boxes.

### R6 Decoration at most 0.23 m where bodies go; taller only 9.30 m beyond reach

- **Set by:** Q15.9, Q17.5; G1a answer 4 (the lowest eye less 0.10 m); F97; CL-Q8 (the keep-out).
- **Original problem.** Dressing has no collider and blocks no sight, so anything taller than an eye hides on screen what
  the sim sees ("phantom concealment", Q15.8). The keep-out keeps tall dressing out of a backed-up camera's view.
- **Still relevant?** Yes. Measured (part 6, "low eyes"): from Tynamo's eye (0.33 m), a 0.30 m plant 2 m ahead hides
  the ground for 19 m behind it; a 0.45 m plant hides everything behind it. The near-lens fade (I2b) removes plants
  between the lens and the Pokémon, not the ones ahead of it.
- **Guarantee or implementation?** Accurate collision and information (what hides on screen blocks sight in the sim).
  The 0.23 m number is derived from it.
- **Level ground.** ROADMAP F161 (G1c), "The decoration limit assumes level ground", for this review: the limit is
  measured from the plant's own ground, so a body standing lower (in a pond, in a pit) can be covered by a plant on the
  bank above it. G1c lowers the limit beside a drop as a provisional rule. The direction below covers it: the limit is
  a validation criterion measured from the lowest walkable ground within view of the plant (the phantom-concealment
  lint's samples), and G1c's eased rule is the generation rule that meets it.
- **Alternatives.** 1. Keep. 2. Taller plants as the `screen` kind: a concealment region that blocks sight in the sim and
  stops nothing else (R7). 3. Draw actors through dressing (an x-ray): rejected for readability and the look.
- **Implementation cost.** 2 is C3 plus the sim's screen rule (I4).
- **Performance.** A screen adds a sight-only query per sight ray (CL-Q7's gate counts: 580 queries a pass at 500
  enemies).
- **Recommended direction.** Hard constraint for dressing, kept. Taller vegetation is not dressing: it is a `screen` or
  `foliage` piece (R7). The number follows the lowest eye, as G1a answer 4 set it, measured from the lowest walkable
  ground in view of the plant (G1c's F161), as a validation criterion of the phantom-concealment lint.

### R7 A tall plant or object must be a gameplay kind (mandatory collision for taller vegetation)

- **Set by:** Q17.2 ("Anything that must block, hide or be stood on is gameplay tier by definition"); Q15.4 (the
  `screen` kind: bodies and shots pass, sight stops).
- **Original problem.** Consistency: a plant that hides a body on screen must hide it in the sim.
- **Still relevant?** Yes, and it does not require collision. The owner's wording ("mandatory collision for taller
  vegetation") describes the build, not the rule: Q15.4 already has `screen`, which stops nothing but sight. Today no
  screen works: the range's tall grass is an inert rectangular concealment volume until I4 (D15), and F95 records that
  decoration grass hides on screen only.
- **Guarantee or implementation?** Guarantee: consistent information. "Collision" is an implementation gap (no working
  screen).
- **Alternatives.** 1. Tall plants as `foliage` (they stop bodies): blocks movement in grass, which no player expects. 2.
  `screen` regions (C3) with the sim's sight rule: grass and reeds conceal, bodies walk through, shots pass. 3.
  Partial screens (density: a sight ray through 1 m of grass is 50 % likely to be stopped): F90's partial concealment.
- **Implementation cost.** 2: the region (C3) and the sight rule (Q12.9's): about a day, now or in I4. 3: I4 and F90.
- **Performance.** As R6's.
- **Recommended direction.** Keep the rule ("a tall plant is a gameplay kind"). Make the `screen` kind real early, so the
  answer to "tall plants" is "they hide you and you walk through them", not "they collide".

### R8 Gameplay pieces only in `cover-zone` spaces, on the lattice, from registry patterns

- **Set by:** Q17.3.
- **Original problem.** Keep pieces out of required routes' clear width; keep placement symmetric, validated and
  data-driven.
- **Still relevant?** Yes. The lattice also makes the hulls exact (C1): integer points give the same hull everywhere.
- **Guarantee or implementation?** Fair routes and determinism.
- **Alternatives.** Free positions in floats: loses exact hulls and band checks.
- **Implementation cost.** None to keep; new natural patterns (a cluster with jitter, scree on a slope, edge-hugging
  boulders at a cliff foot) are registry entries.
- **Performance.** None.
- **Recommended direction.** Generation constraint, kept. Points on the lattice stay a hard constraint (exactness).
  Yaw becomes free (points rotated and rounded to the lattice).

### R9 Combat rooms at least 10.18 m on the short side and 3.66 m high for the camera

- **Set by:** CL-Q8; F138.
- **Original problem.** The far bound of the camera law for the largest body must fit inside an enclosed combat space.
- **Still relevant?** Yes for enclosed combat and objective spaces. Natural shelters are mostly smaller. Measured (part 6,
  "the camera"): under the arch the follow distance fits 75–100 % of poses for every class that fits; inside the yard's
  2.6 m tunnel only 21–63 %, and an Extra Large lens is pulled in to nothing in some poses; in the den a Small's lens
  keeps 0.18 m under the slab (the deck clearance is 0.45 m).
- **Guarantee or implementation?** Camera usability (a guarantee) for combat spaces.
- **Alternatives.** 1. Keep for combat spaces; small natural shelters are `hidden` or `transit` and rely on pull-in and
  fade (CL-Q9). 2. Size rooms for the closer camera (F138: the owner's decision). 3. A per-space camera rule (closer
  framing in a tunnel): the camera is final (camera review); not proposed.
- **Implementation cost.** 1: none; the role decides. A validation criterion per enclosed space role.
- **Performance.** None.
- **Recommended direction.** Validation criterion by space role: combat and objective spaces keep the clearance;
  shelters, dens and tunnels off required routes may be smaller. The free-arm share per class (the probe of part 6) is
  reported per enclosed space.

### R10 Terrain is height-grid patches (no overhangs); the collision trimesh cap of 80,000 triangles

- **Set by:** Q3, Q20.
- **Original problem.** One source (the drawn ground is the colliding ground), holes for liquids and mouths, a bounded
  build.
- **Still relevant?** Yes. Overhangs come from convex parts on the terrain (C1), and caves from Q4. The cap is not set by
  controller cost (G1a measured it flat); it bounds memory and build time.
- **Guarantee or implementation?** Accurate collision (one source), determinism.
- **Alternatives.** Terrain as a general mesh with overhangs: loses the grid's band checks and simplicity.
- **Implementation cost.** None.
- **Performance.** Hull triangles are not trimesh triangles to Rapier. Measured: 212 hulls add 0.94 MB of wasm memory
  and 12 ms of Rapier build (Q20's caps: 8 MB, 50 ms).
- **Recommended direction.** Hard constraint, kept. Add a convex-part budget beside it (R5).

### R11 Liquids are level rectangles

- **Set by:** Q9; G1a's kit.
- **Original problem.** The first kit; a liquid volume is a box between its bed and its level.
- **Still relevant?** The flat level is (the contact rule needs it). The rectangle is not: the concept's pools, streams
  and shores are curved, and streams step down in cascades.
- **Guarantee or implementation?** Level: guarantee (predictable swimming). Rectangle: implementation.
- **Alternatives.** C3 regions (convex prisms at a level, terrain for the bed and shore); one region per cascade step.
- **Implementation cost.** The region shape (C3), the navmesh rule for faces under a liquid (F164), the
  bank-band check along the shore line: about two days, part with I4.
- **Performance.** A sensor hull per prism instead of a box: one more point test per contact query.
- **Recommended direction.** Drop the rectangle; keep one flat level per region (hard constraint).

### R12 The 0.05 m lattice; the 128 m plan ceiling; the dressing keep-outs

- **Set by:** Q1, Q6.1; G1a answer 1; Q17.5.
- **Original problem.** The lattice: no float accumulates in height decisions (Q6a). The plan ceiling: a budget (Q20).
  The keep-outs: dressing never on a station, a landing, a portal or in a camera room.
- **Still relevant?** Yes. The lattice is what makes C1's hulls exact. The plan ceiling is a tunable (Q20a).
- **Guarantee or implementation?** Determinism (lattice), budgets (plan), readability (keep-outs).
- **Alternatives.** None better found.
- **Implementation cost.** None.
- **Performance.** None.
- **Recommended direction.** Lattice: hard constraint. Plan: a tunable budget, raised with data (Q20a). Keep-outs: hard
  constraint for dressing.

### Restrictions the use cases ran into

R13 to R17 were not on the brief's list. The spike and the use cases ran into them.

### R13 Floor occupancy by rectangle subtraction

- **Set by:** `emit`'s `topOf` (src/world/gen/emit.ts); F166.
- **Original problem.** Recast fills no solid, so the floor under a box must be cut from the walkable faces, or a body
  shorter than the box finds walkable navmesh inside it.
- **Still relevant?** The problem is; the rectangle is not: any non-box solid leaves walkable navmesh inside it.
- **Guarantee or implementation?** Implementation restriction (the guarantee is accurate collision for the navmesh).
- **Alternatives.** 1. Cut floor faces by convex polygons in `emit` (polygon clipping and triangulation per floor). 2.
  Mark the inside of every closed part not walkable in the navmesh build (built on the spike: height bins of 0.1 m,
  `markConvexPolyArea`). 3. Test each span's top for inside-ness (needs the heightfield's spans in JS).
- **Implementation cost.** 2: about 30 lines on the spike (src/nav/build.ts).
- **Performance.** Measured: the navmesh build rises 34 % on 212 rocks (312 → 417 ms); no polygon was left inside a rock
  (class A "pits" passed for every group).
- **Recommended direction.** Replace with 2: a hard constraint, owned by the navmesh build.

### R14 The lens passes box props only

- **Set by:** src/render/rigworld.ts `PropIndex` (I2b; the owner's 2026-11-18 rule that props never stop the lens);
  F165. *Superseded (D69, 2026-12-30): solid cover, props included, stops the lens; only what stops no shot passes it.*
- **Original problem.** The lens must pass props and dissolve them, and the index tested boxes only because props were
  boxes.
- **Still relevant?** The rule is; the box test is not: a convex `cover`, `foliage` or `trunk` piece would stop the lens
  where a box one is passed.
- **Guarantee or implementation?** Implementation restriction (the guarantee is camera usability).
- **Alternatives.** The index tests a point against a part's planes (C1's hull planes), or against the part's bounding
  box first and its planes second.
- **Implementation cost.** Hours (an estimate; not measured).
- **Performance.** A plane test per prop near the lens ray; not measured. The lens casts a handful of rays a frame
  (rigworld.ts).
- **Recommended direction.** Replace (part of N1): the prop index reads parts.

### R15 Ramp cheeks

- **Set by:** G1a "Decided without asking" 9: walls to 3.70 m along every ramp and stair flight.
- **Original problem.** No side of a slope meets walkable ground inside the step dead band (Q6.2).
- **Still relevant?** For kit ramps, yes. A tilted rock or a root has open sides, and the yard's slope wedges have none.
- **Guarantee or implementation?** The band is the guarantee (R2); cheeks are one way to meet it.
- **Alternatives.** Cheeks everywhere; or R2's band checked on the slope's emitted side faces against the ground beside
  them.
- **Implementation cost.** None for kit ramps; the band check on part faces is R2's (about a day, with C1).
- **Performance.** Generation only.
- **Recommended direction.** Generation constraint for kit ramps; natural slopes are checked by R2's backstop.

### R16 Gameplay pieces are not walkable navmesh

- **Set by:** `walk: false` on archetype proxies (src/world/gen/build.ts); Q15.6 treats jumpable tops as landing spots
  in validation only.
- **Original problem.** Rocks are cover, not floors; an enemy should not path over them.
- **Still relevant?** For cover rocks, yes. Natural terraces of rock, stepping stones and root bridges must be walkable
  to enemies too.
- **Guarantee or implementation?** Implementation choice (the guarantees are predictable movement and R2's bands).
- **Alternatives.** A walkable flag per archetype, with walkability per face from its slope (built on the spike:
  `walk: true` on the slope ladder).
- **Implementation cost.** In N1 (the spike's `emitConvex`: a few lines).
- **Performance.** More walkable faces mean more navmesh polygons; not measured separately (the yard's navmesh builds in
  143 ms).
- **Recommended direction.** Replace: walkability per archetype, per face by slope, inside R2's bands.

### R17 Every level change between spaces is an explicit link with flat landings

- **Set by:** Q5.4.
- **Original problem.** No portal hides a height difference beyond the step band; landings are sized from the largest
  body.
- **Still relevant?** Between spaces, yes. Natural ground changes level by slopes inside one space (terrain, a walkable
  rock top).
- **Guarantee or implementation?** Guarantee (predictable movement) between spaces.
- **Alternatives.** None needed.
- **Implementation cost.** None.
- **Performance.** None.
- **Recommended direction.** Hard constraint, kept, between spaces; inside a space R2's bands govern.

## 5. The stations as habitat features

A study for G1d (on hold). One row per station of the range (all 37, src/rules/maps/range.ts): the rule it teaches or
tests, natural features of the concept that could carry it, the capabilities those features need (part 3), and whether
today's kit can build the feature. No positions and no layout: those are G1d's, after the owner's evaluation (D25).

"Kit today" is **yes** (the natural form builds now), **boxy** (the station builds, but only as boxes and rectangles),
or **no**.

| # | Station | Rule | Natural features | Needs | Kit today |
|---|---|---|---|---|---|
| 1 | spawn | the match starts here | a sheltered nest at the clearing's edge, under the great tree's canopy | terrain; C1 (roots as edge) | boxy |
| 2 | firing-field | targets to hit | the sunlit central clearing; targets by the stone ring | terrain; C1 (ring stones) | yes (flat), boxy (ring) |
| 3 | terrace | stairs climb 2.00 m; walking off the edge drops back | an amphitheatre tier of rock with worn stone stairs | C1 (tier edges), C2 (polygon tier) | boxy |
| 4 | jump-block | a 1.45 m top a jump reaches | a flat-topped boulder, or a root hump, at jump height | C1, R1 | boxy |
| 5 | cover-rocks | the narrow group hides behind 1.45 m; larger bodies show their tops | scattered boulders of varied heights and sizes | C1, C4 (unclear cover), R1 | boxy |
| 6 | throwables | Light bodies any hold move picks up | loose stones and small logs by the clearing | none new | yes |
| 7 | tall-grass | tall grass hides a body on screen and in the sim; Fire burns it | a reed bed or a grass patch with a natural outline; a bamboo grove | C3 (screen region), C5, I4 | boxy, inert |
| 8 | pond-wade | the wade tier, 0.30 m deep | the pool's shallows by a beach | C3 (liquid region on terrain), Q9 | boxy |
| 9 | pond-swim | swimming at the surface | the deep pool | C3 | boxy |
| 10 | pond-dive | the dive tier, 3.00 m deep | the plunge pool under the waterfall | C3, C1 (cliff) | boxy |
| 11 | ramp | a required-route ramp at most grade 0.5, 5.00 m wide | a worn earth ramp up a terrace; a broad root ramp | terrain or C1 (a wedge) | yes |
| 12 | step | a 0.45 m step every Pokémon walks up | a low rock ledge; a root lying across the path | C1, R2 | boxy |
| 13 | wall | a 1.40 m wall no Pokémon walks up; a jump clears it | a rock ledge or a fallen trunk at jump height | C1, R2 | boxy |
| 14 | hills | continuous terrain, every slope walkable | the basin's rolling ground | terrain | yes |
| 15 | cover-rungs | the cover ladder: 1.45, 2.00 and 3.70 m | three standing stones of a stone ring, graded | C1, R1 | boxy |
| 16 | gap-narrow | 1.20 m admits the narrow group, refuses Large | a cleft between boulders; a gap under roots | C1, C4 | boxy |
| 17 | gap-large | 1.60 m admits Large, refuses Extra Large | a wider cleft between rocks | C1, C4 | boxy |
| 18 | gap-any | 2.00 m admits every body | a passage between rocks | C1, C4 | boxy |
| 19 | low-ceiling | a 2.00 m ceiling admits Large, refuses Extra Large | the den under the great tree's roots | C1 (roof parts), C2, C4 | boxy |
| 20 | high-ceiling | a 3.70 m ceiling admits every body | a rock arch hall; a root arch over the path | C1, C2 | boxy |
| 21 | narrow-tunnel | a 1.20 m tunnel for the narrow group | a hollow fallen log; a root tunnel | C1 (parts along a curve), C4 | boxy |
| 22 | camera-room | a camera-clearance room | a rock hollow under a cliff overhang; the space under the great tree's canopy | C1, C2, R9 | boxy |
| 23 | camera-corridor | a 5.00 m corridor, 3.70 m clear: the camera pulls in | a gorge path between cliffs under an overhang | C1, C2, R9 | boxy |
| 24 | underwater-passage | a submerged passage with an air pocket | a flooded cleft under a rock bridge; air under roots | C1, C2, C3 | boxy |
| 25 | breakables | one breakable per strength tier | a stump, a fallen log, a dead tree in a woodland pocket | C1, C5 (states) | boxy, inert |
| 26 | timed-hazard | a timed hazard on a schedule with a warning | a steam vent among rocks; a spot under a crumbling ledge | C3, I4 | boxy, inert |
| 27 | lethal-edge | a railed edge over a kill volume | a cliff edge over a ravine, a root or stick rail | C1 (grate parts), terrain | boxy |
| 28 | feature | one stateful feature | a stick dam that breaks and drains a pool; vines that burn away | C1 (per-state parts), C3, C5 | no (a pad) |
| 29 | spawn-barrier | a team spawn barrier | a ring of standing stones round a team's den | C3 (barrier region) | boxy, inert |
| 30 | item | an item candidate | a berry bush | none new | yes (a marker) |
| 31 | sandbox | open ground for temporary objects and reactions | a sandy flat by the stream | terrain, C5 | boxy |
| 32 | soft-soil | soft soil a burrower travels under | a loamy bank by the stream | C3 (outline), C5 (burrowable) | boxy, inert |
| 33 | burrow-exit | an underpass only a burrower reaches | soil under a root wall | C1, C3, C5 | boxy, inert |
| 34 | climb | a climbable 3.70 m wall to a shelf | a cliff face with vines to a resting ledge | C1, C5 (climbable) | boxy, inert |
| 35 | flight-course | a flight course under the flight cap | the air between canopies and cliff tops | C1 (canopy parts), Q8 | marker, inert |
| 36 | flight-perch | a refill perch only a flyer reaches | a rock spire; a canopy top | C1 | boxy, inert |
| 37 | cave | a small cave | a small cave behind the waterfall | C2, and Q4 (SDF) or C1 chamber parts | no |

Summary: 3 stations build in their natural form today (6, 11, 14), and 2 more are markers (30, and 35's course). 30
build only as boxes or rectangles. 2 cannot build (28's feature, 37's cave). With C1–C5, every station has a natural
form; the cave can be C1 chamber parts before Q4's SDF builder (Q4d's fallback).

## 6. Measurements

All on the spike branch `spike/g0b-shapes`: the code measured is `0ffb00e`. `1bdad4c` adds the record's copy and
changes the debugging probe scripts/g0b/dbg.ts (it now checks the pool's bed, which produced dbg.txt); `4997c50` adds the
raw output and changes tools/g0b-yard.mjs (it names its report per run and drops the den-inside pose). Apple M3 Max, Node 24.21.0, headless or headed Chromium 158. Every command below runs in a checkout of the spike branch (the
scripts under `scripts/g0b/` and `tools/g0b-yard.mjs` exist only there). Raw output: `docs/g0b/` on the spike branch. The spike adds, for measurement only: a convex-part
piece in the space IR (`IRShape`), an exact integer hull (`src/world/gen/hull.ts`), a `HullCollider` in the model, its
Rapier build and 64-bit heights, the navmesh's "inside a closed part is not walkable" marking, and four maps: the
**shape yard** and the **rockfield** as hulls, as closed meshes and as bounding boxes. The shipped maps are untouched:
`range` 6170447a390f2134 and `range-slice` c2dcd2c4864ab720 on the spike, as recorded.

On the spike (`0ffb00e`), `npm test` gives 831 tests, 828 pass and 2 fail, both expected of a spike: the new maps have no golden
fingerprint (tests/worldhash.test.ts), and `emitConvex` reads `Math.cos` where production code would use detmath (the
determinism guard, tests/determinism.test.ts).

### The maps

`npx tsx scripts/g0b/gen.ts` (generation, median of 5; `docs/g0b/gen.txt`) and `npx tsx scripts/g0b/budget.ts <map>` (one map per process:
the Rapier build and memory with Rapier's start-up, the navmesh build for the three width groups, median of 3):

| Map | Generation | Colliders | Render triangles | Model | Rapier build, memory | Navmesh build |
|---|---|---|---|---|---|---|
| range (as shipped) | 16.8 ms | 162 (159 boxes, 3 trimeshes) | 2,868 | 158 KB | 29.2 ms, +0.31 MB | 299 ms |
| shapeyard | 5.7 ms | 61 (50 hulls, 9 boxes, 2 terrain) | 2,302 | 166 KB | 30.6 ms, +0.38 MB | 143 ms |
| rockfield-box (212 rocks as boxes) | 70.4 ms | 213 | 3,634 | 144 KB | 26.9 ms, +0.19 MB | 312 ms |
| rockfield (212 rocks as hulls) | 39.9 ms | 213 | 7,226 | 278 KB | 39.1 ms, +1.13 MB | 417 ms |
| rockfield-mesh (closed trimeshes) | 38.7 ms | 213 | 7,226 | 278 KB | 36.9 ms, +1.19 MB | 412 ms |

Against the recorded numbers: G1a recorded the range's generation at 12.5–17 ms and its navmesh build at entry at
307–353 ms; both agree. The Rapier build here includes Rapier's start-up in a fresh process (about 25 ms); warm, in one
process (shapecost below), it is 1.4 ms for the boxes and 6.6 ms for the hulls (G1a: 1.2 ms for the range).

Read: hulls cost the navmesh build 34 % more (the inside marking), Rapier 0.94 MB and about 5–12 ms more, and the
renderer twice the triangles of boxes (7,226 against a 150,000 budget). The boxes' generation is slower than the
hulls' (70 against 40 ms) because `emit` subtracts 212 rectangles from the floor (R13).

### Collision cost

`npx tsx scripts/g0b/shapecost.ts`. One obstacle, Rapier's own cost per call (µs):

| Shape | Ray | Ball cast (r 0.4) | Cylinder cast (r 0.46, h 1.0) |
|---|---|---|---|
| box, axis-aligned | 0.646 | 2.253 | 2.348 |
| box, yawed 30° | 0.722 | 3.028 | 3.360 |
| hull, 8 points | 1.052 | 3.188 | 3.441 |
| hull, 16 points (28 triangles) | 1.195 | 3.565 | 3.516 |
| hull, 26 points | 1.258 | 3.906 | 3.790 |
| the 16-point rock as a closed trimesh | 0.650 | 15.694 | 17.028 |
| three hulls (a compound rock) | 1.078 | 3.432 | 3.406 |

G1a recorded a box at 0.65 / 2.2 µs and a 16-point hull at 1.1 / 3.3 µs (a ray and a ball cast): these agree.

The rockfield through the game's `PhysicsWorld` (6 bodies of every size class walking circles through the rocks for
1,200 ticks; a support ray and a body sweep per call, µs):

| World | Controller per body-tick | Ray | Sweep | Moves cut by contact |
|---|---|---|---|---|
| rockfield-box | 17.1 | 0.86 | 2.19 | 8.6 % |
| rockfield (hulls) | 14.8 | 0.93 | 2.09 | 2.1 % |
| rockfield-mesh | 18.4 | 0.90 | 3.61 | 2.2 % |

The hulls are cheaper for the controller than their bounding boxes: the boxes are bigger, so 4 times more moves meet
one.

The crowd at 500 (`PERF_RULES='{"world":{"source":"mesh","map":"<map>"}}' npx tsx scripts/perf-sim.ts 500 --repeat 3
--physics rapier --nav navmesh`, min of 3):

| Map | Tick p95 | Tick p99 | Physics' share | Resolver per partner move, p95 | Gate (2 / 3 ms) |
|---|---|---|---|---|---|
| rockfield-box | 1.223 ms | 1.436 ms | 33.6 % | 24.1 µs | pass |
| rockfield (hulls) | 1.274 ms | 1.498 ms | 33.2 % | 27.8 µs | pass |
| rockfield-mesh | 1.312 ms | 1.521 ms | 33.3 % | 77.2 µs | pass |

Read: hulls cost the whole tick 4 % at p95 and p99 against boxes. Closed meshes cost 7 % and triple the resolver's p95.
G1a's crowd on the mesh range was p95 1.375 / p99 1.560 ms (a different map; the same order).

### Movement on irregular shapes

`npx tsx scripts/g0b/yardwalk.ts` on the shape yard, the trainer of every size class (Pichu, Totodile, Croconaw,
Tauros, Feraligatr):

- **Routes:** 50 of 50 walks from the spawn to each of the ten yard pieces arrive; the capsule overlapped a collider on
  0 ticks.
- **Straight lines** (70 walks across the cluster's five gaps, through the arch, along the tunnel's six jogged segments,
  into the den, under the leaning rock, across the hollow, into the pool, over and along the cover row, diagonally
  through the cluster): **0 upward kicks**, and jitter on one walk only: a Tiny against the 0.70 m cover block (5
  ticks), which also rolled 0.30 m up its face before it stopped. 0.70 m lies in the step dead band (R2): this is the
  fault the band exists to prevent. The stops, every one (`docs/g0b/yardwalk.json`):
  - **Over the 0.70 m cover block:** all five classes stop at it, 5.10–5.66 m short of the line's end (0.70 m is above
    the 0.60 m step: a wall to every walker).
  - **Into the den:** Medium, Large and Extra Large stop at its 1.00 m ceiling (6.82–7.28 m short).
  - **The cluster:** an Extra Large stops at the 1.45 and 1.59 m gaps and on the diagonal (6.27–12.03 m short).
  - **Under the leaning rock:** the line runs into the rock's base. Tiny, Small, Medium and Large stop 3.22–3.96 m short:
    each where the lean meets its height (a Tiny reaches the base; a Large stops 0.74 m sooner, its head under the
    overhang). An Extra Large meets the overhang, slides round the rock, and ends 0.24 m from the line's end after 171
    ticks. That slide was not traced; it is the kind of slide the brief asks the owner to look for in the yard.
- **Seams:** no snag at a joint between parts (the arch's five, the tunnel's eighteen, the slope wedges against their
  platforms).
- **The slope band on tilted faces** (the slope ladder: 1.50 m wedges authored at 25°, 38°, 45° and 55°):

  | Wedge | As built | Navmesh on its upper half (narrow, large, xl) | Height reached walking up |
  |---|---|---|---|
  | 25° | 25.8° | yes, yes, yes | 1.50 m, every class |
  | 38° | 39.2° | yes, yes, yes | 1.50 m, every class |
  | 45° | 45.9° | no, no, no | 1.50 m, every class |
  | 55° | 55.9° | no, no, no | 0, every class |

  "As built" counts the 5 cm the wedge is buried below the floor. At 45.9° every body walks up (the controller's limit
  is 46°) while the navmesh refuses it (45.5°): the two judges disagree exactly inside the slope dead band (R2).

### The two judges

`npx tsx scripts/g0b/judges.ts`: a 28 × 28 m field split by a 3.70 m wall with one gap; 33 widths from 0.60 to 2.20 m;
flat faces ("slab") and faces bulging into the gap at 0.80 m high ("bulge"); turned 0°, 20° and 45°; the navmesh at plan
offsets 0, 3 and 6 cm; the body driven by the controller at the gap's centre. 198 gaps.

| Gap | Navmesh first open: narrow, large, xl | Body first passes: Tiny, Small, Medium, Large, XL |
|---|---|---|
| slab 0° | 1.15, 1.60, 1.95 m | 0.60, 0.80, 0.95, 1.35, 1.75 m |
| slab 20° | 1.26, 1.615, 2.02 m | 0.63, 0.85, 0.95, 1.36, 1.71 m |
| slab 45° | 1.34, 1.63, 2.05 m | 0.64, 0.85, 0.92, 1.34, 1.77 m |
| bulge 0° | 1.15, 1.60, 1.95 m | 0.60, 0.65, 0.90, 1.35, 1.75 m |
| bulge 20° | 1.25, 1.63, 2.01 m | 0.56, 0.68, 0.93, 1.32, 1.73 m |
| bulge 45° | 1.27, 1.56, 1.98 m | 0.57, 0.64, 0.92, 1.34, 1.77 m |

(Widths as built: the lattice rounds a turned face, so a nominal width moves by a few centimetres.)

- **No dangerous disagreement:** in none of the 198 gaps did the navmesh route a group through a gap that one of its
  classes could not pass.
- **134 safe disagreements:** the body passes and its group's navmesh is shut. A player of that class passes where the
  enemies of their group cannot follow.
- **Turning moves the navmesh's threshold:** the narrow group opens at 1.15 m straight and at 1.25–1.34 m turned; a
  1.20 m neck (D14's rung) is shut at 20° and 45°. The Large group opens at 1.60 m straight and at 1.56–1.63 m turned; a
  nominal 1.60 m neck turned 20° (1.58 m as built on the lattice) is shut. Offsets gave "mixed" answers only at 1.55 m
  straight (Large).
- **The body judges by its own shape at every height:** under the bulge a Small passes 0.65 m, because its capsule's
  rounded top clears the bulge at 0.80 m; the navmesh treats the bulge as a full-height wall for the whole narrow group.

### Enemy clipping

`npx tsx scripts/g0b/yardwalk.ts pursuit`: an enemy of each width group (Slugma, Heracross, Onix) pursues the player at
each yard piece and at 8 points of the rockfield. 54 pursuits, 37,100 grounded ticks: **the deepest clip is 0.000 m**
(F120's limit is 0.06 m; G1a's range: 0.025 m). 48 arrive. The 6 that do not (to the hollow and the pool beside it)
end with the enemy dead on the way. The navmesh has polygons on the pool's bed under its level (y −0.53 to −0.78 under
a level of −0.30 m; scripts/g0b/dbg.ts), so the likely cause is a route across the water; it was not traced pursuit by
pursuit. That is a finding (F164), not a clipping failure.

### The camera

`npx tsx scripts/g0b/camyard.ts`: the game's lens probe (src/render/rigworld.ts) at sample points in each place, 8
headings, the lens at the eye, the arm straight back. Follow distance (60 % of the far bound) and far bound per class;
"overhead" is the lens's clearance under what is above it (the deck clearance is 0.45 m).

| Place | Tiny (eye 0.33) | Small | Medium | Large | Extra Large | Giant (3.57 m) |
|---|---|---|---|---|---|---|
| open field (reference) | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % |
| under the arch | 100 % | 83 % | 75 % | 75 % | 75 % (overhead 1.18 m) | does not fit |
| inside the tunnel (2.6 m wide) | 63 % | 31 % | 25 % | 25 % | 21 % (shortest arm 0) | does not fit |
| inside the den (1.0 m high) | 100 % (overhead 0.57 m) | 46 % (overhead **0.18 m**) | does not fit | — | — | — |
| under the leaning rock | 71 % (overhead 0.75 m) | 75 % | 75 % | does not fit | — | — |
| in the cluster's gaps | 60 % | 70 % | 70 % | 78 % | 88 % | 100 % |
| the hollow's bottom | 25 % | 92 % | 100 % | 100 % | 100 % | 100 % |

(The share of poses where the follow distance fits.) Read: arches and gaps are kind to the camera; a 2.6 m tunnel is
not (a pull-in in most poses); a den low enough to exclude Medium leaves a Small's lens 0.18 m under the slab. The
hollow's Tiny share is the low eye against the bowl's rising ground. This is R9's evidence: small natural shelters off
required routes are acceptable with pull-in; combat spaces keep the clearance.

### Cover at in-between heights, and "unclear cover"

`npx tsx scripts/g0b/coverstudy.ts`, from the anatomy table (240 species with sim bodies, 58 heroes): for each cover
top from 0.45 to 3.70 m, per size class, the share fully hidden (top at least 0.10 m over the body), the share showing,
the median share of the body showing, and the share whose eye is over the top. Excerpt (full table in
`docs/g0b/coverstudy.txt` and `docs/g0b/cover.json`):

| Top | Hidden / shows / eye over (Tiny) | Small | Medium | Large | Extra Large | Unclear: all, heroes |
|---|---|---|---|---|---|---|
| 0.70 m | 25 / 0 / 0 % | 0 / 100 / 55 % | 0 / 100 / 98 % | 0 / 100 / 100 % | 0 / 100 / 100 % | 29 %, 28 % |
| 0.95 m | 100 / 0 / 0 % | 5 / 43 / 0 % | 0 / 100 / 62 % | 0 / 100 / 100 % | 0 / 100 / 100 % | 35 %, 43 % |
| 1.15 m | 100 / 0 / 0 % | 100 / 0 / 0 % | 0 / 84 / 2 % | 0 / 100 / 75 % | 0 / 100 / 100 % | 23 %, 29 % |
| 1.45 m (rung) | 100 / 0 / 0 % | 100 / 0 / 0 % | 100 / 0 / 0 % | 0 / 100 / 37 % | 0 / 100 / 95 % | 13 %, 16 % |
| 1.65 m | 100 % hidden | 100 % hidden | 100 % hidden | 0 / 77 / 0 % | 0 / 100 / 89 % | 19 %, 17 % |
| 2.00 m (rung) | 100 % hidden | 100 % hidden | 100 % hidden | 100 / 0 / 0 % | 0 / 100 / 61 % | 5 %, 3 % |
| 2.40 m | 100 % hidden | 100 % hidden | 100 % hidden | 100 % hidden | 24 / 68 / 11 % | 7 %, 0 % |
| 3.70 m (rung) | 100 % hidden | 100 % hidden | 100 % hidden | 100 % hidden | 100 / 0 / 0 % | 0 %, 0 % |

**The proposed measure, "unclear cover":** the share of the roster (and of the heroes) whose body top or eye lies within
±0.10 m (the keep-away) of a cover top: for them, a step, a tilt or a posture flips "hidden" or "sees over". The ladder's
rungs score 13 %, 5 % and 0 %; the worst heights are 0.90–1.05 m (40–43 % of the heroes). Per map, a class D gate
would cap the share of combat-space sight samples that are unclear.

### Low eyes

The same script. The lowest eye per class: Tiny 0.33 m (Tynamo), Small 0.52, Medium 0.68, Large 0.95, Extra Large
1.33 m. A plant of height p, 2 m ahead of the eye, hides the ground behind it for 2p / (eye − p) m, or everything when
it is taller than the eye:

| Plant | Tiny | Small | Medium | Large | Extra Large |
|---|---|---|---|---|---|
| 0.23 m (today's limit) | 4.5 m | 1.6 m | 1.0 m | 0.6 m | 0.4 m |
| 0.30 m | 19.2 m | 2.8 m | 1.6 m | 0.9 m | 0.6 m |
| 0.45 m | all | 13.8 m | 4.0 m | 1.8 m | 1.0 m |
| 0.60 m | all | all | 15.5 m | 3.4 m | 1.6 m |

What the near-lens fade (I2b, docs/RENDER3D.md "Props dissolve around the lens") already solves: plants between the lens
and the Pokémon, out to where the Pokémon stands. What it does not: a plant ahead of the Pokémon, between it and what it
looks at. A 0.30 m plant 2 m ahead of Tynamo hides a target's feet for 19 m; a 0.45 m one hides the whole of a Small or
Medium body behind it. So taller decoration with the fade would still hide, on screen, bodies the sim sees (R6).

### Determinism

`npx tsx scripts/worldhash.ts` (Node 24.21.0 against HeadlessChrome 158.0.8127.18): every map, the new ones included,
has the same fingerprint in both engines.

| Map | Node | Chromium |
|---|---|---|
| range | 6170447a390f2134 | 6170447a390f2134 (the golden) |
| range-slice | c2dcd2c4864ab720 | c2dcd2c4864ab720 (the golden) |
| shapeyard | e5c4fe53fa443cd2 | e5c4fe53fa443cd2 |
| rockfield | 039fe482e6ab0f74 | 039fe482e6ab0f74 |
| rockfield-mesh | ab19529d70ff26e0 | ab19529d70ff26e0 |
| rockfield-box | 457a849a8e12eef3 | 457a849a8e12eef3 |

### Budgets in the browser

`node tools/g0b-yard.mjs <build>/index.html <out> --species charmander` (headed Chromium, WebGPU, 1280 × 720, one
Pokémon and the range's four targets, no crowd; `docs/g0b/frames/report-charmander.json`): the yard's world is 19,593
triangles drawn (23,300 in the frame); its world build took 81 ms at load (normals 13.2 ms, bakes 33.9 ms); the GPU
timer's p95 over its running window read 0.71–1.09 ms across 16 of the 17 poses (the first pose had no reading).

G1b recorded the range at GPU p95 1.41 ms on WebGL 2 and 1.84 ms on WebGPU at 1920 × 1080 with S2's 240-actor crowd
(the 4.0 ms budget, I2a). The yard's run is not comparable: a smaller window and no crowd. It shows only that the yard's
hulls draw well inside the budget; a crowd frame on a natural map is N2's measurement.

### The playable check

The shape yard is built on the spike and opens with `?mesh=shapeyard` (the steps are in the task's report). It holds one
of each candidate: a leaning rock, a cluster of six rocks with uneven gaps, an arch of five parts, a tunnel of eighteen
with a bend, a den under a slab (1.0 m high), a hollow, a pool whose shore curves with the ground, a slope ladder (25°,
38°, 45°, 55°), cover blocks at 0.70, 0.95, 1.15, 1.35, 1.65, 1.90 and 2.40 m, a foliage bush at 0.9 and 1.6 m, the
hedge and tree archetypes, and tall grass at 1.45 and 0.70 m (inert screens until I4). Frames:
`docs/g0b/frames/` on the spike branch.

What to look for (the brief's "needs play"):
- Does a body move predictably along and over an irregular rock, with no snag and no slide you did not expect?
- Standing behind a cover block of an in-between height, can you tell whether you are hidden?
- At the cluster's uneven gaps, can you tell before you try whether your Pokémon fits?
- Under the arch and in the den, does the camera stay usable for a small and for a large Pokémon?
- Walking through the tall grass, does the screen still tell you what can see you? (The grass hides nothing in the sim
  yet: the screen rule is I4's.)

### Decided without asking (the spike's methods)

Engineering choices on the spike only (nothing of it merges). Each can be undone, is covered by the measurement it
serves, and has a measured result.
1. **The exact hull by brute force** over point triples, in integers. Alternative: quickhull (more code, the same
   result). At a few dozen points a part it is fast enough: the rockfield's 212 hulls generate in 40 ms.
2. **The navmesh's inside marking in 0.1 m height bins** with `markConvexPolyArea`. Alternatives: R13's 1 and 3.
   Result: +34 % navmesh build on 212 rocks; no polygon left inside a rock.
3. **The judges' fixture:** a 28 × 28 m field, the walls past the plan's edge (so the gap is the only way), the navmesh
   at offsets 0, 3 and 6 cm (rungcheck uses ten: three keep the run short, and "mixed" answers are reported), the body
   aimed at the gap's centre for 240 ticks at 4 m/s (16 m: it crosses the 6 m to the far side with room to spare).
4. **The camera probe:** 3–5 sample points a place, 8 headings, the floor read below a reference height per place (the
   seam's highest-surface read put bodies on the den's slab and the tunnel's roof).
5. **The yard capture** at 1280 × 720 with no crowd, Charmander for every pose and Tynamo and Hariyama under the arch and
   the leaning rock; two den frames were dropped (the capture tool's pose put the Pokémon on the slab, the same reading
   as F153).

## 7. Coordination

Every existing or planned item that shares a dependency with the proposal: who builds the shared piece once, and what
the others reuse.

| Item | Shared dependency | Built once by | Reused by |
|---|---|---|---|
| Natural rocks with collision to match (F157) | C1 convex parts | N1 (part 8's first step) | G1c's rock builder ("a formation from a list of convex pieces"), G1d's placement |
| Caves (F102, Q4) | C2 spaces with a ceiling; C1 chamber parts as Q4d's fallback | N4 (C2), N1 (parts) | the SDF cave builder after X1c writes a closed surface behind the same portal-frame contract; the range's cave station |
| Stacked spaces and footprints (F149, G2a) | C2 polygon outlines and stacking | G2a (it owns `plan` and `embed`) or N4 before it | River Gorge's "over" and "under" routes (Q11); root bridges and arches on the range |
| The camera (F138, F154, docs/CAMERA.md) | the lens probe over parts (R14); clearance by space role (R9) | N2 (the prop index over parts) | every enclosed natural space; F138's room-size decision reads part 6's camera table |
| Scale and cover (F90, F94) | the "unclear cover" measure (R1); free heights | N3 | I4's partial cover (F90); the anatomy table's dimensions (Q15c) |
| Hazards, surface states, destructibles, liquids, concealment (I4, Q9, Q21, F95, F155) | C3 regions (liquids, screens, hazards); C5 states as per-state parts; the navmesh rule under liquids (F164) | N5 (regions), N6 (screens) | I4's liquid rules, burning grass, breakables, the timed hazard; the dam feature |
| Burrowing, climbing, flight, diving (Q8–Q10, F141, F151) | C5 face properties (burrowable, climbable) from material and slope; C3 soil outlines; C1 perches | N5, N7 | each ability's task switches its station on; F141's small-only tunnel becomes a measured-fit question (C4) |
| The signal language (I2c) | Q15.8: what hides a signal on screen blocks sight in the sim | the colliders (C1) and screens (C3) | I2c's occlusion rules read the same `blocksSight`; no separate signal geometry |
| The look (G1c, F152) | the builders take shapes as data | G1c (builders), N1 (the part lists) | G1c draws today's boxes now and the parts later with no builder change; emitters (F152) for the waterfall's mist |
| The order: G2a, X1a, X1b, G1d | the space IR vocabulary; `MODEL_VERSION`, `WORLD_VERSION`; the range's replay baseline | the review's decisions (part 9) | G2a should start after N1 and N4 (its row already asks the owner first); X1a records the range's baseline; G1d places the natural formations |

Two dependencies are easy to miss:
- **The navmesh's floor occupancy** (R13) is shared by every non-box solid. Build it once, in the navmesh (as the spike
  does), not per builder.
- **The navmesh under liquids** (F164) is shared by every liquid with a terrain or part bed: the pool, streams, the
  underwater passage, Gorge's river.

## 8. The proposal

### The architecture

Five capabilities (part 3) over the pipeline WORLDGEN3D already has (Q1: `plan`, `check`, `embed`, `build`, `emit`,
`validate`, freeze, `dress`). Nothing is added to the pipeline; its vocabulary widens.

```ts
// the space IR (src/world/ir.ts): a gameplay-tier piece is an archetype placed with a yaw and a seed
interface IRPiece { id; archetype; space; at: [Lat, Lat]; yaw: number /* radians, detmath */; seed: number; params?: Record<string, number> }
// a convex part: whole lattice cells; plan absolute, heights above the piece's floor (build turns an archetype into these)
interface IRPart { pts: [Lat, Lat, Lat][] }
// a region (C3): convex prisms between two heights; a liquid keeps one flat level
interface IRRegion { id; kind: 'liquid' | 'concealment' | 'hazard' | 'kill' | 'barrier' | 'soil'; prisms: { poly: [Lat, Lat][]; y0: Lat; y1: Lat }[]; level?: Lat; liquid?: LiquidId; team?: TeamId }
// a space (C2, Q2a, Q5.3): a polygon outline, stacked by interval
interface IRSpace { id; role; tags; footprint: [Lat, Lat][]; floor: Lat; ceiling: Lat | null; medium; ... }

// archetypes (src/rules/archetypes.ts): C5's separate records
interface Archetype {
  id;
  shape: { gen: ShapeGenId; params: Record<string, number> };   // a registry of generators: 'box', 'wedge', 'rock', 'slab', 'log', 'chain' (parts along a curve)
  kind: 'solid' | 'foliage' | 'grate' | 'screen';
  roles: { top: MaterialRole; side: MaterialRole; under?: MaterialRole };
  walk?: boolean;                                                // its up-facing faces within the slope band are navmesh
  states?: Record<string, { gen: ShapeGenId; params } | null>;   // Q15.10, Q21: a part list per state (null: gone)
  tolerance: number;                                             // Q15.7
  builder: BuilderId;                                            // presentation, never hashed (G1b answer 3)
}

// the WorldModel (src/world/model.ts): MODEL_VERSION 4
interface HullCollider extends ColliderBase { shape: 'hull'; positions: Float32Array; indices: Uint32Array }
type Collider = BoxCollider | TrimeshCollider | HullCollider;   // a box stays a cuboid; anything turned or irregular is a hull
// a volume gains its prisms as hull sensors (or keeps `box` for an axis-aligned one)
```

Where each piece runs:
- `build`: archetype → parts (from the generator, its params and its seed on the `cover` stream), exact hulls in
  integers; regions → prisms; spaces → polygon floors, stacked.
- `emit`: one collider per part; navInput from walkable faces; render faces by role; the backstops over parts (R2's
  bands, the point-wise clearance under overhead parts).
- `validate`: class A reach and fit agreement (C4), class C part budgets, class D unclear cover (R1) and exclusive
  access, the camera report per enclosed space (R9).
- Physics: cuboids and hulls; 64-bit heights from the hulls' triangles.
- Navigation: solids rasterised; the inside of closed parts and the faces under deep liquid not walkable.
- The renderer: builders draw from part lists; the prop index and the lints read parts.

Choices inside the architecture, for the review:
- **Turned boxes are hulls.** A yawed cuboid is 2–31 % cheaper than its 8-point hull per query (part 6: a ray 0.72 against 1.05 µs, a cylinder cast 3.36 against 3.44 µs), but its
  corners are irrational and cannot stay on the lattice; a hull of lattice points is exact. Recommended: an
  axis-aligned box stays a cuboid; anything turned is a hull.
- **The navmesh owns floor occupancy** (R13): one rule for every solid, rather than each builder cutting the floor.
- **Generators, not stored meshes.** An archetype is a generator and parameters; the parts follow from the seed. No
  map file holds geometry, as WORLDGEN3D's "no shipped map files" asks.

### The alternatives

| | A. Today's box kit plus special cases | B. Convex shapes only | C. The whole environment as one triangle mesh | D. Recommended: convex parts, terrain grid, regions, measured fit |
|---|---|---|---|---|
| What it is | keep 1–4 axis boxes; add a yawed box, a log piece, an arch piece, a root piece as each is needed | every solid and the ground as convex parts; no terrain grid, no SDF | the drawn mesh of the map is its collider; per-piece data as tags on triangles | C1–C5: convex parts for every solid and volume, the height grid for ground, SDF caves later |
| Shape freedom | low: rocks stay blocks (the owner's G1b answer 5 asks otherwise) | high, but ground is faceted into thousands of parts | highest | high: any convex-part shape; curves by chains of parts |
| Collision accuracy | the envelope holds, by forcing the look to boxes | exact | exact by construction | exact (the parts are the colliders; the drawn shape within the tolerance) |
| Cost per query | lowest (box) | hull (+4 % tick at 212 rocks) | measured: a closed mesh costs 4–5 × a hull per shape cast and 3 × the resolver's p95 (+7 % tick) | hull where needed, cuboid elsewhere (+4 % tick at 212 rocks) |
| Per-piece kind, material, state | yes | yes | lost or bolted on (triangle tags); breaking means re-cutting the mesh | yes (C5) |
| Navmesh | as today | needs the inside rule (built) | needs a closed, oriented mesh to know the inside | needs the inside rule (built; +34 % build) |
| Contract change | none now; one per special case later | as D, plus terrain moves | a new collider class and a new tagging scheme | `HullCollider` (MODEL_VERSION 4), regions, polygon spaces |
| Against the owner's "avoid bespoke implementations" | fails: a piece per object | passes | passes | passes |
| Verdict | not recommended | not recommended: the grid is better ground (Q3: holes, one source, band checks) | not recommended: slower, loses per-piece rules | recommended |

### Foundational, habitat-specific, purely visual

| Work | Label |
|---|---|
| C1 parts in the IR, the exact hull, `HullCollider`, Rapier hulls, 64-bit heights from hull triangles, the hash | foundational |
| The navmesh's inside rule (R13) and under-liquid rule (F164) | foundational |
| The band backstop and point-wise clearance over parts; the prop index; the phantom lints over parts | foundational |
| C2 polygon spaces and stacking (F149) | foundational |
| C3 regions: liquids, screens, hazards, soil, barriers as prisms | foundational |
| C4 measured fit, the "unclear cover" metric, the camera report per space | foundational |
| C5 archetype records: shape generator, kind, roles, states, builder | foundational |
| Shape generators: box, wedge, rock, slab, log, chain-along-a-curve | foundational (a library every habitat uses) |
| Formation recipes: the great tree and its roots, root arches and bridges, stick dams, stepping-stone pools, a terrace amphitheatre, the waterfall pool, scree, a stone ring | habitat-specific |
| The range's layout and its natural stations (G1d) | habitat-specific |
| Facets, bevels, moss caps, strata, claw marks, cracks, bark, the waterfall's mist, all inside the tolerance | purely visual (G1c and its successors) |

### The migration

- **Contracts.** The WorldModel gains `HullCollider` and region prisms: `MODEL_VERSION` 3 → 4. Every golden moves at
  that bump even with no map change, because `MODEL_VERSION` is the first value hashed (src/world/hash.ts
  `hashModel`): a planned move, re-recorded once with a `gameplayHash:` reason line (Q19.6b, scripts/hashrule.ts). The
  space IR gains parts, regions and polygon spaces. Additions that leave the range's model as it is keep
  `WORLD_VERSION` (G1a answer 6); the range's own change (G1d) bumps it.
- **The goldens.** `range` and `range-slice`: once at `MODEL_VERSION` 4, once at G1d's layout. Both planned.
- **Tests whose assertions change** (structural asserts follow the new shape; behavioural asserts stay: docs/PROCESS.md
  "Tests"):
  - tests/worldmodel.test.ts:285–286, "version 3": becomes 4 (structural).
  - tests/fixtures/worldhashes.json: re-recorded at the bump (tests/worldhash.test.ts reads it).
  - tests/presentation.test.ts:30, "the skins name every chunk triangle a box or ramp wrote": parts join boxes and
    ramps (structural). :52 and :67, the envelope tests: extended to parts.
  - tests/rangelint.test.ts:29, phantom cover: over parts.
  - tests/worldgen.test.ts:101, "never under a liquid (D10-3)": extended to terrain and part beds (F164; behaviour
    strengthened, not relaxed).
  - tests/envelope.test.ts:39–46, the legal tops: unchanged while R1 stays; if the owner narrows R1 to designated cover,
    `topFault`'s scope narrows and the test's subject is named in that task's brief.
  - tests/meshrange.test.ts:107 (the 1.45 m rocks): unchanged until G1d replaces the rocks, then retargeted to them (a
    test whose fixture goes away but whose subject ships is retargeted: PROCESS "Tests").
  - tests/rungs.test.ts, tests/thresholds.test.ts: unchanged; new tests for turned necks are additive.
  - tests/dress.test.ts: a new keep-out (no dressing inside a part), additive.
  - tests/determinism.test.ts: no new allow-list entry (the hull uses only exact integer arithmetic).
- **Gates.** `worldcheck` gains fit agreement, unclear cover (report-only until calibrated), the part budgets and the
  camera report; `scripts/rungcheck.ts` gains turned necks; a natural-map fixture (the rockfield) joins `perf-sim`'s
  world profile; `scripts/worldhash.ts` covers the new kinds.
- **Docs.** docs/WORLDGEN3D.md (the amendments below), docs/OVERHAUL_3D.md "WorldModel", docs/SIZING.md (fit by
  measurement), docs/CAMERA.md (the prop index), docs/RENDER3D.md (builders over parts, with G1c), docs/RANGE.md (at G1d).
- **Timing against X1a.** X1a re-scripts the range's scenarios against the markers and records the range's replay
  baseline (Q22.7). The `MODEL_VERSION` bump moves only map fingerprints, not replays, so N1–N3 can land before X1a
  with no replay re-record. If G1d's natural range lands after X1a, the range's baseline is re-recorded once more (a
  planned change). The order is the owner's (question 7).

### The validation strategy

| Restriction becoming a criterion | The gate that checks it |
|---|---|
| R1 cover tops (outside designated cover) | class D "unclear cover": the share of a combat space's sight samples whose answer flips within ±0.10 m of a body top or eye; report-only until the owner sets the cap |
| R3 gaps off the rungs | class A "fit agreement": the navmesh never routes a group through a gap one of its classes cannot pass; required routes and declared gates admit what they declare (both judges); class D: the safe disagreement band counts toward exclusive access (Q7d) |
| R4, R5 parts instead of boxes | class C: at most 8 parts a piece, 32 points a part, a hull count per map; the phantom-cover lint over parts (class F); the seam test over part joins (Q3b) |
| R9 camera clearance by role | combat and objective spaces keep `camera-clearance`; every other enclosed space reports its follow-fit share per class (part 6's probe) |
| R11 liquids | class A: no walkable face under a liquid deeper than the wade tier for a non-swimmer; the bank bands along the shore line |
| R13 floor occupancy | class A "pits" (exists: an island inside a solid fails it) and a test that no navmesh polygon lies inside a part |
| R2 bands over parts | the `band` backstop at `emit`, hard |

### The implementation sequence

Each step is task-sized. Costs are estimates; each names the measured number it rests on. The spike's version of N1's
core is 217 added lines over 7 files (`git diff --numstat 89df470 0ffb00e -- src`, less the yard map
src/rules/maps/shapeyard.ts and its registration in range.ts), without tests, guards or detmath.

| Step | Work | Needs | Label | Cost | Rests on |
|---|---|---|---|---|---|
| N1 | Convex parts in the contract: IR parts, the exact hull, `HullCollider` (`MODEL_VERSION` 4), Rapier hulls and 64-bit heights, the navmesh inside rule, the hash, `emit`'s backstops over parts, the prop index; no map uses parts; the goldens move once | — | foundational | 3–4 days | the spike's 217 lines of core; +4 % tick, +34 % navmesh build, +0.94 MB at 212 hulls |
| N2 | The readers: builders over part lists (with G1c), the skins, the phantom lints over parts | N1, G1c | foundational | 1–2 days | an estimate; no measurement checked it (G1c's `cutBetween` already cuts between any two convex point sets) |
| N3 | Measured fit and unclear cover: class A fit agreement, class D unclear cover (report-only), turned-neck rung tests | N1 | foundational | 2 days | the judges script (198 gaps) and the cover study |
| N4 | Stacked spaces and polygon outlines (F149): polygon floors, stacking with point-wise solid, the camera report per space | N1 | foundational | 3–4 days | an estimate; no measurement checked it (the model already holds polygon footprints, `Space.footprint`; the IR does not) |
| N5 | Regions: liquids, soil, hazards and barriers as prisms; the under-liquid rule (F164); bank bands along shores; cascades | N1 | foundational | 2–3 days | the yard's pool (F164) |
| N6 | Screens: concealment regions that block the sim's sight; tall grass active | N5 | foundational | 1–2 days (or in I4) | an estimate; no measurement checked it (Q12.9's rule; CL-Q7's query counts) |
| N7 | Shape generators and natural patterns: rock, slab, log, chain; cluster, scree, edge; seeded variation | N1, N3 | foundational (generators), habitat-specific (recipes) | 2–3 days | the yard's `rock()` and arch and tunnel chains |
| G1d | The range as a habitat | N1–N7, the owner's evaluation (on hold) | habitat-specific | the owner's | — |

G2a should start after N1 and N4: its `plan` and `embed` write the vocabulary this proposal widens (its row already asks
the owner first).

### Amendments this proposal would make to docs/WORLDGEN3D.md (not applied)

1. **Q3:** structures and natural pieces are boxes or convex hulls; sweeps are an authoring form that writes convex
   parts; a closed trimesh is never a solid's collider (measured: 4–5 × a hull per shape cast).
2. **Q3(d) and the contract table's "convex-hull collider" row:** added (`HullCollider`, `MODEL_VERSION` 4): the
   measurement favours it.
3. **Q5.3:** the solid between stacked spaces may be convex parts, measured point-wise.
4. **Q6.5:** the `band` gate runs on every emitted face, convex parts included.
5. **Q7:** the rungs are generation targets on required routes and declared size gates; elsewhere gaps are classified
   by measured fit (C4); a turned neck on a required route adds 0.15 m to its rung.
6. **Q9 "Data":** a liquid is a region of convex prisms at one level; no walkable face under a liquid deeper than the wade
   tier, on any bed.
7. **Q12.4:** class A gains fit agreement; class C the part budgets; class D unclear cover.
8. **Q15.2:** a proxy is convex parts (at most 8, of at most 32 points), not 1–4 yawed boxes; an axis-aligned box stays
   a cuboid.
9. **Q15.5 and Q15b:** the cover ladder holds for designated cover in combat spaces; elsewhere the unclear-cover
   criterion (pending question 2).
10. **Q17.3:** a piece's yaw is free; its points stay on the lattice.
11. **Q20:** rows for parts per piece, points per part and hulls per map; the navmesh build time as a CI measurement.
12. **Q2, Q21.13:** volumes and soft-soil outlines are convex prisms.
13. **"What G1a built and settled":** a note that rectangles and quarter turns were the first kit, superseded.

## 9. The owner's questions

In game terms (docs/PROCESS.md "Asking the owner"). The recommended option is first. Questions marked **costly to undo**
go to a `/grilling` after this review and before any implementation brief. Try the shape yard first: several answers
are easier after walking it (part 6, "The playable check").

**1. One shape system for natural objects** *(costly to undo)*

Should rocks, roots, logs, arches and tunnel walls stop you, your shots and enemies' eyes exactly where they are drawn,
using one shared shape system for every object? In the yard, a Charmander walks between six irregular rocks and every
gap is where it looks.
- **A (recommended): one shared shape system.** Every natural object is built from a few solid pieces that are also
  what you see. Why: it is the general capability you asked for, and it measured cheap. Cost: about 4 % more game work
  with 500 enemies; maps take a little longer to load (the enemies' path map takes about a third longer to build); every
  map's check number (a number the tests use to notice any change to a map's shape) is recorded again once, a routine
  step; about 3–4 days for the first step.
- **B: keep blocks and add special pieces.** Each new kind of object (a log, an arch, a root) gets its own piece. Cost:
  nothing now; rocks stay blocky, and each new object is new work later.
- **C: the whole map as one shape.** Most freedom of form. Cost: about 7 % more game work, and objects can no longer
  break, burn or change on their own.

*For the record:* C1, R4, R5; F157; Q3(d), Q15.2; `HullCollider`, `MODEL_VERSION` 4; the alternatives in part 8.

**2. Cover of any height** *(costly to undo)*

A rock waist-high to Charmander leaves some Pokémon "hidden by a hair" or "showing by a hair". Today the game only
builds cover at three heights (one that hides Pokémon up to Medium size, one that also hides Large ones, and one
taller than everything) so that it is always clear. In the yard, the row of blocks shows the in-between heights. How should natural
rocks work?
- **A (recommended): three fixed heights for the cover in fight areas; any height elsewhere,** with the map checker
  keeping the number of unclear spots low. Why: fights stay readable, and the rest of the world can look natural.
  Cost: about a day of checking work.
- **B: three fixed heights everywhere.** Cost: no work; natural rocks come in three heights only.
- **C: any height everywhere,** and later an on-screen hint that you are seen, plus partial cover. Cost: needs the
  signal and hazards work first; until then some fights are unclear.
- **Decide later:** the first step does not depend on it. Waiting costs nothing until rocks are placed on the range.

*For the record:* R1; Q15.5, Q15b, Q15c; F90, F94; the cover study in part 6.

**3. Gaps between rocks** *(costly to undo)*

When rocks leave gaps of any width, a small Pokémon can slip through a gap where enemies of its size group cannot
follow. Example: a Pichu squeezes between two boulders 0.8 m apart; a Croconaw-sized enemy chasing it goes round. Is
that allowed?
- **A (recommended): allowed away from the main routes.** The map checker measures every gap, never lets an enemy path
  through a gap its body cannot take, and counts these squeezes as secret routes with a limit. Main routes keep today's
  fixed widths. Why: it gives small Pokémon real hiding places, as you asked, while chases stay fair. Cost: about 2 days
  of checking work.
- **B: fixed widths everywhere.** Every other gap is closed off. Cost: rock clusters look less natural.
- **C: allowed everywhere, no limit.** Cost: small Pokémon can escape any chase near rocks.

*For the record:* R3, C4; Q6.4, Q7, Q7d, D14; F141, F145; the judges in part 6 (0 of 198 gaps let an enemy path where
it cannot pass; 134 let a player pass where its group's enemies cannot).

**4. Tall grass that hides you**

Should tall grass and reeds hide you from enemies while you walk through them, built with the shape system, before the
hazards work? Today tall grass hides you on screen only; enemies still see you.
- **A (recommended): yes, early.** Why: you asked that small Pokémon hide in vegetation, and it needs no collision.
  Cost: 1–2 days.
- **B: wait for the hazards work.** Cost: tall grass stays scenery until then.

*For the record:* R6, R7; Q12.9, Q15.4 `screen`; F95; N6.

**5. The camera in small shelters**

In a den or a tunnel just big enough for small Pokémon, the camera moves in close. In the yard's narrow tunnel it does
so in most positions. Is that acceptable for places off the main paths?
- **A (recommended): yes, off the main paths.** Fight areas keep full camera room. Why: dens and tunnels are the hiding
  places the concept shows. Cost: none.
- **B: full camera room everywhere.** Cost: dens and tunnels must be large, which loses their purpose.

*For the record:* R9; CL-Q8, CL-Q9; F138; the camera table in part 6.

**6. Water shapes**

Should pools, streams and small waterfalls take natural shapes (curved shores, stepped streams with dams) when the shape
system is built? Example: a stream winds across the clearing and steps down in two small falls into a pool whose shore
follows the ground. Swimming itself would not change until the hazards work.
- **A (recommended): yes, with the shape system.** Why: the concept's basin is built around water. Cost: 2–3 days;
  it also fixes a fault the yard showed (enemies' paths over the bed of deep water).
- **B: with the hazards work.** Cost: water stays rectangular until then.

*For the record:* R11, C3; Q9; F164; N5.

**7. Does the cutover wait for the natural range?**

The cutover is the step that makes the 3D range the game everyone plays. The natural range needs all seven shape-system
steps (about 14–20 days of work, part 8) and then the layout task, which waits for your evaluation of the 3D range.
Example: without waiting, you play the 3D range with today's block rocks as the main game, and they turn into natural
rocks in a later update. Before the cutover, the shape-system steps change only the range's check number, never its
replays (scripted play-throughs the tests repeat to catch unintended changes). After it, a step that changes play on
the range (tall grass that hides you) changes its replays, as a planned, named change.
- **A (recommended): decide at your layout review.** Why: you already set the layout's timing to be decided then
  (2026-12-02), and nothing has to wait for this answer: the shape-system steps start either way. Cost: none now.
- **B: the cutover does not wait.** Why: the 3D range becomes the game soonest. Cost: the range's replays are recorded
  at the cutover and again when the natural layout arrives (a routine step, done twice).
- **C: the cutover waits for the natural range.** Why: the range's replays are recorded once, on the natural range.
  Cost: the cutover waits for about 14–20 days of shape-system work, then the layout task.

*For the record:* the migration in part 8; X1a, G1d; D9, D25.

### The owner's answers (2026-12-03)

Asked through `/design` in two batches. The owner's words, as given. Answers 2 and 4 are the recommended option; the
others are the owner's own text, which replaces the option where they differ (named after each). Recorded as D31
(docs/ROADMAP.md). Question 1 goes to a grilling before N1's brief (part 9's rule).

1. **One shape system for natural objects: one shared shape system.** "Proceed with one shared shape system. Establish
   a reusable, extensible 3D spatial geometry system for environmental objects rather than implementing object-specific
   collision systems. Requirements:
   - Ensure collision geometry closely corresponds to visible geometry. Allow simplified collision geometry where it
     preserves gameplay accuracy.
   - Support irregular shapes, compound shapes, slopes, overhangs, arches, openings and vertically overlapping geometry.
   - Use a shared spatial representation for movement collision, projectile collision, perception occlusion and spatial
     queries.
   - Allow each interaction system to apply independent rules based on object properties and Pokémon capabilities.
   - Preserve independent object identity and support future changes to object geometry, position and state.
   - Ensure compatibility with procedural map generation and reusable environmental assets.
   - Preserve deterministic simulation and acceptable runtime performance.
   - Keep the underlying geometry system independent of biome, art style and environmental object category.

   Do not implement bespoke geometry systems for each new object type. Validate the foundation in the shape yard using
   representative natural objects and gameplay scenarios before expanding environment production. Verify movement,
   projectile collision, occlusion, traversal, verticality and performance. Treat this as a foundational capability for
   future systemic environmental interactions. Do not expand the current implementation scope to include destruction or
   elemental interactions unless required to validate the architecture."
   - Against option A: the same choice (C1, part 8's alternative D), with "vertically overlapping geometry" (C2, N4)
     and the shape yard as the validation ground named as requirements.
2. **Cover of any height: A,** three fixed heights for the cover in fight areas; any height elsewhere, with the map
   checker keeping the number of unclear spots low.
3. **Gaps between rocks:** "Allow size-dependent traversal as a universal spatial interaction rule rather than a
   rock-specific mechanic. A Pokémon's collision dimensions and movement capabilities must determine which spaces it can
   traverse. Apply this principle consistently to gaps, tunnels, hollows, overhangs, obstacles and other environmental
   geometry. Main routes and essential objectives must remain accessible to all supported Pokémon sizes. Secondary
   routes and environmental spaces may have size-dependent accessibility. Do not impose an arbitrary limit on
   size-exclusive passages or classify every restricted passage as a secret route. Evaluate their distribution,
   accessibility and competitive impact through map validation. Ensure that rendered geometry, collision geometry and
   navigation queries communicate consistent spatial boundaries. Reuse the existing collision and navigation systems
   where possible. Do not introduce a separate squeezing mechanic unless an actual gameplay requirement justifies it."
   - Against option A: no cap on size-exclusive passages and no "secret route" class; the map checker reports their
     distribution, accessibility and competitive impact instead (Q7d's exclusive-access count becomes a report, not a
     limit). Fit agreement (C4) stays: navigation never routes a body through a gap it cannot pass.
4. **Tall grass that hides you: A,** yes, early (N6), before the hazards work.
5. **The camera in small shelters:** "Allow confined environmental spaces and adaptive third-person camera distance.
   - Determine traversability from the Pokémon's physical clearance and applicable movement capabilities, not camera
     clearance.
   - Allow the camera to move closer when environmental geometry obstructs its normal position.
   - Preserve aiming accuracy, character visibility, movement control and environmental readability.
   - Ensure smooth camera transitions when entering and exiting confined spaces.
   - Provide sufficient camera clearance along primary traversal routes and in major combat areas.
   - Allow confined spaces to support optional traversal, shelter, concealment and tactical gameplay. Do not
     categorically exclude combat from these spaces.
   - Do not artificially enlarge environmental geometry solely to accommodate the camera.
   - Validate camera behaviour across representative Pokémon sizes, orientations and movement states.

   Use a generalizable camera and environmental clearance system rather than shelter-specific exceptions."
   - Against option A: camera clearance is kept on primary traversal routes as well as major combat areas (R9 named
     only combat and objective spaces); combat inside confined spaces is allowed, not designed out; the camera's
     behaviour there is validated across sizes, orientations and movement states.
6. **Water shapes:** "Implement natural water shapes as part of the shape system. Support irregular shorelines, winding
   streams, variable widths, variable depths, different water surface elevations, connected pools, stepped streams,
   natural dams and waterfalls. Use a reusable environmental volume representation rather than a water-specific
   geometry system. Where appropriate, reuse this representation for lava, mud and other environmental volumes. Ensure
   that rendering, spatial queries, environmental boundaries and navigation use a consistent authoritative
   representation. Distinguish the water surface, submerged terrain and occupied environmental volume. Do not treat the
   entire water volume as a solid obstacle. Ensure the architecture supports future capability-dependent traversal,
   swimming, drowning, environmental damage, currents and other environmental interactions without requiring a
   redesign of the geometry system. Defer the implementation of new traversal and hazard mechanics to the environmental
   interaction work. Preserve existing gameplay behaviour during this stage, except where necessary to correct
   navigation defects. Support procedural generation and deterministic reproduction. Avoid unnecessary fluid
   simulation. Do not implement these features exclusively for the training ground. They must be reusable across future
   maps and biomes."
   - Against option A: the same choice (C3, N5), with the volume representation shared by lava, mud and other volumes,
     and surface, bed and volume kept apart.
7. **Does the cutover wait for the natural range: no** (option B). "The cutover should not wait for the natural range.
   Make the full 3D range the default game once it meets the functional gameplay and regression requirements, even if it
   still uses temporary environmental geometry. Continue the shape-system implementation and natural range development
   independently. Integrate the natural range once it meets the gameplay, collision, navigation, performance and visual
   requirements. Do not treat the temporary environment geometry or layout as permanent constraints on the shape system
   or final environment design. Re-record the reference playthroughs when the natural range is integrated."

### The grilling of question 1 (2026-12-03)

Question 1 is costly to undo, so `/design` grilled it before any brief, in three rounds and a confirmation. The owner's
words, as given; the questions in short. Recorded as D32 (docs/ROADMAP.md); the tasks are SH0 to SH4 (part 8's N-steps
regrouped: SH0 table in D32).

**G1. What the first playable step includes.** "The first playable step should establish a general-purpose 3D spatial
geometry system that can support the environmental structures shown in the attached concept art. Do not limit the
system to arches or overhangs. These are examples of a broader spatial capability.

Required spatial capabilities:
- Irregular solid 3D geometry, including angular, curved and asymmetrical shapes.
- Multiple vertically stacked surfaces at the same horizontal coordinates.
- Walkable horizontal and sloped surfaces.
- Vertical faces, ceilings and overhangs.
- Openings, tunnels, hollows and enclosed spaces.
- Ledges, gaps, depressions and drop-offs.
- Continuous transitions between different elevations.

Required gameplay behaviour:
- Pokémon can move above, below, around and through environmental structures where sufficient space exists.
- Movement respects the physical dimensions of each Pokémon's collision body and its existing traversal capabilities.
- Pokémon can stand on valid surfaces and fall when no supporting surface exists.
- Solid geometry blocks movement, attacks and ordinary line of sight according to the applicable gameplay rules.
- The third-person camera handles overhead and surrounding geometry correctly.
- AI navigation supports routes on different elevations, including overlapping upper and lower routes.
- Gameplay collision corresponds sufficiently closely to visible geometry. Avoid misleading collision boundaries.

Architecture: Implement these capabilities through shared spatial representations and reusable gameplay queries. Do not
hardcode separate gameplay behaviour for rocks, arches, tree roots, caves or bridges. Keep rendering geometry and
gameplay collision geometry separable where necessary for performance, but maintain spatial consistency between them.
Preserve the deterministic simulation architecture and browser performance requirements. Evaluate implementation
approaches before selecting additional dependencies.

First playable demonstration: Create a compact test environment containing:
- An irregular faceted boulder with a traversable upper surface.
- A giant tree-root arch with traversable space above and below it.
- A natural overhang that provides cover.
- A traversable hollow or short tunnel.
- Connected terrain terraces with slopes and ledges.
- A gap or drop-off that permits falling.

Demonstrate movement, collision, navigation, combat, line of sight and camera behaviour within this environment. Use
the attached concept art as the environmental design reference. The eventual training grounds should support these
structures naturally without requiring object-specific gameplay implementations. Do not require full procedural map
generation, terrain destruction, advanced Pokémon-specific traversal abilities or final environmental art production in
this first step. The objective is to validate the reusable spatial foundation before expanding its content and
capabilities." (The concept art: docs/reference/range-concept.)

**G2. Objects that change later.** "Yes. The first step must demonstrate that environmental objects can retain
independent identities and undergo runtime changes without rebuilding the entire map. Implement a minimal proof of
concept that validates:
- Persistent object identity and lifecycle.
- Changes to position and orientation.
- Changes to geometry and collision shape.
- Changes to object state, including destruction or removal.
- Synchronization between rendering, collision, spatial queries and relevant gameplay systems.
- Compatibility with the authoritative, deterministic simulation.

Design the architecture to support future systemic interactions between Pokémon, abilities, environmental conditions
and environmental objects. Use a small number of representative test objects. Do not implement the full environmental
interaction system, elemental reactions, destruction mechanics or general-purpose physics simulation at this stage.
Distinguish immutable terrain, static decorative objects and potentially interactive environmental objects. Preserve
optimization opportunities for each category. The objective is to validate architectural extensibility and correctness,
not to deliver complete environmental gameplay mechanics."

**G3. How closely collision matches the drawn shape** (today a range rock's collision sits up to 0.1 m off its drawn
surface, F180). "Prioritize spatial consistency between visible geometry and gameplay geometry. Collision geometry must
closely follow the visible shape of all gameplay-relevant environmental surfaces. Players must be able to reliably infer
where they can move, stand, climb, fall, take cover and aim based on the visible environment.
- Preserve meaningful slopes, openings, overhangs, ledges, hollows and surface contours.
- Avoid invisible obstructions, visibly floating characters and unintended clipping.
- Ensure projectile collision and line-of-sight obstruction closely match visible combat cover.
- Account for differences in Pokémon body sizes when evaluating collision accuracy.
- Permit simplified collision geometry where it does not materially change gameplay or spatial readability.
- Ignore minor decorative surface details where collision would unnecessarily obstruct smooth movement.
- Use exact mesh collision where simplified geometry cannot preserve important spatial relationships.

Do not impose a universal collision approximation tolerance. Determine acceptable tolerances based on object scale,
Pokémon size, gameplay function and performance requirements. Maintain compatibility with browser-based real-time
gameplay and the deterministic simulation. Validate collision accuracy and movement behaviour through representative
gameplay tests."

**G4. Who signs off before rocks, roots and water go into the pool basin:** the owner walks the yard (the recommended
option): the automatic checks pass, then the owner plays the test ground with small and large Pokémon and says keep or
change.

**G5. When the work starts** (task PC, Pokémon body collision, was running in the movement code). "Begin the shape
system's architectural design now. Continue the pool-basin art work in parallel. Implement isolated geometry components
and tests where they do not interfere with the ongoing Pokémon body collision work. Defer changes to shared movement and
collision code until the Pokémon body collision implementation is complete and validated. Review that implementation
before integrating the shape system. Ensure both systems use compatible spatial representations, collision queries and
movement resolution mechanisms. Avoid temporary implementations that will require replacement during integration."

**G6. How often the owner walks the test ground.** "Use milestone-based playtesting. Provide a playable test ground as
early as possible, then request my feedback after each meaningful, independently testable milestone. Do not wait until
the entire implementation is complete. Perform automated tests and independent visual inspections continuously. Request
my feedback when a decision requires subjective evaluation of gameplay feel, spatial design, traversal, camera behaviour
or visual fidelity. Prioritize early validation of architectural decisions that would be expensive to reverse later.
Keep the test ground playable throughout development. Avoid unnecessary interruptions for minor implementation
decisions."

**G7. What unlocks integration with body collision.** "Allow shape system integration once body collision is
implemented, reviewed, merged and technically validated. Do not require my gameplay approval before integration begins.
Verify the correctness and stability of the shared collision and movement contracts before building dependent systems.
Keep both systems independently controllable through feature flags so I can playtest them separately and together.
Gameplay approval remains mandatory before enabling either system by default. If playtesting identifies architectural
problems, resolve them before proceeding with dependent work."

**G8. The art plan.** "Yes, write the shape system plan first, followed by the environment art plan in this chat.
Maintain them as separate but coordinated plans with explicit ownership, dependencies, milestones and acceptance
criteria. Both plans must use the same environmental vision, concept art references and pool-basin test scene. Identify
which work can proceed independently and which work depends on the other system. Do not unnecessarily serialize
implementation. Validate each system independently and then together in the integrated test scene. The final objective
is not merely functional geometry or attractive individual assets. It is a cohesive, playable 3D Pokémon environment
that achieves the intended spatial complexity and artistic quality."

**The confirmation, with refinements.** The plan (SH0 design, SH1 isolated pieces, then after body collision a
playable test ground in three walked milestones; switches; the art plan next) was confirmed: "Yes, the overall plan,
milestone sequence, validation walks, switches and separation of the shape and art plans reflect our shared
understanding. Proceed with the following refinements:
- Select collision representations based on geometric complexity, gameplay requirements and measured fit. Rotation
  alone must not require a more complex collision representation.
- Treat the proposed performance limits as provisional targets. Establish representative benchmarks and justify any
  necessary adjustments with measured evidence.
- Use object categories to determine optimization strategies. Do not introduce unnecessary restrictions on object
  capabilities through these categories.
- Maintain a consistent authoritative spatial representation across movement, collision, projectiles, line of sight,
  navigation and environmental interactions.
- Support the composition of reusable geometry into larger, irregular natural formations.
- Validate the system with representative Pokémon of different sizes and supported movement capabilities.
- Allow rock and root art prototyping before N2b. Defer final integration into the pool basin until the necessary
  geometry capabilities are validated.
- Ensure the architecture can accommodate future movable, destructible and transformable environmental objects without
  implementing those additional mechanics prematurely.

Otherwise, proceed as proposed." ("N2b" is SH3, over and under.)

What the refinements change in part 8: "anything turned is a hull" goes. A turned box stays a box collider, and SH0 must
keep it deterministic without the lattice-exact hull (part 8 "Turned boxes are hulls" measured a yawed cuboid 2–31 %
cheaper per query). Amendment 1's "a closed trimesh is never a solid's collider" also goes: exact mesh collision is
allowed where simpler parts cannot keep an important spatial relationship, measured and budgeted.
