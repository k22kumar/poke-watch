# JL: Jumps and landings match what is seen

**Type:** production implementation (a movement fix; a feel check in the report, and frames for the owner).

**Written:** 2026-12-04, main 09a1914 (`/design`, from the owner's walk 2 of the shape test ground).

**Assumes:** D45 (2026-12-04), which amends D30's initial value; D30 (the ledge rule is data, per Pokémon); D28 (balance
rules reach `ledge catch`, `ledge rise`, `ledge intent`, F183); EG (docs/LOCOMOTION.md "Resolvers" rule 5); SH3 merged.

## Goal

The owner's words (2026-12-04, walk 2): "Sometimes, when I jump near a tall wall, my Pokémon appears to automatically
move onto the top of the wall, even though the bottom of its sprite (such as its feet) visually appears too low to clear
the wall. This seems to occur when the Pokémon is sufficiently close to the wall. The behaviour feels unnatural because
the successful jump does not match the visible jump trajectory."

The principles (D45, the owner's words in full there): the visible jump, the collision and the landing correspond; no
automatic move onto a surface the jump cannot reasonably clear; clearance from the Pokémon's ground-contact point, not
the sprite's bounds; a small edge-catch tolerance only where it helps without perceptible snapping, teleportation or
added jump height; one clearance rule on every surface (rocks, walls, roots, ledges, platforms); every size and anatomy;
no automatic climbing or mantling. The tolerance comes from play and frame-by-frame checks, not a fixed guess.

## Scope

1. **Measure today's behaviour.** For a body of each size class (and the validation set's heroes), jumping at a wall,
   a rock, a root and a ledge of several heights from several distances: per tick, the feet (the ground-contact point),
   the drawn sprite's bottom, the capsule's bottom, the top's height, and the tick the body is set onto the top and by
   how much (the catch's `rise`, today 0.6 m; the step-up, 0.6 m; any other lift). Show which mechanism lifts the body
   in each case: the ledge catch, the controller's step, the roll onto an edge, or something else.
2. **Check the drawn feet against the sim's feet** (the card's anchor and the anatomy table): if the sprite's bottom is
   drawn away from the ground-contact point, that is part of the fix.
3. **Correct it by D45:** the catch lifts a body only by the tolerance the measurements and frames support, the same rule
   on every surface, through the existing data (`LedgeRule`, `rules.locomotion.ledge`, the balance rules). Nothing in the
   step-up may lift an airborne body further than the tolerance either.
4. **Frames for the owner:** frame-by-frame strips of a jump that just clears and one that just fails, at the old and the
   new tolerance, for a small and a large Pokémon (`tools/range3d.mjs` or a capture tool, headless), so the owner can pick
   the tolerance by eye. Build both values behind the rule (the old one reachable by a balance rule), ask at the end.
5. **Pin it:** tests that a jump whose feet stay more than the tolerance below a top never ends on it, for every class
   and every surface kind; `tests/rockedges.test.ts` and `tests/stepping.test.ts` stay green or name the assertion a
   recorded decision changes (D45 changes the catch's value: name each changed line in the report, docs/PROCESS.md
   "Tests").

## Out of scope

Climbing, mantling or any new traversal; the jump's height and gravity (tunables the owner sets through balance rules);
the camera; F181's roll-off cap (unless the fix needs it: report).

## Records to read

docs/LOCOMOTION.md "Resolvers" (rules 3 and 5), "Capabilities"; ROADMAP D30, D45, F66, F181, F183; docs/BALANCE_RULES.md
(the ledge parameters); `src/physics/controller.ts`, `src/rules/traversal.ts` (`LedgeRule`, `LEDGE_DEFAULT`);
`tests/rockedges.test.ts`, `tests/stepping.test.ts`; docs/SIZING.md.

## Open questions

- **Decide now:** none (the owner set the principles, D45).
- **Can wait:** the tolerance's value: measured, built at two values, picked by the owner from the frames at the end.
- **Needs play:** jumping at walls and rocks: does every landing look earned?

## What to look for

- Jump at a tall wall from close up: you only end on top when your Pokémon's feet visibly reach it.
- Jump onto a rock that you just clear: it still feels forgiving, with no snap upward.

## Gate profile

`movement`, plus `npx tsx scripts/worldcheck.ts` (the shape test ground's stations, the range's jump stations).

## Stop conditions

A replay that moves outside the scenarios a planned D45 change names (report which); a station the range needs (a jump
station) that the corrected rule makes unreachable: stop and ask; a fix that needs a new traversal mechanic.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md).

Set the row to its end state on the branch.

## Record (2026-12-06, `fix/jl-jumps-landings`)

### What lifts a body onto a top it did not clear (scope 1)

Measured on the character controller (both 3D flags) with `scripts/jlmeasure.ts` (box faces, every size class, tops
0.8 to 2.6 m, run-ups 0 to 3.2 m at 6 m/s, Jump held for the full jump) and `scripts/jlground.ts` (the shape test
ground's faces with the validation set's heroes). The held jump's arc peaks at 1.75 m at 60 ticks a second for every
class (v² / 2g is 1.84 m between ticks). Three mechanisms lifted a body above its arc:

1. **The ledge catch** (D30, `rise` 0.6 m): a body whose round bottom caught the edge with its feet up to 0.6 m below
   the top was set on the edge, then rolled onto the top. The round bottom's reach bounds the small bodies: the most a
   body ended above its arc's highest feet was 0.25 m (Tiny), 0.35 m (Small, Medium), 0.55 m (Large), 0.65 m (Extra
   Large); Large reached 2.3 m tops and Extra Large 2.4 m.
2. **Rapier's slide** (found by JL): where a round bottom meets an edge, the controller turns planar motion into lift. It
   lets a rising body climb any contact, and a falling one any contact within the climb angle. A Tauros jump at the
   2.0 m terrace rose 1.70 → 1.90 m where its arc peaks at 1.75 m; with the catch off, bodies still ended on tops 0.15 m
   (Tiny to Medium) and 0.25 m (Large, Extra Large) above their arc.
3. **The catch and the roll on a hull** (found by JL): the catch compared the feet with the contact's height, which on a
   rounded shoulder is below the top, and the roll then carried the body up the shoulder tick by tick (the boulder: up
   to 0.41 m above the feet's highest point, Pichu included, whose round bottom reaches only 0.29 m).

The step-up (the roll) runs only for a supported body: walking never climbed the boulder (highest feet 0.45 m, the
step rock). The landing still stands the feet on a top whose edge the axis crosses at the arc's highest tick, up to
2 cm above them.

### The drawn feet (scope 2)

Standing, the sprite's anchor (the middle of its ground footprint) is where its drawn feet meet the ground (a frame of
Tauros from the side: the hooves on the ring), so the anchor is the right ground-contact point and the sim's feet
match it. In the air, the three-quarter view's nearer feet hang below the anchor by the outline's `drop` (Pichu 0.21 m,
Totodile 0.35 m, Croconaw 0.32 m, Tauros 0.57 m, Feraligatr 0.59 m before the billboard stretch), so a jump at a wall can
look lower than the body is. A look variant was built for the owner's pick, then made the rule after it (below).

### The correction (scope 3)

- An airborne move never ends above its own height (the start, plus the rise of a rising move): the controller's lifted
  answer keeps that height and as much of its planar carry as fits (docs/LOCOMOTION.md "Resolvers" rule 5).
- The catch judges the top the body would stand on (the caught box top, or the support one footprint inward where the
  surface goes on rising) against its perched feet.
- The default `rise` is 0.1 m; the balance rule `ledge rise = 0.6` gives back the old one. Measured with it: no body
  ends more than 0.1 m above its arc on any surface; the boulder's top from its 0.45 m step stays reachable for every
  hero of the validation set (Extra Large by a catch: at 0 it is not, at 0.05 m it is); the range's jump block (1.45 m)
  and 1.40 m wall and the test ground's 0.80 m ledge stay reachable; the test ground's 2.0 m terraces and bridge deck
  are no longer jumpable (they have slopes).
- Replays: with the controller changes and the old `rise`, all 16 scenarios print "as recorded"; the new `rise` moves
  `gorge-hold-rapier` and `gorge-hold-3d` (EG's six catches each), re-recorded once.

### Frames (scope 4)

`tools/range3d.mjs <build>/index.html <out> jump --map shapeground …` (new mode): the 2.0 m wall from the west
terrace's south side (Pichu, Tauros: caught at 0.6 m and lifted 0.25 m; falls back at 0.1 m), the boulder from its step
(Pichu just clears with a small catch at both values; Tauros clears), and the air-feet variant at 0.1 m (Tauros).

### Decided without asking (D10)

- *The airborne cap's tolerance is `step.tolerance` (2 mm)* before a lifted answer is corrected: Rapier's f32 answer
  differs from the 64-bit wish by micrometres on a plain slide along a wall. Alternatives: `rest` (1.5 cm; would let
  lifts under it through), a new number. Test: `tests/jumplanding.test.ts` "never ends above its arc" (red before).
- *The planar carry is halved up to seven times, then dropped* where the lifted answer's carry does not fit at the
  move's height. Alternative: a bisection to the exact contact (more casts on every corrected tick; the next tick
  carries on from wherever this one stopped). Test: the same, and the replays (no scenario moved for this change).
- *The catch's top is probed one footprint inward from the contact.* A box edge's top is the same anywhere inside; a
  rounded shoulder is near where the round bottom comes to rest once its axis has crossed. Alternatives: the hull's
  highest vertex (refuses a low near edge of a tall sloping rock), the contact's height (the bug). Test: the shape test
  ground case of `tests/jumplanding.test.ts` (red on the old controller with the new rise: 25 landings past it).
- *The catch compares the perched feet* (after the tick's down cast), not the controller's answer before it: the lift is
  then the rise at most (0.103 m was measured at 0.1 before). No replay moved for it.

### The owner's answers (2026-12-07, after the frames)

1. **The catch's tolerance:** "Use the 0.1 m ledge catch rather than the 0.6 m catch. The visual jump trajectory should
   reliably communicate whether the Pokémon can reach a surface. Allow a small tolerance for near misses, but do not
   visibly lift Pokémon onto surfaces they clearly failed to reach. Verify that the tolerance behaves consistently
   across Pokémon of different sizes, jump heights, movement speeds, and approach angles. Ensure that successful ledge
   catches do not cause noticeable snapping, clipping, or unnatural vertical displacement. Treat 0.1 m as the initial
   tolerance rather than an inherently optimal value. Refine it only if gameplay testing demonstrates a need."
2. **The picture in the air:** "Use the air-feet variant. Prioritize accurate alignment between the sprite, physical
   body, jump trajectory, and landing surface. Ensure that takeoff and landing transitions do not introduce noticeable
   snapping, floating, sinking, or artificial movement. Account for different Pokémon sizes, anatomies, locomotion
   modes, and camera angles. Ensure consistent visual alignment for all players. Prefer a unified sprite anchoring
   solution over state-specific offsets if it can achieve better spatial accuracy without unnecessary complexity."

### After the answers (2026-12-07)

**The tolerance, verified** (`scripts/jlsweep.ts`: every size class × run speed 2, 4, 6, 9 m/s × jump speed 8, 10.5,
13 m/s (arcs 1.00, 1.75, 2.71 m; holding Jump longer does not change the arc) × approach 0°, 30°, 45°, 55° × 27
run-ups × tops 0.13 m and 0.05 m above, and 0.05 m and 0.3 m below, the jump's own arc: 25,920 jumps). The sweep found a
fourth mechanism: Rapier reports no collision for a move of a capsule that starts within its offset of an edge, so
"exact unless cut" took moves into the world (4.7 cm into a face in a fall beside it, 2.5 cm into a top's edge after a
catch, and 7 jumps that ended on tops past the tolerance). The controller now takes as much of such an airborne move as
fits (docs/LOCOMOTION.md "Resolvers" rule 5). Result, `rise` 0.1 m: no jump ends on a top more than the rise above its
own arc; 4,545 catches, each lifting the feet at most 0.10 m in all and, per tick, no more than the body's own travel
that tick (0.034 m at 2 m/s, 0.081 m at 9 m/s); no capsule overlaps the world by more than 1 cm on any tick after a
catch. Before JL the same sweep: 2,790 jumps past a 0.1 m rise (496 past 0.6 m) and 8,452 ticks overlapping by over
1 cm. 25 overlapping ticks remain, all older than JL (F269). Pinned by `tests/jumplanding.test.ts` (a subset of the
sweep). No replay moved for the guard.

**The picture in the air, as the rule** (docs/RENDER3D.md "Pokémon in the air (task JL)", render/airfeet.ts): every card
on the 3D view, players' and enemies' alike, one rule with no airborne state; the reach per clip and direction row; the
support from the mesh world (a swimmer is not lifted); a lift that follows the feet and eases only where the support
jumps. On by default with the 3D rig; `?airfeet=0` compares with today's anchoring. The unified anchor (the lowest row
always at the feet, standing too) was tried: it floats a standing Tauros' back legs (look sheet). Frames: the look sheet's
`final-*.jpg` (open ground, the boulder from its step, the wall) and `stand-*.jpg`. Pinned by `tests/airfeet.test.ts`.

### Decided without asking, after the answers (D10)

- *The lift's rate is 8 m/s* (was 4 m/s in the variant the owner saw), and it moves as fast as the feet do on top of it.
  With the feet's own move, a landing on flat ground ends the lift on the touchdown tick at any rate; the rate decides
  only how fast it eases where the support jumps (onto a top: about 0.33 m in 2.5 ticks). Alternatives: 4 m/s (eases
  after the landing over 5 ticks), no easing (a snap of the whole reach at the edge). Test: `tests/airfeet.test.ts`; the
  frames `final-step.jpg` (the card matches today's from the tick after the landing).
- *The reach is the clip's in its direction row*, not each frame's: per frame, Tauros' jump frames differ by up to
  0.24 m, which bobbed the card in the air. Alternative: the outline's (the most of every clip and row: lifts a frame
  that reaches less above the feet). Test: `tests/airfeet.test.ts` (belowAnchor).
- *Enemies use the same rule* ("consistent visual alignment for all players"), asking the support only when they fall
  or rise, hover, or still ease (`enemyLift`). Criterion: a hovering enemy's lowest drawn row is at its hover height; a
  falling one's at its feet once they are its reach over the ground; a walker on the ground keeps today's card and asks
  no support; a reused slot carries no lift over. Alternative: the player only (the variant the owner saw). Test:
  `tests/airfeet.test.ts` "enemyLift". Visible beyond jumps: flying wild Pokémon whose art reaches below its anchor sit
  higher by that reach.
- *The lift counts the card's vertical stretch and lean* (`drawnRise`, the card shader's factor), so the lowest row is on
  the feet at every camera angle (the owner: "camera angles"). Without it the row sat the reach × (stretch × lean − 1)
  below the feet: a few centimetres at the chase camera's usual pitch, up to about 0.35 m for Feraligatr looking steeply
  down (the review's measure). Test: `tests/airfeet.test.ts` "drawnRise" (0° to 85°, with and without the lean, through
  render/framing.ts cardPoint, within 1e-9 m).
- *The tile game keeps its cards* (D8: frozen; the renderer's flag is set only with the 3D rig).
- *A no-collision move into the world is bisected along itself* (12 halvings, the next tick goes on from there).
  Alternatives: Rapier's own answer (the same as the move when it reports nothing), a cast to the contact (a second
  query on every such tick). Test: the sweep case of `tests/jumplanding.test.ts`; the replays (none moved).
