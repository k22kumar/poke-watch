# Jumps and landings: the owner's frames (task JL, 2026-12-06)

The frames for the owner's two picks in task JL (docs/tasks/JL.md; ROADMAP D45). Captured headless on the real GPU with
`tools/range3d.mjs <build>/index.html <out> jump --map shapeground …` from `fix/jl-jumps-landings`, on the shape test
ground (`?mesh=shapeground&shapes=1`), the game camera, one frame every 3 ticks (60 ticks a second).

| Sheet | What it shows |
|---|---|
| `compare-catch-tauros.jpg` | Tauros' run-up jump at the west terrace's 2.0 m face (`--at 13,5.04 --look 13,9`), ticks 18 to 27. Left: the old catch (0.6 m): its feet peak at 1.75 m, it catches the edge and ends on the top. Right: the new catch (0.1 m): it falls back. |
| `compare-catch-pichu.jpg` | The same with Pichu (`--at 13,4.7`). |
| `compare-airfeet.jpg` | Tauros at the same face with the new catch, ticks 6, 12 and 18. Left: today's drawing (the sprite's lower rows hang below its feet in the air). Right: `?airfeet=1` (the card raised in the air by the frame's rows below its anchor). |

After the owner's picks (2026-12-07), the final rule (every card on the 3D view; docs/RENDER3D.md "Pokémon in the air
(task JL)") against today's anchoring (`?airfeet=0`), Tauros, every tick around the landings:

| Sheet | What it shows |
|---|---|
| `final-open.jpg` | A jump on open ground (`--at 2,-2 --look 2,8`): take-off ticks 0 to 2, landing ticks 37 to 41. On the landing tick (40) the two match. |
| `final-step.jpg` | The boulder from its step: the landing on the top (tick 21 to 25); the two match from tick 22. |
| `final-wall.jpg` | The 2.0 m wall from the side, ticks 6 to 24. |
| `stand-tauros-final.jpg`, `stand-tauros-unified.jpg` | Standing: the final rule (today's anchoring on the ground) against a card always standing on its lowest drawn row (a build made only for this frame): the back legs float. |

The strips behind the sheets (every third tick, with the feet's height under each frame) are not kept; rerun the
commands above to get them.
