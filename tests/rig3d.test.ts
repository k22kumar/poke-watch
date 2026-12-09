// I2b: the 3D camera rig (render/rig3d.ts; docs/CAMERA.md "The game's camera": CL's law, WORLDGEN3D CL-Q4, CL-Q5,
// CL-Q8, CL-Q9, as the owner amended CL-Q4 and CL-Q8 on 2026-11-28) and its world probe (render/rigworld.ts) on both
// engines. The amendment changed three assertions here that stated the first distance (3.5 × height): they now state
// 60 % of it. Everything else in the first eight tests is as I2b wrote it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/nav';
import './setup/physics';
import { FRAMING, cameraClearance, cameraDistance, followDistance, lawFor, type LawShape } from '../src/rules/framing';
import { anatomyOf } from '../src/rules/anatomy';
import { SPECIES, SPECIES_BY_ID } from '../src/rules/species';
import { bodyOf } from '../src/rules/sizing';
import { defaultRules } from '../src/rules/defaults';
import { boomElevation, CHASE_CONFIG } from '../src/render/camera';
import { KEEP_SLACK, classOutline, shoulderFor, subjectBox, type Outline } from '../src/render/framing';
import { Rig3D, RIG3D, gapFade, rigLaw, type RigProbe, type Rig3DFrame } from '../src/render/rig3d';
import { PropIndex, RigWorld } from '../src/render/rigworld';
import { createRun, disposeRun } from '../src/sim/run';
import { worldOf } from '../src/sim/worldquery';
import type { MeshWorld } from '../src/sim/meshworld';
import { QF, RayHit, SK_WORLD } from '../src/world/sight';

const D2R = Math.PI / 180;
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

/** a body with eye `eye` and height `h` at the origin, yaw π (looking −z), the given probe */
function frame(eye: number, h: number, probe: RigProbe | null, over: Partial<Rig3DFrame> = {}): Rig3DFrame {
  return { dt: 1 / 60, x: 0, y: 0, z: 0, grounded: true, eye, height: h, outline: classOutline(h * 0.8), lookYaw: 0, lookPitch: 0, probe, ...over };
}

/** a probe with one infinite wall: the plane z = zw (the lens keeps lensClear from it), and flat ground at y = 0 */
function wallProbe(zw: number): RigProbe & { rays: number } {
  const c = FRAMING.lensClear;
  return {
    rays: 0,
    free(ox, oy, oz, dx, dy, dz, len) {
      this.rays++;
      let t = len;
      if (dz > 1e-9 && oz < zw) t = Math.min(t, (zw - c - oz) / dz);
      if (dy < -1e-9) t = Math.min(t, (c - oy) / dy);
      return Math.max(0, t);
    },
    up(_x, _y, _z, len) { return len; },
    near(_x, y, z) { return z > zw - c || y < c; },
  };
}

test('CL-Q4, CL-Q8 (as amended, owner 2026-11-28): at the neutral pitch the lens is at the eye\'s height, D = 60 % of 3.5 × height back along the arm', () => {
  for (const [eye, h] of [[0.33, 0.55], [0.85, 1.0], [2.06, 2.29], [3.12, 3.9]]) {
    const r = new Rig3D();
    r.snapTo(0, 0, 0, Math.PI);
    r.update(frame(eye, h, null));
    assert.ok(near(r.eye[1], eye, 1e-9), `lens height ${r.eye[1]} for eye ${eye}`);
    const D = FRAMING.law.share * cameraDistance(h), e0 = boomElevation(0) * D2R;
    // behind along the view (yaw π looks −z, so behind is +z), the hand to the side
    assert.ok(near(r.eye[2] - r.origin[2], D * Math.cos(e0), 1e-9), `back ${r.eye[2]} want ${D * Math.cos(e0)}`);
    assert.ok(near(r.boomUsed, D));
    // the view is the player's: the neutral pitch, untouched by the law
    assert.ok(near(r.viewPitch, FRAMING.neutralPitch * D2R));
  }
});

test('CL-Q5: the floor min(0.60, eye) never lifts a low lens above its eye', () => {
  const r = new Rig3D();
  r.snapTo(0, 0, 0, Math.PI);
  r.update(frame(0.33, 0.552, null));
  assert.ok(r.eye[1] <= 0.33 + 1e-12);
});

test('CL-Q4: looking down orbits the lens up by D × (sin e − sin e0), 40° at the cap', () => {
  const r = new Rig3D(), eye = 0.9, h = 1.0, D = FRAMING.law.share * cameraDistance(h);
  r.snapTo(0, 0, 0, Math.PI);
  // pitch offset that puts the arm at the orbit's cap (elevation = neutral + offset + reticle.below)
  const up = CHASE_CONFIG.elevation[1] - CHASE_CONFIG.reticle.below - CHASE_CONFIG.aimPitch.neutral;
  r.update(frame(eye, h, null, { lookPitch: up * D2R }));
  assert.ok(near(boomElevation(r.userPitch), 40, 1e-9));
  assert.ok(near(r.eye[1] - eye, D * (Math.sin(40 * D2R) - Math.sin(14 * D2R)), 1e-9), `rise ${r.eye[1] - eye}`);
});

test('pull-in: a wall behind brings the lens in at once, never within lensClear, along the arm toward the eye', () => {
  const r = new Rig3D(), eye = 0.85, h = 1, P = wallProbe(1.5);
  r.snapTo(0, 0, 0, Math.PI);
  r.update(frame(eye, h, P));
  assert.ok(r.eye[2] <= 1.5 - FRAMING.lensClear + 1e-9, `lens z ${r.eye[2]}`);
  assert.ok(r.pulled);
  // the view direction does not move for it
  assert.ok(near(r.viewPitch, FRAMING.neutralPitch * D2R));
  // a wall at the hand: the lens ends at the origin's height and within the shoulder of it
  const r2 = new Rig3D();
  r2.snapTo(0, 0, 0, Math.PI);
  r2.update(frame(eye, h, wallProbe(0.3)));
  assert.ok(near(r2.eye[1], eye, 1e-9) && r2.eye[2] <= r2.origin[2] + 1e-9, `lens ${r2.eye}`);
});

test('pull-in comes in at RIG3D.in m/s and hops only where the lens itself is blocked', () => {
  const r = new Rig3D(), eye = 0.85, h = 1;
  r.snapTo(0, 0, 0, Math.PI);
  r.update(frame(eye, h, null));
  const z0 = r.eye[2];
  // a wall appears 1 m behind the lens (it does not reach the lens): the lens comes in at the capped speed
  const P = wallProbe(z0 - 0.2);
  r.update(frame(eye, h, { ...P, near: () => false }));
  assert.ok(near(z0 - r.eye[2], RIG3D.in / 60, 1e-6), `moved ${z0 - r.eye[2]}`);
  // with the lens's own point blocked, it hops to what is free at once
  const r2 = new Rig3D();
  r2.snapTo(0, 0, 0, Math.PI);
  r2.update(frame(eye, h, null));
  r2.update(frame(eye, h, wallProbe(1.0)));
  assert.ok(r2.eye[2] <= 1.0 - FRAMING.lensClear + 1e-9, `hopped to ${r2.eye[2]}`);
});

test('pull-in eases back out only after RIG3D.hold s of room, over about RIG3D.out s', () => {
  const r = new Rig3D(), eye = 0.85, h = 1;
  r.snapTo(0, 0, 0, Math.PI);
  r.update(frame(eye, h, wallProbe(1.2)));
  const inZ = r.eye[2];
  // the wall goes: nothing moves before the hold
  let t = 0;
  while (t + 1 / 60 < RIG3D.hold - 1e-9) { r.update(frame(eye, h, null)); t += 1 / 60; assert.ok(near(r.eye[2], inZ, 1e-9), `moved at ${t}`); }
  for (let k = 0; k < 15; k++) r.update(frame(eye, h, null));
  assert.ok(r.eye[2] > inZ + 0.05, 'it eases out once the hold is over');
  for (let k = 0; k < 240; k++) r.update(frame(eye, h, null));
  const D = FRAMING.law.share * cameraDistance(h), e0 = boomElevation(0) * D2R;
  assert.ok(near(r.eye[2] - r.origin[2], D * Math.cos(e0), 1e-3), `out ${r.eye[2]}`);
});

test('the body fades by the lens\'s distance to it (today\'s thresholds)', () => {
  assert.equal(gapFade(1.2), 0);
  assert.equal(gapFade(RIG3D.fadeFrom), 0);
  assert.ok(near(gapFade(0.7), 0.5));
  assert.equal(gapFade(RIG3D.fadeMid), 0.75);
  assert.ok(near(gapFade(0.3), 0.95));
});

test('an overhang pulls the origin down: the lens never starts inside or above a slab', () => {
  const P: RigProbe = { free: (_a, _b, _c, _d, _e, _f, len) => len, up: (_x, y, _z, len) => Math.min(len, 1.2 - y), near: () => false };
  const r = new Rig3D();
  r.snapTo(0, 0, 0, Math.PI);
  r.update(frame(2.0, 2.3, P));
  assert.ok(near(r.origin[1], 1.2 - FRAMING.lensClear, 1e-9), `origin ${r.origin[1]}`);
});

// ---------------------------------------------------------------------------------------------------------------------
// The law as the owner amended it (2026-11-28, after the camera review: docs/tasks/camera-review.md, "camera T";
// docs/CAMERA.md "The game's camera"). One rule for every body, from its own data and the framing source's numbers.

/** sprites as the browser measures them (m; captured 2026-11-28): the ordinary outline (idle and walk frames), its
 *  lowest drawn point under the feet (`drop`), and the attack, shoot and hurt frames ([right reach, top]) */
const SPRITES: Record<string, { eye: number; h: number; o: Outline }> = {
  charmander: { eye: 0.81, h: 0.953, o: { top: 1.194, right: 0.623, left: 0.675, drop: 0.260, combat: [[0.934, 1.453], [0.779, 1.505]] } },
  tynamo: { eye: 0.331, h: 0.552, o: { top: 0.705, right: 0.429, left: 0.429, drop: 0.031, combat: [[0.46, 0.797], [0.429, 0.859]] } },
  diglett: { eye: 0.363, h: 0.605, o: { top: 0.818, right: 0.866, left: 0.866, drop: 0.626, combat: [[1.011, 0.529], [0.963, 0.818], [0.529, 0.866]] } },
  azurill: { eye: 0.424, h: 0.605, o: { top: 0.812, right: 0.706, left: 0.706, drop: 0.424, combat: [[0.706, 0.6], [0.671, 0.988], [0.6, 1.059]] } },
};
/** every body the rules can frame: each species by its class outline (the fallback with no art), and the measured sprites */
const EVERY = [
  ...SPECIES.map((sp) => { const an = anatomyOf(sp); return { id: sp.id, eye: an.eye.up, h: an.height, o: classOutline(bodyOf(sp, defaultRules.size).visualM) as Outline }; }),
  ...Object.entries(SPRITES).map(([id, b]) => ({ id: id + ' (measured)', ...b })),
];
/** a rig settled on a body at the view pitch `viewDeg` (deg below the horizon), nothing in the way */
function settled(b: { eye: number; h: number; o: Outline }, viewDeg: number, law?: LawShape) {
  const r = new Rig3D();
  r.snapTo(0, 0, 0, Math.PI);
  r.update(frame(b.eye, b.h, null, { outline: b.o, law, lookPitch: (viewDeg - FRAMING.neutralPitch) * D2R }));
  r.update(frame(b.eye, b.h, null, { outline: b.o, law }));
  return r;
}
const K_SIDE = Math.cos(FRAMING.reticle.below * D2R) * Math.tan(FRAMING.reticle.side * D2R);

test('CL-Q4 as amended: aiming level does not lower the lens. At and above the neutral pitch it is at the eye\'s height; looking down it rises as before', () => {
  for (const [eye, h] of [[0.33, 0.552], [0.81, 0.95], [2.06, 2.29]]) {
    const D = FRAMING.law.share * cameraDistance(h), e0 = boomElevation(0) * D2R;
    for (const viewDeg of [11, 5, 0, -10, -30, -60]) {
      const r = new Rig3D();
      r.snapTo(0, 0, 0, Math.PI);
      r.update(frame(eye, h, null, { lookPitch: (viewDeg - FRAMING.neutralPitch) * D2R }));
      assert.ok(near(r.eye[1], eye, 1e-9), `lens ${r.eye[1]} at ${viewDeg}°, eye ${eye}`);
      // the arm's reach over the ground plan is the orbit's, as before: only the drop under the eye is gone
      const e = boomElevation(viewDeg - FRAMING.neutralPitch) * D2R;
      assert.ok(near(r.eye[2] - r.origin[2], D * Math.cos(e), 1e-9), `reach at ${viewDeg}°`);
      // and the view is the player's own
      assert.ok(near(r.viewPitch, viewDeg * D2R, 1e-9) && near(r.yaw, Math.PI));
    }
    for (const viewDeg of [12, 25, 40, 70]) {
      const r = new Rig3D();
      r.snapTo(0, 0, 0, Math.PI);
      r.update(frame(eye, h, null, { lookPitch: (viewDeg - FRAMING.neutralPitch) * D2R }));
      const e = boomElevation(viewDeg - FRAMING.neutralPitch) * D2R;
      assert.ok(near(r.eye[1], eye + D * (Math.sin(e) - Math.sin(e0)), 1e-9), `lens ${r.eye[1]} looking ${viewDeg}° down`);
    }
  }
});

test('CL-Q8 as amended: the follow distance is 60 % of the far bound; a wide silhouette is held farther back; never past the far bound', () => {
  assert.deepEqual(FRAMING.law, { k: 3.5, min: 1.8, max: 9.0, share: 0.6, wide: 0.9, shoulderMax: 0.75 });
  const h = 1, far = cameraDistance(h);
  const at = (o: Outline) => { const r = new Rig3D(); r.snapTo(0, 0, 0, Math.PI); r.update(frame(0.85, h, null, { outline: o })); return r; };
  // an ordinary body (about half as wide as the far bound): 60 %
  const plain = at({ top: 1.2, right: 0.6, left: 0.6, combat: [] });
  assert.ok(near(plain.backWant, 0.6 * far, 1e-9), `distance ${plain.backWant}`);
  // a wide one: no closer than 0.9 × its full drawn width
  const wide = at({ top: 1.2, right: 1.4, left: 1.4, combat: [] });
  assert.ok(near(wide.backWant, 0.9 * 2.8, 1e-9) && wide.backWant < far, `wide at ${wide.backWant}`);
  // wider than the far bound has room for: the far bound, not more
  assert.ok(near(at({ top: 1.2, right: 3, left: 3, combat: [] }).backWant, far, 1e-9));
  // a body that reaches far to the right: held where its edge still stands the keep-out's side left of the crosshair,
  // the side offset at its cap and not past it
  const long = at({ top: 1.2, right: 1.5, left: 0.2, combat: [] });
  assert.ok(near(long.backWant, 1.5 / (0.75 - K_SIDE), 1e-9) && long.backWant < far, `held at ${long.backWant}`);
  assert.ok(near(long.shoulderWant, 1.5 + long.backWant * K_SIDE, 1e-9) && long.shoulderWant <= 0.75 * long.backWant + 1e-9, `offset ${long.shoulderWant}`);
  // the attack, shoot and hurt frames are not reserved: they change neither the distance nor the side offset
  const atk = at({ top: 1.2, right: 0.6, left: 0.6, combat: [[1.0, 0.5], [0.9, 1.6]] });
  assert.ok(near(atk.backWant, plain.backWant, 1e-12) && near(atk.shoulderWant, plain.shoulderWant, 1e-12), `attack frames moved the camera: ${atk.backWant}, ${atk.shoulderWant}`);
  // the rules' own function is what the rig uses
  for (const b of Object.values(SPRITES)) assert.ok(near(settled(b, 0).backWant, followDistance(b.h, b.o.left, b.o.right), 1e-12));
});

test('the shoulder: the ordinary outline stands the keep-out\'s side left of the crosshair, so the Pokémon is nowhere inside the keep-out at level aim', () => {
  for (const [id, b] of Object.entries(SPRITES)) {
    const r = settled(b, 0);
    assert.ok(near(r.shoulderWant, shoulderFor({ ...b.o, combat: [] }, r.backWant, CHASE_CONFIG.reticle, FRAMING.law.shoulderMax).shoulder, 1e-12), `${id}: shoulder ${r.shoulderWant}`);
    const box = subjectBox(r, [r.px, r.py, r.pz], { l: b.o.left, r: b.o.right, t: b.o.top, b: b.o.drop ?? 0 }, CHASE_CONFIG.reticle);
    assert.ok(box.depth <= KEEP_SLACK, `${id}: ${box.depth}° inside the keep-out`);
  }
});

test('locked to the Pokémon (owner, 2026-11-28: no follow-through): over a jump, a hard landing and a shove the lens keeps its place against the feet on every frame', () => {
  for (const [id, b] of Object.entries(SPRITES)) {
    const r = new Rig3D();
    r.snapTo(0, 0, 0, Math.PI);
    const f = (x: number, y: number, grounded: boolean) => frame(b.eye, b.h, null, { outline: b.o, x, y, grounded });
    for (let k = 0; k < 5; k++) r.update(f(0, 0, true));
    const rest = [r.eye[0], r.eye[1], r.eye[2]];
    let x = 0;
    for (let k = 0; k < 150; k++) {
      // a 1.8 m jump (frames 10 to 49), a fall from it that lands at full speed, then a 0.5 m shove in one frame and a slide
      const air = k >= 10 && k < 50, y = air ? 1.8 * Math.sin(((k - 10) / 40) * Math.PI) ** 0.5 : 0;
      if (k === 80) x += 0.5; else if (k > 80 && k < 100) x += 0.06;
      r.update(f(x, y, !air));
      const d = Math.hypot(r.eye[0] - x - rest[0], r.eye[1] - y - rest[1], r.eye[2] - rest[2]);
      assert.ok(d < 1e-9, `${id}, frame ${k}: the lens is ${d} m off its place`);
      assert.ok(near(r.viewPitch, FRAMING.neutralPitch * D2R) && near(r.yaw, Math.PI), 'the view is the player\'s own');
    }
  }
});

test('one rule frames every species; none asks for more room than the maps are sized for (the far bound, the lens no higher than the recorded law put it)', () => {
  assert.ok(EVERY.length > 200, `bodies ${EVERY.length}`);
  const L = FRAMING.law, e0 = boomElevation(0) * D2R;
  for (const b of EVERY) {
    const far = cameraDistance(b.h);
    // the envelope the generator's clearances were sized for (CL-Q8 as first recorded): the far bound as the distance,
    // the old shoulder rule at it, the lens at the eye and rising by far × (sin e − sin e0) looking down
    const old = shoulderFor(b.o, far, CHASE_CONFIG.reticle, FRAMING.shoulderMax).shoulder;
    for (const viewDeg of [-60, -30, -10, 0, 5, 11, 20, 35, 50, 70, 85]) {
      const r = settled(b, viewDeg), tag = `${b.id} looking ${viewDeg}°`, e = boomElevation(viewDeg - FRAMING.neutralPitch) * D2R;
      for (const v of [...r.eye, r.backWant, r.shoulderWant]) assert.ok(Number.isFinite(v), `${tag}: ${v}`);
      assert.ok(r.backWant >= L.share * far - 1e-9 && r.backWant <= far + 1e-9 && far <= L.max, `${tag}: distance ${r.backWant}, far bound ${far}`);
      assert.ok(r.shoulderWant <= L.shoulderMax * r.backWant + 1e-9 && r.shoulderWant <= old + 1e-9, `${tag}: shoulder ${r.shoulderWant} (the recorded law's ${old})`);
      assert.ok(Math.hypot(r.eye[0] - r.origin[0], r.eye[2] - r.origin[2]) <= Math.hypot(old, far * Math.cos(e)) + 1e-9, `${tag}: the lens is farther out than the recorded law put it`);
      assert.ok(r.eye[1] <= b.eye + far * Math.max(0, Math.sin(e) - Math.sin(e0)) + 1e-9, `${tag}: the lens is ${r.eye[1]} m up`);
      if (viewDeg <= FRAMING.neutralPitch) assert.ok(near(r.eye[1], b.eye, 1e-9), `${tag}: the lens is at the eye`);
    }
  }
  // and the generator's own figures did not move
  const c = cameraClearance();
  assert.ok(near(c.shortSide, 10.18, 0.005) && near(c.keepOut, 9.3, 1e-9) && near(c.ceiling, 3.66, 0.005), `clearances ${JSON.stringify(c)}`);
});

test('the camera is its data: the framing source\'s numbers drive it, a Pokémon\'s own row changes its camera and no other, and no row can pass the far bound', () => {
  const b = SPRITES.charmander, far = cameraDistance(b.h);
  // the default is the source's law
  assert.equal(lawFor('charmander'), FRAMING.law);
  assert.equal(lawFor(), FRAMING.law);
  assert.ok(near(rigLaw(b.o, b.h).back, followDistance(b.h, b.o.left, b.o.right, FRAMING.law), 1e-12));
  // other numbers, another camera: the distance follows `share`, the offset's cap follows `shoulderMax`
  const far8 = { share: 0.8, wide: 0.9, shoulderMax: 0.75 };
  assert.ok(near(rigLaw(b.o, b.h, far8).back, 0.8 * far, 1e-9));
  assert.ok(near(settled(b, 0, far8).backWant, 0.8 * far, 1e-9), 'the rig frames with the law it is given');
  const tight = rigLaw({ top: 1.2, right: 1.5, left: 0.2, combat: [] }, 1, { share: 0.6, wide: 0, shoulderMax: 0.6 });
  assert.ok(near(tight.back, 1.5 / (0.6 - K_SIDE), 1e-9) && tight.shoulder <= 0.6 * tight.back + 1e-9);
  // a row for one Pokémon: its own fields over the law's, nobody else's camera moves
  const F2 = { ...FRAMING, lawOf: { wailord: { share: 0.9 } } };
  assert.deepEqual(lawFor('wailord', F2), { share: 0.9, wide: FRAMING.law.wide, shoulderMax: FRAMING.law.shoulderMax });
  assert.equal(lawFor('charmander', F2), FRAMING.law);
  // no row can ask for more room than the maps are sized for
  assert.ok(near(rigLaw(b.o, b.h, { share: 3, wide: 9, shoulderMax: 0.75 }).back, far, 1e-9));
  // every row names a species and only the law's shape
  for (const [id, row] of Object.entries(FRAMING.lawOf)) {
    assert.ok(SPECIES_BY_ID[id], `${id} is a species`);
    for (const k of Object.keys(row)) assert.ok(['share', 'wide', 'shoulderMax'].includes(k), `${id}: ${k}`);
  }
});

test('held in or easing back out, the lens never rests within the clearance of a solid beside the arm: it goes on out past it (F130)', () => {
  const eye = 0.85, h = 1, r = new Rig3D();
  r.snapTo(0, 0, 0, Math.PI);
  r.update(frame(eye, h, wallProbe(0.9)));
  const inZ = r.eye[2];
  assert.ok(inZ <= 0.9 - FRAMING.lensClear + 1e-9, `pulled in to ${inZ}`);
  // the wall goes; a rock's corner stands beside the arm from 0.8 to 1.2 m back: the ray out is free, and a lens that
  // stopped between them would have the corner inside its near plane
  const corner: RigProbe = { free: (_a, _b, _c, _d, _e, _f, len) => len, up: (_x, _y, _z, len) => len, near: (_x, _y, z) => z > 0.8 && z < 1.2 };
  let most = 0, last = inZ;
  for (let k = 0; k < 240; k++) {
    r.update(frame(eye, h, corner));
    assert.ok(!corner.near(r.eye[0], r.eye[1], r.eye[2]), `frame ${k}: the lens rests at ${r.eye[2].toFixed(3)} m, beside the corner`);
    most = Math.max(most, r.eye[2] - last); last = r.eye[2];
  }
  // one move past the corner (its 0.4 m, plus at most a search step and the frame's own ease), then on out as before
  assert.ok(most > 0.39 && most < 0.56, `the largest move in a frame was ${most} m`);
  const D = FRAMING.law.share * cameraDistance(h), e0 = boomElevation(0) * D2R;
  assert.ok(near(r.eye[2] - r.origin[2], D * Math.cos(e0), 1e-3), `out ${r.eye[2]}`);
  // a view turned between frames (no time passes) is held to the same: the lens is moved off the corner at once
  const r2 = new Rig3D();
  r2.snapTo(0, 0, 0, Math.PI);
  r2.update(frame(eye, h, wallProbe(1.3)));
  assert.ok(r2.eye[2] > 0.8 && r2.eye[2] < 1.2, `held at ${r2.eye[2]}`);
  r2.update(frame(eye, h, corner, { dt: 0 }));
  assert.ok(!corner.near(r2.eye[0], r2.eye[1], r2.eye[2]), `the lens stayed at ${r2.eye[2]}`);
});

// X1b-1: on the 3D maps' own models (the 3D range and the shape test ground) on the 3D stack, in place of the tile range
// and the tile meadow through the tile adapter, on both engines
{
  test('on the 3D stack: across the range and the shape test ground, small to giant, at the neutral pitch and at level aim, no composed lens rests within its clearance (F130)', () => {
    for (const arena of ['range', 'shapeground']) {
      const ctx = createRun({ seed: 1, species: 'charmander', ruleOverrides: (arena === 'range' ? {} : { world: { map: arena, shapes: true } }) as never });
      try {
        const model = (ctx.world as unknown as MeshWorld).model;
        assert.equal(model.meta.id, arena);
        const W = new RigWorld(worldOf(ctx), new PropIndex(model));
        for (const id of ['tynamo', 'charmander', 'dugtrio', 'hariyama', 'wailord']) for (const lookDeg of [0, -FRAMING.neutralPitch]) {
          const sp = SPECIES_BY_ID[id], an = anatomyOf(sp, ctx.rules), r = new Rig3D(), P = ctx.player, bad: number[] = [];
          const outline = classOutline(bodyOf(sp, ctx.rules.size).visualM);
          r.snapTo(P.x, P.y, P.z, Math.PI);
          r.look(0, lookDeg * D2R);
          let n = 0;
          // a 2.3 × 3.1 m grid, the view turned 0.37 rad a sample; the arm's shares carry over from sample to sample,
          // as they do from frame to frame in play
          for (let k = 0; k < 240; k++) {
            const x = P.x + (k % 20) * 2.3 - 22, z = P.z + Math.floor(k / 20) * 3.1 - 30, y = worldOf(ctx).surfaceAt(x, P.y + 3, z);
            if (!Number.isFinite(y)) continue;
            r.look(0.37, 0);
            r.update(frame(an.eye.up, an.height, W, { x, y, z, dt: 1, outline }));
            n++;
            if (W.near(r.eye[0], r.eye[1], r.eye[2]) && Math.hypot(r.eye[0] - r.origin[0], r.eye[2] - r.origin[2]) > 0.05) bad.push(k);
          }
          assert.ok(n > 80, `${arena}, ${id}: samples ${n}`);
          assert.deepEqual(bad, [], `${arena}, ${id}, looking ${lookDeg + FRAMING.neutralPitch}° down: lenses within the clearance`);
        }
      } finally { disposeRun(ctx); }
    }
  });
}

{
  test('rig world on the 3D range: props never stop the lens, cliffs do; a composed lens keeps its clearance', () => {
    // X1b-1: the 3D range's own model (the tile meadow through the tile adapter before)
    const ctx = createRun({ seed: 1, species: 'charmander' });
    try {
      const model = (ctx.world as unknown as MeshWorld).model, props = new PropIndex(model), W = new RigWorld(worldOf(ctx), props);
      assert.ok(props.size > 0, `props ${props.size}`); // the range's rocks and its breakable tree (the tile meadow had 100 and more)
      // through a trunk box: from 3 m outside it, at half its height, toward its centre
      // (the trunk nearest the start, 0.25 m under its top: clear of the ground it stands in)
      const boxes = model.colliders.filter((c) => c.role === 'trunk' && c.shape === 'box' && c.half[1] > 0.6);
      const tr = boxes.sort((a, b) => (a.shape === 'box' && b.shape === 'box' ? Math.hypot(a.centre[0], a.centre[2]) - Math.hypot(b.centre[0], b.centre[2]) : 0))[0];
      assert.ok(tr && tr.shape === 'box');
      if (tr.shape !== 'box') return;
      const [cx, cy, cz] = tr.centre, y = cy + tr.half[1] - 0.25, ox = cx - tr.half[0] - 3;
      const len = tr.half[0] * 2 + 3.5;
      const H = new RayHit();
      assert.ok(worldOf(ctx).raycast(ox, y, cz, 1, 0, 0, len, SK_WORLD, H, 0, 0, QF.tops) && H.t < 3.05, 'the trunk is solid to a plain ray');
      assert.ok(W.ray(ox, y, cz, 1, 0, 0, len) > 3 + tr.half[0] * 2, `a trunk stopped the lens at ${W.ray(ox, y, cz, 1, 0, 0, len)}`);
      // into a cliff box: stopped at its face
      const cl = model.colliders.find((c) => c.role === 'cliff' && c.shape === 'box' && c.half[0] < 4 && c.half[2] < 4)!;
      if (cl && cl.shape === 'box') {
        const ex = cl.centre[0] - cl.half[0], sy = cl.centre[1];
        const t = W.ray(ex - 3, Math.min(sy, cl.centre[1] + cl.half[1] - 0.5), cl.centre[2], 1, 0, 0, 6);
        assert.ok(t <= 3 + 0.05, `cliff at ${t}`);
      }
      // the composed lens over a walk across the map keeps lensClear from every non-prop solid
      const an = anatomyOf(SPECIES_BY_ID.charmander, ctx.rules), r = new Rig3D(), P = ctx.player;
      r.snapTo(P.x, P.y, P.z, Math.PI);
      let bad = 0, n = 0;
      for (let k = 0; k < 200; k++) {
        const x = P.x + (k % 20) * 1.3 - 12, z = P.z + Math.floor(k / 20) * 1.7 - 8, y = worldOf(ctx).surfaceAt(x, P.y + 1, z);
        if (!Number.isFinite(y)) continue;
        r.look(0.37, 0);
        r.update(frame(an.eye.up, an.height, W, { x, y, z, dt: 1 }));
        n++;
        if (W.near(r.eye[0], r.eye[1], r.eye[2]) && Math.hypot(r.eye[0] - r.origin[0], r.eye[2] - r.origin[2]) > 0.05) bad++;
      }
      assert.ok(n > 50, `samples ${n}`);
      assert.equal(bad, 0, `${bad} of ${n} lenses within the clearance`);
    } finally { disposeRun(ctx); }
  });
}
