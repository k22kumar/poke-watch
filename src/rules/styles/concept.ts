// The `concept` shape language's numbers (task G1c): how the render-side builders and `dress` draw a generated map in
// the language of the owner's concept art (docs/reference/range-concept). Every number is read off the style notes
// (docs/looksheet/2026-12-02-concept/STYLE_NOTES.md; the section is named beside each block) and is provisional until
// the owner picks from the concept sheet. Presentation only: never hashed, never read by the sim.
//
// What these numbers may not do (docs/WORLDGEN3D.md Q15.7, Q17.5; G1a answer 4): move a drawn surface past its
// archetype's tolerance or the kit tolerance, raise decoration in reachable space over the decoration limit, or bring a
// tall backdrop piece inside the camera keep-out. The builders hold those by construction and the tests check them.
import { dhypot } from '../../core/detmath';

/** rocks (STYLE_NOTES 3): a formation is a list of convex pieces, each cut inside its envelope */
export const ROCK = {
  /** how far (0..1 of the envelope's depth) each vertical corner is cut, and how far it leans in toward the top */
  corner: [0.75, 1] as [number, number], cornerLean: 0.22,
  /** broad bevels between the top and the sides: how many of a piece's sides take one, their slope (the up share of the
   *  normal) and their depth */
  bevels: [3, 4] as [number, number], bevelUp: [0.6, 1.6] as [number, number], bevel: [0.75, 1] as [number, number],
  /** top corners: a three-sided facet where two bevels meet */
  topCorner: [0.6, 1] as [number, number],
  /** an undercut foot on some sides: the share of sides that take one, its slope (the down share of the normal) and
   *  its depth */
  foot: { chance: 0.5, down: [0.25, 0.5] as [number, number], depth: [0.5, 1] as [number, number] },
  /** sides lean in toward the top (the up share of the normal) and turn a little (the tangent share): no two parallel */
  lean: [0.06, 0.14] as [number, number], turn: 0.07, side: [0.75, 1] as [number, number],
  /** the top plane's tilt: the share of the envelope's depth it drops across the piece. The whole top tilts (no level
   *  strip of the collider's own top is left), so the tilt is as steep as the envelope lets it be: about 2° on today's
   *  rocks (the rock sheet's 5° to 15° waits for collision that follows the drawn shape, ROADMAP F157) */
  topTilt: [0.65, 1] as [number, number],
  /** a stepped shoulder: a lower second mass against one side */
  shoulder: { chance: 0.75, height: [0.34, 0.62] as [number, number], span: [0.42, 0.72] as [number, number] },
  /** a moss cap on the top, where the binding's top treatment for the rock's role is `moss`: the share of rocks that
   *  carry one, and how much of the top it covers */
  moss: { chance: 0.35, cover: [0.45, 0.7] as [number, number] },
};

/** kit pieces as natural stone and earth (STYLE_NOTES 4): an exposed side is a row of blocks in bands, a grass top
 *  hangs a lip over it */
export const LEDGE = {
  /** a block's width along the side (m) */
  block: [1.3, 3.1] as [number, number],
  /** a side taller than `two` m shows two bands of blocks, taller than `three` three */
  two: 2.3, three: 5.6,
  /** how much a band's joint moves from an even split (share of a band's height) */
  joint: 0.16,
  /** a block's front: its turn and its lean in toward the top (shares of its normal) */
  turn: 0.05, lean: [0.01, 0.07] as [number, number],
  /** the lip: its lobes' spacing (m), a long lobe's drop and a short lobe's (m), capped at this share of the side's
   *  height; a stone top carries a moss lip on this share of its blocks */
  lip: { step: [0.32, 0.72] as [number, number], long: [0.11, 0.22] as [number, number], short: [0.03, 0.07] as [number, number], cap: 0.4, mossShare: 0.6 },
  /** the top roles that hang a lip of their own colour (a stone top hangs a moss lip where its binding's top treatment
   *  is `moss`: src/rules/styles/bindings.ts) */
  lipOwn: ['ground'] as readonly string[],
};

/** wood (STYLE_NOTES 5) */
export const WOOD = {
  /** bark facets round a trunk */
  facets: [7, 9] as [number, number],
  /** the root flare's height (share of the trunk's height, at most `flareMax` m) */
  flare: 0.3, flareMax: 1.1,
  /** endgrain ring strokes on a cut top */
  rings: [1, 2] as [number, number],
};

/** a tree's canopy (dressing above everything's clear height): layered leaf clusters, wider than tall */
export const CANOPY_LAYERS = { width: 4.4, height: 2.5, clusters: [5, 7] as [number, number], gap: 0.05 };

/** wear marks (STYLE_NOTES 8): cracks, claw marks and scuffs, placed by the wear field and never evenly. A source is a
 *  kind of marker (its name's prefix): wear is 1 at the marker and falls to 0 at `radius` m. The range's sources are its
 *  targets, so the marks stand near the targets and on the cover rocks of the firing field, and nowhere else */
export const WEAR = {
  sources: [{ kind: 'anchor', prefix: 'target-', radius: 9 }] as { kind: string; prefix: string; radius: number }[],
  /** the shape block's stroke density on the concept sheet's d-concept (mark sets per m² at wear 1): the ceiling */
  ceiling: 0.55,
  /** a claw mark: slashes, their length (m) and spacing (m); a crack: its segments and their length (m) */
  claw: { slashes: 3, length: [0.3, 0.55] as [number, number], gap: 0.09 },
  crack: { segments: [3, 5] as [number, number], length: [0.14, 0.3] as [number, number] },
  /** a stroke's half width (m) */
  half: 0.014,
};

/** the wear field at a point of a map, from its markers (0: no wear, 1: full) */
export function wearAt(markers: readonly { kind: string; name?: string; position: readonly number[] }[], x: number, z: number): number {
  let w = 0;
  for (const s of WEAR.sources) for (const m of markers) {
    if (m.kind !== s.kind || !(m.name ?? '').startsWith(s.prefix)) continue;
    const d = dhypot(m.position[0] - x, m.position[2] - z), k = 1 - d / s.radius;
    if (k > w) w = k;
  }
  return w <= 0 ? 0 : w * w * (3 - 2 * w);
}

/** ground plants and things in reachable space (STYLE_NOTES 6, 7, 9): each stays under the decoration limit. Plants
 *  gather where two things meet: `edge` is how many stand per metre of a rock's, a ledge's or a shore's foot, `open`
 *  how many stand per 100 m² of open ground */
export const GROUND = {
  edge: 0.9, open: 1.8,
  /** what stands at a foot, by weight, and what stands in the open */
  atFoot: [['leaf-clump', 4], ['grass-tuft', 5], ['fern', 2], ['daisies', 2], ['pebbles', 2]] as [string, number][],
  inOpen: [['grass-tuft', 5], ['daisies', 3], ['leaf-clump', 2], ['pebbles', 2]] as [string, number][],
  /** worn ground: patches round a wear source (per source, their radius in m, and how far from it they lie), and paths
   *  as chains of patches from the spawn to each source */
  worn: { perSource: 4, tries: 16, radius: [0.7, 1.5] as [number, number], ring: [2.9, 6.5] as [number, number], pathStep: 2.2, pathRadius: [0.6, 1] as [number, number], pathWander: 0.9 },
  /** nests and stone rings: how many a map of the range's size carries */
  nests: 3, rings: 2,
};

/** the backdrop (STYLE_NOTES 11): beyond the play edge and the camera keep-out, no proxies, no shadows */
export const BACKDROP = {
  /** cliffs that enclose the basin: how far past the keep-out they start (m), their width, depth and height (m) */
  cliff: { off: [0.5, 9] as [number, number], width: [10, 19] as [number, number], depth: [8, 13] as [number, number], height: [4, 9] as [number, number], back: [5, 10] as [number, number] },
  /** trees per cliff, bamboo stands, berry trees */
  treesPerCliff: [1, 2] as [number, number], bamboo: 7, berry: 9,
  /** the great tree: its height (m) */
  greatTree: 34,
  /** far mountains: how far past the play edge (m), their radius and height (m); the first carries snow */
  peaks: [{ off: 74, along: -0.35, radius: 30, height: 72, snow: true }, { off: 66, along: 0.5, radius: 24, height: 48, snow: false }],
  clouds: 7,
  /** ruined built stone, far away (the owner: "a small handful is ok"): pillars and one arch bridge */
  pillars: 3, arches: 1,
};

/** water (STYLE_NOTES 10): the foam line's width (m) and how many ripple rings a liquid's surface carries per 100 m² */
export const WATER = { foam: 0.09, ripples: 2.2, ring: [0.35, 0.8] as [number, number] };
