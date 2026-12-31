// The HUD's values (docs/COMBAT_HUD.md; docs/DATA.md section 3): the low-health limits every display and the music read,
// and the split HUD's sizes, colours, times and switches (task HC, D71, D73). Display only: nothing here reaches the sim.
// Sizes are in px at a view 1080 px high; the page scales them with the view's height. The reference for each split value
// is the approved mockup, docs/tasks/combat-hud/v2.1.html. The testing panel's "HUD" tab edits the split's values live
// (HUD_ROWS below); a new page starts on the values here.


/** Shares of full health at or under which a display changes. Four rules with their own limits, held together (data audit
 *  A14, D72): making them agree is the owner's decision, not a clean-up */
export const LOW_HEALTH_LIMITS = {
  /** the HUD's low-health cue: the red bar and the "!" (the console and the split) */
  cue: 0.2,
  /** the corner card at the start of a run: its bar turns red, and yellow */
  cardRed: 0.2,
  cardYellow: 0.5,
  /** the console's health bar turns yellow */
  consoleYellow: 0.5,
  /** the music counts you as in danger strictly under this, with an enemy near */
  music: 0.3,
};
