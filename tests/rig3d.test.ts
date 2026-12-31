// The game's camera rig (render/rig3d.ts; docs/CAMERA.md "The game's camera", ROADMAP D65) and its world probe
// (render/rigworld.ts): the arm, the pull-in, the far bound and the clearance. The rules of the picture (the head under the
// crosshair, keep in view, falls) are in tests/camera-rules.test.ts. The camera's numbers live in rules/camera.ts CAMERA and
// nowhere here (D22): each test reads the value it checks, or gives the rig its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/nav';
import './setup/physics';
import { FRAMING, cameraClearance, cameraDistance } from '../src/rules/framing';
import { CAMERA, shippedCamera } from '../src/rules/camera';
import { anatomyOf } from '../src/rules/anatomy';
import { SPECIES, SPECIES_BY_ID } from '../src/rules/species';
import { bodyOf } from '../src/rules/sizing';
import { defaultRules } from '../src/rules/defaults';
import { lookPitchRange } from '../src/render/camera';
import { classOutline, subjectBox, type Outline } from '../src/render/framing';
import { Rig3D, RIG_MOVE, type RigProbe, type Rig3DFrame } from '../src/render/rig3d';
import { PropIndex, RigWorld } from '../src/render/rigworld';
import { framedSpecies, spriteOutline } from '../scripts/lib/silhouette';
import { createRun, disposeRun } from '../src/sim/run';
import { worldOf } from '../src/sim/worldquery';
import type { MeshWorld } from '../src/sim/meshworld';
import { QF, RayHit, SK_WORLD } from '../src/world/sight';

const D2R = Math.PI / 180;
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;
const NEUTRAL = CAMERA.look.neutral;

/** a body with eye `eye` and height `h` at the origin, yaw π (looking −z), the given probe */
function frame(eye: number, h: number, probe: RigProbe | null, over: Partial<Rig3DFrame> = {}): Rig3DFrame {
  return { dt: 1 / 60, x: 0, y: 0, z: 0, grounded: true, eye, height: h, outline: classOutline(h * 0.8), lookYaw: 0, lookPitch: 0, probe, ...over };
}
const rigAt = () => { const r = new Rig3D(); r.snapTo(0, 0, 0, Math.PI); return r; };
/** the lens's distance back over the ground plan with nothing in the way */
const openBack = (eye: number, h: number) => { const r = rigAt(); r.update(frame(eye, h, null)); return r.eye[2] - r.origin[2]; };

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

/** every body the rules can frame: each species by its class outline (the fallback before its art is measured), and each
 *  measured sprite */
const EVERY = [
  ...SPECIES.map((sp) => { const an = anatomyOf(sp); return { id: sp.id, eye: an.eye.up, h: an.height, o: classOutline(bodyOf(sp, defaultRules.size).visualM) as Outline }; }),
  ...framedSpecies().map((id) => { const an = anatomyOf(SPECIES_BY_ID[id]); return { id: id + ' (measured)', eye: an.eye.up, h: an.height, o: spriteOutline(id)!.outline as Outline }; }),
];
const FEW = ['charmander', 'tynamo', 'diglett', 'azurill', 'hariyama', 'wailord'].map((id) => EVERY.find((b) => b.id === id + ' (measured)') ?? EVERY.find((b) => b.id === id)!);
/** a rig settled on a body at the view pitch `viewDeg` (deg below the horizon), nothing in the way */
function settled(b: { eye: number; h: number; o: Outline }, viewDeg: number) {
  const r = rigAt();
  r.update(frame(b.eye, b.h, null, { outline: b.o, lookPitch: (viewDeg - NEUTRAL) * D2R }));
  r.update(frame(b.eye, b.h, null, { outline: b.o }));
  return r;
}

test('at the starting angle the lens stands behind the body on its axis, over its head, and the view is the player\'s', () => {
  for (const b of EVERY) {
    const r = settled(b, NEUTRAL), F = r.x.frame;
    assert.ok(near(r.eye[0], r.origin[0], 1e-9) && r.shoulderUsed === 0, `${b.id}: ${r.eye[0]} m beside the axis`);
    assert.ok(r.eye[2] > r.origin[2] + 0.5, `${b.id}: behind`);
    assert.ok(near(r.viewPitch, NEUTRAL * D2R) && near(r.yaw, Math.PI));
    // the head the arm orbits stands under the crosshair: by the gap, or less for a body seen from farther away, never
    // by less than the highest pose is allowed
    const head = -subjectBox(r, [0, 0, 0], { l: 0, r: 0, t: r.cornerTop, b: 0 }, r.keepOut).top;
    assert.ok(head <= F.side + 0.02 && head >= Math.min(F.peak, F.side) - 0.02, `${b.id}: the head ${head}° under the crosshair`);
  }
});

test('looking down orbits the lens up over the head; looking up never takes it under the feet; the view stays the player\'s', () => {
  for (const b of FEW) {
    let last = -Infinity;
    for (const viewDeg of [-60, -30, -10, 0, 5, 11, 20, 35, 50, 65]) {
      const r = settled(b, viewDeg);
      assert.ok(near(r.viewPitch, viewDeg * D2R, 1e-9), `${b.id}: the view is ${viewDeg}°`);
      assert.ok(r.eye[1] >= last - 1e-9 && r.eye[1] > 0, `${b.id} looking ${viewDeg}° down: the lens at ${r.eye[1]} m, ${last} m before`);
      assert.ok(near(r.eye[0], r.origin[0], 1e-9), `${b.id}: on the axis`);
      last = r.eye[1];
    }
  }
});

test('pull-in: a wall behind brings the lens in at once, never within lensClear, and the view does not move for it', () => {
  const eye = 0.85, h = 1, r = rigAt(), open = openBack(eye, h);
  r.update(frame(eye, h, wallProbe(1.5)));
  assert.ok(open > 1.5 && r.eye[2] <= 1.5 - FRAMING.lensClear + 1e-9, `lens z ${r.eye[2]}`);
  assert.ok(r.pulled);
  assert.ok(near(r.viewPitch, NEUTRAL * D2R));
  // a wall at the body's back: the lens ends over the body, never past it
  const r2 = rigAt();
  r2.update(frame(eye, h, wallProbe(0.3)));
  assert.ok(near(r2.eye[2], r2.origin[2], 1e-9) && r2.eye[1] >= eye - 1e-9, `lens ${r2.eye}`);
});

test('pull-in comes in at obstacle.in m/s and hops only where the lens itself is blocked', () => {
  const r = rigAt(), eye = 0.85, h = 1;
  r.update(frame(eye, h, null));
  const e0 = [...r.eye], z0 = r.eye[2];
  // a wall cuts the arm in front of the lens (it does not reach the lens): the lens comes in at the capped speed
  r.moves = 0;
  r.update(frame(eye, h, { ...wallProbe(z0 - 0.2), near: () => false }));
  const moved = Math.hypot(r.eye[1] - e0[1], z0 - r.eye[2]);
  assert.ok(z0 - r.eye[2] > 0 && moved <= r.x.obstacle.in / 60 + 1e-6, `moved ${moved}`);
  assert.equal(r.moves & (RIG_MOVE.glide | RIG_MOVE.hop), RIG_MOVE.glide);
  // with the lens's own point blocked, it hops to what is free at once
  const r2 = rigAt();
  r2.update(frame(eye, h, null));
  r2.update(frame(eye, h, wallProbe(1.0)));
  assert.ok(r2.eye[2] <= 1.0 - FRAMING.lensClear + 1e-9, `hopped to ${r2.eye[2]}`);
  assert.ok(r2.moves & RIG_MOVE.hop);
});

test('pull-in eases back out only after obstacle.hold s of room, over about obstacle.out s', () => {
  const r = rigAt(), eye = 0.85, h = 1;
  r.update(frame(eye, h, wallProbe(1.2)));
  const inZ = r.eye[2];
  // the wall goes: nothing moves back before the hold
  let t = 0;
  while (t + 1 / 60 < r.x.obstacle.hold - 1e-9) { r.update(frame(eye, h, null)); t += 1 / 60; assert.ok(near(r.eye[2], inZ, 1e-9), `moved at ${t}`); }
  for (let k = 0; k < 15; k++) r.update(frame(eye, h, null));
  assert.ok(r.eye[2] > inZ + 0.05, 'it eases out once the hold is over');
  for (let k = 0; k < 240; k++) r.update(frame(eye, h, null));
  assert.ok(near(r.eye[2] - r.origin[2], openBack(eye, h), 1e-3), `out ${r.eye[2]}`);
});

test('the body goes see-through by the lens\'s distance to it: not at the camera\'s own distance, never all of it, and never less as the lens comes nearer', () => {
  const r = settled(FEW[0], NEUTRAL);
  assert.equal(r.ownFade(r.backWant), 0, 'solid at the camera\'s own distance');
  let last = 0;
  for (let gap = r.backWant; gap >= 0; gap -= 0.05) {
    const f = r.ownFade(gap);
    assert.ok(f >= last - 1e-12 && f <= 0.95, `${f} at ${gap} m`);
    last = f;
  }
  assert.ok(last > 0.75, `${last} at the body`);
});

test('an overhang pulls the origin down: the lens never starts inside or above a slab', () => {
  const P: RigProbe = { free: (_a, _b, _c, _d, _e, _f, len) => len, up: (_x, y, _z, len) => Math.min(len, 1.2 - y), near: () => false };
  const r = rigAt();
  r.update(frame(2.0, 2.3, P));
  assert.ok(near(r.origin[1], 1.2 - FRAMING.lensClear, 1e-9), `origin ${r.origin[1]}`);
});

test('locked to the Pokémon: with the smoothing dials off, over a jump, a hard landing and a shove the lens keeps its place against the feet on every frame', () => {
  for (const b of FEW) {
    const r = rigAt();
    // no support and no fall told to the rig: the rise in the air and the landing have their own tests (camera-rules)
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
      assert.ok(d < 1e-9, `${b.id}, frame ${k}: the lens is ${d} m off its place`);
      assert.ok(near(r.viewPitch, NEUTRAL * D2R) && near(r.yaw, Math.PI), 'the view is the player\'s own');
    }
  }
});

test('one rule frames every species; none asks for more distance than the maps are sized for', () => {
  assert.ok(EVERY.length > 200, `bodies ${EVERY.length}`);
  const [up, down] = lookPitchRange();
  for (const b of EVERY) {
    const far = cameraDistance(b.h);
    for (const viewDeg of [NEUTRAL + up, -30, -10, 0, 5, 11, 20, 35, 50, NEUTRAL + down]) {
      const r = settled(b, viewDeg), tag = `${b.id} looking ${viewDeg}°`;
      for (const v of [...r.eye, r.backWant, r.shoulderWant]) assert.ok(Number.isFinite(v), `${tag}: ${v}`);
      assert.ok(r.backWant > 0 && r.backWant <= far + 1e-9 && far <= FRAMING.farMax, `${tag}: distance ${r.backWant}, far bound ${far}`);
      assert.ok(Math.hypot(r.eye[0] - r.origin[0], r.eye[2] - r.origin[2]) <= FRAMING.farMax + 1e-9, `${tag}: farther out than the maps are sized for`);
    }
  }
  // and the generator's own figures did not move
  const c = cameraClearance();
  assert.ok(near(c.shortSide, 10.18, 0.005) && near(c.keepOut, 9.3, 1e-9) && near(c.ceiling, 3.66, 0.005), `clearances ${JSON.stringify(c)}`);
});

test('the camera is its data: other values, another camera; and no value can pass the far bound', () => {
  const b = EVERY.find((e) => e.id === 'charmander (measured)')!;
  const with_ = (over: Parameters<typeof shippedCamera>[0]) => { const r = rigAt(); r.x = shippedCamera(over); r.update(frame(b.eye, b.h, null, { outline: b.o })); return r; };
  const game = with_(() => {});
  assert.deepEqual(game.eye, settled(b, NEUTRAL).eye, 'the values as shipped are the game\'s camera');
  assert.ok(with_((x) => { x.frame.tall *= 1.5; }).backWant > game.backWant, 'more room behind, farther back');
  assert.ok(near(with_((x) => { x.frame.tall = 50; x.frame.k = 50; }).backWant, FRAMING.farMax, 1e-9), 'held at the far bound');
});

test('held in or easing back out, the lens never rests within the clearance of a solid beside the arm: it goes on out past it (F130)', () => {
  const eye = 0.85, h = 1, r = rigAt();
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
  assert.ok(near(r.eye[2] - r.origin[2], openBack(eye, h), 1e-3), `out ${r.eye[2]}`);
  // a view turned between frames (no time passes) is held to the same: the lens is moved off the corner at once
  const r2 = rigAt();
  r2.update(frame(eye, h, wallProbe(1.3)));
  assert.ok(r2.eye[2] > 0.8 && r2.eye[2] < 1.2, `held at ${r2.eye[2]}`);
  r2.update(frame(eye, h, corner, { dt: 0 }));
  assert.ok(!corner.near(r2.eye[0], r2.eye[1], r2.eye[2]), `the lens stayed at ${r2.eye[2]}`);
});

// X1b-1: on the 3D maps' own models (the 3D range and the shape test ground) on the 3D stack, in place of the tile range
// and the tile meadow through the tile adapter, on both engines
{
  test('on the 3D stack: across the range and the shape test ground, small to giant, at the starting angle and at level aim, no composed lens rests within its clearance (F130)', () => {
    for (const arena of ['range', 'shapeground']) {
      const ctx = createRun({ seed: 1, species: 'charmander', ruleOverrides: (arena === 'range' ? {} : { world: { map: arena, shapes: true } }) as never });
      try {
        const model = (ctx.world as unknown as MeshWorld).model;
        assert.equal(model.meta.id, arena);
        const W = new RigWorld(worldOf(ctx), new PropIndex(model));
        for (const id of ['tynamo', 'charmander', 'dugtrio', 'hariyama', 'wailord']) for (const lookDeg of [0, -NEUTRAL]) {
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
          assert.deepEqual(bad, [], `${arena}, ${id}, looking ${lookDeg + NEUTRAL}° down: lenses within the clearance`);
        }
      } finally { disposeRun(ctx); }
    }
  });
}

{
  test('rig world on the 3D range: what stops a shot stops the lens (a trunk, a cliff); leaves do not; a composed lens keeps its clearance', () => {
    const ctx = createRun({ seed: 1, species: 'charmander' });
    try {
      const model = (ctx.world as unknown as MeshWorld).model, props = new PropIndex(model), W = new RigWorld(worldOf(ctx), props);
      // toward a trunk box: from 3 m outside it, 0.25 m under its top (clear of the ground it stands in), toward its centre
      // (the trunk nearest the start)
      const boxes = model.colliders.filter((c) => c.role === 'trunk' && c.shape === 'box' && c.half[1] > 0.6);
      const tr = boxes.sort((a, b) => (a.shape === 'box' && b.shape === 'box' ? Math.hypot(a.centre[0], a.centre[2]) - Math.hypot(b.centre[0], b.centre[2]) : 0))[0];
      assert.ok(tr && tr.shape === 'box');
      if (tr.shape !== 'box') return;
      const [cx, cy, cz] = tr.centre, y = cy + tr.half[1] - 0.25, ox = cx - tr.half[0] - 3;
      const len = tr.half[0] * 2 + 3.5;
      const H = new RayHit();
      assert.ok(worldOf(ctx).raycast(ox, y, cz, 1, 0, 0, len, SK_WORLD, H, 0, 0, QF.tops) && H.t < 3.05, 'the trunk is solid to a plain ray');
      assert.ok(tr.blocksShots && W.ray(ox, y, cz, 1, 0, 0, len) <= H.t + 0.05, `the lens went through the trunk: ${W.ray(ox, y, cz, 1, 0, 0, len)}`);
      // into a cliff box: stopped at its face
      const cl = model.colliders.find((c) => c.role === 'cliff' && c.shape === 'box' && c.half[0] < 4 && c.half[2] < 4)!;
      if (cl && cl.shape === 'box') {
        const ex = cl.centre[0] - cl.half[0], sy = cl.centre[1];
        const t = W.ray(ex - 3, Math.min(sy, cl.centre[1] + cl.half[1] - 0.5), cl.centre[2], 1, 0, 0, 6);
        assert.ok(t <= 3 + 0.05, `cliff at ${t}`);
      }
      // the composed lens over a walk across the map keeps lensClear from every solid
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
