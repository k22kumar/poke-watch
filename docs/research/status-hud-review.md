# Review: the status build-up HUD proposal

Independent review of [status-hud.md](status-hud.md) and its wireframes [status-hud.html](status-hud.html). Written
2026-12-20 in a `/design` session, stage **investigate**. It changes no file and decides nothing. The owner decides.

Evidence labels used throughout:
- **[E]** empirical: a peer-reviewed study or a measured result;
- **[P]** shipped practice or a developer statement;
- **[H]** hypothesis: reasoning or an estimate, untested in this game.

## 1. Executive summary

The proposal is careful engineering of a display. It gets several hard things right:
- the simulation decides the winner, and the display only reports it;
- information is gated by visibility before it is ranked;
- slots stay where they are;
- the condition is named by its outcome (Freeze while Chill builds).

But it solves a generic "many buffs" problem, not this game's problem, and it is wrong about this game's rules in four
places:

1. **It shows a state the rules forbid.** In its key scene ("Freeze wins") Burn's build-up survives at 4/5 with a
   warning mark. D58 (item 17, ELEMENTS.md M8) clears every other meter when a major condition triggers and blocks all
   filling while it runs.
2. **It has no display for three decided rules:** the visible safe window after a major condition, the fading of
   build-up after a pause, and the lock on filling during a major condition. A player who hits a protected target
   gets no sign that the hits are wasted.
3. **It forbids the decided clock.** "Never show a full buildup track as a running timer" contradicts D58 item 18: a
   condition lasts while its meter drains. The meter *is* the clock.
4. **It ranks by a "selected move" that does not exist.** Moves here fire on a direct press (basic attack, Move A, Move
   B; docs/CONTROLS.md). There is no selection state to read.

Its main channel for urgent information is also the weakest choice for an aiming player. A two-line text box 14 % of
the view's height below the crosshair appears only when a condition is one stack away. Text at about 4° from the point
of gaze needs a saccade to read [H, estimate below]. "One stack away" is not "one hit away", which the proposal admits.
A multi-stack hit skips the warning entirely.

The rule that decides this design is the **race**: the first major condition to trigger wins and clears the others
(D58). For the player being hit, the question that matters is "how close am I to losing control, and to what?". The
answer is the leading major meter, not four independent tokens. The proposal's crowded scene shows "7 majors one stack
away" beside a warning that names one of them. That is accurate and not actionable.

**Recommendation.**
- Keep the proposal's data contract, its event rules and its gating.
- Replace its presentation with:
  - **group lanes** (position, not 4-pixel strokes, tells major from damage from minor);
  - **one control gauge under the crosshair** for the leading major (length, not text);
  - **a compact icon-and-pip strip** over the focused target.
- Treat the safe window, the lock and the fading as first-class states.
- Move Inspect out of combat and into the range, the pause screen and the faint recap.

Section 7 gives the design; section 8 the playtests.

## 2. What was reviewed, and the requirements used

- **The specification.** Every section of status-hud.md.
- **The wireframes.** Driven in headless Chromium at 1600 × 1300:
  - all 8 scenes;
  - Aim at B, Inspect (self and target), the search, Grayscale and Cover;
  - an 800 px wide view.

  No script errors. The captures are local, not committed.
- **The game's HUD.**
  - `src/ui/hudconsole.ts` and `src/ui/hudmodel.ts`: the console block, inset from the bottom-right corner.
  - `src/ui/ui.ts`: the mixed status chips (PAR, ability, Boost, weather, coat).
  - `src/ui/reticle.ts` (the crosshair) and docs/VISIBILITY.md (the gates).
  - docs/THIRD_PERSON.md: the hero stands lower-left and the crosshair is at the centre, as in Garden Warfare 2.
  - docs/CONTROLS.md: direct-press moves, and Tab is never bound.
  - The game has no enemy health plates. An enemy's status shows today as a tint and a ring (I2c).
- **The rules.** The gameplay requirements are preserved as decided. Nothing here limits how many conditions can be on
  at once.
  - ELEMENTS.md M8 and the D58 record.
  - The owner's status answers in this session (2026-12-20). They are not yet written into the repo:
    - no random rolls (hits add set stacks);
    - a starter set in three groups: major (stun, sleep, silence, blind), damage (burn, poison) and minor (root,
      slow, confusion);
    - a major condition cannot be extended;
    - build-up fades after a pause;
    - a short, visible safe window after a major condition;
    - a teammate's moves never add stacks, while the world adds stacks to everyone;
    - sleep breaks on damage;
    - the owner's Blind concept (the world goes black, with periodic white outlines and pulses).
- **The citations.** Each cited source was checked (section 6).
- **Alternatives.** Shipped games and UX research (sections 5 and 6).

## 3. Prioritized findings

Severity: **Critical**: it shows wrong information or cannot show decided rules. **High**: it is likely to cost
decisions in fights. **Medium**: a cost, with a workaround. **Low**: polish or documentation.

| # | Finding | Severity | Confidence |
|---|---|---|---|
| F1 | Shows build-up surviving a major trigger, against D58 item 17 | Critical | High: the rule text is explicit |
| F2 | No safe-window, lock-out or fade states, on self or on target | Critical | High |
| F3 | Forbids the draining meter as the clock (D58 item 18) | Critical | High |
| F4 | Ranks and pins by a "selected move" the controls do not have | Critical | High |
| F5 | The urgent channel is text, late and binary ("one stack left") | High | Medium |
| F6 | The race of majors is shown as independent tokens, not as a race | High | Medium |
| F7 | The target block covers the space above the aimed target | High | Medium |
| F8 | The "light face" for ON collides with the console's grammar ("light = press it now") | High | High |
| F9 | Two groups, not three; major and minor told apart by 1 or 2 four-pixel strokes | High | Medium |
| F10 | Amber on everything one away: 3 tokens, the warning and the overflow in one scene | Medium | Medium |
| F11 | The alphabetical tie-break hides real majors | Medium | High: reproduced |
| F12 | Inspect with search is a combat tool that cannot be used in combat | Medium | Medium |
| F13 | The self grid grows upward into the play space | Medium | Medium |
| F14 | No treatment of Blind (a decided major that blacks out the world) | Medium | High |
| F15 | Accessibility checks incomplete (7:1 high contrast, 200 % text, digit-only height, a non-visual channel) | Medium | High |
| F16 | Several citations are overstated | Low | High |
| F17 | Wireframe bug: Inspect reopens on the target, and the scripted search returns 0 results | Low | High: reproduced |

### F1. Wrong state after a major condition wins (Critical)

The proposal's "Freeze wins" scene and its stress table both keep Burn at 4/5, with its amber "!", while Freeze runs.
D58 item 17 says: "while a major condition drains, no new condition applies and the other meters clear and do not
fill". M8 repeats it.

- An *active* damage condition (Poison ON) continues. FIRE.md F3 says Burn "sits alongside a major condition".
- A damage *build-up* clears.

The display therefore teaches a rule the game does not have. Worse, the "!" invites the attacker to finish a Burn that
cannot fill. The proposal's §8 says the Freeze, Fear, Burn and Poison assignment is "illustrative". It never had the
D58 rules, and its stress cases were built on the wrong ones.

**Verdict: Replace** the transition rules of §4 "Major wins" and §7 with D58's:
- every build-up clears;
- active damage conditions continue;
- every meter shows a lock until the major condition ends.

### F2. Missing states: lock, safe window, fade (Critical)

The proposal says "Never infer reset, immunity, decay, refresh or reapplication rules from the artwork". That is
right for a display with unknown rules. These rules are now known, and a player needs to see each of them:

| State | What the player must learn | Proposal |
|---|---|---|
| Lock (a major condition is running) | "Nothing more can land on me, or on this target, until it ends." | None. Other meters show as fillable. |
| Safe window (after a major condition) | Self: "I am briefly safe." Attacker: "My hits add nothing for 2 s." | None. Hits on a protected target look like normal hits that do nothing. |
| Fade (build-up drains after a pause) | "If I break contact now, this goes away." Attacker: "Keep the pressure on, or lose it." | Inspect only ("known next decay"). |

The attacker's case matters most. Without a target-side "protected" state, a player who spends a cooldown on a
protected target cannot tell whether they missed, the rules failed, or the target resisted. This breaks the visible
cause-and-effect goal: VISION.md H9, "can say afterwards why an outcome happened".

**Verdict: Modify.** Add the three states to the data contract and to every display (section 7).

### F3. The meter is the clock (Critical)

"Never show a full buildup track as a running timer" assumes build-up and duration are different quantities. Here they
are one quantity. The condition lasts while its meter drains to zero (D58 item 18, chosen so that "the meter is the
clock").

The proposal swaps the cells for "ON 1.6s". That gives the player a second object to learn, and it hides the one thing
the rule makes visible for free: the same meter emptying. The proposal is right to worry that a draining track can be
mistaken for a filling one. The answer is a change of state that cannot be missed, not a change of object:
- the frame inverts;
- a lock or the condition's word appears;
- the cells drain from right to left.

**Verdict: Replace** "swap the cells for ON and seconds" with "the same meter drains, in its active state". Keep the
seconds as an optional label [H].

### F4. "Selected move" does not exist here (Critical)

Two of the proposal's rules depend on a selected move: tier 3 of the ranking, and the target's "protect a decision"
swap. They also drive its Duel scene ("The selected example move can add two Heat"). In this game a press fires a move
(docs/CONTROLS.md). Nothing marks one as selected. This is a MOBA or RPG assumption.

The real relevance signal is static and cheaper: **the conditions your own kit can fill**. A kit has at most a few
moves, and each move's stack payload is data.

**Verdict: Replace** "selected move" with "your kit fills it" in the ranking and in the target strip.

### F5. The central warning is text, late and binary (High)

The warning is a text box, "YOU / Freeze · 1 stack left", plus "2 majors one stack away". Its top sits 14 % of the
view's height below the crosshair. It appears only at "one stack away".

- **Text in the parafovea.** On a 24-inch 1080p screen at 60 cm, 14 % of the height is about 4.5 cm, about 4° from the
  point of gaze [H, geometry]. Recognising text needs foveal vision, about the central 2°. Peripheral recognition is
  limited by crowding [E: Whitney & Levi 2011]. Reading the warning therefore costs a saccade away from the target and
  one back. Action-game players have a wider useful field of view [E: Green & Bavelier 2006], but that helps detect a
  change, not read a line.
- **Late and binary.** It shows nothing at 2/5 or 3/5, then a box at 4/5. A move that adds 2 stacks goes from 3/5 to
  ON with no warning. The proposal names this risk (§7, row 1) and keeps the design.
- **What shipped games do.**
  - Gears of War: E-Day moved its time-critical active-reload bar to "center screen, just below the reticle" because
    "in our testing… this position helps players use this important mechanic more regularly" [P, gearsofwar.com].
    That is a *bar*, not text.
  - Destiny 2 put its critical channel at the top centre, capped at two entries [P, Bungie TWID 2024-04-11, via
    mirror].
  - Neither supports a two-line text box under the crosshair.

**Verdict: Replace.**
- Put a graphical **control gauge** under the crosshair. It is present while any major meter is above zero, so it is
  graded, not binary, and read by length.
- Keep text for the onset of a lost control only ("STUNNED", for under a second). At that moment the player cannot act,
  so reading costs nothing.
- Playtest the distance below the crosshair.

### F6. The race is not shown as a race (High)

The game's rule is one winner: the first major condition to trigger clears the rest. The proposal gives each major its
own token, adds an amber "!" to each one stack away, and the warning names one and counts the rest. In the "Team
fight" scene that reads "YOU / Freeze · 1 stack left — 7 majors one stack away".

- **For yourself**, you cannot choose which major wins. You can only break contact, cleanse or take cover. What you
  need is "how close is the *nearest* lock, and what is it". That is one gauge with the leader's icon, plus a count of
  the others.
- **For an attacker**, the choice is real: push my stun, or let my teammate's sleep land first. What they need is "the
  leader on this target" and "my kit's conditions on it". Section 7 shows both.

The proposal rejects a "single combined threat meter" because it "cannot identify a winner". A gauge that shows the
*leader's* meter, with the leader's icon, does identify it. The objection holds only for a sum, and nobody should sum
the meters.

**Verdict: Replace** independent major tokens with a race lane: the leader in full, the others as small icons, each
with its few cells, in race order.

### F7. The target block covers the aim area (High)

The block over the focused target is:
- a "TARGET A" plate;
- two entries of 218 × 60 units;
- a 35-unit overflow line.

At 1600 × 900 it is about 444 × 130 units, centred above the head of the Pokémon under the crosshair (capture: the
Race scene). That is where jumping, flying and lobbed shots are, and where the next target behind usually stands. On
the 800 px view it shrinks to unreadable text.

- **Shipped precedent for enemy build-up is small and textless.** Deadlock shows build-up as "round icons above the
  target" [P, deadlock.wiki/Build-Up]. Horizon shows a circle in the element's colour over the machine's head that
  fills per hit [P, Shacknews and GamerGuides, plus memory]. Warframe puts active resistances as icons beside the
  enemy's health bar and drops the rest "to not clutter the UI too much" [P, patch 32.2.0].
- **No names are needed here.** Pokémon have no letters, so the "TARGET A" plate has nothing to show. The proposal's
  own Inspect is where names belong.

**Verdict: Replace** with an icon-and-pip strip: at most 3 entries, no plate, no text below 6 stacks.

### F8. The light face means "press it now" (High)

The console's documented grammar (`src/ui/hudconsole.ts` header) is "light means press it now (a ready tile, a
charged pip), dark means not yet, an edge that sweeps round means coming back". The proposal's active condition is a
solid light (mint) face, the same mint as Reflex and health in its own wireframe.

- A stunned player sees a light, ready-looking tile at the bottom-right.
- An active major (Freeze ON) and an active damage condition (Poison ON) look the same except for one 4-pixel stroke.

**Verdict: Replace.** An active condition needs its own state in the console's grammar. One option is a dark face with
a heavy inverted frame, a lock mark for a major, and the draining cells (F3). The console's sweeping edge ("coming
back") must not be reused either.

### F9. Groups by strokes, and only two groups (High)

The proposal codes the group with "two vertical strokes inside the leading edge" (major) or one stroke (minor). Each
stroke is 4 × 40 units. That is a learned, low-salience mark.

- Graphical perception ranks *position* as the most accurate encoding [E: Cleveland & McGill 1984 and 1986, for
  magnitude judgements]. Using position for a category is an established practice [P: Destiny 2's separate
  channels].
- The game has three groups with different rules, and the proposal has two:
  - majors race and lock;
  - damage conditions run alongside a major and refill while you stay in the cause;
  - minors sit with anything.

  The proposal files Burn and Poison as minor.

**Verdict: Replace** with three lanes in fixed positions (section 7). The frame shape can repeat the group as a
second cue.

### F10. Amber on everything (Medium)

In the "Race" scene these are all amber:
- three of the four self entries;
- the warning box;
- the "1 more" line, gold when hidden entries are one away.

Riot's clarity rule: "the amount of attention an ability grabs should match its level of importance" [P, Riot,
"Clarity in League", 2021]. When most entries are urgent, urgency tells the player nothing.

**Verdict: Modify.** Spend emphasis only on the leading major (self) and on "your kit can trigger it next" (target).
Damage conditions one stack away get the cells, not the alarm.

### F11. The alphabetical tie-break hides real majors (Medium)

Reproduced in "Team fight":
- Sleep (4/5) and Stun (3/4) are each one stack away.
- They lose their slots to "Risk 1" (2/3) because the last tie-break is the condition's name.

The proposal forbids "percentage alone" as a rank. That makes sense as a *primary* rank. As a tie-break after "stacks
missing" it is better than the alphabet.

**Verdict: Modify.** The tie-break order becomes:
1. stacks missing;
2. fill fraction;
3. major;
4. already visible;
5. stable ID.

### F12. Inspect is built for a moment that cannot use it (Medium)

Inspect is a non-pausing side panel with search, filters, paging and virtualised lists. During a fight both hands are
on aim and movement. A typed search is not usable there. The useful parts are learning ("Chill → Freeze", the group,
the exact numbers) and review after the fact.

**Verdict: Modify.**
- Keep Inspect as a held overlay that shows the full self and target lists without input (no search).
- Put search and filters in:
  - the range;
  - the pause or Settings screen;
  - a **faint recap**: what was on you, and who added it, when you fainted.

  The recap has a precedent in many shooters' death recaps [P, memory, not verified].
- The binding needs a key. Tab is never bound (docs/CONTROLS.md).

### F13. The self grid grows into the play space (Medium)

The 2 × 2 grid grows upward from the bottom-right console, and its overflow line sits above it. In the Race capture it
overlaps where enemy B stands. In third person the lower-right quadrant is open play space (the hero is lower-left).

**Verdict: Modify.** Use a fixed-height strip of lanes that grows sideways (leftward) into the console's chip row. The
chips are moved out (section 7). The strip's height never changes.

### F14. Blind is not handled (Medium)

Blind is a decided major condition. The owner's concept (2026-12-20): "the world (except the players pokemon) is
black and every x seconds brief outlines of the environment only in white briefly appear with faint red pulses wherever
enemy is". The HUD must define what stays:
- your own lanes and gauge stay, as The Division 2 keeps its HUD through its blind white-out [P, devtrackers];
- the target strip goes, because no target can be seen;
- the pulses are a deliberate exception to the rule that a mark the eye cannot see hides with the body (I2c). That
  belongs to the Blind look round, not to this HUD.

**Verdict: Requires design** in the Blind look round. This review fixes only the HUD side: your own status stays, and
target information goes.

### F15. Accessibility checks are incomplete (Medium)

The proposal cites the Xbox Accessibility Guidelines. The checks found these gaps [P: XAG 101, 102, 103, now archived
on Microsoft Learn]:
- **Text height.** XAG measures text height from the highest ascender to the lowest descender. A digits-only fraction
  ("3/4") has neither, so it measures at cap height, and a font size that looks compliant can fail the 18 px PC
  minimum at 1080p.
- **Scaling.** Text must scale to 200 %. The proposal says "reflow"; set 200 % as the target.
- **High contrast.** The high-contrast mode needs 7:1 for all UI, not only the 4.5:1 default.
- **A non-visual channel.** XAG 103 asks for a non-visual channel for game-critical cues. The onset of lost control
  and the leading major's approach must keep sound on by default. They must not be optional.
- **Colour.** The grayscale toggle passes in the wireframes (shape, fill and "!" survive), which is good. The lanes
  keep that property.

**Verdict: Modify.**

### F16. Overstated citations (Low)

Section 6 lists each citation. In short:
- **Cleveland & McGill.** It supports "length beats angle" for estimating size. Counting 5 cells is a different task.
- **"Location memory experiments".** This is one letter-search paper (Solman & Smilek 2010). It supports a hypothesis,
  not a finding.
- **Peacocke et al.** The study tested no enemy information.
- **Elden Ring and Horizon.** The cited pages do not show the claimed gauge and timer (Elden Ring's page is vague;
  Horizon's page could not be fetched).
- **The Destiny 2 retrospective.** It is the best source, and it argues *against* a warning near the crosshair: Bungie
  put critical information at the top centre and dropped a channel that pulled players' eyes.

### F17. Wireframe defects (Low)

- Open Inspect on Target A, close it, change scene, then open Inspect again: it reopens on the target. The guided step
  "Inspect and search for 1000" then returns "0 of 4 conditions". On a fresh load it works ("1 of 1000").
- The aim-assist claim ("Allow up to 120 ms on a miss") cannot be tried in the demo, because the scenes are static.

## 4. Verdict on each significant decision

| Decision (proposal section) | Verdict | Why | Severity | Confidence |
|---|---|---|---|---|
| Outcome name throughout (Freeze while Chill builds; §1) | **Keep** | One icon per condition. Early learning depends on meaning [E: McDougall & Isherwood 2009]. | — | High |
| One entry per condition per actor (§1) | **Keep** | Matches one meter per condition (M8). | — | High |
| Cells plus "n/t" fraction (§1) | **Modify** | Keep the cells up to 5. Drop the fraction on the target strip. Keep it in the lanes and in Inspect. Above 5 stacks use a proportional bar plus the fraction. | Low | Medium |
| "!" at one stack away (§1, §4) | **Modify** | Only the leading major (self) and "your kit triggers it" (target). See F5 and F10. | Medium | Medium |
| ON plus seconds replaces the cells (§1) | **Replace** | The meter is the clock (F3); the light face conflicts with the console (F8). | Critical | High |
| Two strokes for major (§1) | **Replace** | Lanes by position, three groups (F9). | High | Medium |
| 2 × 2 self grid above the health block (§2) | **Modify** | A fixed-height strip of lanes; no upward growth (F13). | Medium | Medium |
| Text warning below the crosshair (§2, §4) | **Replace** | A graphical control gauge; text only at the onset of lost control (F5). | High | Medium |
| Two-entry block over the focused target (§2) | **Replace** | An icon-and-pip strip, at most 3, no text (F7). | High | Medium |
| Focus by aim ray, 120 ms hold on a miss (§2) | **Requires playtesting** | Sound in principle. The number is a guess, and sweeping through crowds may flicker. | Medium | Low |
| Other enemies: ON labels for up to 2 (§2) | **Modify** | Show the punish window on the body as an icon over it (the I2c status mark), not a text plate. Show it on every visible enemy under an active major. "Up to 2" is arbitrary when the mark is small. | Medium | Medium |
| Gate visibility before ranking (§2) | **Keep** | Correct. A count is information too. | — | High |
| Tiered ranking with a protected slot (§3) | **Modify** | Swap "selected move" for "your kit" (F4); the tie-break order of F11; majors rank inside their own lane. | Critical | High |
| Stable slots, silent eviction (§3) | **Keep** | Stable places support search [E, weak: Solman & Smilek 2010]. Destiny 2 changed its HUD after a 4-entry cap pushed important buffs out [P]. | — | Medium |
| Overflow summary "N more · a active · b one away" (§3) | **Modify** | One "+N" per lane, so its group is known from its place. Drop the sub-totals. | Low | Medium |
| Inspect with search, in combat (§2, §3) | **Modify** | A held overlay with no input; search in the range, the pause screen and the faint recap (F12). | Medium | Medium |
| Event-driven feedback, commit first (§4) | **Keep** | The simulation decides, and the display never invents a winner. Required by determinism. | — | High |
| "N other major buildups cleared" receipt (§4) | **Modify** | Show it on the *target* (the attacker learns that their build-up was wiped). On self, show it after control returns, not while the player cannot act. | Low | Low |
| Sound: a rising cue at one away, an onset sound (§4) | **Modify** | Default on (F15). Consider a rising tone per stack on the leading major as an audio gauge [H]. Multimodal warnings are perceived as more urgent and produce faster responses [E: Spence & Ho 2008; Ho, Reed & Spence 2007]. | Medium | Medium |
| No flashes, shake or looping alarms (§4) | **Keep** | Correct. Lost control gets one onset. | — | High |
| Range exercise to teach the race (§6) | **Keep** | Cheap, and it teaches the one rule that surprises people. | — | Medium |

## 5. The proposal against four alternatives

### The candidates

- **A. The proposal.** Labelled segment tokens: 4 on self, 2 on the focused target. A text warning under the
  crosshair. Inspect.
- **B. Priority channels** (Destiny 2, Final Shape). Icons with timers by the health block. A capped critical channel
  at the top centre (2 entries). Tiers displace lower tiers.
- **C. Competitive minimal** (Overwatch 2, Valorant). Build-up is not shown. Active control is shown by screen and
  body effects plus a few icons. Audio carries the onset.
- **D. Body-first** (Splatoon's ink tank, Horizon's over-head circle). Your meters on your own Pokémon's body. Enemy
  build-up as a filling circle over the target. A minimal HUD.
- **E. Race lanes plus a crosshair gauge.** Recommended; section 7.

### Ratings

The ratings are **predictions** [H], informed by the evidence above. Scale: ●●● good, ●● fair, ● poor.

| Criterion | A | B | C | D | E |
|---|---|---|---|---|---|
| Sees an approaching lock without looking away | ● (text, late) | ●● (top centre is far from the crosshair) | ● (no build-up) | ●● (body is lower-left, about 15° off) | ●●● (length cue under the crosshair) |
| Exact stack counts on demand | ●●● | ●● | ● | ● | ●●● |
| Clutter near the aim point | ● (the target block) | ●●● | ●●● | ●● | ●● |
| Load: one rule to learn per channel | ●● | ●● | ●●● | ●● | ●●● |
| Scales to an unbounded number of conditions | ●●● (overflow, Inspect) | ●●● (tiers, capped channels) | ●●● (nothing to scale) | ● (one body) | ●●● (lanes collapse, "+N", Inspect) |
| Shows the race and the lock (D58) | ● | ● | ● | ● | ●●● |
| Shows the safe window and the fade | ● | ●● (timers) | ● | ● | ●●● |
| Fair enemy information (gated, symmetric) | ●●● | n/a | ●●● | ●● | ●●● |
| Accessibility (colour-free, scalable, multichannel) | ●● | ●● | ● (relies on effects) | ● (relies on art) | ●● |
| Learnability (names, then icons) | ●●● | ●● | ●● | ● | ●● |
| Fits the console grammar | ● (F8) | ●● | ●●● | ●●● | ●●● |
| Build cost | ●● | ●● | ●●● | ● (art per condition and per Pokémon) | ●● |

### Why the others fall short

- **C** fails the owner's goal of seeing a lock coming. It is the earlier "only when triggered" option, which the
  owner turned down on 2026-12-20.
- **D**: Peacocke et al. found an in-world display best for *ammo* in first person [E]. There the gun is near the
  point of gaze. In this game's third-person framing the hero is lower-left, far from the crosshair. D's enemy half is
  good, and E takes it.
- **B** is the best shipped answer to many buffs, and E borrows its capped channels. But B's critical channel is
  positioned for raid mechanics, not for an aim-locked duel, and it has no notion of a race.

## 6. Evidence

### Citations in the proposal, checked

| Source | Verdict | Note |
|---|---|---|
| Peacocke et al. 2018, *Entertainment Computing* 26:41–58 | Supports | HUD best for health; in-world or spatial displays best for ammo; no single best display. No enemy information was tested. |
| Whitney & Levi 2011, *Trends Cogn Sci* 15(4) | Supports | Crowding limits recognition in the periphery. |
| Solman & Smilek 2010, *Vision Res* 50(23) (cited as "experiments") | Partly | One letter-search paper. Weak support for stable slots. |
| McDougall & Isherwood 2009, *Behav Res Methods* 41(2) | Supports | Meaning matters early; familiarity later. |
| Cleveland & McGill 1986, *Int J Man-Machine Studies* | Partly | Length beats angle for estimating size. Counting cells is a different task. |
| Bungie, This Week in Destiny, 2024-04-11 (read through a mirror) | Supports | A 4-buff cap pushed important buffs off the screen; tiers; top-centre critical channel (max 2); a channel dropped for pulling the eyes away. |
| Reddit thread on raid information | Unverifiable | Could not be fetched. Already marked anecdotal. |
| Overwatch 2 patch, 2024-03-12 | Supports | Healing-status strip above the player's health bar. |
| Warframe 32.2.0 | Supports | Resistance icons beside the enemy health bar; some left out against clutter. |
| Bandai Namco, Elden Ring starter guide | Partly | One vague line; no description of a gauge. |
| GameFAQs, Horizon Forbidden West guide | Unverifiable | 403. Other guides confirm the over-head fill circle. |
| Riot, "Clarity in League", 2021 | Supports | Attention should match importance. |
| GDC 2016, Overwatch, "Play by Sound" | Supports | Checked against the talk's description only. |
| XAG 101, 102, 103 | Supports, with the gaps in F15 | 18 px PC / 26 px console at 1080p; 4.5:1, and 7:1 in high-contrast mode; 200 % text; a non-visual channel for critical cues. |

### Further evidence used in this review

**Shipped practice [P]:**
- Gears of War: E-Day moved its active-reload bar to just below the reticle after testing
  (gearsofwar.com, "E-Day gameplay updates").
- Deadlock shows build-up as round icons above the target, with a 2 s grace, then decay at 20 % a second
  (deadlock.wiki/Build-Up). Its grace-then-decay is the same shape as this game's fade after a pause.
- Horizon (Zero Dawn and Forbidden West):
  - shows a filling element circle over the machine;
  - charges several build-ups, but only one elemental state can be active at a time (Shacknews; GamerGuides);
  - this is a shipped "race with one winner" that players learn.
- Sekiro shows posture as a build-up bar for both sides: the player's near the bottom centre, the enemy's under its
  health bar (Activision support; samurai-gamers). Exact placement partly from memory.
- Elden Ring and Dark Souls 3 show build-up bars for the player only, and hide enemy build-up (Fextralife; a Steam
  discussion). Screen position not verified.
- League of Legends 7.24 shows one CC icon on the health bar, chosen by priority (Root over Disarm): priority collapse
  to one entry (MP1st; ComicBook).
- Valorant shrinks its flash effect over time "to give a better indication of when the full flash will end"
  (AFK Gaming). This is an effect that is also its own clock.

**Research [E]:**
- Caroux & Isbister 2016, *IJHCS* 87:65–79. A HUD's composition and spatial organisation shape the experience; expert
  players gain more from elements they find useful.
- Iacovides et al. 2015, *CHI PLAY*. Removing the HUD changed immersion; expertise moderated the effect.
- Green & Bavelier 2006, *JEP:HPP* 32(6). Action-game players have a wider useful field of view. This is a best case:
  novices are narrower.
- Kenny et al. 2005, ECMS. Gaze in a first-person shooter concentrates at the screen centre. The exact share was not
  verified.
- Wiedenbeck 1999, *Behaviour & IT* 18(2). Labels speed early learning; their value fades with practice.
- Spence & Ho 2008, *Theor Issues Ergon Sci* 9; Ho, Reed & Spence 2007, *Human Factors*. Multimodal warnings are
  faster and perceived as more urgent than one modality.

**Not verified** (needs an in-game look): where Elden Ring draws its bars; how Overwatch 2 shows stun, sleep and hack
to the affected player; League's CC duration bar; Warframe's stack numbers.

## 7. The strongest solution: race lanes plus a crosshair gauge

It keeps the proposal's data contract, its gating and its event rules, and changes what is drawn. All sizes are
starting values [H] for the playtests in section 8. Every value is data (D58 item 18).

### 7.1 The crosshair control gauge (self)

- **Where.** Centred, a short distance under the crosshair ring. Start at about 4 % of the view's height, inside the
  distance Gears found usable. It never overlaps the ring.
- **When.** Shown while any major meter of yours is above zero. Hidden otherwise.
- **What.** The leading major's icon and its cells (length, not text). The leader is the major with the fewest
  missing stacks, then the highest fraction. A small number after it ("+2") counts the other majors building.
- **States:**
  - **Building.** Cells fill. A cell that drains after the pause dims first, so the fade is visible.
  - **Active.** The gauge's frame inverts and gets a lock mark. The condition's word shows for under a second
    ("STUNNED"). The same cells drain to zero: the meter is the clock.
  - **Safe window.** An outline shield drains over the window.
  - **Blind.** The gauge stays (F14).
- **Sound.** One onset sound for lost control (default on). A rising tone as the leader nears full is a hypothesis to
  test.
- **Not here.** Damage and minor conditions never appear under the crosshair.

### 7.2 Status lanes in the console (self)

A fixed-height strip directly above the health and Reflex block, in the place of today's chip row. Weather, ability
and Boost move to their own spot: they are not conditions (the proposal agrees). The strip has three lanes in fixed
positions, left to right:

| Lane | Contents | Display | Overflow |
|---|---|---|---|
| Control (majors) | All major meters, in race order | The leader as a full entry (icon, name, cells, fraction); the others as icon plus mini-cells | "+N" in the lane |
| Damage | Burn, Poison, and later ones | Icon plus cells while building; active: inverted frame and draining cells | Show 2, then "+N" |
| Minor | Root, Slow, Confusion, Wet… | Icon only. A minor with a meter gets mini-cells. | Show 4, then "+N" |

- During a major condition every building meter has been cleared (D58). The control lane shows the active major, and
  the damage lane shows only active conditions, under a lock mark.
- The strip never grows upward. Its width is capped. The overflow keeps it bounded however many conditions exist.
- Names show by default and can be hidden in Settings. Labels speed learning and lose value with practice [E:
  Wiedenbeck 1999].

### 7.3 The target strip (attacker)

- **Where.** Above the focused target's body (the visible Pokémon under the crosshair, gated by D26 and I2c), close to
  the head. Small enough to stay inside the target's own width where possible.
- **What.** At most 3 entries, icon plus pips, no text and no plate:
  1. the active major or the safe window: a lock or a shield, with draining pips;
  2. the leading major on that target;
  3. the condition your kit fills that is closest to full, marked as "yours".
- **Other visible enemies.** Under an active major, a small icon over the body (the existing I2c status mark). This is
  the punish window. Hidden when the body is hidden.
- **Feedback for wasted hits.** A hit that lands on a locked or protected target shows the lock or shield flash at the
  hit spark, so the cause is visible.

### 7.4 Inspect and the recap

- **Hold Inspect** (bindable; Tab stays unbound): an overlay of the full self list and the focused target's list, with
  exact counts, groups, consequences and the "Chill → Freeze" names. No input needed.
- **Search and filters:** in the range, on the pause screen and in the faint recap. The recap lists the conditions on
  you when you fainted and who added them (the attribution of ELEMENTS.md M11).

### 7.5 Data contract

The proposal's per-actor snapshot, plus four fields:
- `locked` (a major condition is running);
- `safeUntil`;
- `fadeAt` (when draining starts) and the draining flag;
- `kitFills` (the conditions the viewer's kit can fill, from move data).

Remove "selected move". The simulation stays the only judge of the order of events.

### 7.6 What this design does not decide

- **The look.** Icon art, colours, frames and the shield shape are the owner's to choose (memory: I2a, G1c), through
  mockups.
- **Blind's screen.** The Blind look round decides it (F14).
- **Do minors have meters?** M8 calls minors "states" (moisture), while the starter set lists Root, Slow and Confusion
  as minor. The minor lane handles both. The status design must answer this.

## 8. Remaining playtest questions

Run them in this order, each with novices and experienced shooter players. Use matched clips first, then play. Record
response time and errors, and aim error where the trial involves aiming.

1. **Gauge or text?** Compare E's crosshair gauge with A's text warning, at the same distance below the crosshair.
   - Measure: how often lost control was not foreseen; aim error while the cue shows; time to the right response
     (break contact, cleanse).
2. **How far below the crosshair?** Try 3 %, 4.5 % and 6 % of the view's height.
   - Measure: aim error and detection.
3. **Leader only, or the leader plus counts?** Test whether players say which major will land and act on it.
   - Pass: at least as accurate as four tokens, and faster.
4. **The target strip: 1, 2 or 3 entries, pips or fraction.**
   - Measure: wrong-target actions; whether attackers time their kit's condition to land before a teammate's.
5. **Safe window and lock.** After a stun, do attackers stop spending moves on a protected target?
   - Pass: wasted moves on protected targets fall against a build with no shield.
6. **Fade.** Do players break contact to shed build-up? Do they say why their build-up vanished?
7. **The audio gauge.** Does a rising tone on the leading major reduce unforeseen locks? Test it muted and with sound.
8. **Accessibility.** Run 1–3 in grayscale, at 200 % text and in high contrast (7:1), with colour-vision-deficient and
   low-vision players.
9. **Load.** In the proposal's "Team fight" scene, with real effects on the range: are any visible entries misread?
   Does the target strip flicker while the crosshair sweeps a crowd?

**Untested hypotheses this design rests on:**
- a length cue 4 % below the crosshair is detected without a saccade;
- players read the race from one leader gauge;
- a shield on the target reduces wasted moves;
- three lanes by position are learned faster than marks inside the frame.

Each is a "what to look for" line for the playtest, not a gate.
