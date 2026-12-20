# Status buildup in Poke-Watch

**Design recommendation · Prototype for playtesting** &nbsp; | &nbsp; [Open the eight interactive wireframes](status-hud.html)

**Show what changes the next decision.** Give the player four labeled conditions above their health, two on the enemy they are aiming at, and a single brief warning below aim. Reuse the same condition display everywhere. A remappable **Inspect** action reveals every permitted condition, including the ones currently hidden.

The self HUD answers *“What is affecting me, and what should I avoid?”* The target HUD answers *“What can I trigger, and what might that erase?”* The world still needs to answer *“Where can I move and shoot?”* Keeping those questions separate is more valuable than maximizing the number of icons.

**Try Race → Freeze wins → Same tick** in the wireframes. Same tick is an alternate outcome of Race. Use **Aim at B**, **Inspect**, **Grayscale** and **Cover** to test attribution and disclosure. All budgets, timings, example effects and thresholds below are design hypotheses. The demo uses abstract training targets and synthetic snapshots. It does not run the game simulation.

## 1. One condition, two unmistakable states

```text
Target A, above the visible body              Buildup on your Pokémon
┌─────────────────┬─────────────────┐         ║ ❄ Freeze  3/4  ■■■□  !
│ ║ Fear  2/3  !  │ │ Burn  3/5     │         ║   Fear    2/3  ■■□   !
│   ■■□           │   ■■■□□         │         │   Burn    4/5  ■■■■□ !
└──────── 2 more · 1 active ────────┘         │   Poison  ON   2.4s
                 ▾                             1 more
                 ⊙  aim
                                              After Freeze wins
       YOU / Freeze · 1 stack left            ║ ❄ Freeze  ON   1.6s
          2 majors one stack away             │   Burn    4/5  ■■■■□ !
                                              │   Poison  ON   2.4s
```

| Question | Encoding |
|---|---|
| Which condition? | One distinctive glyph and the **outcome name throughout**. Show Freeze while Chill builds, Burn while Heat builds. Inspect and move descriptions say “Chill → Freeze” and “Heat → Burn”. Fear keeps its name. This avoids learning two icons per condition. |
| How close? | Equal-width track with one outlined cell per required stack. Fill left to right. Always print **current/threshold** with tabular digits. For thresholds over five, retain the fraction and use one thin proportional line if cells become illegible. Never sum unlike stacks. |
| What competes? | Two vertical strokes inside the leading edge mean **major**. One means **minor**. Repeat them in every state. Spell out the group in Inspect. Give competing majors a shared heading there, “First to trigger clears the others’ buildup”. |
| What needs action? | Exactly one stack missing adds **!** and a heavier amber outline. Count empty cells first. Both 2/3 and 4/5 are one away. The marker makes no claim about time or hits. A move or hazard might add several stacks. |
| What is active? | Replace the cells with a solid light face, dark lettering, **ON** and remaining time if known. Use an explicit seconds suffix. Show tenths below 3 s, round up and remove on the actual end event. Omit unknown time. Never show a full buildup track as a running timer. |
| How severe? | Category explains clearing. Urgency controls admission, the warning and sound. An active minor that disables an essential action can outrank a quiet major. Where known, describe the actual consequence in Inspect and on control loss, e.g. “Cannot move”. Avoid guessing effects from names. |

A single condition normally occupies one entry per actor, regardless of how many attackers or terrain sources contributed. If the rules allow simultaneous active and rebuilding states **for the same type**, keep ON and its timer, add the fraction and ! in the same entry and expose both in Inspect. Count that type once in overflow, in the active subtotal first. Never infer reset, immunity, decay, refresh or reapplication rules from the artwork.

## 2. Placement and disclosure

| Surface | Default visibility and budget |
|---|---|
| **Self** | Persistent while any condition is present. A 2 × 2 grid grows upward directly above the bottom-right health/Reflex block. Start on the lower row. Suppress empty frames. Keep HP, Reflex and move coordinates fixed. No competition with weather, passive ability or coat chips. |
| **Self warning** | One event at a time, explicitly prefixed **YOU**. Center horizontally with its top about 14% of viewport height below the reticle center. Keep at least the central 8% radius of viewport height free of status text. Leave shot obstruction, range, hit feedback and incoming attacks unobstructed. Move to the console edge if it would cover a critical telegraph or body. |
| **Focused enemy** | One row of two entries above the authorized target's projected silhouette, joined by a pointer and target label. If a health plate exists, attach to its upper edge, keeping HP separate. No extra health information is required. When clipped or ambiguous, use a fixed upper-center row with the same target label and matching bracket around the visible actor. Suppress if ownership cannot be established. |
| **Other enemies** | No buildup rows. For up to two visible, engaged opponents, show one compact glyph + name + ON each **only** for active, tactically important control. Choose the two closest to aim, then stable actor ID. Drop colliding secondary labels first. An optional single body effect can reinforce the dominant active state. No orbiting stacks, palettes of simultaneous tints, or off-screen status arrows. |
| **Inspect** | Hold or toggle to open a non-pausing side panel, defaulting to self. Switch explicitly to the current focus. Provide keyboard/controller paging, group filters, search by either name, and a readable name, group, consequence, exact count, missing stacks, active time and known next decay for every permitted entry. Never require pointer hover. |

Start at 1600 × 900 with 218 × 60 unit entries, an 8-unit inter-entry gap and a 35-unit overflow line 6 units above or below each block. The self and focus rectangles together occupy at most **8.4%** of that frame before labels, warnings and other HUD. Measure actual attention in playtests. Test against actual pixel art, tall and small bodies, the squad HUD, camera pitch, 4:3 and ultrawide. At large text sizes reflow to one column or reduce visible slots before shrinking text. Preserve the main action-changing effect, warning, overflow and Inspect. Anchor to the gameplay safe area.

**Focus follows visible intent.** Use an explicitly selected visible target if supported, otherwise the visible actor intersected by the aim ray. Show the correct actor's data immediately on a direct switch. Allow up to 120 ms on a miss over empty space only while the old actor is still authorized, visibly bracketed and adjacent to aim. Do not snap to the nearest hidden enemy or change aim. If a short crossing causes misattribution, test a brief delay before displaying the new actor’s rows, clearing the previous actor immediately.

**Visibility precedes ranking.** Filter actors and fields by the match's disclosure policy and current mark gate before calculating counts, priority, audio or inspector rows. Full enemy stacks are proposed for publicly observable conditions on focus. No hidden sources, cooldowns, immunity, future hits or implied through-wall tracking. Revoke all affected UI immediately on permission loss, including target inspection. Close target inspection on switch. Never transfer the previous actor's data across a reused entity slot. The same entitlement applies to all inputs and accessibility modes. Public indicators do not imply a clear shot.

## 3. Predictable selection under overload

A finite HUD cannot identify every member of an unbounded set in one glance. **Bound how many entries get drawn. Keep one inspectable record per condition.** No carousel and no “latest four” queue. Forty-four possible move slots plus the environment describe sources, not a safe upper bound on types.

1. **Classify** each authorized nonempty entry. From highest to lowest, use the following order.
   - Active major or active effect that materially restricts actions or requires an immediate survival response.
   - One stack from a major or similarly dangerous minor.
   - On the focused enemy only, buildup directly affected by the player's selected usable move.
   - Other active or one-away effects.
   - Remaining buildup.
2. **Break ties** by selected move relevance on target, confirmed ongoing exposure on self, active before building, fewer missing stacks, major, existing visible membership, then stable condition ID. Use only public facts. A confirmed ongoing hazard can promote Freeze over Fear. Without data, treat the two as tied. Never rank by percentage alone, source count, or an assumed future hit.
3. **Protect a decision.** Take the first four on self. If there are active effects and none made it, replace the last entry with the highest-ranked active one. For the target, take two. If both exclude the best selected-move entry, replace the second unless it is an active major or critical active effect. This usually shows the competing major beside the buildup the player can advance. If no move is selected, skip this preference. A highlighted move relationship never guarantees a hit.
4. **Keep surviving entries in their physical slots.** Fill holes in rank order. Higher tiers and true state changes take effect on the next rendered update. For noisy exposure or move-selection changes within a tier, test a 150 ms hold before changing membership. Never delay the count, activation, clearance or permission change. Do not continuously sort by ticking timers. An eviction is silent and never plays the removal cue.
5. **Summarize the hidden set.** For example, **10 more · 1 active · 9 one away**. Subtotals are included in the ten. Omit zero subtotals. Emphasize hidden urgent counts. Cap oversized *display numerals* at 99+ if necessary, retaining exact totals in Inspect. No separate slot cost for the summary. The brief central major warning counts all one-away majors, including visible ones, and names the highest priority.
6. **Keep inspection navigable.** Group by Major and Minor, then active and building. Sort on open, anchor scrolling to condition ID and update values in place. Append arrivals to their group and remove departures without stealing focus. Virtualize long lists. No combat pause, stale enemy history or need to cycle through every type before reaching a named entry.

Run selection on condition, permission, focus and relevance changes. For large sets, maintain exact totals and select the best fixed number in a linear pass with a separate best-active and best-move candidate. Render only changed slots and displayed timer digits. The illustrative wireframes use a full sort and static lists for readability.

## 4. Feedback is driven by events

| Confirmed transition | Visible response | Other feedback |
|---|---|---|
| Gain or lose stacks | Update the fraction immediately. Fill or empty only the changed cells. Optional 100 ms edge emphasis. At zero remove the entry. A multi-stack hit jumps directly to its result. | Silent by default. No individual source toasts. |
| Enter one-away | Persistent ! on the entry. For a major or critical minor, show one self warning for about 0.9 s. If several majors qualify, name one and give the total number one away. Cancel on loss of eligibility. | One short rising cue, optional paired taps. Re-arm after leaving the state. Coalesce repeats for about 1 s. |
| Activate | Switch in place to ON. On a major or critical self activation, replace the warning with the result and known control restriction for up to 1.2 s, ending sooner if the effect ends. Show an active timer at the console. | One distinct onset sound or optional longer tap. Activation overrides buildup sound. No independent alerts for each ordinary minor. |
| Major wins | In one update show the winner ON and remove **all** rival major buildup, including hidden entries. Include a short second line such as “2 other major buildups cleared”. Count types, never stacks. Skip it for zero. For a focused enemy put the same receipt at its plate, using public counts only. | One activation cue covers the whole transaction. No cascade of cleanse pings. |
| Expire, cleanse, recover | Remove actual ended states immediately. For an explicit cleanse use a short “Cleansed” receipt by the relevant block. Natural expiration is silent. Show “Control restored” only on a confirmed return of agency. | Optional quiet recovery cue only for returned control. No stale icons fading over replacement entries. |

**Commit first, signal second.** Consume a final per-actor snapshot and ordered transition reasons for one simulation revision. Use the simulation's winner even for equal-tick crossings. Never pick one by UI rank. Apply independent minor gains, activation or decay from that same revision. Do not blindly zero a new major stack that arrived *after* the clear. Count only rival types the clear event actually removed. If the cause is unknown, show the corrected state without claiming a cleanse or reset.

For simultaneous events, actual loss or restoration of control takes precedence over a near warning. The major result and its reset explanation stay together. Other changes remain local. Never queue stale warnings. Give incoming attack sounds priority over status embellishment. Do not use a full-screen flash, camera shake, repeated pulse, or looping critical alarm.

## 5. What the alternatives buy

The table gives **predicted trade-offs** for playtesting. Fairness depends on both equal access to public state and whether players can reasonably read it during a fight.

| Pattern | Recognition and exactness | Attention and clutter in combat | Access and learning | Scale, strategy and fairness |
|---|---|---|---|---|
| Labeled numbers alone | Precise. Comparing 2/3 and 4/5 requires arithmetic. | Very compact, more reading | Easy to explain, needs legible digits | Strong for deliberate checks. Weak for spotting many imminent effects. |
| One continuous bar per type | Fast rough progress. Hides the stack unit. | Clear for one, repeated bars crowd aim | Familiar, needs names and threshold labels | Good for a single hazard. Comparing percentages can mislead move choice. |
| Icon plus radial ring | Compact approximate state. Arc and timer can look alike. | Saves width, small gaps are hard to see in motion | Heavy reliance on learned icons | Useful for a few familiar effects. Dense rings obscure remaining stacks. |
| Body VFX alone | Immediate actor attribution when visible. Poor counts. | Competes with attacks and silhouettes | Color, occlusion and camera distance change readability | Strong for confirming one control effect. Weak for precise or equally accessible play. |
| All icons over every actor | Full inventory in theory | High search cost, overlaps and moving labels | Demands memorization | Exposes incidental information and makes crowds harder to fight. |
| Single combined threat meter | Easy to notice. Cannot identify a winner or preserved minor. | Smallest footprint | Simple but ambiguous | Loses the choice between committing to Freeze or Fear. |
| **Labeled segments + selective focus + Inspect** | Exact fraction and pre-marked one-away state | Fixed footprint, occasional glance or inspection | Names teach icons, shape duplicates color | Keeps actionable rivals visible in common cases. Hidden identities cost time under overload. |

## 6. Evidence behind the choices

**Empirical findings.** These findings constrain the design. None established a winning layout for this particular combat system.

- [Peacocke et al., four FPS display experiments](https://experts.mcmaster.ca/scholarly-works/1510072) found health monitoring benefited from a HUD while ammo favored spatial or in-world representations. Test placement per task. Retain stable self information and bind enemy information to its owner.
- [Whitney & Levi, visual crowding review](https://pmc.ncbi.nlm.nih.gov/articles/PMC3070834/) describe why nearby objects interfere with recognition, particularly in peripheral vision. Seeing a warning peripherally is a different demand from identifying a row of tiny icons. [Location memory experiments](https://pubmed.ncbi.nlm.nih.gov/20837043/) support testing stable slots instead of constant rearrangement.
- [McDougall & Isherwood, icon learning](https://pubmed.ncbi.nlm.nih.gov/19363173/) found that the icon’s relationship to its meaning mattered especially early in learning, with familiarity increasingly important later. Keep outcome names visible and teach the buildup pair.
- [Cleveland & McGill, graphical perception](https://www.sciencedirect.com/science/article/pii/S0020737386800190) found length judgments more accurate than angle judgments in their graph tasks. That favors trying a linear track first. Whether segments beat rings under fire remains an open question. Each empty cell maps directly to a missing stack.

**Shipped practice and developer reports.** These examples show how teams handled related problems.

- [Bungie’s Destiny 2 HUD retrospective](https://www.bungie.net/7/en/News/Article/twid-04-11-2024) describes important mechanics displaced by a four-effect list, priority channels and a discarded placement that pulled attention away. [Players independently described losing raid information](https://www.reddit.com/r/DestinyTheGame/comments/wceuqw/). That thread is anecdotal. Protect urgent information, disclose overflow and test eye travel.
- [Overwatch 2’s healing-status UI](https://overwatch.blizzard.com/en-gb/news/patch-notes/live/2024/03/) puts related effects by self health. [Warframe’s enemy HUD](https://www.warframe.com/en/patch-notes/switch/32-2-0) places active resistances by the enemy health bar and deliberately omits clutter. Adopt ownership cues and avoid permanent per-enemy inventories.
- [Elden Ring’s official guide](https://en.bandainamcoent.eu/elden-ring/news/elden-ring-starter-guide-tips-know-playing-the-game) describes a gauge for entering and leaving abnormal states. A [Horizon Forbidden West player guide](https://gamefaqs.gamespot.com/ps4/300969-horizon-forbidden-west/faqs/80118) describes enemy elemental fill, visible activation and a timer. Retain that causal progression, with a clear visual change between stacks and seconds.
- [Riot’s clarity principles](https://www.leagueoflegends.com/en-us/news/dev/clarity-in-league/) argue for an importance hierarchy in effects. The [Overwatch audio team’s GDC presentation](https://www.gdcvault.com/play/1023010) treats sound as gameplay information. Spend those channels on agency and immediate action.

**Accessibility guidance.** Use Xbox guidelines on [text](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/101), [contrast](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/102) and [multiple channels](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/103) as implementation checks. At 1080p target at least 18 px measured text height on PC and 26 px on console. Measure rendered glyphs, including fractions, rather than CSS size. Aim for at least 4.5:1 contrast for standard essential text and marks over their actual backing. Offer scalable text, opaque plates, high contrast, reduced motion, remappable inspection, optional spoken critical cues and separate sound/haptic controls. No unique facts in audio or color. Narrate focused rows on demand, avoiding a speech queue for every tick.

Teach one short range exercise. Build Chill and Fear beside Heat, ask what will survive, then trigger Freeze. Repeat with the other winner. Give the exact explanation in Inspect and move tooltips. Expert players can hide training copy while keeping fractions and timers.

## 7. Stress cases and release checks

| Situation | Expected result | What could go wrong |
|---|---|---|
| Freeze 3/4, Fear 2/3, Burn 4/5, Poison ON, Sleep 1/5 | Freeze and Fear are both one away. Ongoing ice exposure breaks the tie. Burn and Poison stay visible. Sleep is in “1 more”. | “One stack” mistaken for “one hit”. Verify with a two-stack move that jumps directly to ON. |
| Freeze wins | Fear and hidden Sleep clear together. Burn stays 4/5. Poison continues. Show two rival buildups cleared. | A player interprets missing competitors as a cleanse of everything. Ask for the surviving counts. |
| Burn also starts that tick | Both ON states appear immediately with Poison. One major receipt. | A minor activation is missed. Test whether its local ON change is enough. |
| Ordinary decay or explicit cleanse | Losing one Heat empties one cell. Removing Burn removes its entry. Expired Freeze never resurrects old Fear. | Silent eviction confused with removal. Verify overflow and inspection during changes. |
| 1,000 low buildups | Four visible, 996 more, no repeated warnings. Every ID remains searchable. | A quiet setup is hard to locate. Measure search time and slot churn. |
| 11 enemies, 12 one-away self conditions and two active minors | Three threatened majors and one active minor shown. Ten hidden include one active and nine one away. Two exact focus entries, at most two secondary control labels. | Unseen threats, concealed ground attacks and wrong-owner reads. Test with real particle effects and overlapping tall bodies. |
| Targets cross, disappear or swap | Rebind by actor ID. Remove forbidden information from the inspector, subtotals, effects and sound. | Even an overflow count can reveal a hidden opponent’s state. Check the first frame after permission changes. |

**Verification boundary.** The wireframe selector was checked with 0–10,000 synthetic records for slot limits, count conservation, active/near subtotals and stability under reversed input. This tests the selection logic. It gives no human performance result or game frame-time guarantee.

**Playtest in order.** Use counterbalanced clips and playable trials with novices and competitive players, including low-vision and color-vision participants. Match the scenes, mechanic knowledge and exposure times across variants.

1. Compare the proposed display with a labeled numeric list and segmented rings at the same display size. Ask for identity, active versus building, stacks missing, which move can trigger and what survives a major. Record response time **and** errors, especially 2/3 versus 4/5.
2. Repeat while tracking a moving target and dodging a hazard. Toggle the central warning, then compare four versus three self entries and two versus one target entry. Measure missed control warnings, aim error, damage taken, wrong-target actions, time away from aim if eye tracking is available, and perceived effort. Test muted, grayscale, reduced motion, enlarged text and controller input.
3. Stress hidden active effects and rapid target swaps. Log promotions per second, time to retrieve a named hidden condition, missed low-stack multi-hit activations and any stale data. Reject any permission leak, incorrect displayed count or false clear. Choose the smallest display that preserves decision accuracy without a meaningful aiming or avoidance penalty. Set that penalty against baseline variation before the comparison.

## 8. Project integration

The existing [console model](../../src/ui/hudmodel.ts) and [console layout](../../src/ui/hudconsole.ts) provide a stable self anchor. Separate conditions from the current [mixed chips](../../src/ui/ui.ts). Keep [reticle states](../../src/ui/reticle.ts) unchanged. Use [aim identity](../../src/sim/aim.ts) only when valid and the [visibility policy](../VISIBILITY.md) plus [mark gate](../../src/render/signalfill.ts) independently. Never infer a stack from a body tint or a coat called Chilled.

The [current combat code](../../src/sim/combat.ts) includes timed ailments. The proposed buildup contract needs explicit per-actor counts and transition reasons. Feed a pure HUD model with actor ID and generation, revision, condition ID, group, buildup and outcome names, count, threshold, active state, optional end time, public relevance flags and authorized event deltas. Keep rule resolution in the simulation. Confirm the public enemy fields, same-tick ordering and any active/rebuild overlap with gameplay design before implementation. The example assignment of Freeze and Fear to major and Burn and Poison to minor is illustrative.
