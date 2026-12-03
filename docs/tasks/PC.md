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

Allowed missing gate (amended 2026-12-03 by the conductor after review round 1): `holdplay` is "not built yet"; G2b
writes it. Every other gate of `full` must pass.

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

## Record (2026-12-03)

Branch `feat/pc-body-collision`. Ready to play: `?mesh=range&collide=mass` (A) or `?mesh=range&collide=shove` (B). How
it works and how to tune it: `docs/COLLISION.md`.

### Built

- `src/rules/collision.ts`: the response table (`rules.collision`): the flag `actors`, the preset, the two presets'
  responses for the four contexts, `byMove` (a move's own response), the four exceptions, `defaultMass`, `knockMin`,
  `touchPad`, `skin`; `responseFor`, `exceptionFor`, `shoveSpeed`, `baseMass`.
- `src/sim/contacts.ts`: detection (`firstContact`: swept upright cylinders over the player and the enemy pool's grid,
  approaches only, filtered by the caller) and the response (`collidePlayer` after the player's body step, `collideEnemy`
  before an enemy's move is resolved against the world). The mover ends at the contact (less a 5 mm skin); a sliding
  response slides along the other's side and stops at the first body on that leg. A shove is knockback on the other
  body. `ctx.contactStats` counts what it did; the `contact` event reports each response.
- `src/rules/balance.ts`: `mass` (base: the canonical weight) and `resistance` (base: 1) for every Pokémon.
- `src/sim/enemies.ts`: the call, the crowd's soft push of the player off while the flag is on, a touch counted within
  `touchPad`. `src/sim/player.ts`: the call. `src/sim/locomotion.ts`: `moveBodyBy` (the clipped move through the world's
  mover). `src/sim/moves.ts`, `src/sim/types.ts`: the dash's move key and knockback (`dashMove`, `dashKnock`).
  `src/sim/pools.ts`: `blockT` (the queue exception's clock). `src/main.ts`: `?collide=mass|shove`.
- `scripts/stuckwatch.ts`, `scripts/perf-sim.ts`: `--collide mass|shove`. `scripts/navwalk.ts` takes the flag through
  `NAVWALK_RULES`.

### Decided without asking (D10)

1. **Detection in the sim, not Rapier colliders.** Enemies are not Rapier bodies (I1c: a footprint on the navmesh), so
   a collider per Pokémon would add a rebuild every tick. Swept cylinders over the existing enemy grid are deterministic
   and need no physics change. Covered by `tests/collision.test.ts`; cost in F199.
2. **The body is the hit radius** (`partnerRadius`, `enemyRadius`), the radius the crowd push and the soft spacing
   already use; the footprint stays what walls stop. Alternative: the footprint (smaller for most): bodies would
   overlap visibly.
3. **The Reflex dash is the `other` context** (block and slide), not `dash`. It is an evade, not an attack; a move's
   dash (Tackle) is `dash`. One table entry changes it.
4. **The narrow-passage exception is a queue clock.** No measure of "a narrow passage" exists on the navmesh; instead a
   Pokémon held up by its own side for 0.75 s in a row keeps a soft spacing with them, for as long as it is still
   pressed against them (the clock runs on every tick its move meets its own side, blocked or let through, and resets
   on a tick it meets none). It covers every jam. Numbers: the crowd probe (10 chasers round the player) reaches the
   player within 0.2 m and never enters it; the queue probe (a file of 8 Rattata behind a standing Tauros) holds the
   soft spacing for 30 ticks or more in a row (review round 1 found it lasting one tick; fixed, and the probe fails on
   the old code with 1 tick).
5. **Overlap exception for teammates only.** Opponents that overlap are never pushed deeper (a move that would is
   clipped where it starts); any move apart is free. With it on for opponents too, a 10-chaser crowd sank 1.0 m into
   the player.
6. **The crowd push is off under the flag.** It shoved the player into the enemies behind it (3 to 6 cm overlaps).
   **A touch counts within 0.12 m** (`touchPad`): solid bodies stop at contact, where contact damage needed overlap.
7. **The preset numbers** (A: ratio ≥ 1, momentum × √ratio × 0.6; B: the move's force × 1.5 ÷ resistance; both at most
   12 m/s) are starting values in the table, for the owner to tune (the brief's "can wait").
8. **Names:** `rules.collision.actors`; the page's `?collide=mass` or `?collide=shove` turns it on and picks the preset.
9. **The flag-on gates run by hand**, not in a gate profile: they cost 20 to 30 minutes and the flag is off by default.
   Commands and results in the report.

### Changed test line

`tests/balance.test.ts` "the registry": the enemy-side list gains `mass` and `resistance`. It is a structural assert on
the registry's shape (PROCESS "Tests"); BR's record says "Task PC adds mass and resistance". No behavioural assert
changed.
