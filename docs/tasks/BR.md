# BR: Balance rules: a rule file over Pokémon attributes

**Type:** production implementation. It is a capability: with an empty rule file the game is unchanged and every hash
prints "as recorded".

**Written:** 2026-12-02, main 1ad9277.

**Assumes:** D28; D25 (general capability over bespoke code); D2; D10; CLAUDE.md "Tunable numbers live in `src/rules/`";
STATS_GROWTH_TARGET "Stats"; pivot Q36 (enemies keep their own speed formula until the co-op wave); `docs/DESIGN.md`
Stats, Movement and Balance rules rows.

## Goal

The owner's words (2026-12-02, after playing `?mesh=range`):

> I feel that Pokémon should move slightly faster. However, rather than hardcoding new movement values, I want to be
> able to experiment with movement balance myself. I want a highly customizable, modular, data-driven system for
> defining global and conditional gameplay balance rules.
>
> I should be able to define rules based on Pokémon attributes such as: Species, Type, Evolution stage, Evolution
> family, Body shape, Size, Weight, Individual Pokémon. These rules should allow me to modify gameplay parameters such as
> movement / jump speed or other values, dash count, dash distance and any other values i might be missing.
>
> For example, I want to be able to experiment with rules such as: Lighter Pokémon receive progressively larger movement
> speed bonuses. Baby Pokémon receive additional dashes. Pokémon with certain body shapes receive dash distance bonuses.
> Specific species receive individual movement modifiers. These are examples of possible balance rules, not
> predetermined balance decisions.
>
> The goal is to make it easy to add, modify, combine, and remove balance rules without changing the underlying gameplay
> code. The system should be extensible so that I can experiment with different balancing strategies rather than being
> limited to a fixed set of predefined rules.

The owner's choice of editing surface (2026-12-02): "Plain rule file + live reload". This means one readable file with
one rule per entry, which the owner or Claude edits. The running dev game picks up a change on save, and a view lists
which rules touched the current Pokémon and why. An in-game panel can come later.

## Scope

1. **Selectors** over a Pokémon's attributes:
   - species;
   - type;
   - evolution stage;
   - evolution family;
   - body shape (`canon.shape`);
   - size (the size class through `rules.size`);
   - weight (`canon.weightKg`);
   - baby;
   - the individual Pokémon (for example the player's Pokémon, or one bot slot).

   Selectors combine with and, or and not. The roster has no baby flag today: add it from the pinned PokéAPI snapshot
   through `scripts/build-content.mjs`, and regenerate the generated files. Never hand-edit them.
2. **A parameter registry.** It names every per-Pokémon value a rule may change. Each entry has a name, a unit, where it
   is read, and its bounds. It includes at least: run speed, acceleration, jump speed or height, dash (Reflex) count,
   dash distance, dash recovery, and every other value in `rules.hero`, `rules.player` and the locomotion and stats
   paths that differs per Pokémon. List them all in the record.

   A later system adds parameters without changing the engine. Task PC adds mass and resistance to displacement.
3. **Effects:** set, add, multiply, clamp, and a curve over an attribute. A curve is a piecewise-linear table, for
   example a speed bonus that grows as weight falls. The stacking order is fixed and documented, for example adds before
   multiplies, then in file order (D10).
4. **The file.** One plain, readable file:
   - the format is a D10 choice, judged by how easily a non-programmer reads and edits it;
   - comments are allowed;
   - a rule can be switched off without being deleted.

   The checks name a bad rule in plain words (an unknown species or an unknown parameter) on screen and in the console.
   The game skips that rule and never crashes. The production build bundles the file.
5. **Live reload** in `npm run dev`: saving the file applies it. A rule set is an input to the run, so determinism holds:
   the run records the rule set's fingerprint. How a reload reaches a running match is decided below.
6. **The "why" view.** A dev overlay lists, for the current Pokémon, each rule that matched and each resulting value
   against its base value.
7. **The owner's examples as probes.** Write the four examples in a test-only rule file, and test that each one changes
   what it should and nothing else. They are not shipped balance.
8. **The how-to:** `docs/BALANCE_RULES.md`, in the instructional style, linked from docs/CUSTOMISING.md.

## Out of scope

- Changing any shipped value: the shipped rule file is empty. The owner's "slightly faster" is the owner's first rule
  to write and play.
- An in-game editing panel.
- Enemies' own speed formula (Q36), unless the owner answers otherwise below.

## Records to read

- docs/HEROES.md.
- docs/STATS_GROWTH_TARGET.md "Stats".
- docs/LOCOMOTION.md.
- docs/SIZING.md.
- docs/CUSTOMISING.md.
- `src/rules/defaults.ts`, `src/rules/stats.ts`, `src/rules/heroes.ts`, `src/rules/sizing.ts`, `src/rules/species.ts`
  (`canon`), and `src/rules/shapes.ts`.
- docs/PIPELINE.md (the generated content).

## Open questions

- **Decide now (ask the owner in one batch, before code):**
  1. Which Pokémon do rules apply to? Recommended: the player's Pokémon and hero bots now, with the engine ready for
     enemies when their stats join the hero path (Q36). The alternative: every Pokémon now, enemies included, which
     changes how hard the range and the Hold are.
  2. When you save the file during a match, when does the change apply? Recommended: at once, with a short on-screen
     note. The alternative: at the next restart.
- **Can wait:** an in-game panel. Rules that read the match state (for example "while below half health") rather than
  fixed attributes: record them as an extension point.
- **Needs play:** the owner writes a "slightly faster" rule and plays. Look for: the change shows at once, and the
  "why" view explains it.

## Gate profile

`movement`, plus `scripts/checksum.ts all` printing every scenario "as recorded" with the empty rule file.

## Stop conditions

- The empty rule file moves any hash or golden.
- A parameter cannot be reached without changing a contract other systems read.

## Lanes

Sim lane. It runs after EG and before PC. Never run it beside another sim task.

## F-number note

Take the next free numbers across `main` and the branches in flight. On 2026-12-02 they were F176 and D29.

Set the row to its end state on the branch.

## The owner's answers (2026-12-02, before code)

Asked in game terms by `/next-task` step 2.
1. **Which Pokémon rules change:** "Every Pokémon now". Enemies too: a rule can change how hard the range and the Hold
   are. This overrides the brief's out-of-scope line on enemies' own speed formula (Q36): the enemies keep their own
   base values (their speed formula, their health, their contact damage), and the rules reach them through the same
   registry. Enemies' base values are not changed by this task.
2. **When a saved change applies:** "Decide later". The work builds "at once, with a short note on screen" and a switch
   to "at the next restart"; the owner chooses after playing.
