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
