// The shape system's tunables (docs/SHAPES.md 3.2, 3.4, 4.2, 4.3; task SH1). One defaults object: the budgets of the
// part forms, the fit measure's tolerance terms and sampling, and the small-part rule. The library in
// src/world/shapes/ takes this object as a parameter and never reads a literal. SH2 wires it into `defaultRules`
// (SH1 does not edit src/rules/defaults.ts: PC's branch changes it).
//
// Named `worldshapes` because src/rules/shapes.ts already holds the species body shapes (the measurement axis).
// Feel values live here, never in a test (D22): the tests build their own rules object.

export interface ShapeRules {
  /** the form budgets (G0b part 8; SHAPES 3.2, 3.4) */
  budget: {
    /** parts an object may have */
    partsPerObject: number;
    /** points a convex part may have (its hull's vertices) */
    pointsPerPart: number;
    /** exact meshes a map may have */
    meshesPerMap: number;
    /** triangles an exact mesh may have */
    trisPerMesh: number;
  };
  /** the fit measure (SHAPES 4.1, 4.2) */
  fit: {
    /** m: the sampling step on walkable faces (plan grid) and on faces bodies touch (height and width) */
    step: number;
    /** m: how far along a face's normal the measure looks for the drawn surface; farther reads as a miss */
    reach: number;
    /** viewpoints round the object for shoot past and see past */
    ring: number;
    /** m: the viewpoints' distance from the object's plan bounds */
    view: number;
    /** size terms: shares of the smallest body that meets the object */
    share: {
      /** stand on: of the smallest standing body's height */
      standOn: number;
      /** walk against: of the smallest footprint radius that reaches the face */
      walkAgainst: number;
      /** see past: the largest share of body sample points whose seen-or-hidden answer may differ */
      seePast: number;
    };
    /** the scale term: a share of the object's largest dimension */
    scale: number;
    /** m: the ceiling per function */
    ceiling: { standOn: number; walkAgainst: number; takeCover: number; shootPast: number };
    /** m: the hard cap for every function (Q15.7(b), the envelope ceiling) */
    cap: number;
    /** m: no tolerance is below this (the measure's resolution) */
    floor: number;
  };
  /** the small-part rule (SHAPES 4.3) */
  small: {
    /** m: a part lower than this above the face it stands on may drop */
    height: number;
    /** m: a part thinner than this in plan may drop */
    thick: number;
  };
}

/** The run-time change of shape objects (SHAPES 5.3, 5.4; task SH4): `rules.objects` */
export interface ObjectRules {
  /** the navigation queue's steps a tick: a step rebuilds one width group's polygons on one tile (SHAPES 5.4's
   *  fallback "one group per tick"; SH4 measured why, docs/SHAPES.md 3.12) */
  navSteps: number;
  /** a Pokémon a changed object now overlaps goes the shortest way out (up onto its top, or sideways onto ground it fits
   *  on): m it may go at most, the step between rings (m) and the headings on a ring */
  pushReach: number;
  pushStep: number;
  pushHeadings: number;
  /** a Pokémon standing on an object that moves or turns goes with it (true), or stays where it stood (false: it falls
   *  where nothing is left under it). Its facing never turns with the object */
  carry: boolean;
}

export const OBJECT_RULES: ObjectRules = { navSteps: 1, pushReach: 8, pushStep: 0.1, pushHeadings: 16, carry: true };

export const SHAPE_RULES: ShapeRules = {
  budget: { partsPerObject: 8, pointsPerPart: 32, meshesPerMap: 4, trisPerMesh: 256 },
  fit: {
    step: 0.1,
    reach: 0.5,
    ring: 16,
    view: 6,
    share: { standOn: 0.05, walkAgainst: 0.1, seePast: 0.05 },
    scale: 0.02,
    ceiling: { standOn: 0.03, walkAgainst: 0.05, takeCover: 0.05, shootPast: 0.05 },
    cap: 0.1,
    floor: 0.005,
  },
  small: { height: 0.05, thick: 0.1 },
};
