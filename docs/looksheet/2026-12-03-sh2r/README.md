# SH2-R frames: the ring under the Pokémon under overhangs

Task SH2-R (docs/tasks/SH2-R.md), 2026-12-03. Headless Chromium on the real GPU (WebGPU), 1280 × 720. `before` is a
build of `main` 071ffd2; `after` is the task's build. Each pose stands the Pokémon on the floor under the overhead
surface (`--ref 0.5`).

| Frame | Map, place | Before | After |
|---|---|---|---|
| `*-overhang-pichu.jpg` | the shape test ground, under the overhang (−17.4, 0), Pichu (Tiny) | no ring: it lies on the slab's top, 2.4 m up, out of view | the ring and pip on the floor |
| `*-overhang-tauros.jpg` | the same place, Tauros (Large) | no ring | the ring and pip on the floor |
| `*-camroom-charmander.jpg` | the 3D range, the camera room under its roof (39, −55), Charmander | no ring: it lies on the roof, 4.3 m up | the ring and pip on the floor |

Commands (the builds in a private directory, `node scripts/build.mjs --out <dir>`):

```
node tools/range3d.mjs <dir>/index.html <out> pose --map shapeground --at -17.4,0 --look -21,0 --species pichu --ref 0.5 --name after-overhang-pichu
```

```
node tools/range3d.mjs <dir>/index.html <out> pose --at 39,-55 --look 39,-60 --species charmander --ref 0.5 --name after-camroom-charmander
```
