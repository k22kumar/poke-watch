# AP1: the style of the attack pictures

- **Type:** technical investigation. The branch is `spike/ap1-attack-pictures`. It never merges. The record goes to `main` as a doc.
- **Written:** 2027-01-01, main df6a4b1.
- **Assumes:** D85, D3, D18, D54; docs/VISION.md section 2; the `docs/DESIGN.md` row "Attack pictures".
- **Model:** Opus 5.6 at effort high.

*2027-01-02 (D87): start only after the owner's verdict on HF. The owner: "Defer the visual style decisions until the small task is complete and I have evaluated its results." Hit and miss effects stay out of scope here: they are HF's.*

## Goal

The owner sees three ways to draw an attack and chooses one, before any system is built.

It serves the owner's requirement that every Pokémon can perform every attack in a way that a player can read.

## Scope

**Twelve short silent scenes, made by hand:** two attacks × two bodies × three styles.

- **Attacks:** bite and punch.
- **Bodies:** Diglett (no arms, in the ground) and Magnezone (no mouth, no arms, in the air).
- **Styles:**
  1. The shape of the attack appears at the hit.
  2. The shape travels from the body to the hit.
  3. The body itself lunges and leaves a small mark.
- **The same in all twelve:** a warning of 0.3 s, because today's 0.06 to 0.14 s is too short to see; the true size and reach of the attack; the colour of the move's type; one target that is hit; one camera, the game's own.
- The three styles must be clearly different. None of them may look like a plain first version of another.

Then one page that plays the scenes side by side, for each style and for each body. Each scene repeats, and a slow mode shows it at a quarter of the speed.

### The rule that all three styles follow

The rules of play say when, where and how large an attack is. The move brings its own picture, and the body shows the effort. **A missing arm can never block an attack.**

AP2 will choose each picture in this order, without chance, the same for the player and for opponents:

1. **Act.** Each move has one word: bite, claw, punch, whip, slam, shoot and so on. Without a word, its attack kind decides.
2. **Pose and motion.** The act picks one of the three poses of today: attack, shoot or charge. On top comes one of five motions made in code: thrust, swipe, slam, spin, brace.
3. **Origin.** The mouth, body or hands point that the game already has for every body shape (`src/rules/anatomy.ts` and the anchors in `src/rules/defaults.ts`).
4. **What the player sees.** Close attacks travel from the origin to the hit, in the chosen style. Shots and beams leave the origin and follow their real path. Areas show their edge on the ground before they hurt. Moves on
   oneself stay visible on the body as long as they work.
5. **Fallback.** No fitting pose: the plain attack pose. No attack pose: the standing picture moves. No act: a plain burst at the true size.

One move has the same warning, size and reach on every body.

AP1 does not build this. It checks that each style could follow it, and the record says where one could not.

## Out of scope

Any code on `main`. A system. Sound. The other attacks and bodies (AP2). Hit and miss effects (AP2). Numbers on the health of the target. A change of the rules of play.

## Data

None on `main`.

## Records to read

- docs/COMBAT_PRESENTATION_PROPOSAL.md: keep its principles, leave its size.
- docs/research/attack-feedback.md; docs/RENDER3D.md.
- docs/research/strategy-report.md section 3 (AP2 and AP3).
- `src/render/renderer.ts` (`playerAttack`, the `windup` event).

## Open questions

- **Needs the owner's eye:** which style? The owner may mix, for example one style for a bite and another for a punch.

## Done when

1. The twelve scenes run on one page. The report gives the exact command that opens it.
2. The owner has chosen. The choice stands in the owner's words in `docs/research/attack-pictures.md`, with a picture of each style.
3. That file says what each style needs from a body, and which bodies were hard.

## Gate profile

None on the spike branch. The record on `main` is docs only.

## Stop conditions

- A scene would need a new sprite, or a download of art. Draw it in code.
- The scenes take more than one session. Then show one attack on both bodies in three styles first.

F- and D-numbers: take the next free ones across `main` and the branches in flight.

Set the row to its end state on `main` with the record.
