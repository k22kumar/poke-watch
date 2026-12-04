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
