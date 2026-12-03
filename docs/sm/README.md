# SM raw output

The measurements behind docs/spikes/SM-smoothness.md (on `main`). This folder lives on `spike/sm-smoothness` only.

Build: `main` 38323e4, built with `node scripts/build.mjs --out <dir>`. Machine: Apple M3 Max. All runs are Chrome's
new headless mode on the real GPU (`channel: 'chromium'`), viewport 1920×1080, device pixel ratio 1, Charmander, the
bot playing (`autoplay=1`) and the camera turning at 1.2 rad/s, except where a file name says `t0` (no turn).

| Files | Command |
|---|---|
| `tile-capped`, `mesh-capped` | `node tools/smooth.mjs <html> <label> "<query>" 8` |
| `tile-unc`, `mesh-unc`, `mesh-webgl-unc` | the same with `--uncapped` (vsync and the frame-rate limit off) |
| `mesh-webgl-capped` | `&backend=webgl` |
| `*-jerk-t0`, `*-jerk-t1.2` | `... 10 0` and `... 10 1.2` |
| `*-lens`, `*-subject` | `... 6` and `... 4 --shot=<png>` |
| `*-warm0-1`, `*-warm0-2` | `... 12 --warm=0` (times the match's first seconds) |
| `mesh-start-bot`, `mesh-start-nobot`, `tile-start-bot` | `... 12 --warm=0`, with `hitchAt` (the match-start hitch's time); `nobot` drops `autoplay=1` |
| `*-trace` | `node tools/smoothtrace.mjs <html> <label> "<query>" 6` |
| `mesh-concept` | `?mesh=range&look=concept...` |
| `tile.png`, `mesh.png`, `mesh-concept.png` | the `--shot` of the `*-subject` runs |

Queries: tile `?go=1&mode=range&autoplay=1&perf=1`; 3D `?mesh=range&go=1&mode=range&autoplay=1&perf=1`.

The ground-flow table: `node tools/smoothflow.mjs` (from the `*-lens` numbers).

Each JSON's fields are described in the header of the tool that wrote it. Later fields (`lens`, `subject`, `hitchAt`)
were added as the spike went on, so the earlier files do not have them.
