# Pokémon collision

Pokémon bodies are solid to each other, and what a contact does is data. This is a gameplay experiment (task PC; the
owner's D27, 2026-12-02). It is off by default (D20) and works on the 3D stack only (both the physics and the navigation
flags on). The brief, the owner's answers and the record: `docs/tasks/PC.md`. Variant C, the real-life push, is task
PC-R (the owner's D34, 2026-12-03): `docs/tasks/PC-R.md`.

## Play it

- `?mesh=range&collide=mass`: variant A, "mass decides".
- `?mesh=range&collide=shove`: variant B, "attacks shove".
- `?mesh=range&collide=real`: variant C, "real-life push" (PC-R).
- Without `collide`, nothing changes.

## How it works

Detection and response are separate.

1. **Detection** (`src/sim/contacts.ts` `firstContact`). Each Pokémon's body is an upright cylinder. Its radius and
   height come from `rules.size` (`partnerRadius` and `partnerHeight` for the player, `enemyRadius` and `enemyHeight`
   for an enemy). Its feet are where it stands, its hover included. A moving body reports the first body its move this
   tick meets. Only an approach is a contact: bodies that move apart or along each other never meet, so bodies that
   overlap can always part. Detection decides nothing.
2. **Response** (`src/rules/collision.ts`). The table picks, in this order:
   1. the exceptions (the first one that is on and matches);
   2. a move's own response (`byMove`, by the move's key), for a dash;
   3. the context's response in the active preset.
3. **Where it runs.** The player's step (`src/sim/player.ts`) and each enemy's move (`src/sim/enemies.ts`), before the
   world resolves the move. The mover always ends at the contact, never inside the other body.

### Contexts

| Context | The mover is | Examples |
|---|---|---|
| `move` | walking | ordinary movement, a crowd closing in |
| `dash` | in a move's dash, or an enemy charger's charge | Tauros' Tackle |
| `knock` | knocked faster than `knockMin` (2 m/s) | a shoved body, a hit's knockback |
| `other` | in the Reflex dash, holding Guard, carrying, winding up a charge or a throw | |

### Responses

| Field | Meaning |
|---|---|
| `kind` | `block`: stop at the contact. `shove`: also push the other body. |
| `minMassRatio` | Shove only when the mover's mass ÷ the other's mass is at least this. 0: always. |
| `drive` | `momentum`: the mover's speed into the contact. `force`: the move's knockback. `conserve`: momentum conserved between the two bodies (below). |
| `scale`, `massExp`, `maxShove` | `momentum` and `force`: shove speed = scale × drive × (mover mass ÷ other mass)^massExp ÷ the other's resistance, at most `maxShove` m/s. `conserve` reads only `maxShove`. |
| `bounce`, `forcePart` | `conserve` only: the bounciness e (0 to 1) and k, the share of the move's knockback added to the mover's speed. |
| `hitKnock` | A dash only: the charge's hit keeps its own fixed knockback (true), or the shove alone pushes the Pokémon it hits (false). |
| `stop` | The mover's motion into the other ends. A dash or a charge stops. |
| `slide` | The mover keeps the part of its move along the other's side. The slide also stops at the first body on its way. |

**The `conserve` drive** (PC-R). The mover's momentum is p = mover mass × (its speed into the contact + `forcePart` × the
move's knockback); a move with no knockback (an enemy's charge) counts the speed alone.
- The other's shove speed = (1 + `bounce`) × p ÷ (mover mass + other mass) ÷ the other's resistance, at most `maxShove`.
- The mover's speed along the contact afterwards = its speed × (mover mass − `bounce` × other mass) ÷ (mover mass + other
  mass). When this is negative, the mover bounces back at that speed (at most `maxShove`): knockback on the mover, away
  from the other body. When it is positive, the mover stops ("Shove front one, stop").

A shove is knockback on the other body. Its own move carries it through walls and the navmesh like any knockback. A
shoved body that meets another blocks there (the `knock` context), so nothing chains through a crowd. The owner's
answer of 2026-12-03 for a dash into a packed corridor: "Shove front one, stop". A bounce moves the same way: a bouncing
body that meets another blocks there.

### The presets (the variants)

| Context | A `mass` | B `shove` | C `real` |
|---|---|---|---|
| `move` | block, slide | block, slide | block, slide |
| `dash` | shove a lighter body (ratio ≥ 1), by momentum × √ratio × 0.6; stop | shove any body, by the move's force × 1.5 ÷ resistance; stop | `conserve`: bounce 0.2, forcePart 0.5, at most 30 m/s; no fixed hit knockback; stop or bounce back |
| `knock` | block, stop | block, stop | block, stop |
| `other` | block, slide | block, slide | block, slide |

What C gives on the 3D range (measured, PC-R): Tauros' Tackle shoves Rattata at 30 m/s (the cap; it slides about
4.5 m), Geodude at 27.9 m/s (4.2 m) and Snorlax at 5.5 m/s (0.8 m), and Tauros all but stops (a 0.16 m/s bounce).
Squirtle's Tackle (9 kg) into Snorlax shoves it at 0.7 m/s (0.1 m) and bounces Squirtle back at 4.3 m/s (0.5 m).

### A charge's hit with bodies solid

PC-R, the owner's answer of 2026-12-03 ("One hit per Pokémon"): with the flag on, a charge strikes each Pokémon once,
in every variant. The dash's hit zone (its radius around the dasher) checks every 0.08 s; a struck Pokémon is skipped
for the rest of that charge, and a charge that touches a Pokémon before the zone has struck it strikes it at the touch,
since a 24 m/s dash can reach a body between two checks and shove it out of reach. With the flag off, a dash that passes
through a Pokémon still strikes it at every check it is inside the zone (two for Tauros' Tackle into a standing Rattata).

In C (`hitKnock` false; the owner: "Weight push replaces it") the charge's hit has no fixed knockback on any Pokémon it
strikes, the player's charge and an enemy charger's alike: the shove alone pushes the one it touches. A and B keep the
hit's knockback.

### Exceptions

| Id | On | What it does |
|---|---|---|
| `teammates` | off | Teammates pass through each other. The owner, 2026-12-03: "Solid, pass-through as a switch". |
| `overlap` | on | Teammates that already overlap (a spawn, a landing) keep a soft spacing instead of blocking. Opponents that overlap are never pushed deeper. |
| `queue` | on | A Pokémon held up by its own side for 0.75 s in a row stops blocking on them and keeps a soft spacing while it is still pressed against them, so a queue in a narrow place never deadlocks. Its clock resets on a tick it meets none of its own side. |
| `flyers` | off | A hovering Pokémon and a walking one pass each other. Off: they meet where their heights overlap. |

"Soft spacing" is the enemies' existing spacing force (`rules.enemy.separationForce`).

### Mass and resistance

Both are balance values (`docs/BALANCE_RULES.md`): `mass` (kg, the canonical weight; `defaultMass`, 30 kg, when a
Pokémon has none) and `resistance` (1). A balance rule can change either for any Pokémon, the player's or an enemy.

### Other changes while the flag is on

- The crowd's soft push of the player is off: solid bodies replace it.
- A touch (contact damage, a charge's hit) counts up to `touchPad` (0.12 m) past contact, since solid bodies stop at it.
- A charge strikes each Pokémon once (above).

## Tuning

Every number is in `rules.collision` (`src/rules/collision.ts`, `COLLISION_DEFAULT`). Per-Pokémon mass and resistance
are in the balance rule file.

## Cost

At 500 enemies chasing the player on the 3D stack (`scripts/perf-sim.ts 500 --repeat 3 --physics rapier --nav navmesh
--collide mass`, hazards off): p95 2.61 ms (B: 2.64 ms) against 1.47 ms with the flag off. That is above the 2 ms bar.
The range and the Hold have far fewer bodies. ROADMAP F199.

## Tests

`tests/collision.test.ts`: experiment probes (the path runs, is deterministic and safe). They pin no feel value; C's
probes pin the formula's direction (heavier is shoved slower, a stronger move shoves faster, a much heavier body bounces
the charger back), never its numbers.
