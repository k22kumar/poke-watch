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

## Record (2026-12-03)

Built on `feat/br-balance-rules`. How-to: docs/BALANCE_RULES.md.

**What landed.**
- The engine, `src/rules/balance.ts`: the parameter registry `BALANCE_PARAMS` (22 values), the attributes a rule
  selects on (`attrsOf`), the selectors (`matches`: species, type, stage, family, shape, size, weight, height, baby,
  fully evolved, legendary, mythical, who, slot; and, or, not), the effects (set, add, multiply, at most, at least,
  piecewise-linear curves over weight, height or stage), the fixed stacking order (`applyParam`) and the fingerprint.
- The file reader, `src/rules/balancefile.ts`: never throws; a line it cannot read names itself in plain words, with a
  suggested fix when one is near, and skips its rule.
- The run side, `src/sim/balance.ts`: a rule set is a `createRun` input (`RunOptions.balance`); the run records its
  fingerprint and every reload with its tick (`ctx.balance.log`). Members read per-member overlays (prototype-linked: only the values a rule changed are their own) of `rules.player` and
  `rules.combat` (`memberPlayer`, `memberCombat`) and a per-member ledge rule; enemies take the rules over their spawn
  speed, health and hit damage (`balanceEnemy`, after the targets' and the raiders' own values) and over their guard at
  each hit (`enemyGuard`). `setBalance` applies a reloaded file to every member and every live enemy, health keeping its
  share.
- Baby, stage, family and fully evolved: `src/content/lineage.ts`, generated from the pinned PokéAPI snapshot by the
  catalogue lane of `scripts/build-content.mjs` (and `--catalogue-only`), read through `src/rules/lineage.ts`.
- The shipped file `content/balance.txt`: `reload: now`, no rule on, commented examples. The production build bundles
  it (`__BALANCE__`); `npm run dev` serves a copy as `dist/balance.txt` and the page reads it once a second
  (`src/ui/balancelive.ts`), with an on-screen note on each save (`ui.banner`).
- The "why" view: `?balance=why` (`src/ui/balanceview.ts`) and `pokewatch.balance()` in the console.
- Tests: `tests/balance.test.ts` (23), with the owner's four examples as probes in `tests/fixtures/balance-probes.txt`.

**The parameters** (registry rows; every per-Pokémon value of `rules.hero`, `rules.player`, the locomotion and the
stats paths, and what was left out):
- Players: run speed (the canon band's result), acceleration (`groundAccel`; the landing glide, F182), air control,
  jump speed, gravity, glide fall speed, dash count (`reflexCharges`), dash recharge, dash speed, dash distance (dash
  time = distance ÷ speed when either changes), guard window, brace speed, ledge catch, ledge rise, ledge intent (D30,
  F183), health, attack, sp. atk, defense, sp. def, regeneration.
- Enemies: run speed (their own formula's result, after the behaviour, target-kind and raider multipliers), health,
  hit damage, defense, sp. def.
- Left out, each with its reason in docs/BALANCE_RULES.md "Values rules do not reach": the step height (F195), body size
  and footprint (F197), enemies' acceleration, jumps and dashes (F196), jump buffer and coyote time (input timing, one
  for every Pokémon), the stat curve's constants (`rules.hero`: global; rules change their results), and the survivor
  leftovers in `rules.player` (`dashCooldown`, `pickupRadius`, `moveSlots`, `moveSlotsLate`, `lateSlotLevel`) and the
  shared reactions (`iframes`, `knockback`, `knockDecay`, `crowdPush`).

**Decided without asking (D10).** Each can be undone without moving a recorded decision, a contract or a baseline; each
is covered by `tests/balance.test.ts`; each has a measurable criterion.
1. *The file format:* a line format of our own (`rule:`, `when:`, value lines, `#` notes, `off`), over JSON with
   comments (quotes, commas and brackets a non-programmer trips on), YAML (indentation-sensitive, and a parser
   dependency of about 40 KB) and a TypeScript file (needs a rebuild and code syntax). Criterion: every form in the how-to
   reads (test "the reader understands every form"), errors name the line and the rule and suggest a fix, garbage never
   throws.
2. *The stacking order:* set (last wins), add, multiply, limits in file order, then the registry's bounds, whole
   numbers and switches; the order of lines in the file never changes the stages. Alternative: strict file order
   (each effect on the running value), rejected because moving a line would change the result. Criterion: the stacking
   test.
3. *Baby, stage and family through a separate generated table* (`src/content/lineage.ts`) rather than new fields in
   `pokedex.ts`: the full content build needs ffmpeg and ffprobe, which this machine lacks, so `pokedex.ts` and
   `art.json` could not be regenerated here; the table comes from the same pinned snapshot through
   `build-content.mjs`, nothing is hand-edited, and the species registry is untouched (every replay hash as recorded).
   Stage counts babies (Pichu 1, Pikachu 2, Raichu 3: Bulbapedia's "unevolved, first, second evolution"). Criterion: the
   lineage test; the catalogue-only regeneration writes `catalogue.ts` and `content/report.json` byte-identical.
4. *Enemies' base values are their spawn values after the mode's own multipliers*, and the Hold's raider multipliers
   now read the spawn's base (`bSpeed`, `bHp`) instead of the live value: identical numbers with no rule (float32 the
   same), and with rules a raider is not multiplied twice. Criterion: the raider test; all 16 scenarios as recorded.
5. *Bounds per value* (for example run speed 0–20 m/s, dash count 0–6, ledge rise at most the 0.6 m step), applied only
   to a value a rule touched. Criterion: the stacking test; a base outside bounds is never clamped.
6. *The "why" view as a URL parameter* (`?balance=why`) with the console call, like the other dev overlays
   (`?hudlab`, `?debug=caps`), rather than a key binding. Criterion: the test of the view's text (matched rule, a
   changed value against its base, the file's problems).
7. *The reload switch lives in the file* (`reload: now | restart`), so the owner's "decide later" is answered in the
   same place the rules are written; shipped as `now`.
8. *Live reload by polling* `dist/balance.txt` once a second in dev builds only, rather than esbuild's live-reload
   event stream, which reloads the whole page and would end the match. Criterion: the live-reload test (a changed file
   fires one change, an unchanged one none), and the headless browser check in the report.

**Behaviour to know.** `dash speed` also moves dash-shaped moves (they travel at `rules.player.dashSpeed`); a rule on
health keeps the Pokémon's share of health; a Breakthrough or a swap to a Pokémon with fewer dash charges clamps the
charges it holds.

**Needs play.** The owner writes a "slightly faster" rule and plays. Look for: the change shows within a second of the
save, and `?balance=why` explains it.
