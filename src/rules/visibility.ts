// The rendering layer's visibility rule (task VR, D26; docs/VISIBILITY.md): how the 3D view decides what of an enemy
// it draws. Render only: the sim, sensing, targeting and attack obstruction never read this table (their rules are
// listed in docs/VISIBILITY.md), and nothing here touches a replay hash.
//
// Two body policies (owner, 2026-12-02, D26: "Use natural hiding as the default ... Retain anti-peek as an optional,
// configurable rule so I can test different visibility behaviours during PvP playtesting"):
//   camera  natural hiding, the default: the depth buffer hides only the part of a body that the world covers from the
//           lens. No body fades because it is partly hidden.
//   eye     the anti-peek gate (WORLDGEN3D CL-Q7, I2b): a body is drawn only while the player's eye sees it, tested with
//           thin rays from the eye; a hidden body fades out and back in over `fade` s (D16).
// The marks on an enemy (I2c's "hidden by the world" kinds: the Raider tag, its status, the hit sparks and damage
// numbers) follow the active policy. Under `camera` they show while any part of the body is in view from the lens, and
// hide when all of it is behind the world (owner, 2026-12-02, VR answer 1: "Show while any part shows").
//
// The dev parameter `?vis=camera|eye` picks the policy for a playtest (bodyPolicyFrom).

/** the body-drawing policies */
export const BODY_POLICIES = ['camera', 'eye'] as const;
export type BodyPolicy = (typeof BODY_POLICIES)[number];

export const VISIBILITY = {
  /** the default policy (D26) */
  body: 'camera' as BodyPolicy,
  /** the anti-peek gate (render/gate.ts InfoGate; moved here from its GATE constant) */
  eye: {
    /** the rays' end points on the body, as fractions of its height above its feet, tested in order (the top, then the
     *  centre: CL-Q7's two thin rays) */
    rays: [1, 0.5] as readonly number[],
    /** each in-view enemy is re-tested every `rate` frames (15 Hz at 60 fps) */
    rate: 4,
    /** the fade out and back in (s; owner, D16) */
    fade: 0.1,
  },
  /** natural hiding's mark test (render/gate.ts CameraGate): is any part of the body in view from the lens? */
  camera: {
    /** sample points on the body's camera-facing card, tested in order until one is clear: [across, up], across as a
     *  fraction of the body radius along the view's right, up as a fraction of its height above its feet */
    samples: [[0, 0.5], [0, 0.9], [-0.6, 0.5], [0.6, 0.5], [-1.2, 0.5], [1.2, 0.5], [-1.5, 0.5], [1.5, 0.5], [-1, 0.8], [1, 0.8], [-1, 0.2], [1, 0.2], [0, 0.1]] as readonly (readonly [number, number])[],
    /** each in-view enemy is re-tested every `rate` frames */
    rate: 4,
    /** the marks' fade out and back in (s), as the eye gate's, so a sample flickering at a cover's edge does not pop */
    fade: 0.1,
  },
};

/** the policy a page asks for (`?vis=camera|eye`); anything else is the default */
export function bodyPolicyFrom(params: { get(k: string): string | null }): BodyPolicy {
  const v = params.get('vis');
  return (BODY_POLICIES as readonly string[]).includes(v ?? '') ? (v as BodyPolicy) : VISIBILITY.body;
}
