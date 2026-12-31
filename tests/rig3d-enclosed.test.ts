// Task CE (docs/tasks/CE.md; docs/RENDER3D.md "Enclosed places (task CE)"): the game's camera in enclosed places. The
// owner, on walk 2 of the shape test ground (2026-12-04): "When moving through enclosed spaces, the camera occasionally
// appears to jerk or move abruptly. [...] The camera should remain smooth and stable when navigating confined spaces."
// Each test rides the rig on a scripted track of scripts/lib/tightcases.ts enclosedCases (the page's frame, its probe
// and its view turned between frames, on a real mesh run) and holds two invariants on the runs named:
//   - no abrupt move: the lens moves at most JERK m in one frame against the same rig with nothing in the way, in the
//     view's own frame (so the body's own move, the view's turn and the stair smoothing are not counted; what is left is
//     what the world made the camera do);
//   - never behind a solid: no frame has a solid that stops the lens between the origin and the lens (props, which the
//     lens passes and the scene dissolves, excepted).
// Every run named failed one of them before CE (the numbers per run are in docs/RENDER3D.md "Enclosed places").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Rig3D, type RigProbe, type Rig3DFrame } from '../src/render/rig3d';
import { classOutline } from '../src/render/framing';
import { FRAMING } from '../src/rules/framing';
import { JERK, ceVariant, enclosedCases, measure, summarise, type CeVariant } from '../scripts/lib/tightcases';

const CASES = new Map(enclosedCases().map((c) => [c.id, c]));

function run(id: string, v: CeVariant, species: string) {
  const c = CASES.get(id);
  assert.ok(c, id);
  return summarise(measure(ceVariant(c, v), species));
}

function smooth(id: string, v: CeVariant, species: string, opt: { faded?: boolean } = {}) {
  const s = run(id, v, species), at = `${id}+${v}, ${species}`;
  assert.ok(s.maxRel <= JERK + 1e-9, `${at}: the lens moved ${s.maxRel.toFixed(2)} m in one frame against the unblocked camera (tick ${s.relAt})`);
  assert.equal(s.behindSolid, 0, `${at}: the lens behind a solid on ${s.behindSolid} frames`);
  if (opt.faded !== false) assert.equal(s.faded, 0, `${at}: the player's own Pokémon faded over half on ${s.faded} frames`);
  return s;
}

test('CE: walking into the tunnel and through it, the shoulder comes in smoothly at the mouth (was a 0.69 m hop, SH3)', () => {
  smooth('tunnel', 'walk', 'croconaw');
});

test('CE: walking up and down stairs between walls, the camera never hops (the shoulder judged by what the eye sees, F188)', () => {
  // was: the test ground's stair 1.28 m (Hariyama), the range's flight up 1.43 m (Hariyama), down 0.93 m (Tauros) and
  // 0.68 m (Charmander): a wall's face beginning beside the body hopped the shoulder in
  smooth('sg-stair', 'walk', 'hariyama');
  smooth('stairs-up', 'walk', 'hariyama');
  smooth('stairs-down', 'walk', 'tauros');
  smooth('stairs-down', 'walk', 'charmander');
});

test('CE: turning the view in enclosed places, the lens comes in smoothly and never rides behind a wall', () => {
  // was: the tunnel 1.33 m and 10 frames behind its wall, the test ground's stair 1.69 m, the range's flight down 1.01 m,
  // round rock-1 1.35 m (all Croconaw)
  smooth('tunnel', 'turn', 'croconaw', { faded: false });
  smooth('sg-stair', 'turn', 'croconaw');
  smooth('stairs-down', 'turn', 'croconaw');
  smooth('rock-side', 'turn', 'croconaw');
});

test('CE: dashing and flicking the view, the lens never glides along behind a solid that cut its arm', () => {
  // was: 8 frames behind the stair cheeks dashing up the range's flight (Tauros), 14 behind the tunnel's wall flicking
  // (Croconaw), 22 behind the terrain beside rock-1 dashing (Croconaw)
  for (const [id, v, sp] of [['stairs-up', 'dash', 'tauros'], ['tunnel', 'flick', 'croconaw'], ['rock-along-4.8', 'dash', 'croconaw']] as const) {
    const s = run(id, v, sp);
    assert.equal(s.behindSolid, 0, `${id}+${v}, ${sp}: the lens behind a solid on ${s.behindSolid} frames`);
  }
});

test('TW3-P: following a moving target through the tunnel and down the stairs, the camera stays calm', () => {
  // the owner, 2026-12-30: "Verify the fix while tracking a moving target through the tunnel and turning down the stairs.
  // [...] Check that I can follow the target without fighting the camera". Before (preset 9 as chosen): Croconaw in the
  // tunnel 4.25 m in a frame, the target thrown 12.3 degrees off the crosshair by the camera, 59 frames faded over half;
  // Charmander there 2.23 m and 4.2 degrees; down the stairs 2.26 m (Croconaw), 1.65 m (Charmander), 0.97 m (Tauros)
  for (const [id, sp] of [['tunnel', 'charmander'], ['tunnel', 'croconaw'], ['stairs-down', 'charmander'], ['stairs-down', 'croconaw'], ['stairs-down', 'tauros'], ['stairs-down', 'wailord']] as const) {
    const s = smooth(id, 'track', sp);
    assert.ok(s.maxPull <= 2.5, `${id}+track, ${sp}: the camera's own move took the target ${s.maxPull.toFixed(1)} degrees off the crosshair in one frame`);
  }
});

test('TW3-P: walking under a roof keeps the camera behind the Pokémon, lower, and the Pokémon whole', () => {
  // before: the lens came in 3.97 m at the tunnel's mouth and the Pokémon was faded over half on 54 frames
  for (const id of ['tunnel', 'bridge-under', 'arch-under']) smooth(id, 'walk', 'croconaw');
  const c = CASES.get('tunnel')!, inside = measure(c, 'croconaw').filter((r) => r.x > 7 && r.x < 10);
  assert.ok(inside.length > 10, 'the walk goes through the tunnel');
  assert.ok(Math.min(...inside.map((r) => r.dist)) > 3, `the lens stays behind it in the tunnel (nearest ${Math.min(...inside.map((r) => r.dist)).toFixed(2)} m)`);
});

test('TW3-P: tight spaces never turn, tilt or zoom the view', () => {
  // two rigs, the same input, one under a low roof with a wall coming: the views stay equal frame by frame
  const roof = 1.5, c = FRAMING.lensClear;
  const probe: RigProbe = {
    free(_x, oy, oz, _dx, dy, dz, len) { let l = len; if (dy > 1e-9) l = Math.min(l, (roof - c - oy) / dy); if (dz > 1e-9) l = Math.min(l, (6 - c - oz) / dz); return Math.max(0, l); },
    up: (_x, y, _z, len) => Math.min(len, roof - y),
    near: (_x, y, z) => y > roof - c + 1e-6 || z > 6 - c + 1e-6,
    sees: (_ox, _oy, _oz, _x, y, z) => y < roof && z < 6,
  };
  const a = new Rig3D(), b = new Rig3D();
  a.snapTo(0, 0, 0, Math.PI); b.snapTo(0, 0, 0, Math.PI);
  let lowest = 0;
  for (let t = 0; t < 180; t++) {
    const f = { dt: 1 / 60, x: 0, y: 0, z: t * 0.02, grounded: true, eye: 0.85, height: 1, outline: classOutline(0.8), lookYaw: 0.01 * Math.sin(t / 9), lookPitch: 0.003 * Math.cos(t / 7) };
    a.update({ ...f, probe }); b.update({ ...f, probe: null });
    const v = a.sample(16, 9), w = b.sample(16, 9);
    assert.deepEqual([v.yaw, v.viewPitch, v.fov, ...v.dir], [w.yaw, w.viewPitch, w.fov, ...w.dir], `frame ${t}: the view is the player's`);
    assert.ok(a.eye[1] <= roof - c + 1e-6, `frame ${t}: the lens is under the roof (${a.eye[1].toFixed(2)} m)`);
    lowest = Math.max(lowest, a.low);
  }
  assert.ok(lowest > 0.3, 'the arm went down under the roof');
});

test('CE: a lens whose capped point the eye cannot see does not glide there: it hops to a point the eye sees', () => {
  // a probe with one wall across the arm, 1 m behind the eye: the arm is free up to it, every point keeps its clearance,
  // and the eye sees only the points in front of it (RigProbe.sees)
  const zw = 1.0, c = FRAMING.lensClear;
  const probe: RigProbe = {
    free(_ox, _oy, oz, _dx, _dy, dz, len) { return dz > 1e-9 && oz < zw ? Math.max(0, Math.min(len, (zw - c - oz) / dz)) : len; },
    up: (_x, _y, _z, len) => len,
    near: () => false,
    sees: (_ox, _oy, _oz, _x, _y, z) => z < zw,
  };
  const frame = (p: RigProbe | null): Rig3DFrame => ({ dt: 1 / 60, x: 0, y: 0, z: 0, grounded: true, eye: 0.85, height: 1, outline: classOutline(0.8), lookYaw: 0, lookPitch: 0, probe: p });
  const r = new Rig3D();
  r.snapTo(0, 0, 0, Math.PI);
  r.update(frame(null));
  assert.ok(r.eye[2] > zw, `the lens starts behind where the wall will be (${r.eye[2].toFixed(2)})`);
  r.update(frame(probe));
  assert.ok(r.eye[2] < zw, `the wall appears: the lens is in front of it at once (${r.eye[2].toFixed(2)}), not gliding behind it`);
});
