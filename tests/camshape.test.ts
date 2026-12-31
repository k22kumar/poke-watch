// The game's camera on bodies nobody drew for it (docs/CAMERA.md "The game's camera"; docs/tasks/TW3.md "Lower, and a soft circle"): every measured
// Pokémon and the made-up shapes of tests/fixtures/shapes.ts. Rules only, never the tuned numbers (D22): what must hold
// for a body added tomorrow. And the own Pokémon's see-through: that nothing in it can flash.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Rig3D } from '../src/render/rig3d';
import { OwnFade, cardOf, crownAt, subjectBox, zoneFade, type CrosshairZone, type Outline, type SubjectBox } from '../src/render/framing';
import { shippedCamera, type CameraValues } from '../src/rules/camera';
import { FRAMING } from '../src/rules/framing';
import { anatomyOf } from '../src/rules/anatomy';
import { SPECIES_BY_ID } from '../src/rules/species';
import { framedSpecies, spriteOutline } from '../scripts/lib/silhouette';
import { SHAPES, measureShape, type Shape } from './fixtures/shapes';

const R2D = 180 / Math.PI;
/** the lens stands over the highest pose instead of the typical head (`crown` 0, `level` 0): what the crown rule is for */
const overHighest = (): CameraValues => shippedCamera((c) => { c.frame.crown = 0; c.frame.level = 0; });
interface Body { name: string; outline: Outline; height: number; eye: number }
const shape = (name: string, scale = 1, s: Shape = SHAPES[name]): Body => ({ name: `${name} × ${scale}`, outline: measureShape(s, scale), height: s.height * scale, eye: 0.75 * s.height * scale });
/** the camera at rest behind a body on open ground, the view turned `pitch` degrees down */
function rest(b: Body, x: CameraValues, pitch = 0): Rig3D {
  const rig = new Rig3D();
  rig.x = x; rig.snapTo(0, 0, 0, 0); rig.look(0, pitch / R2D);
  rig.update({ dt: 1 / 60, x: 0, y: 0, z: 0, grounded: true, eye: b.eye, height: b.height, outline: b.outline, lookYaw: 0, lookPitch: 0, probe: null, support: 0 });
  return rig;
}
const crown = (b: Body, x: CameraValues) => crownAt(b.outline.body, x.frame.crown);
/** how far under the crosshair (deg) the point `t` m up the middle of the picture stands */
const under = (rig: Rig3D, t: number) => -subjectBox(rig, [0, 0, 0], { l: 0, r: 0, t, b: 0 }, rig.keepOut).top;
const POKEMON: Body[] = framedSpecies().map((id) => { const an = anatomyOf(SPECIES_BY_ID[id], undefined); return { name: id, outline: spriteOutline(id)!.outline, height: an.height, eye: an.eye.up }; });
const ALL = [...POKEMON, ...Object.keys(SHAPES).map((n) => shape(n))];

test('the crown is measured for every body, and stands no higher than its highest pose', () => {
  for (const b of ALL) {
    const B = b.outline.body;
    assert.equal(B.crown?.length, 11, b.name);
    B.crown!.forEach((v, i) => assert.ok(v >= 0 && v <= B.peak + 1e-9 && (i === 0 || v >= B.crown![i - 1]), `${b.name}: ${B.crown}`));
  }
  assert.equal(crownAt({ height: 1, width: 1, peak: 1.3, drop: 0 }, 0.5), 1.3, 'not measured: the highest pose');
});

test('every body, real or made up, stands its typical head clear under the crosshair, and fits the camera\'s limits', () => {
  const x = shippedCamera();
  for (const b of ALL) {
    const rig = rest(b, x), gap = under(rig, crown(b, x));
    assert.ok(rig.eye.every(Number.isFinite), b.name);
    // (a card seen steeply also leans back, which brings a very tall one a little nearer)
    assert.ok(gap > 0.8 * Math.min(x.frame.peak, x.frame.side) && gap < x.frame.side + 0.05, `${b.name}: ${gap}°`);
    assert.ok(rig.backWant > 0 && rig.backWant <= FRAMING.farMax + 1e-9, `${b.name}: ${rig.backWant} m`);
  }
});

test('what happens in one frame, or beside the head, does not lift the camera', () => {
  const x = shippedCamera(), before = overHighest(), plain = (name: string): Body => shape('plain', 1, { height: SHAPES[name].height, at: () => [[0, 0, 2, 2.5]] });
  for (const name of ['one arm raised for one frame', 'an antenna at the side']) {
    // the camera over the highest pose stands higher for the same body, by much of what is raised
    const lifted = rest(shape(name), before).eye[1] - rest(plain(name), before).eye[1], now = rest(shape(name), x).eye[1] - rest(plain(name), x).eye[1];
    assert.ok(lifted > 0.3, `${name}: ${lifted}`);
    assert.ok(Math.abs(now) < 0.35 * lifted, `${name}: ${now} m for ${lifted}`);
  }
});

test('the camera\'s height over the head grows with the body, but by less than its distance, and never by a jump', () => {
  const x = shippedCamera();
  for (const name of Object.keys(SHAPES)) {
    let last: { over: number; back: number; eye: number } | null = null;
    for (let scale = 0.1; scale < 6; scale *= 1.02) {
      const b = shape(name, scale), rig = rest(b, x), now = { over: rig.eye[1] - crown(b, x), back: rig.backWant, eye: rig.eye[1] };
      if (last) {
        assert.ok(now.eye > last.eye - 1e-9 && now.eye < last.eye * 1.05, `${b.name}: the lens from ${last.eye} to ${now.eye} m for a body 2 % bigger`);
        // (at the maps' longest distance only the body grows)
        if (now.back > last.back && now.back < 8.9) assert.ok(now.over / last.over < (now.back / last.back) * 1.02, `${b.name}: ${last.over} to ${now.over} m over the head, ${last.back} to ${now.back} m away`);
      }
      last = now;
    }
  }
});

test('soft circle: clearest in the middle, solid outside, and smooth between: a texel that moves a little changes a little', () => {
  for (const Z of [{ inner: 1, outer: 4, clear: 0.8 }, { inner: 6, outer: 9, clear: 1 }, { inner: 0, outer: 12, clear: 0.5 }, { inner: 5, outer: 3, clear: 0.8 }] as CrosshairZone[]) {
    assert.equal(zoneFade(0, Z), Z.clear);
    assert.equal(zoneFade(Math.max(Z.outer, Z.inner) + 0.2, Z), 0);
    for (let d = 0; d < 20; d += 0.02) assert.ok(zoneFade(d + 0.02, Z) <= zoneFade(d, Z) + 1e-12, `${d}°`);
  }
  const Z = { inner: 1, outer: 4, clear: 0.8 };
  for (let d = 0; d < 6; d += 0.05) assert.ok(zoneFade(d, Z) - zoneFade(d + 0.05, Z) < 0.03, `${d}°`);
});

test('soft circle: a pose or a wall that comes and goes every few frames never flashes the picture', () => {
  const box = (top: number): SubjectBox => ({ left: -10, right: 10, top, bottom: -20, dist: 4, depth: top + 3 });
  const F = { zone: true, open: 5, ease: 0.15 };
  for (const dt of [1 / 30, 1 / 60, 1 / 144]) for (const every of [1, 3, 8]) {
    const f = new OwnFade(), old = new OwnFade();
    let most = 0, wide = 0, flash = 0, w0 = 0, o0 = 0, old0 = 0;
    for (let k = 0; k < 400; k++) {
      const on = Math.floor(k / every) % 2 === 0, b = box(on ? 6 : -8);
      f.step(b, on ? 0.75 : 0, 0.8, F, dt); old.step(b, 0, 1, { ...F, zone: false }, dt);
      if (k) { most = Math.max(most, Math.abs(f.whole - w0)); wide = Math.max(wide, Math.abs(f.open - o0)); flash = Math.max(flash, Math.abs(old.whole - old0)); }
      w0 = f.whole; o0 = f.open; old0 = old.whole;
    }
    assert.ok(most < 0.75 * (1 - Math.exp(-dt / F.ease)) + 1e-9 && wide < F.open * (1 - Math.exp(-dt / F.ease)) + 1e-9, `${1 / dt} fps, every ${every}: ${most}, ${wide}°`);
    if (every === 8) assert.ok(flash > 2 * most, `the rule before changes by ${flash} in a frame, this one by ${most}`);
  }
  // clear again: the picture is wholly solid, not nearly
  const f = new OwnFade();
  for (let k = 0; k < 30; k++) f.step(box(6), 0.75, 0.8, F, 1 / 60);
  for (let k = 0; k < 120; k++) f.step(box(-8), 0, 0.8, F, 1 / 60);
  assert.equal(f.whole, 0);
  assert.ok(f.open < 0.01);
});

test('soft circle: standing over the crosshair never makes the whole picture see-through, for any body', () => {
  const x = shippedCamera();
  for (const b of ALL) {
    const rig = rest(b, { ...x, height: -0.4 }), f = new OwnFade(), B = b.outline;
    for (let k = 0; k < 10; k++) f.step(subjectBox(rig, [0, 0, 0], { l: B.left, r: B.right, t: B.top, b: B.drop ?? 0 }, rig.keepOut), 0, x.fade.strength, x.fade, 1 / 60);
    assert.equal(f.whole, 0, b.name);
    assert.ok(rig.zone(f.open)!.outer <= x.fade.outer + x.fade.open, b.name);
  }
});

test('soft circle off: the whole picture goes see-through at once over the crosshair, and comes back over a quarter of a second', () => {
  const o = spriteOutline('charmander')!, box = subjectBox({ eye: [0, 0.6, -2], yaw: 0, viewPitch: 0 }, [0, 0, 0], cardOf(o.silhouette.body, o.scale), { side: 7, below: 3 });
  const f = new OwnFade(), F = { zone: false, open: 5, ease: 0.15 };
  assert.ok(f.step(box, 0, 1, F, 1 / 60) >= 0.5);
  const at = f.whole;
  assert.ok(Math.abs(f.step(null, 0, 1, F, 0.05) - (at - 0.2)) < 1e-9);
});
