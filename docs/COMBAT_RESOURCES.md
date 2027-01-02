# Combat resources (D65)

What a Pokémon spends in a fight, how it comes back, and what the player gives up by spending it: stamina, the full
charge, and each move's own limit.

**Status: hypothesis (`/design`, 2026-12-30). Nothing here is built or played.** The direction is the owner's. Every
number is a starting guess to test.

**Sources.** Given by the owner in the `/design` chat of 2026-12-30: the context record "Combat Resource Architecture
Context", version 1.1 (2026-12-30), the notes "Combat resource architecture: decisions after v1.0", and the rows of the
move seed sheet. This file was checked against version 1.1. Two sources were not seen: the specification with its 56
decisions, and `move-value-framework.md` (draft 0.1). The context record's external references (R1 to R19) are not
verified.

**Numbering.** The specification numbers its decisions D1 to D56, which collide with the roadmap's D-numbers. In this
repository they are RA1 to RA56. (CR, the prefix the notes suggest, is the camera review's name.) This file does not
cite them yet, because the numbered list is not here.

## 1. The experience

- Each fight asks what you give up. You spend stamina to dodge or to block. You spend one full charge on an Ultimate, a
  Break or evolving.
- Two players with the same Pokémon, and even with the same moves, can play differently because they pay differently.
- An opponent can see that a big action is ready without knowing which one comes.

## 2. The owner's rule for all of it: data the owner can change

The owner (2026-12-30), on the design and on the price of evolving: "ensure this is configurable datadriven so i can try
and adjust later if needed". What the build must do for that:

- Every price, size, refill and limit below is a value in `src/rules/`. No system holds one as a literal.
- A value that can differ per Pokémon is also a balance-rule value (docs/BALANCE_RULES.md), so the owner changes it in
  `content/balance.txt` and sees it in a running match.
- A price of 0 switches that price off. For example, a Candy price of 0 makes evolving cost only the charge.
- A move's limit is data on the move: which limit it uses, and that limit's numbers. Changing the limit needs no code.

## 3. The direction

### 3.1 The three parts

| Part | What it does |
|---|---|
| Pools | Hold an amount that several actions compete for. |
| Readiness | Says when an action may be used: its timer, its state, its commitment. |
| Settlement | Applies prices, refunds and credit, once each, at a defined moment. |

A refill never resets a timer by itself. One unit never pays for two actions. A miss or an interruption gives no refund
unless the move says so. An action never earns the price that starts it.

### 3.2 The kit

- Four active move slots: at least one basic attack that recovers by itself, one survival ability, and two free choices.
- One starting signature move stays fixed and can be upgraded. The other starting move can be replaced. One passive stays
  fixed, outside the slots.
- At most one Ultimate. It takes a slot. It is optional.
- The dash, Break and the block are outside the slots.
- Abilities are accents: two abilities used well shorten a duel from about 4 s to about 3 s.

### 3.3 Move limits

| Limit | Used by |
|---|---|
| Free | A melee basic attack |
| Magazine | A ranged basic attack |
| Timer | Abilities. The survival ability's default is its own timer. |
| Stored uses | Abilities |
| Stamina price | Selected physical moves |
| Full charge | The Ultimate and Break |
| Earned (from an upgrade only) | Refills on a qualifying hit or block |

There are no inherited standard limits. Set each move's limit by hand first, then look for a pattern. The earlier rules
"cooldowns from PP" and "Speed sets the refill" are candidates to check, not defaults.

**One committed attack at a time.** Two attacks that each commit the body cannot run in the same instant. An attack and
walking can, and so can an attack and an effect that is already placed. A move may name an exception. There is no shared
cooldown on everything. Today's game has no such rule (section 4).

**The method for a move's value.** Add up the move's effects: damage, healing, control, movement, protection and
information. Subtract its costs: the time without the basic attack, and damage to itself. Derive the limit from the
result, so that a stronger move comes back less often. A few shared rates tune every move together. The draft is
`move-value-framework.md` (not in the repository).

**The unit.** Values are points of a standard health bar of 100. Numbers are uses per duel, not seconds, for a duel of 4
to 9 s (reference 6 s). Starting targets, all untested:

| What | Target |
|---|---|
| An ability | 1 to 2 uses per duel |
| The survival ability | 1 use per duel |
| A magazine | Runs dry about once per duel |
| A free slot's added value | 25 points per duel |

**The draft's known faults** (version 1.1, section 6.4): a timer can be shorter than the effect it limits; a pure block is
worth nothing; reveals and pushes come back almost at once; the hit chances contradict the perfect-aim anchor; reach has
no price for basic attacks; channelled heals look cheap; area carries most of some moves' value; two worked examples do
not follow the draft's own tables. Do not build from the draft before these are answered.

### 3.4 Stamina

- One continuous bar, like health, with marks one dash wide so that an opponent can read it.
- The dash, the block and selected moves spend it. It refills by itself. Walking and basic attacks do not stop the refill.
- An empty bar stops only the actions that need stamina. It never stuns, slows or weakens.
- Starting guess: a full bar buys 3 dashes and refills over about two duels.
- *2026-12-30 (D68), after the trial through the rule file.* The owner likes that the dash and the block share one resource. The start values:
  12 at full, 4 for a dash, ten seconds to refill one dash. A Pokémon may have only the dash or only the block. The marks follow the
  price of a dash. How the bar looks and signals: docs/COMBAT_HUD.md.
- *2026-12-31, the owner:* "I intend for abilities and ranged attacks to potentially consume stamina as well." "Keep resource costs
  configurable and avoid committing to final balance values." This differs from section 3.3 (stamina for "Selected physical moves", a
  magazine for "A ranged basic attack"). Open: section 7. The effect in numbers: docs/research/hud-look.md section 4.
- *2027-01-01 (D84):* one shared bar or separate dodge and block charges is **open again**. The owner: "Decide after playing". The test is an
  on/off setting: "shots cannot use the last dodge's worth of stamina". The price of a shot is the same in both positions, and it is never
  zero for this test ("It makes shots free"). docs/COMBAT_RULES.md sections 3 and 6.

### 3.5 The full charge

- One charge, for every Pokémon, with or without an Ultimate. It fills slowly with time while the Pokémon is alive, and
  faster by taking part in fights and objectives.
- Damage taken gives no charge. Fainting keeps the charge and pauses its filling.
- A full charge pays for exactly one of: the Ultimate, a Break, or evolving through Break.
- Starting guess: once every few fights.

### 3.6 Break

- A small shared list of strong, readable actions outside the move slots (target: about five in the game, about three
  per evolution line). A player picks one, and can buy a second choice. More choice never means more charge.
- **To test:** every Break opens with the same short state, rooted and unhurt.
- The same charge never pays for a Break and an evolution.
- A Break that escapes a lock starts only if that Break is allowed during that lock. It never opens the door for another
  Break or for evolving.

### 3.7 Evolving

- Evolving in a fight happens only through Break. The free hold-to-evolve route ends when this is built.
- **Price (owner, 2026-12-30): Candy and the full charge.** Candy makes the Pokémon ready to evolve. The charge is spent
  at the moment the player chooses. Both prices are data (section 2).
- The player always chooses it. A timeout never evolves a Pokémon.
- It restores full health and clears status effects. It refills nothing else.

### 3.8 Blocking

- **To test:** a universal block that spends stamina, against none.
- *2027-01-01 (D84):* a block covers the front only. Today's covers every side. How wide the front is stays open (docs/COMBAT_RULES.md section 2).
- When the block runs out, only the protection ends. **To test:** a short stagger after a broken block.
- A move, a species or an upgrade may pay for its own defence another way.

### 3.9 Rest

Rest restores health by its own rules (D62, docs/STATUS.md section 8). It does not refill stamina, the charge or any
move. Each goes on refilling by its own rule.

## 4. What the game does today (measured 2026-12-30, commit 7c4ff8e)

- **The block exists.** A tap deflects, and holding halves damage. It shares two charges with the dash
  (`rules.combat.reflexCharges`, `reflexRecharge`, `braceDrainEvery`). The amount in the sim is already continuous; the
  HUD draws it as two marks.
- **Holding the block is free** (ROADMAP F339). It drains one charge each 2 s, and a charge refills in 1.8 s.
- **The starting guess for stamina works through the balance rules**, with no code. Charmander on a flat test map, 20 s:

  | | Dashes, button held | Block held |
  |---|---|---|
  | Today (2 charges, 1.8 s each) | 13 | never runs out |
  | 3 charges, 4.5 s each | 7 | 8.2 s |

- **Abilities are not accents.** The time to knock out a target that stands still 2.2 m away, with perfect aim, one run
  each, critical hits included:

  | Attacker and target | Main attack only | All three attacks |
  |---|---|---|
  | Caterpie on Tauros | 4.0 s | 3.2 s |
  | Charmander on Tauros | 4.3 s | 1.9 s |
  | Mewtwo on Tauros | 1.9 s | 0.2 s |
  | Tauros on Tauros | 15.2 s | 1.2 s |

  Nothing stops a player from using every attack in the same instant.
- **The seed sheet's basic attacks are not slower than today's.** Its Ember knocks out a standard bar in 4.0 s and its Horn
  Attack in 3.9 s, at typical aim (hits 60 % and 80 % of the time). Today Charmander's Ember needs 4.3 s and Tauros'
  Tackle 15.2 s with perfect aim. So longer fights come from the abilities, not from weaker basic attacks, and Tauros'
  basic attack gets stronger.
- **Evolving is a 2 s state, rooted and unhurt, with status effects cleared** (`src/sim/evolution.ts`). Section 3.6's
  shared opening can reuse it.
- **The seed sheet's moves.** Of its 33 different moves, 17 have no data in the game: String Shot, Stun Spore, Poison
  Powder, Smokescreen, Disable, Recover, Miracle Eye, Stealth Rock, Light Screen, Thunder Wave, Lock-On, Aqua Ring,
  Block, Belly Drum, Whirlwind, Protect and Taunt. The game's 35 status moves are all self-boosts or weather, so most
  Pokémon have no move for the survival slot. Pidgey and Meowth are not in the game. Snorlax is, and is not a hero.

## 5. The order of tests

1. **Stamina, through the rule file.** Done (2026-12-30): the owner set it to 3 dashes and ten seconds
   for one, and likes that the dash and the block share one resource.
2. **HC, then STM.** First the bars at the bottom centre with today's rules (D68), then stamina with real prices.
3. **FLN: fight length.** An experiment on the four test lines, after the owner's stamina verdict.
4. **BKT: one Break against one Ultimate.** The owner wants it early. It needs opponents that fight back: on the range
   only one target shoots, at 0.3 of its damage, so being unhurt is worth almost nothing there.

*2027-01-01 (D85): the order turns round. The sparring partner (SP) comes first, then FLN, then STM, then BKT. The partner is enough of an opponent for BKT.*

One variable changes at a time. The rows are in docs/ROADMAP.md.

## 6. What this replaces, and what it touches

| Record | What changes |
|---|---|
| docs/STATS_GROWTH_TARGET.md "Breakthroughs" | Evolving costs the charge as well as Candy and goes through Break. A Pokémon that does not evolve has Break like everyone, so the "zero, one or two bursts" question goes. |
| docs/STATS_GROWTH_TARGET.md "Kit and gating" | The three pips become a bar. The Ultimate is optional and takes a slot. Damage taken gives no charge. Limits are set by hand. Reloading is allowed. |
| docs/CONTROL_SCHEME_TARGET.md "Decisions" | "No universal block" and "no reload" (2026-11-16) are open again. Break needs a button. |
| docs/DESIGN.md "Evolution" | The free hold-F form the owner played and kept (2026-12-01) stays in the game until Break is built. |
| docs/STATUS.md | A Break that escapes a lock needs an exemption like Rest's, and it competes with Rest as the way out. A stagger after a broken block is a Stun: it follows the room, the safe window and the no-extension rule. |

docs/VISION.md 5.7 stands: a Pokémon earns Candy, and the player chooses when to evolve.

## 7. Open

- One shared bar, or separate dodge and block charges (D84, section 3.4). The owner decides after playing.
- Which attacks cost stamina: selected moves (section 3.3), or abilities and ranged attacks too (the owner, 2026-12-31).
- **Exhaustion** (an idea of the owner, 2026-12-31; not decided): a Pokémon that has run out of stamina "will animate slower and visiibly
  look tired and eventiually go sleep if they try to do too much (willl flesh this out later)". It conflicts with section 3.4 ("An empty bar ...
  never stuns, slows or weakens") and docs/tasks/STM.md rule 2, which stand until the owner decides. To answer: whether only the look is
  slower or also attacks and movement; what counts as "too much"; how this Sleep differs from Sleep that an opponent causes
  (docs/STATUS.md R29). If every attack costs stamina, attacking alone could lead to sleep.
- One word for "Break" and "Breakthrough". Recommended: "Break" for the action, "evolve" for evolving.
- The button for Break, and how a player picks the second Break.
- The survival budget in the move values (the seed sheet uses 30 as a placeholder), and the owner's own values: the
  sheet's 35 rows ask for them, and all are empty (2026-12-30).
- What the block's price follows: starting it, holding it, or the damage it absorbs.
- Which survival moves the game needs first (section 4).
- Which Breaks exist, and which line gets which.
- Whether the shared opening stays, and what it does on an objective.
- Every number.

## 8. Decision record (2026-12-30)

| Question, as asked | Answer, as given | Decided |
|---|---|---|
| How should the new combat resource design go forward? | "recommended option ensure this is configurable datadriven so i can try and adjust later if needed" (the option: "Record it, try stamina") | This file. The stamina trial through the rule file. Section 2. |
| When a Pokémon evolves in a fight, what does it cost? | "recommended option ensure this is configurable datadriven so i can try and adjust later if needed." (the option: "Candy and the charge") | Section 3.7. |
| Today Mewtwo can knock out a full-health Tauros in 0.2 seconds ... Which should win? | "Test longer fights (Recommended)" | FLN: an experiment, off by default. |

Decided by the owner before this chat (2026-12-25, from the notes): evolving only through Break; the survival ability's
own timer; stamina as a continuous bar; no inherited limits; the method and the limit menu of section 3.3; uses per duel
as the unit for numbers; abilities are accents.
