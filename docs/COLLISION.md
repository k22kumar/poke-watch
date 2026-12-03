# Pokémon collision

Pokémon bodies are solid to each other, and what a contact does is data. This is a gameplay experiment (task PC; the
owner's D27, 2026-12-02). It is off by default (D20) and works on the 3D stack only (both the physics and the navigation
flags on). The brief, the owner's answers and the record: `docs/tasks/PC.md`.

## Play it

- `?mesh=range&collide=mass`: variant A, "mass decides".
- `?mesh=range&collide=shove`: variant B, "attacks shove".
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
| `drive` | `momentum`: the mover's speed into the contact. `force`: the move's knockback. |
| `scale`, `massExp`, `maxShove` | Shove speed = scale × drive × (mover mass ÷ other mass)^massExp ÷ the other's resistance, at most `maxShove` m/s. |
| `stop` | The mover's motion into the other ends. A dash or a charge stops. |
| `slide` | The mover keeps the part of its move along the other's side. The slide also stops at the first body on its way. |

A shove is knockback on the other body. Its own move carries it through walls and the navmesh like any knockback. A
shoved body that meets another blocks there (the `knock` context), so nothing chains through a crowd. The owner's
answer of 2026-12-03 for a dash into a packed corridor: "Shove front one, stop".

### The presets (the variants)

| Context | A `mass` | B `shove` |
|---|---|---|
| `move` | block, slide | block, slide |
| `dash` | shove a lighter body (ratio ≥ 1), by momentum × √ratio × 0.6; stop | shove any body, by the move's force × 1.5 ÷ resistance; stop |
| `knock` | block, stop | block, stop |
| `other` | block, slide | block, slide |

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

## Tuning

Every number is in `rules.collision` (`src/rules/collision.ts`, `COLLISION_DEFAULT`). Per-Pokémon mass and resistance
are in the balance rule file.

## Cost

At 500 enemies chasing the player on the 3D stack (`scripts/perf-sim.ts 500 --repeat 3 --physics rapier --nav navmesh
--collide mass`, hazards off): p95 2.61 ms (B: 2.64 ms) against 1.47 ms with the flag off. That is above the 2 ms bar.
The range and the Hold have far fewer bodies. ROADMAP F199.

## Tests

`tests/collision.test.ts`: experiment probes (the path runs, is deterministic and safe). They pin no feel value.
