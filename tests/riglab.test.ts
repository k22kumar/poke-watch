// The camera lab's rig (render/lab/rig.ts; ?camlab): the game's 3D rig with one-change switches for the owner's A/B
// comparisons. Experimental: these tests hold what makes a comparison honest (the baseline is the game's rig; a switch
// changes one thing) and what any camera must keep (the lens clear of solids, the view the player's own).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import { FRAMING, cameraDistance } from '../src/rules/framing';
import { anatomyOf } from '../src/rules/anatomy';
import { SPECIES_BY_ID } from '../src/rules/species';
import { boomElevation } from '../src/render/camera';
import { KEEP_SLACK, classOutline, seen, subjectBox, type Outline } from '../src/render/framing';
import { Rig3D, type RigProbe, type Rig3DFrame } from '../src/render/rig3d';
import { LabRig } from '../src/render/lab/rig';
import { GAME_CAMERA, LAB_CAMERAS, LAB_FOLLOW, LAB_LADDER, LAB_SPECIES, LAB_TUNE, applyCamera, tuneInward } from '../src/ui/camlab';
import { shoulderFor } from '../src/render/framing';
import { CHASE_CONFIG } from '../src/render/camera';
import { bodyOf } from '../src/rules/sizing';
import { controlRoster } from '../src/sim/playability';
import { defaultRules } from '../src/rules/defaults';
import { PropIndex, RigWorld } from '../src/render/rigworld';
import { createRun, disposeRun } from '../src/sim/run';
import { worldOf } from '../src/sim/worldquery';
import { fromArenaMap } from '../src/world/adapter';

const D2R = Math.PI / 180;
const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps;

function frame(eye: number, h: number, probe: RigProbe | null, over: Partial<Rig3DFrame> = {}): Rig3DFrame {
  return { dt: 1 / 60, x: 0, y: 0, z: 0, grounded: true, eye, height: h, outline: classOutline(h * 0.8), lookYaw: 0, lookPitch: 0, probe, ...over };
}

/** one infinite wall at z = zw and flat ground at y = 0 (the lens keeps lensClear from both) */
function wallProbe(zw: number): RigProbe {
  const c = FRAMING.lensClear;
  return {
    free(_ox, oy, oz, _dx, dy, dz, len) {
      let t = len;
      if (dz > 1e-9 && oz < zw) t = Math.min(t, (zw - c - oz) / dz);
      if (dy < -1e-9) t = Math.min(t, (c - oy) / dy);
      return Math.max(0, t);
    },
    up(_x, _y, _z, len) { return len; },
    near(_x, y, z) { return z > zw - c || y < c; },
  };
}

const state = (r: Rig3D) => ({ eye: [...r.eye], target: [...r.target], origin: [...r.origin], yaw: r.yaw, userPitch: r.userPitch, viewPitch: r.viewPitch, fov: r.fov, back: r.boomUsed, shoulder: r.shoulderUsed, gap: r.lensGap, pulled: r.pulled, near: r.near, step: r.stepOffset });

test('with every switch off the lab rig is the game\'s rig, frame for frame', () => {
  const a = new Rig3D(), b = new LabRig();
  a.snapTo(0, 0, 0, Math.PI); b.snapTo(0, 0, 0, Math.PI);
  const P = wallProbe(2.2);
  for (let k = 0; k < 400; k++) {
    // a walk with turns, looks up and down, a jump, a step up, a wall coming and going, a body change
    const air = k > 120 && k < 160, y = air ? Math.sin(((k - 120) / 40) * Math.PI) * 1.8 : k > 220 ? 0.5 : 0;
    const big = k > 300;
    const f = frame(big ? 2.06 : 0.81, big ? 2.29 : 0.95, k > 60 && k < 260 ? P : null, {
      x: Math.sin(k * 0.05) * 2, y, z: -k * 0.04, grounded: !air,
      lookYaw: Math.sin(k * 0.11) * 0.03, lookPitch: Math.cos(k * 0.07) * 0.02,
    });
    a.update(f); b.update(f);
    if (k % 37 === 0) { a.look(0.2, -0.1); b.look(0.2, -0.1); }
    assert.deepEqual(state(b), state(a), `frame ${k}`);
  }
});

test('comparison B (hold the lens): aiming level changes the lens height and nothing else', () => {
  for (const [eye, h] of [[0.33, 0.552], [0.81, 0.95], [2.06, 2.29]]) {
    const D = cameraDistance(h), e0 = boomElevation(0) * D2R;
    for (const viewDeg of [11, 5, 0, -10, -30]) {
      const a = new Rig3D(), b = new LabRig();
      b.holdLens = true;
      a.snapTo(0, 0, 0, Math.PI); b.snapTo(0, 0, 0, Math.PI);
      const f = frame(eye, h, null, { lookPitch: (viewDeg - FRAMING.neutralPitch) * D2R });
      a.update(f); b.update(f);
      const e = boomElevation(viewDeg - FRAMING.neutralPitch) * D2R;
      // the game's rig swings down with the view; the held lens stays at the eye's height
      assert.ok(near(a.eye[1], eye + D * (Math.sin(e) - Math.sin(e0))), `A lens ${a.eye[1]} at ${viewDeg}°`);
      assert.ok(near(b.eye[1], eye), `B lens ${b.eye[1]} at ${viewDeg}°, eye ${eye}`);
      // everything else is the game's: where the lens is over the ground plan, the view, the shoulder, the distance law
      assert.ok(near(b.eye[0], a.eye[0]) && near(b.eye[2], a.eye[2]), `lens plan at ${viewDeg}°`);
      assert.equal(b.viewPitch, a.viewPitch); assert.equal(b.yaw, a.yaw); assert.equal(b.fov, a.fov);
      assert.equal(b.shoulderUsed, a.shoulderUsed); assert.equal(b.backWant, a.backWant);
      assert.deepEqual(b.origin, a.origin);
    }
    // looking further down than the neutral pitch, B is the game's rig exactly (the rise is CL-Q4's)
    for (const viewDeg of [12, 25, 40, 70]) {
      const a = new Rig3D(), b = new LabRig();
      b.holdLens = true;
      a.snapTo(0, 0, 0, Math.PI); b.snapTo(0, 0, 0, Math.PI);
      const f = frame(eye, h, null, { lookPitch: (viewDeg - FRAMING.neutralPitch) * D2R });
      a.update(f); b.update(f);
      assert.deepEqual(state(b), state(a), `looking ${viewDeg}° down`);
    }
  }
});

for (const engine of ['tiles', 'rapier'] as const) {
  // A relative gate: the lab's variant must not put the lens within the clearance anywhere the game's rig does not.
  // The game's rig itself ends within it on one sample of this grid (Charmander 0.3 m south of a range rock, the lens
  // 1.4 cm off the rock's corner; ROADMAP F130): a baseline defect, reported there, not something B adds.
  test(`comparison B on ${engine}: aiming level, B puts the lens within the clearance nowhere the game's rig does not`, () => {
    const mode = { seed: 1, species: 'charmander', ruleOverrides: { worldgen: { arena: 'range' }, ...(engine === 'rapier' ? { physics: { engine: 'rapier' } } : {}) } };
    const ctx = createRun(mode as never);
    try {
      const W = new RigWorld(worldOf(ctx), new PropIndex(fromArenaMap(ctx.world.map)));
      /** the grid samples where the composed lens ends within the clearance, for a rig held at `lookDeg` about the neutral pitch */
      const within = (id: string, hold: boolean, lookDeg: number) => {
        const an = anatomyOf(SPECIES_BY_ID[id], ctx.rules), r = new LabRig(), P = ctx.player, bad: number[] = [];
        r.holdLens = hold;
        r.snapTo(P.x, P.y, P.z, Math.PI);
        r.look(0, lookDeg * D2R);
        let n = 0;
        for (let k = 0; k < 240; k++) {
          const x = P.x + (k % 20) * 2.3 - 22, z = P.z + Math.floor(k / 20) * 3.1 - 30, y = worldOf(ctx).surfaceAt(x, P.y + 3, z);
          if (!Number.isFinite(y)) continue;
          r.look(0.37, 0);
          r.update(frame(an.eye.up, an.height, W, { x, y, z, dt: 1 }));
          n++;
          if (W.near(r.eye[0], r.eye[1], r.eye[2]) && Math.hypot(r.eye[0] - r.origin[0], r.eye[2] - r.origin[2]) > 0.05) bad.push(k);
        }
        assert.ok(n > 80, `${id}: samples ${n}`);
        return bad;
      };
      for (const id of ['tynamo', 'charmander', 'hariyama']) {
        // B aiming level has the lens where the game's rig has it at the neutral pitch: at the eye's height
        const base = new Set(within(id, false, 0)), b = within(id, true, -FRAMING.neutralPitch);
        assert.deepEqual(b.filter((k) => !base.has(k)), [], `${id}: B within the clearance where the game's rig is not`);
        assert.ok(base.size <= 1, `${id}: the game's rig within the clearance on ${base.size} samples (F130 records 1 for Charmander)`);
      }
    } finally { disposeRun(ctx); }
  });
}

test('the lab\'s size ladder: every size class, shortest first, each body playable, the first test\'s three on it', () => {
  const tiers = new Map(controlRoster(defaultRules, []).map((r) => [r.id, r.tier]));
  const classes = new Set<string>();
  let last = 0;
  for (const id of LAB_LADDER) {
    const sp = SPECIES_BY_ID[id];
    assert.ok(sp, `${id} is a species`);
    assert.notEqual(tiers.get(id), 'unavailable', `${id} can be played`);
    const h = anatomyOf(sp).height;
    assert.ok(h >= last, `${id} (${h.toFixed(2)} m) stands after a taller body (${last.toFixed(2)} m)`);
    last = h;
    classes.add(bodyOf(sp, defaultRules.size).sizeClass);
  }
  assert.deepEqual([...classes], defaultRules.size.classes.map((c) => c.id), 'every size class, in order');
  for (const id of LAB_SPECIES) assert.ok(LAB_LADDER.includes(id), `${id} is on the ladder`);
  // the short ones the owner named for the revised framing (2026-11-28), on keys 4 and 5
  assert.deepEqual(LAB_SPECIES.slice(3), ['diglett', 'azurill']);
  assert.equal(LAB_LADDER.length, 17);
  // the ends the review needs: the lowest eye and the tallest eye the roster has ready
  assert.equal(LAB_LADDER[0], 'tynamo');
  assert.ok(anatomyOf(SPECIES_BY_ID.celesteela).eye.up > 3.1);
});

// ------------------------------------------------------------------------------------------------- the closer cameras

/** the closer cameras that reserve the attack frames' width (B close, B closest); T is the game's own shoulder rule */
const CLOSE = LAB_CAMERAS.filter((c) => c.close && c.close.reserve !== false);
/** every camera that is not the game's rig or B */
const VARIANTS = LAB_CAMERAS.filter((c) => c.close || c.inward);
const camOf = (id: string) => LAB_CAMERAS.find((c) => c.id === id)!;

test('the lab\'s cameras: A is the game\'s rig, B holds the lens, the closer ones are B with a framing, G has the Pokémon inward', () => {
  assert.deepEqual(LAB_CAMERAS.map((c) => [c.id, c.hold, !!c.close, !!c.inward]), [['a', false, false, false], ['b', true, false, false], ['c', true, true, false], ['x', true, true, false], ['t', true, true, false], ['g', true, false, true]]);
  assert.deepEqual(CLOSE.map((c) => c.close!.dist), [0.7, 0.5]);
  assert.equal(new Set(LAB_CAMERAS.map((c) => c.key)).size, LAB_CAMERAS.length, 'one key each');
  // the owner's start for G (2026-11-28): 60 % of B's distance, the centre 37.5 % across; the crop guide 10 % and 15 %
  const G = camOf('g').inward!;
  assert.deepEqual([G.dist, G.across, G.crop, G.cropLarge, G.guard], [0.6, 0.375, 0.1, 0.15, false]);
  assert.equal(camOf('t').close!.dist, 0.6);
});

test('a closer camera: its share of B\'s distance, B\'s field of view, a lens that stays put at level aim, the eye line `rise` over the crosshair', () => {
  for (const cam of LAB_CAMERAS.filter((c) => c.close)) for (const [eye, h] of [[0.33, 0.552], [0.81, 0.95], [2.06, 2.29]]) {
    const F = cam.close!, B = cameraDistance(h);
    const lens: number[] = [];
    for (const viewDeg of [11, 5, 0, -10, -30]) {
      const b = new LabRig(), r = new LabRig();
      b.holdLens = true; r.holdLens = cam.hold; r.close = F;
      b.snapTo(0, 0, 0, Math.PI); r.snapTo(0, 0, 0, Math.PI);
      const f = frame(eye, h, null, { lookPitch: (viewDeg - FRAMING.neutralPitch) * D2R });
      b.update(f); r.update(f);
      assert.ok(near(r.backWant, B * F.dist), `${cam.id}: distance ${r.backWant} of B's ${B}`);
      assert.equal(r.fov, b.fov); assert.equal(r.viewPitch, b.viewPitch); assert.equal(r.yaw, b.yaw);
      assert.deepEqual(r.origin, b.origin);
      // the eye line shows `rise` degrees over the crosshair's level: the lens is under the eye by its reach × tan(rise)
      // (yaw π looks −z: the lens is behind along +z; the shoulder is along x and plays no part in the height)
      const back = Math.abs(r.eye[2] - r.origin[2]);
      assert.ok(back > 0 && near(Math.atan2(eye - r.eye[1], back) / D2R, F.rise, 1e-6), `${cam.id} at ${viewDeg}°: eye line ${Math.atan2(eye - r.eye[1], back) / D2R}° up`);
      lens.push(r.eye[1]);
    }
    // steady: from the neutral pitch up to 30° above the horizon the lens moves by under 2 cm (the reach's cosine only)
    assert.ok(Math.max(...lens) - Math.min(...lens) < 0.02 * Math.max(1, h), `${cam.id} eye ${eye}: lens heights ${lens.map((v) => v.toFixed(3))}`);
  }
});

test('a closer camera gives a wide silhouette room and reserves the attack frames; it is never farther than B', () => {
  for (const cam of CLOSE) {
    const F = cam.close!, h = 1, B = cameraDistance(h);
    const at = (o: Rig3DFrame['outline']) => { const r = new LabRig(); r.holdLens = true; r.close = F; r.snapTo(0, 0, 0, Math.PI); r.update(frame(0.85, h, null, { outline: o })); return r; };
    // an ordinary body (about half as wide as B's distance): the camera's own share
    assert.ok(near(at({ top: 1.2, right: 0.6, left: 0.6, combat: [] }).backWant, B * F.dist));
    // a wide one: no closer than `wide` × its full width
    const wide = at({ top: 1.2, right: 1.4, left: 1.4, combat: [] });
    assert.ok(near(wide.backWant, Math.max(B * F.dist, F.wide * 2.8)) && wide.backWant <= B, `${cam.id}: wide at ${wide.backWant}`);
    // wider than B itself has room for: B's distance, not more
    assert.ok(near(at({ top: 1.2, right: 3, left: 3, combat: [] }).backWant, B));
    // an attack frame that reaches further right than the body, at any height, is inside the space reserved
    const plain = at({ top: 1.2, right: 0.6, left: 0.6, combat: [] }), atk = at({ top: 1.2, right: 0.6, left: 0.6, combat: [[1.0, 0.5]] });
    const want = shoulderFor({ top: 1.2, right: 1.0, left: 0.6, combat: [] }, atk.backWant, { ...CHASE_CONFIG.reticle, side: F.side }, F.shoulderMax).shoulder;
    assert.ok(near(atk.shoulderWant, want) && atk.shoulderWant > plain.shoulderWant + 0.3, `${cam.id}: shoulder ${atk.shoulderWant} for the attack frame, ${plain.shoulderWant} without`);
    // the frame's right edge is at least `side` degrees left of the crosshair's line
    const reach = atk.backWant * Math.cos(boomElevation(0) * D2R);
    assert.ok(Math.atan2(atk.shoulderWant - 1.0, reach) / D2R >= F.side - 0.6, `${cam.id}: the attack frame's edge ${Math.atan2(atk.shoulderWant - 1.0, reach) / D2R}° left`);
    // an attack frame that reaches far: the camera stays where the frame still clears the crosshair, the offset at its
    // cap and not past it (a capped offset would let the frame in, and the sprite would dissolve)
    const far = at({ top: 1.2, right: 0.6, left: 0.6, combat: [[1.4, 0.5]] }), k = Math.cos(CHASE_CONFIG.reticle.below * D2R) * Math.tan(F.side * D2R);
    assert.ok(far.backWant >= 1.4 / (F.shoulderMax - k) - 1e-9 && far.backWant <= B, `${cam.id}: held at ${far.backWant}`);
    assert.ok(near(far.shoulderWant, 1.4 + far.backWant * k) && far.shoulderWant <= F.shoulderMax * far.backWant + 1e-9, `${cam.id}: offset ${far.shoulderWant}, not capped`);
  }
});

for (const engine of ['tiles', 'rapier'] as const) {
  test(`the closer and inward cameras on ${engine}: aiming level across the range, the lens is within its clearance nowhere the game's rig is not`, () => {
    const ctx = createRun({ seed: 1, species: 'charmander', ruleOverrides: { worldgen: { arena: 'range' }, ...(engine === 'rapier' ? { physics: { engine: 'rapier' } } : {}) } } as never);
    try {
      const W = new RigWorld(worldOf(ctx), new PropIndex(fromArenaMap(ctx.world.map)));
      const within = (id: string, cam: (typeof LAB_CAMERAS)[number], lookDeg: number) => {
        const an = anatomyOf(SPECIES_BY_ID[id], ctx.rules), r = new LabRig(), P = ctx.player, bad: number[] = [];
        applyCamera(r, cam);
        r.snapTo(P.x, P.y, P.z, Math.PI);
        r.look(0, lookDeg * D2R);
        for (let k = 0; k < 240; k++) {
          const x = P.x + (k % 20) * 2.3 - 22, z = P.z + Math.floor(k / 20) * 3.1 - 30, y = worldOf(ctx).surfaceAt(x, P.y + 3, z);
          if (!Number.isFinite(y)) continue;
          r.look(0.37, 0);
          r.update(frame(an.eye.up, an.height, W, { x, y, z, dt: 1 }));
          if (W.near(r.eye[0], r.eye[1], r.eye[2]) && Math.hypot(r.eye[0] - r.origin[0], r.eye[2] - r.origin[2]) > 0.05) bad.push(k);
        }
        return bad;
      };
      for (const id of ['tynamo', 'dugtrio', 'charmander', 'hariyama', 'wailord']) {
        const base = new Set(within(id, LAB_CAMERAS[0], 0));
        for (const cam of VARIANTS) assert.deepEqual(within(id, cam, -FRAMING.neutralPitch).filter((k) => !base.has(k)), [], `${id}, camera ${cam.id}`);
      }
    } finally { disposeRun(ctx); }
  });
}

// ------------------------------------------------------------------------------------- the revised closest (T and G)

/** the sprites of the four Pokémon the owner named, as the browser measures them (m; scratch capture, 2026-11-28) */
const SPRITES: Record<string, { eye: number; h: number; o: Outline }> = {
  charmander: { eye: 0.81, h: 0.953, o: { top: 1.194, right: 0.623, left: 0.675, drop: 0.260, combat: [[0.934, 1.453], [0.779, 1.505]] } },
  tynamo: { eye: 0.331, h: 0.552, o: { top: 0.705, right: 0.429, left: 0.429, drop: 0.031, combat: [[0.46, 0.797], [0.429, 0.859]] } },
  diglett: { eye: 0.363, h: 0.605, o: { top: 0.818, right: 0.866, left: 0.866, drop: 0.626, combat: [[1.011, 0.529], [0.963, 0.818], [0.529, 0.866]] } },
  azurill: { eye: 0.424, h: 0.605, o: { top: 0.812, right: 0.706, left: 0.706, drop: 0.424, combat: [[0.706, 0.6], [0.671, 0.988], [0.6, 1.059]] } },
};
/** a lab rig in `camera` (its inward values replaced by `inward` when given), settled on a body at the view pitch `viewDeg` */
function settled(camera: (typeof LAB_CAMERAS)[number], b: { eye: number; h: number; o: Outline }, viewDeg: number, inward = camera.inward, aspect = 16 / 9, large = false) {
  const r = new LabRig();
  applyCamera(r, camera, inward); r.aspect = aspect; r.large = large;
  r.snapTo(0, 0, 0, Math.PI);
  r.update(frame(b.eye, b.h, null, { outline: b.o, lookPitch: (viewDeg - FRAMING.neutralPitch) * D2R }));
  r.update(frame(b.eye, b.h, null, { outline: b.o }));
  return r;
}
/** where the body's centre is across the frame (0: the left edge, 0.5: the crosshair) */
const acrossOf = (r: LabRig) => 0.5 + Math.tan(seen(r, r.px, r.py, r.pz)[0] * D2R) / (2 * Math.tan(r.fov / 2) * r.aspect);
/** the ordinary outline as a drawn frame, against the game's keep-out */
const boxOf = (r: LabRig, o: Outline) => subjectBox(r, [r.px, r.py, r.pz], { l: o.left, r: o.right, t: o.top, b: o.drop ?? 0 }, CHASE_CONFIG.reticle);

test('camera T: B at 60 % with the game\'s shoulder rule on the ordinary outline (7° left of the crosshair), the lens at B\'s height', () => {
  const T = camOf('t'), B = camOf('b');
  for (const [id, b] of Object.entries(SPRITES)) {
    const r = settled(T, b, 0), rb = settled(B, b, 0), D = cameraDistance(b.h);
    assert.ok(r.backWant >= D * 0.6 - 1e-9 && r.backWant <= D, `${id}: ${r.backWant} of B's ${D}`);
    // the game's rule at that distance on the ordinary outline: no allowance for attack frames (a wider one dissolves)
    assert.ok(near(r.shoulderWant, shoulderFor({ ...b.o, combat: [] }, r.backWant, CHASE_CONFIG.reticle, T.close!.shoulderMax).shoulder), `${id}: shoulder ${r.shoulderWant}`);
    assert.ok(near(r.eye[1], rb.eye[1]), `${id}: lens ${r.eye[1]}, B's ${rb.eye[1]}`);
    // the walk frames' right edge is 7° left of the crosshair, so the body is nowhere inside the keep-out
    assert.ok(boxOf(r, b.o).depth <= KEEP_SLACK, `${id}: ${boxOf(r, b.o).depth}° inside the keep-out`);
    // and further in than old B closest put it
    assert.ok(acrossOf(r) > acrossOf(settled(camOf('x'), b, 0)) + 0.005, `${id}: ${acrossOf(r)} across`);
  }
});

test('camera G: the Pokémon\'s centre is where the owner put it across the screen, in any window shape, at 60 % of B\'s distance', () => {
  const G = camOf('g');
  for (const [id, b] of Object.entries(SPRITES)) for (const aspect of [16 / 9, 4 / 3, 21 / 9]) {
    const r = settled(G, b, 0, G.inward, aspect);
    assert.ok(Math.abs(acrossOf(r) - 0.375) < 0.002, `${id} at ${aspect.toFixed(2)}: centre ${acrossOf(r)} across`);
    // 60 %, unless the sprite's left edge needs room (a narrow window): never farther than B
    const D = cameraDistance(b.h);
    assert.ok(r.backWant >= D * 0.6 - 1e-9 && r.backWant <= D + 1e-9, `${id}: ${r.backWant}`);
    if (aspect >= 16 / 9) assert.ok(near(r.backWant, D * 0.6) || r.use.held === 'edge', `${id}: ${r.backWant} of ${D}`);
    // B's field of view and the player's own view
    assert.equal(r.fov, settled(camOf('b'), b, 0).fov); assert.ok(near(r.viewPitch, 0));
  }
  // another place across the screen, as the tuning keys set it
  for (const across of [0.3, 0.45]) assert.ok(Math.abs(acrossOf(settled(G, SPRITES.charmander, 0, { ...G.inward!, across })) - across) < 0.002);
});

test('camera G lowers a sprite that would crowd the crosshair, and only then: at 37.5 % all four do; where a sprite is clear the lens is B\'s', () => {
  const G = camOf('g'), B = camOf('b');
  for (const [id, b] of Object.entries(SPRITES)) {
    // the check the owner asked for first: the inward shift alone, the lens at B's height (`under` null)
    const flat = settled(G, b, 0, { ...G.inward!, under: null });
    assert.ok(near(flat.eye[1], settled(B, b, 0).eye[1]) && !flat.use.lowered, `${id}: not lowered, the lens at B's height`);
    const wide = { ...b.o, right: Math.max(b.o.right, ...b.o.combat.map((k) => k[0])) };
    assert.ok(boxOf(flat, wide).depth > KEEP_SLACK, `${id}: its widest frame is ${boxOf(flat, wide).depth}° inside the keep-out at 37.5 %`);
    // so the rule lowers it
    assert.ok(settled(G, b, 0).use.lowered, `${id} is lowered`);
  }
  // a sprite narrow enough to stand beside the crosshair is left at B's height, at every pitch
  const slim = { eye: 0.81, h: 0.953, o: { top: 1.1, right: 0.15, left: 0.15, drop: 0.1, combat: [] } };
  for (const viewDeg of [11, 0, -20]) {
    const r = settled(G, slim, viewDeg), rb = settled(B, slim, viewDeg);
    assert.ok(!r.use.lowered && near(r.eye[1], rb.eye[1]), `slim at ${viewDeg}°: lens ${r.eye[1]}, B's ${rb.eye[1]}`);
    assert.ok(boxOf(r, slim.o).depth <= KEEP_SLACK);
  }
});

test('camera G, lowered: the top is `under` under the crosshair at level aim, 3° under it looking down, never inside the keep-out; the lens holds still for aim above (under − 3)°', () => {
  const G = camOf('g');
  for (const [id, b] of Object.entries(SPRITES)) for (const under of [3, 6, 14]) {
    const I = { ...G.inward!, under };
    const level = boxOf(settled(G, b, 0, I), b.o);
    assert.ok(Math.abs(level.top + under) < 0.6, `${id}, ${under}°: top ${level.top}° at level aim`);
    for (const viewDeg of [-40, -15, 0, 5, 11, 20, 35]) {
      const r = settled(G, b, viewDeg, I), x = boxOf(r, b.o);
      assert.ok(x.depth <= KEEP_SLACK + 0.3, `${id}, ${under}°, looking ${viewDeg}°: ${x.depth}° inside the keep-out`);
      // looking down past (under − 3)°, the top rides the keep-out's edge as the game's old rig held it
      if (viewDeg > under - 3 + 1) assert.ok(Math.abs(x.top + CHASE_CONFIG.reticle.below) < 0.6, `${id}, ${under}°, looking ${viewDeg}°: top ${x.top}°`);
    }
    // steadiness through level: no lens movement at all for aim from (under − 3)° down upward
    const hold = [under - 3, 0, -10, -30].map((v) => settled(G, b, v, I).eye[1]);
    assert.ok(Math.max(...hold) - Math.min(...hold) < 1e-9, `${id}, ${under}°: lens ${hold.map((v) => v.toFixed(3))}`);
    // and below that it rises as the aim goes down (the top stays under the crosshair)
    assert.ok(settled(G, b, under - 3 + 8, I).eye[1] > hold[0] + 0.05, `${id}, ${under}°: the lens rises looking down`);
  }
});

test('camera G, the crop guide: the share off the bottom is reported and flagged; the guard backs the camera off to meet it, never past B', () => {
  const G = camOf('g'), I = G.inward!;
  for (const [id, b] of Object.entries(SPRITES)) for (const large of [false, true]) {
    const cap = large ? I.cropLarge : I.crop, D = cameraDistance(b.h);
    const free = settled(G, b, 0, I, 16 / 9, large), held = settled(G, b, 0, { ...I, guard: true }, 16 / 9, large);
    // the rule's figure is the drawn outline's: its lowest point against the frame's bottom edge at level aim
    const x = boxOf(free, b.o), tv = Math.tan(free.fov / 2), sy = (a: number) => 0.5 - Math.tan(a * D2R) / tv / 2;
    const off = Math.max(0, sy(x.bottom) - 1) / (sy(x.bottom) - sy(x.top));
    assert.ok(Math.abs(off - free.use.crop) < 0.03, `${id}: ${free.use.crop} off the bottom by the rule, ${off} projected`);
    assert.equal(free.use.over, free.use.crop > cap + 1e-6);
    // without the guard the camera stays at the owner's 60 %; these sprites are all over the guide there
    assert.ok(near(free.backWant, D * 0.6) && free.use.over, `${id}: ${free.backWant}, ${free.use.crop}`);
    // with it: inside the guide, or at B's distance and still flagged
    assert.ok(held.backWant > free.backWant && held.backWant <= D + 1e-9 && held.use.held === 'crop', `${id}: held at ${held.backWant}`);
    assert.ok(held.use.crop <= cap + 1e-6 ? !held.use.over : near(held.backWant, D) && held.use.over, `${id}: ${held.use.crop} at ${held.backWant}`);
  }
});

test('the tuning keys: each moves one value inside its range, the guard toggles, Slash gives the camera\'s own values back', () => {
  const G = camOf('g').inward!, T = LAB_TUNE;
  const press = (v: typeof G, ...codes: string[]) => codes.reduce((a, c) => tuneInward(a, G, c)!, v);
  assert.ok(near(press(G, T.across.more).across, 0.385) && near(press(G, T.across.less, T.across.less).across, 0.355));
  assert.ok(near(press(G, ...Array(40).fill(T.across.more)).across, T.across.max) && near(press(G, ...Array(40).fill(T.across.less)).across, T.across.min));
  // two presses of "farther" give 70 %; the range is 40 % to B's own distance
  assert.ok(near(press(G, T.dist.more, T.dist.more).dist, 0.7) && near(press(G, ...Array(20).fill(T.dist.more)).dist, 1) && near(press(G, ...Array(20).fill(T.dist.less)).dist, 0.4));
  // higher on screen from 3°: not lowered at all; lower: a degree at a time to 14°
  assert.equal(press(G, T.under.less).under, null); assert.equal(press(G, T.under.less, T.under.less).under, null);
  assert.equal(press(G, T.under.less, T.under.more).under, 3); assert.equal(press(G, T.under.more).under, 4);
  assert.equal(press(G, ...Array(20).fill(T.under.more)).under, T.under.max);
  assert.equal(press(G, T.guard).guard, true); assert.equal(press(G, T.guard, T.guard).guard, false);
  assert.deepEqual(press(G, T.across.more, T.under.more, T.dist.less, T.guard, T.reset), G);
  assert.equal(tuneInward(G, G, 'KeyQ'), null);
  // each of one press changes one value only
  for (const code of [T.across.more, T.across.less, T.dist.more, T.dist.less, T.under.more, T.under.less, T.guard]) {
    const v = press(G, code);
    assert.equal(Object.keys(G).filter((k) => (v as never)[k] !== (G as never)[k]).length, 1, code);
  }
});

test('every lab camera is locked to the Pokémon: over a jump, a hard landing and a shove the lens keeps its place against the feet on every frame', () => {
  for (const camera of LAB_CAMERAS) for (const [id, b] of Object.entries(SPRITES)) {
    const r = new LabRig();
    applyCamera(r, camera);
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
      assert.ok(d < 1e-9, `${id}, camera ${camera.id}, frame ${k}: the lens is ${d} m off its place`);
      assert.ok(near(r.viewPitch, FRAMING.neutralPitch * D2R) && near(r.yaw, Math.PI), 'the view is the player\'s own');
    }
  }
});

test('a change of camera in place eases: from old B closest to G and back the lens never jumps, and it returns to where it was', () => {
  const b = SPRITES.charmander, f = () => frame(b.eye, b.h, null, { outline: b.o, lookPitch: 0 });
  const r = new LabRig();
  applyCamera(r, camOf('x'));
  r.snapTo(0, 0, 0, Math.PI);
  r.update(frame(b.eye, b.h, null, { outline: b.o, lookPitch: -FRAMING.neutralPitch * D2R }));
  for (let k = 0; k < 10; k++) r.update(f());
  const start = [...r.eye];
  let last = [...r.eye], most = 0;
  const run = (n: number) => { for (let k = 0; k < n; k++) { r.update(f()); most = Math.max(most, Math.hypot(r.eye[0] - last[0], r.eye[1] - last[1], r.eye[2] - last[2])); last = [...r.eye]; } };
  applyCamera(r, camOf('g')); run(240);
  assert.ok(r.use.lowered && near(r.eye[1], settled(camOf('g'), b, 0).eye[1], 1e-3), `settled in G: lens ${r.eye[1]}`);
  applyCamera(r, camOf('x')); run(240);
  assert.ok(most < 0.06, `the lens moved ${most} m in one frame`);
  assert.ok(Math.hypot(r.eye[0] - start[0], r.eye[1] - start[1], r.eye[2] - start[2]) < 2e-3, `back in old B closest: ${r.eye}`);
});

// ------------------------------------------------------------------------------------------------- the follow-through

/** one frame of a body's path: its feet, whether it stands, and what the sim says of its motion */
interface Step { x: number; y: number; grounded: boolean; kx: number; vy: number }
/** a standing start, then the event from frame 10 on; 150 frames at 60 a second */
function path(event: (t: number, s: Step) => void): Step[] {
  const out: Step[] = [], s: Step = { x: 0, y: 0, grounded: true, kx: 0, vy: 0 };
  for (let k = 0; k < 150; k++) { if (k >= 10) event(k - 10, s); out.push({ ...s }); }
  return out;
}
/** a full jump (the sim's 10.5 m/s under its gravity of 30), landing where it took off */
const JUMP = path((k, s) => {
  if (k === 0) { s.vy = 10.5; s.grounded = false; }
  else if (!s.grounded) { s.vy -= 30 / 60; s.y += s.vy / 60; if (s.y <= 0) { s.y = 0; s.vy = 0; s.grounded = true; } }
});
/** a hit's knockback (9 m/s) along +x, decaying within the tick as the sim's does: it is 7.9 m/s when first drawn */
const shove = (v0: number) => path((k, s) => { if (k === 0) s.kx = v0; s.x += s.kx / 60; s.kx *= Math.exp(-8 / 60); });
/** a walk that starts, strafes back and stops: the body's own movement, no knock, no vertical step */
const WALK = path((k, s) => { s.x += (k < 30 ? 5 : k < 60 ? -5 : 0) / 60; });
/** a drop of 0.4 m: it lands at 4.9 m/s, under the "hard landing" line */
const HOP = path((k, s) => {
  if (k === 0) { s.y = 0.4; s.grounded = false; }
  if (!s.grounded) { s.vy -= 30 / 60; s.y += s.vy / 60; if (s.y <= 0) { s.y = 0; s.vy = 0; s.grounded = true; } }
});
/** run a path on camera T with the follow-through `on`, beside the same camera locked; per frame: how far the lens is
 *  from the locked lens, and the view */
function trail(P: Step[], on: boolean | ((k: number) => boolean), b = SPRITES.charmander) {
  const r = new LabRig(), lock = new LabRig();
  for (const q of [r, lock]) { applyCamera(q, camOf('t')); q.snapTo(0, 0, 0, Math.PI); }
  return P.map((s, k) => {
    r.follow = (typeof on === 'function' ? on(k) : on) ? LAB_FOLLOW : null;
    for (const q of [r, lock]) {
      q.motion = { kx: s.kx, kz: 0, vy: s.vy };
      q.update(frame(b.eye, b.h, null, { outline: b.o, x: s.x, y: s.y, grounded: s.grounded }));
    }
    // the rig stands on the body in both: only the lens trails
    assert.ok(r.px === s.x && r.py === s.y && r.pz === 0 && r.origin[1] === lock.origin[1], `frame ${k}: the rig left the body`);
    return { dx: r.eye[0] - lock.eye[0], dy: r.eye[1] - lock.eye[1], dz: r.eye[2] - lock.eye[2], same: r.yaw === lock.yaw && r.viewPitch === lock.viewPitch && r.backWant === lock.backWant && r.shoulderWant === lock.shoulderWant, back: r.backWant, lag: r.lagNow };
  });
}

test('follow-through, off (the start): the path of a jump, a landing, a shove and a walk leaves the rig locked to the body', () => {
  for (const P of [JUMP, shove(9), WALK, HOP]) for (const f of trail(P, false)) assert.ok(f.dx === 0 && f.dy === 0 && f.dz === 0 && f.lag === 0);
});

test('follow-through, on: the body\'s own walking, a small drop and a light push do not move the camera off it', () => {
  for (const P of [WALK, HOP, shove(3.5)]) for (const f of trail(P, true)) assert.ok(f.dx === 0 && f.dy === 0 && f.dz === 0, `off the body by ${f.dx}, ${f.dy}`);
});

test('follow-through, on: a full jump trails the camera under the body at take-off and dips it at the landing, a little and briefly', () => {
  const T = trail(JUMP, true), land = JUMP.findIndex((s, k) => k > 10 && s.grounded);
  assert.ok(land > 40 && land < 60, `the jump lands at frame ${land}`);
  // take-off: the camera is under where it would be, 0.11 m at most, at its worst within the first 0.1 s, and back
  // within 1 cm of the body 0.4 s after it left the ground
  const up = T.slice(10, land), worst = Math.min(...up.map((f) => f.dy));
  assert.ok(worst < -0.09 && worst > -0.12, `take-off: trails by ${-worst} m`);
  assert.ok(up.findIndex((f) => f.dy === worst) <= 6, 'the trail is deepest within 0.1 s');
  assert.ok(Math.abs(T[10 + 24].dy) < 0.01, `0.4 s after take-off: ${T[10 + 24].dy} m`);
  // never above the body: the catch-up does not overshoot
  for (const f of T) assert.ok(f.dy <= 1e-9 && f.dx === 0 && f.dz === 0, `overshoot ${f.dy}`);
  // the landing: a dip of the same size, gone 0.4 s later
  const down = T.slice(land), dip = Math.min(...down.map((f) => f.dy));
  assert.ok(dip < -0.09 && dip > -0.12, `landing: dips ${-dip} m`);
  assert.ok(Math.abs(T[Math.min(T.length - 1, land + 24)].dy) < 0.01);
  assert.equal(T[T.length - 1].dy, 0, 'and it ends locked again, exactly');
});

test('follow-through, on: a shove leaves the camera behind the body, 0.10 m at most, and it is back 0.4 s later', () => {
  const T = trail(shove(9), true), worst = Math.min(...T.map((f) => f.dx));
  assert.ok(worst < -0.085 && worst > -0.11, `trails by ${-worst} m`);
  for (const f of T) assert.ok(f.dx <= 1e-9 && f.dy === 0 && f.dz === 0, `off sideways or ahead: ${f.dx}, ${f.dy}`);
  assert.ok(Math.abs(T[10 + 24].dx) < 0.01, `0.4 s after the hit: ${T[10 + 24].dx} m`);
  assert.equal(T[T.length - 1].dx, 0);
});

test('follow-through never touches the view, the distance or the framing; its trail is capped by the body\'s size; switching it off lets a catch-up finish', () => {
  // aim stays the player's own: the same view, distance and side offset as the locked rig on every frame
  for (const P of [JUMP, shove(9), WALK]) trail(P, true).forEach((f, k) => assert.ok(f.same, `frame ${k}: the view, the distance or the side offset moved`));
  // a low eye is not dipped toward the ground: Tynamo's trail stops at 0.3 of its eye height (0.33 m)
  const tiny = Math.min(...trail(JUMP, true, SPRITES.tynamo).map((f) => f.dy));
  assert.ok(tiny >= -LAB_FOLLOW.capUp * SPRITES.tynamo.eye - 1e-9 && tiny < -0.08, `Tynamo trails by ${-tiny} m`);
  // an absurd shove is held to a share of the follow distance
  const far = trail(shove(80), true);
  assert.ok(Math.min(...far.map((f) => f.dx)) >= -LAB_FOLLOW.capSide * far[20].back - 1e-9);
  // switched off in the middle of a catch-up: it finishes without a jump, and later events do nothing
  const two = path((k, s) => { if (k === 0 || k === 50) s.kx = 9; s.x += s.kx / 60; s.kx *= Math.exp(-8 / 60); });
  const T = trail(two, (k) => k < 14);
  for (let k = 1; k < T.length; k++) assert.ok(Math.abs(T[k].dx - T[k - 1].dx) < 0.06, `frame ${k}: the camera jumped ${T[k].dx - T[k - 1].dx} m`);
  assert.ok(T[13].dx < -0.05 && Math.abs(T[45].dx) < 2e-3 && T[59].dx === 0, `mid catch-up ${T[13].dx}, then ${T[45].dx}, ${T[59].dx}`);
  for (let k = 60; k < T.length; k++) assert.equal(T[k].dx, 0, 'the second shove, with the follow-through off, does nothing');
});

// ------------------------------------------------------------------------------------------------ the game's camera

test('the 3D game starts in camera T, and T asks for no more room than the recorded law: no longer a reach, no wider a shoulder, no higher a lens, at any pitch', () => {
  assert.equal(GAME_CAMERA.id, 't');
  const law = camOf('a'), hold = camOf('b');
  // every ladder body by its class outline, and the four sprites measured in the browser
  const bodies = [...LAB_LADDER.map((id) => { const sp = SPECIES_BY_ID[id], an = anatomyOf(sp); return { id, eye: an.eye.up, h: an.height, o: classOutline(bodyOf(sp, defaultRules.size).visualM) as Outline }; }),
    ...Object.entries(SPRITES).map(([id, b]) => ({ id: id + ' (measured)', ...b }))];
  for (const b of bodies) for (const viewDeg of [-60, -30, -10, 0, 5, 11, 20, 35, 50, 70, 85]) {
    const t = settled(GAME_CAMERA, b, viewDeg), a = settled(law, b, viewDeg), h = settled(hold, b, viewDeg), tag = `${b.id} looking ${viewDeg}°`;
    const reach = (r: LabRig) => Math.hypot(r.eye[0] - r.origin[0], r.eye[2] - r.origin[2]);
    assert.ok(t.backWant <= a.backWant + 1e-9, `${tag}: distance ${t.backWant} against the law's ${a.backWant}`);
    assert.ok(t.shoulderWant <= a.shoulderWant + 1e-9, `${tag}: shoulder ${t.shoulderWant} against ${a.shoulderWant}`);
    assert.ok(reach(t) <= reach(a) + 1e-9, `${tag}: the lens is ${reach(t)} m out, the law's ${reach(a)} m`);
    // the law's lens swings under the eye when aiming up; held at the eye (camera B) is the highest the law's family goes
    assert.ok(t.eye[1] <= Math.max(a.eye[1], h.eye[1]) + 1e-9, `${tag}: the lens is ${t.eye[1]} m up, the law's family ${Math.max(a.eye[1], h.eye[1])} m`);
  }
});
