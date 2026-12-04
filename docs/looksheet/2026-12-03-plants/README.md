# Trees and plants, round 1: the sheet (task EA2c)

The owner reviews the round's contact sheets (docs/POOL_BASIN.md M4; D35). Claude builds the sheets and measures them;
it does not pick. The base the plants stand on is EA2b-R's round 2 (docs/looksheet/2026-12-03-envbase2), approved
provisionally (D35). The owner's rule for this round (D35 item 4): judge at the gameplay cameras of a small, a medium and
a large Pokémon; numbers support, never decide; an effect that cannot be seen in play is incomplete; priorities in this
order: a natural look, the Pokémon's readability, competitive clarity, performance.

## What the round holds

- **The families** (docs/ENVIRONMENT_ART.md 6.2; src/rules/envart.ts `VEG_FAMILIES`): broadleaf trees with flared trunks
  and leaf-cluster crowns, the berry tree, berry and broad-leaf bushes, bamboo, tufts, broad-leaf clumps, ferns, daisies,
  foxgloves, reeds, logs, stumps and the great tree's trunk and canopy. One Blender script
  (`tools/blender/ea2c_vegetation.py`, Blender 5.3.0) writes them all.
- **Where they stand** (src/rules/envart.ts `ENV_PLANTING`, `ENV_PIECE_FAMILY`; src/render/world3d/envplace.ts):
  - trees and stumps are gameplay pieces on their archetypes' proxies (a tree's trunk is solid to 3.70 m, its crown above
    reach; a stump is a walked step);
  - low plants gather where two things meet (a wall's or a rock's or a trunk's foot, a path's edge, a bank) and in sparse
    clumps on open ground, every one under the decoration limit (0.231 m) less any drop beside it;
  - the tall families (foxgloves, reeds, ferns at full size, bushes, bamboo, the berry tree, more broadleaf trees, logs)
    stand beyond the play edge, past the camera keep-out (9.30 m), where no body reaches;
  - the great tree stands beyond the east edge, seen over the pond; its roots and den come with the shape system (EA2d).
- **The cards' light in sun** (D35 item 1): neutral (the environment's colour influence 0), 1.1 brighter in sun.

## Method

Frames are 1280 × 720, capture mode, the art bench (`?mesh=artbench`), Chrome's new headless mode on the real GPU,
WebGPU, the HUD hidden. "Plants" is the bench as shipped by this task; "before" is the same bench with `envplants=0`
(round 2 of the base, the generator's dressing and the plain tree and stump builders, as before EA2c).

- **Tuning poses:** the four of round 1 (`BENCH_POSES`), the three close views of round 2 (`BENCH_POSES_R2`, `close`),
  and two new ones fixed now: `c-tree` (from (9, 12) toward the tree at (14, 4), pitch −6°: open ground under a crown) and
  `e-edge` (from (40, 14) toward (64, 14), pitch −8°: the band beyond the play edge and the great tree).
- **Held out:** `h-path-west` and `h-pond-east` (`BENCH_POSES_R2`, `holdout`), never rendered with plants while tuning;
  their marks are read once, on the final build.
- **Cameras:** Tynamo (small), Charmander (medium), Hariyama (large) (`BENCH_SPECIES`).

## Pass marks

Written 2026-12-03, before any frame of this sheet was captured, and committed on their own so the order is on record
(docs/looksheet/README.md; docs/ENVIRONMENT_ART.md 7.3).

| # | Mark | How it is read |
|---|---|---|
| 0 | The range is unchanged | the range at four poses with no parameter, byte-identical to `main`'s build (`tools/benchsheet.ts identity`) |
| 1 | The frame budget holds | the bench with S2's crowd (`tools/s2perf.mjs`, WebGL 2, 1920 × 1080): GPU p95 at most 4.0 ms; the vegetation's cost (plants against before) at most +0.6 ms at the median |
| 2 | The vegetation shows in play | at every tuning pose with Charmander, at least 2 % of the frame's pixels differ from before by ΔE76 over 6; at least 1 % at each held-out pose |
| 3 | Plants show at a wall's foot | at `c-wall-foot`, at least 5 % of the frame's pixels differ from before by ΔE76 over 6 |
| 4 | Crowns shade open ground | at `c-tree`, at least 3 % of the frame's lower half darkens by more than 10 L\* against before; the median L\* of those pixels over the median of the lower half's unchanged pixels lies in 0.55 to 0.75 (the concept's 0.63, EA2b-R's measure) |
| 5 | The cards are brighter in sun | at `b09-meadow` with Charmander: the card's median L\* at the shipped gain is at least 2 above gain 1.0 (the card's pixels: those that differ between gain 1.0 and 1.3) |
| 6 | The colour influence is its own value | at the same pose: the card's mean b\* at influence 1 is at least 3 above influence 0 (the warm key's colour), and influence 0 matches gain alone (no colour shift: mean \|Δa\*\|, \|Δb\*\| under 1 against a gain-only frame) |
| 7 | Readability holds | `tests/envplants.test.ts`: the camouflage lint passes on the plants' colours in reach and on the cards in sun and in full shade under the concept light |
| 8 | The rules hold | `tests/envplants.test.ts`: every plant in reach under the decoration limit, off the paths and out of the water; tall families only past the keep-out; the trunk and stump fits; the budgets |

What the marks do not judge: whether it looks like the concept. That is the owner's verdict, from the contact sheets.

## Changes made after the marks were written

- **The capture tool, not the marks.** The first runs of `tools/plantsheet.ts` stood on several poses on one page (the
  rig's look turns by deltas, so every pose after the first started from the last one's pitch), and took each picture
  before the vegetation was drawn (capture mode draws only when the sim advances, and the plants arrive after the last
  advance). Both are fixed: one page per frame, one more advance once the plants are in the scene. No mark changed.
- **The HUD is shown** (as in round 2's sheet and in play), not hidden as the method first said.
- **Tuning, at the tuning poses only:** the plants at a wall's foot denser (mark 3: 2.8 % → 4.8 %), and the four low
  families cast no shadow (mark 1: the vegetation's median cost +0.64 to +0.79 ms → +0.49 to +0.63 ms). The held-out
  poses were captured once, on the final build.

## Results (the final build, `859f61e`)

| # | Mark | Result |
|---|---|---|
| 0 | The range is unchanged | **pass**: 4 of 4 poses byte-identical to `main` `aa8f709`'s build |
| 1 | The frame budget holds | **not met** *(corrected 2026-12-04, D42: these runs used the capped GPU p50, an instrument GT round 5 showed to swing by up to ±1 ms between runs of one setup; measured uncapped, the vegetation's cost is 1.85 ms, 1.54 of it the shadow pass, against the +0.6 limit; the frame's p95 is 3.29 ms at the median, its tail's margin not established; docs/looksheet/2026-12-03-great-tree "Frame time: the investigation", F252, F254, task VS)*. As first recorded: GPU p95 3.03, 3.05, 3.05 ms (budget 4.0); the vegetation's cost +0.50, +0.49, +0.63 ms at the median, the median of the three runs +0.50 (limit +0.6); one of the three runs is over. 330k triangles in the frame (shadow pass included) against 25k before; 201 draw calls against 59 (`perf.txt`; before the shadow change, `perf-before-shadow-change.txt`) |
| 2 | The vegetation shows in play | **pass** at all 9 tuning poses (2.8 to 33 % of the frame) and both held-out poses (10.2 %, 10.9 %; need 1 %) |
| 3 | Plants show at a wall's foot | **fails as written**: 4.84 % (need 5 %) |
| 4 | Crowns shade open ground | **fails as written**: 9.7 % of the lower half darkens (need 3 %), but the shade is 0.527 of the open grass's L\* (band 0.55 to 0.75; the concept 0.63). The plants pass the first clause; the ratio is the concept light's (its fill 1.2, F226 bounds it): F245 |
| 5 | The cards are brighter in sun | **fails as written**: +1.3 L\* at gain 1.1 (need 2). In sheet C gains 1.0, 1.1 and 1.3 look nearly alike: by the owner's rule, incomplete (F246) |
| 6 | The colour influence is its own value | **fails as written**: influence 1 against 0, +5.5 b\* (need 3: passes); but the neutral clause compares the shipped frame (gain 1.1) with gain 1.0 and reads the gain's own shift (Δa\* 1.22, need under 1): the clause measures the gain, not a colour cast (F247) |
| 7 | Readability holds | **pass** (`tests/envplants.test.ts`) |
| 8 | The rules hold | **pass** (`tests/envplants.test.ts`) |

**Seen in the frames** (the verdict is the owner's; these are Claude's notes):
- **Sheet A, the three cameras.** Trees with round faceted crowns and a tree line now stand round the meadow and the pond;
  their shade crosses the ground in the pond and meadow views. The Pokémon read clearly against the plants at every
  camera. At Tynamo's low camera the in-reach plants are barely visible: under 0.23 m they are tiny at that distance
  (F244). The open meadow is still mostly one lime field, with sparse tufts and daisies (F229).
- **Sheet B, before and with.** The generator's blocky backdrop trees and plain tufts are gone; the crowns, bamboo and
  bushes of the band beyond the edge and the great tree replace them (`e-edge`, 33 % of the frame). Clumps and ferns line
  the terrace's foot (`c-wall-foot`), thin. The pond's banks hold almost no plants: the drop rule caps them near zero
  within about a metre of the water (F243).
- **Sheet C, the Pokémon in the light.** The differences between the gains are hard to see at the gameplay camera; full
  colour (influence 1) warms the card a little. At `c-tree` the Pokémon stands in sun, so this sheet shows no card in a
  crown's shade.
- **Sheet D, beyond the edge.** The great tree reads as the monumental piece behind the pond, its buttresses at its foot;
  the tall families are a far fringe past the camera keep-out.
- **Against the concept** (02, 03, 04, 05, 09): the largest gaps that remain are the plants at meeting places taller
  than the limit (ferns, foxgloves, broad leaves at a path's edge and a bank), rocks and roots (EA2d), water (EA2e), and
  the composition of the pool basin (EA2f).
