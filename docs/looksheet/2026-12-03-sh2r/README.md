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

## The shadow check

The default light (`shade`) draws a body's blob shadow only outside the sun's shadow-map reach, so the frames above do
not show the ovals under the posed Pokémon. The `ground` mode of `tools/range3d.mjs` reads the decal list instead, with
the ovals kept (`alblob=keep`), the player and the nearest dummy under the overhang on the floor:

```
node tools/range3d.mjs <dir>/index.html <out> ground --map shapeground --species pichu
```

| Build | Player's oval | Enemy's oval | Exit |
|---|---|---|---|
| before (main 071ffd2) | 2.460 m (the slab's top) | 2.460 m | 1 |
| after | 0.060 m (the floor + 0.06) | 0.060 m | 0 |

The thrown bodies' ovals take the same rule (`ref = B.y`) and are not part of this check.
