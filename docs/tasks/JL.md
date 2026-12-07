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
look lower than the body is. A look variant is built for the owner's pick (docs/RENDER3D.md "The player in the air
(task JL)": `FRAMING.airFeet`, `?airfeet=1`, off by default).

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
