# PC: Pokémon bodies collide

**Type:** gameplay experiment. It merges behind a flag that is off by default and ends "ready to play" (D20). The
owner's "by default" is the target of the promotion brief after the owner's verdict.

**Written:** 2026-12-02, main 1ad9277.

**Assumes:** D27; D1, D2; I1c (actors on physics); I3 (the navmesh); D28 and task BR (per-Pokémon properties come
through the balance rules); docs/VISION.md pillar 2 ("forces affect everyone", §14); `docs/DESIGN.md` Pokémon collision
row.

## Goal

The owner's words (2026-12-02, after playing `?mesh=range`):

> When I used Tackle as Tauros, it passed directly through another Pokémon.
>
> All Pokémon should have physical collision and feel like solid objects in the game world. I expect physical contact
> between Pokémon to be respected during movement and attacks, rather than allowing them to pass through each other.
>
> Passing through other Pokémon makes physical attacks feel less impactful and reduces the sense of physical presence
> in the world.

The owner's decision (2026-12-02):

> I want all Pokémon, including player-controlled and AI-controlled Pokémon, to have physical collision by default.
>
> However, I want the collision system to be configurable and data-driven rather than enforcing a single collision
> response for every interaction.
>
> I want to be able to experiment with how properties such as mass, size, movement speed, momentum, applied force and
> resistance to displacement affect physical interactions between Pokémon.
>
> For example, heavier Pokémon could be more difficult to displace, while lighter Pokémon could be pushed aside by a
> sufficiently powerful charge. Different attacks could also produce different collision responses.
>
> Separate collision detection from collision response. Allow us to configure how Pokémon interact during ordinary
> movement, attacks and other actions.
>
> Support configurable exceptions where appropriate. Account for AI navigation, crowding and narrow passages without
> making Pokémon generally non-solid.
>
> The objective is to establish a consistent, extensible physical interaction system that allows us to test and refine
> different gameplay rules without hardcoding them or committing to specific balance decisions prematurely.

**Today:** no Pokémon is solid to another. Enemies keep a soft spacing from each other (`separationForce` in
`src/sim/enemies.ts`), and a crowd pushes the player softly (`rules.player.crowdPush`). `caps.bodyCollisions` covers
thrown bodies only (`src/sim/bodies.ts`). A dash attack such as Tackle passes through its target.

## Hypothesis

In the owner's words: solid Pokémon make "physical attacks feel [more] impactful" and give "physical presence in the
world".

## Scope

On the 3D stack only (Rapier and the navmesh):
1. **Detection.** Every Pokémon (the player, bots and enemies) has a body volume from `rules.size` (`bodyOf`,
   `footprintOf`; never derived in the sim). Other Pokémon's movement and dashes detect it. Detection reports contacts
   only. It decides nothing.
2. **Response as data.** A response table in `src/rules/`, keyed by context:
   - ordinary movement;
   - dash and charge attacks, such as Tackle;
   - knockback;
   - other actions.

   Each response reads properties: mass, size, speed, momentum, applied force and resistance to displacement. The
   per-Pokémon values (mass from `canon.weightKg`, resistance) are parameters in BR's registry, so balance rules can
   change them. A move can name its own response.
3. **Exceptions as data**, for example:
   - teammates passing through, as an option;
   - a soft spacing among enemies only inside narrow passages;
   - resolving overlaps at spawn;
   - flying Pokémon against ground Pokémon.

   Each exception is a table entry, not a code path.
4. **Navigation and crowding.** Enemies route around each other and queue in narrow passages without deadlock. Pokémon
   stay solid in general.
5. **Two response presets to compare** (the variants).
6. **A probe test** proves that the flagged path ran (a Tackle that contacts a Pokémon gets the table's response), is
   deterministic, and is safe (no body ends inside another or inside geometry).

## Variants

- **A "mass decides":** a charge shoves a lighter target and stops against a heavier one. Ordinary movement blocks and
  slides.
- **B "attacks shove":** an attack always shoves by its force against the target's resistance. Ordinary movement blocks
  and slides.

## Flag

Off by default. The name is a D10 choice, for example `rules.collision.actors`, with a dev URL parameter to turn it on.

## What to look for

1. Does Tauros' Tackle into a Pokémon feel like a hit?
2. Do crowds jam, or feel stuck, in narrow places?
3. Do heavy and light Pokémon push each other the way you expect?

## What is faked

- Mass comes from the canonical weight.
- A shove moves the body but has no animation of its own.

## Out of scope

- The tile game (frozen, D8).
- Thrown props (`caps.bodyCollisions` stays as it is).
- Human PvP.

## Records to read

- docs/OVERHAUL_3D.md "Actors (I1c)", "Physics (I1a)" and "Movement (I1b)".
- docs/SIZING.md.
- docs/SYSTEMIC.md.
- docs/VISION.md pillar 2 and §14.
- docs/SPAWNING.md.
- `src/sim/enemies.ts` (separation, crowd push), `src/sim/enemy3d.ts`, `src/physics/`, `src/nav/`.
- docs/tasks/BR.md, or its record once BR is done.

## Open questions

- **Decide now (ask the owner in one batch, before code):** what happens when the player dashes into a crowd that
  cannot move, for example a wall of enemies in a corridor? Candidate answers: the dash stops at the first body, or it
  shoves the first body and stops.
- **Can wait:** the response values (the owner tunes them through the rule file).

### The owner's answers (2026-12-03, `/next-task`)

1. A dash into a crowd that cannot move (a corridor packed shoulder to shoulder): **"Shove front one, stop"**. The dash
   hits the first Pokémon, pushes it as far as it has room (maybe zero), and the dasher stops there. No chain push
   through the line.
2. Teammates: **"Solid, pass-through as a switch"**. Teammates are solid to each other by default; an exception entry
   in the rule data lets them pass through.
- **Needs play:** the three "what to look for" lines.

## Gate profile

`full`. Every flag-off hash stays as recorded. With the flag on: no new TRAPPED in stuckwatch, and navwalk passes on its
known list.

## Stop conditions

- A flag-off hash moves.
- A new TRAPPED appears with the flag on.
- The response needs a contract change outside the brief.
- BR is not merged yet. PC starts after BR.

## Lanes

Sim lane, after EG and BR. Never run it beside another sim task.

## F-number note

Take the next free numbers across `main` and the branches in flight. On 2026-12-02 they were F176 and D29.

Set the row to its end state on the branch.
