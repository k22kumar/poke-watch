# The great tree, round 2 (task GT, 2026-12-03)

The great tree's trunk, roots, limbs and crown redrawn by the Blender script, toward concept 02, 03 and 07. The AI trial
is parked (docs/environment-art/AI_TRIAL.md), so the script stays the method for this piece. The owner judges the sheet.

## What changed

- **Trunk:** a lobed section (24 sides). Each lobe faces one of six roots: deep at the foot, fading up the trunk. The
  trunk turns a little as it rises and swells at the crotch. Radius 3.7 m at the foot, 2.25 m at its narrowest (round 1:
  a plain 11-sided column, 2.3 to 1.35 m).
- **Roots:** six, unevenly spaced. Each starts inside its lobe at 4.6 m, falls out of the trunk, runs out over a low arch
  (2.0 to 2.5 m over the ground at its axis), waves sideways and dives under the ground 9.0 to 10.2 m from the axis. The
  backs are mossy in coherent patches (a slow field, not a random draw per face). The tips are capped. Round 1: six
  flat wedges to 4.6 m.
- **Limbs:** five thick limbs (1.5 m at the crotch) climb steeply, then level and spread 7.5 to 9 m; each forks under two
  leaf masses.
- **Crown:** a broad, tiered umbrella: 10 masses at the forks, 5 fill masses between the limbs, 3 over the crotch. Each
  mass is two broad, flat-bottomed leaf clusters and, at the forks and the top, a smaller one hanging under the edge.
- **Sockets:** the six root feet, where each root's axis meets the ground (EA2d continues the roots from them).
- **Placement:** the tree moved from (64, 14) to (72, 14) and is drawn at scale 1.2. The band beyond the edge keeps its
  tall families 11 m off the tree's foot (one bamboo clump fewer).

Triangles: 14,842 (budget 15,000; round 1: 5,516). File: 580 KB (round 1: 216 KB).

## The sheet

`contact.jpg`, made with `npx tsx tools/gtsheet.ts <build>/index.html <out> --ref <round 1 build>/index.html`: four
poses (`BENCH_POSES_GT` and EA2c's `e-edge`, src/rules/maps/artbench.ts), each at the gameplay cameras of Tynamo,
Charmander and Hariyama, round 1 beside round 2, and the concept picture. The round 1 build is `877d796`.

## Measured

`perf.txt`: `tools/s2perf.mjs`, the bench, S2's 240-actor crowd, WebGL 2, 1280 × 720 (EA2c measured at 1920 × 1080, so
the absolute numbers are not comparable with its sheet), three pairs, round 1 then round 2.

- GPU p50: 2.08 → 2.17, 2.11 → 2.34, 2.16 → 2.17 ms. The cost is +0.09 ms at the median of the three pairs.
- GPU p95: 2.60 → 2.61, 2.58 → 3.32, 2.84 → 2.60 ms. Budget 4.0 ms: held in every run.
- Triangles in the frame (shadow pass included): 329.9k → 347.3k. Draw calls: 201, unchanged.

## What it does not do

- **No ground past the bench's edge (F249).** The band and the great tree stand over the haze. The root tips dive under
  y 0, where no ground hides them, so from the play edge they read as ends of logs.
- **The crown is darker than the concept's lime (F250).** The leaf slot's colour and the light are those of every tree
  on the bench.
- **No den, no hollow, no claw marks.** The den and the root arches in reach are EA2d's; marks are decals.
