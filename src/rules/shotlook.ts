// How the player's aimed attacks are drawn (D51, task AC; presentation only: nothing in the sim reads it). Under
// rules.aim.crosshairLine the attack flies along the crosshair's line, which passes the Pokémon at the camera's side
// offset; the drawn attack starts at the Pokémon's mouth (the anatomy table's `mouth`, src/rules/anatomy.ts) and eases
// onto the sim's path (render/shotdraw.ts). The owner accepted that near a corner the drawn attack can cross the wall's
// edge (2026-12-07).
export const SHOT_LOOK = {
  /** m of the drawn attack's flight over which it eases from the mouth onto the sim's path; past it the drawn shot is
   *  where the sim's is. 1 m to start (docs/tasks/AC.md "can wait"; a big Pokémon's line passes 3.4 to 4.6 m to its side,
   *  so its swerve is sharp: a play question) */
  blend: 1,
  /** pieces the eased part of a drawn beam is cut into (a ribbon per piece) */
  beamPieces: 4,
} as const;
