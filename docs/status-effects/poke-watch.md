# Poke Watch's rules on the status-effect taxonomy

Status: **recorded** (D60 and D62, 2026-12-21, `/design`). Nothing is built. The rules are in
[docs/STATUS.md](../STATUS.md): D60 in section 7, Rest (D62) in section 8. This file maps them onto the taxonomy. The
grilling record is [docs/research/status-d60.md](../research/status-d60.md).

Terms follow [CONTEXT.md](CONTEXT.md). The general model is [taxonomy.md](taxonomy.md). This file holds only the rules
that apply to this game. The taxonomy's §12 maps the mainline games: it is reference, not this game's design. "R"
numbers are D60's rules (STATUS.md section 7).

Where each part lives (owner, 2026-12-21, round 11):

| General: taxonomy.md | This game: this file |
|---|---|
| `seconds` and `meter` durations (§7.4) | The limits on indefinite status effects (section 6) |
| Eviction policies (§7.5) | The rank Major > Damage > Minor and the room (sections 4, 5) |
| Game-registered derived queries and selector sets (§11.1) | The Movement, Action and Sight axes (sections 2, 3) |
| Load-time validation (§2.1) | Rest's protected action selector (section 7) |

## 1. Game terms

D60 says "status" for status effect and "part" for atom. This file uses the CONTEXT.md words.

| Term | Meaning |
|---|---|
| Axis | One kind of player agency: **Movement**, **Action** or **Sight**. Each axis is a selector set (taxonomy §11.1). |
| Blocking atom | An atom that removes something: Block, Allow-only, a rate Set to 0, or a Control takeover. |
| Weakening atom | An atom that reduces or distorts something but removes nothing: Scale, Add, Randomize. |
| Taken | An axis is taken when the resolved state of all active atoms blocks every selector in it (R4). |
| Full lock | The atoms that take an axis. One status effect can form it, or several together (a combined lock, R13). |
| Partial block | A blocking atom that blocks only some of an axis. Silence blocks moves, which are part of Action. |
| Protected | An axis is protected during its safe window after a full lock on it ends (R15). |
| Major, Damage, Minor | This game's three groups (section 4). Not the mainline games' "Major status". |
| Rank | The priority order Major > Damage > Minor (section 4). |
| Room, place | This game's exclusivity group: 3 places that any status effect can take (section 5). |
| Building | A pending member of the room: its meter is filling (taxonomy §7.5). |
| Running | An active member of the room: the status effect has triggered and its meter drains. |
| Least recently fed | The building status effect whose meter gained a stack least recently (`leastRecentGain`). |
| Rejected | A full lock with no free axis does not land (R9). |
| Refused | A status effect for which the room has no place and no candidate to evict does not enter (R24). |

## 2. The agency axes

| Axis | Covers | Selectors (examples) |
|---|---|---|
| Movement | Walking, dashing, jumping | `Capability.Action.Locomotion` |
| Action | Moves and the basic attack. Aiming belongs to Action. | `Capability.Action.Move`, `Capability.Action.Attack`, `Capability.Action.Aim` |
| Sight | Seeing the world | `Information.In.Sight` |

- The axes and their selectors are data. A new axis needs a design decision (R3).
- `Capability.Action.Rest` and `Capability.Action.DreamShop` are on no axis.
- Knockback, pulls and lifts are Position displacements, not status effects. They take no axis (R3).
- Only full locks compete for an axis. Weakening atoms and partial blocks never compete (R7).
- The competition is a dependency check on `taken` (taxonomy §8.2), not an exclusivity group. Its rules are R8 to R14.
  The safe window is per axis. Its rules are R15 to R18.
- The selector paths are examples for the build brief. The build registers the final paths.

## 3. Derived queries

```
taken(host, axis)  = blocked(host, axis)                          # taxonomy §11.1; R4
HardCC(host)       = taken(Movement) AND taken(Action)            # harmful atoms only
ActionDenial(host) = taken(Action) AND NOT taken(Movement)        # harmful atoms only
group(status)      = Major | Damage | Minor                       # section 4
```

- HardCC and ActionDenial replace the taxonomy's `HardCC_state` and `ActionDenial` in this game. Rest is always
  available, so `HardCC_state` is never true here (taxonomy §11.1).
- HardCC and ActionDenial read harmful atoms only (resolved polarity, taxonomy §7.2), like `HardCC_hostile`. Rest is
  voluntary. The playtest counts Rest on its own row (STATUS.md section 7.11).
- Competition and protection read `taken` over atoms that the host did not apply to itself (R14).
- The agency share (STATUS.md section 7.11) reports the time with Movement taken, with Action taken, with both
  (HardCC) and with either.

## 4. Groups and rank

A status effect's group is a derived query over its atoms (R5). It does not depend on whether the status effect takes a
whole axis. Apply the tests in this order:

| Group | Test | Starter set |
|---|---|---|
| Major | It has a blocking atom. | Stun, Sleep, Silence, Root, Blind |
| Damage | It has a periodic Quantity Subtract on health and no blocking atom. | Burn, Poison |
| Minor | Neither. It weakens or modifies behaviour. | Slow, Confusion |

- The rank, highest first: Major > Damage > Minor. The rank decides what a new status effect can evict (section 5).
- The groups keep their names (owner, 2026-12-21: "These terms are familiar, concise and already established"). They
  are not the mainline games' "Major status" and "Volatile status" in CONTEXT.md.
- Rest belongs to no group (STATUS.md section 7.10), so it takes no place in the room.

## 5. The room

The latest decision: one room of 3 places with no dedicated places, at most 2 Majors, and the rank Major > Damage >
Minor (owner, 2026-12-21; R19 to R25, commit 6d14d18). It replaces the 2 + 2 room (the proposal's section 4.1).

*Changed by D84 (2027-01-01): one Major runs at a time, not two. The block and the text below are as D60 wrote them. Row ST's
brief rewrites them when the open points of STATUS.md section 7.12 are settled: whether a building Major counts, and
whether the body meter takes a place.*
*D86 (2027-01-02): while a Major runs, and in the safe window after a full lock, no Major's meter fills (STATUS.md section 7.2). Row
ST's brief writes this into the rules below too.*

```yaml
exclusivityGroup:
  id: room
  size: 3                         # R19; a number on the testing panel
  onConflict: evict
  countsPending: true             # a status effect takes a place with its first stack (R20)
  rank: [major, damage, minor]    # R20
  classCaps: { major: 2 }         # R25
  eviction:
    - candidates: { state: pending, rank: sameOrLower }    # R21
      order: [lowestRank, leastRecentGain]                  # R21, R22
    - candidates: { state: active, class: minor }           # R23
      when: { incomingClass: [major, damage] }
      order: [oldestActive]
  # No candidate: the status effect is refused, and the hit shows the "blocked" mark (R24).
```

In play:
- A free place is taken without an eviction, unless the Major cap applies.
- A full room evicts a building status effect of the same or lower rank first: the lowest rank first, then the least
  recently fed. A status effect that a teammate keeps feeding stays young.
- With no such candidate, a new Major or Damage status effect evicts the oldest running Minor. Reason: heat causes Burn
  (FIRE.md F3), and unrelated Slow and Confusion must not grant immunity to Burn.
- Nothing evicts a running Major or Damage status effect.
- Majors hold 2 places at most, building or running. With 2 Majors in the room, a new Major can evict only a building
  Major, even when a place is free. One place always stays open to the other ranks.
- An evicted building status effect loses its meter. The new status effect starts with an empty meter.
- A room with 2 running Majors and a running Damage status effect refuses a new Burn. The playtest counts this
  (STATUS.md section 7.11).

## 6. Durations

- A status effect that enters the room uses `unit: meter`. Its meter fills with stacks to the threshold, then drains as
  its duration (D59 S1 to S4; taxonomy §7.3, §7.4).
- Each status effect drains at its own rate. The rates are data.
- **Validation rule.** A status effect with a blocking atom has a finite duration (R18, R26). Only a status effect with
  no blocking atom may have a drain rate of 0 (`indefinite`), for example a persistent Poison.
- The exception: a self-applied status effect that its host can end at will. Rest's dream phase lasts until the player
  wakes (D62 item 4). Rest's recovery phase is finite.

## 7. Rest's protected selector

- Register `Capability.Action.Rest` with `blockable: false` (taxonomy §2.1). Rest is always available, during every
  Capability block (D62 item 1).
- **Validation rule.** The loader refuses a status effect that would block Rest:
  - a Block on `Capability.Action.Rest`, `Capability.Action` or `Capability`;
  - an Allow-only on a broader selector whose list leaves Rest out.

  The owner: "Validation should cover broader selectors that could indirectly block Rest."
- Full locks block the axis selectors (section 2), never the whole `Capability.Action`.
- No exception to "Block wins over Grant" (taxonomy §8.2) is needed.
- The dream shop is a Grant on `Capability.Action.DreamShop` that Sleep and Rest both carry, so no rule branches on a
  status effect's name (taxonomy §1).
- **Control (Q34 A, owner, 2026-12-21).** Rest and the decision to wake stay under the original controller's exclusive
  control, also during a hostile Control takeover (an atom that hands the host's choices to another agent).
  - A takeover never chooses Rest or the wake for the host.
  - A takeover never stops the original controller's Rest input or wake input.
  - The mandatory recovery and the wake-up rules still apply (D62 items 3 to 5): the wake is allowed only after
    the recovery phase, and the wake-up takes 0.75 s.
  - The wake is Rest's own removal condition: the original controller's wake input after the recovery phase.
  - Future takeover mechanics must keep these guarantees.
- **Validation rule.** The loader refuses a Control atom that would choose, substitute or stop Rest or the wake for
  another agent. No status effect in the starter set has a takeover: Confusion randomizes aim and movement and leaves
  the choices with the player.

## 8. Other settings

| Taxonomy field | This game | Rule |
|---|---|---|
| `probability` (§6.1) | Never decides whether a status effect applies. Used only inside an effect, such as Confusion's sway. | D59 S2 |
| `intent` (§6.3) | `reject`: a press released during a block is discarded. An input still held when the block ends follows its normal control. A late-input buffer is a number on the testing panel, starting at 0. | R46 |
| `phase` (§6.3) | `both`: a block stops new actions and actions in progress, for the capability it blocks. | R47 |
| `refresh` (§7) | `reset` while continuous exposure applies the status effect (a world cause, or a field a move created). `ignore` for a discrete application and for every Major. | R28, R48 |
| `removal` (§7) | Sleep ends on a hit: a damage event whose mechanism is not periodic. A tick never wakes a sleeper. | R29 |
| Polarity (§7.2) | Self-applied locks (Rest) count toward neither competition nor protection. | R14 |
| Effect Set Remove (§3) | Rest removes harmful status effects of every removal tier, once, on entry. | D62 item 2 |

## 9. Validation rules this game registers

1. `Capability.Action.Rest` is unblockable (section 7).
2. A status effect with a blocking atom has a finite duration, except a self-applied one that its host can end at will
   (section 6).
3. No Control atom takes Rest or the wake from the original controller (section 7).

The built-in rules (taxonomy §2.1) also apply.

## 10. Open

- STATUS.md section 7.12.
