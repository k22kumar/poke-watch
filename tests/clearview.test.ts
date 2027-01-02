// The clear crosshair (task CC, ROADMAP D78; docs/CAMERA.md "The clear crosshair"): every measured Pokémon and the made-up shapes of
// tests/fixtures/shapes.ts, with the drawn pictures as the judge (scripts/lib/cover.ts), not the body profile that the camera decides
// from. Rules only, never the start values (D22).
import './setup/physics';
import './setup/nav';
import test from 'node:test';
import assert from 'node:assert/strict';
import { AttackFade, BEHIND, FROM_BEHIND, MOTIONS, RING, SIDES, coverOfMotion, type Motion } from '../src/render/clearview';
import { OwnFade, spriteProfile, type Outline } from '../src/render/framing';
import { Renderer } from '../src/render/renderer';
import { Rig3D } from '../src/render/rig3d';
import { CAMERA, shippedCamera, type CameraValues } from '../src/rules/camera';
import { PROTOTYPE } from '../src/rules/heroes';
import { disposeRun } from '../src/sim/run';
import { reticleSize, reticleSvg } from '../src/ui/reticle';
import { covered, pokemonBody, restRig, type CoverBody, type View } from '../scripts/lib/cover';
import { attacksOf, coverRun, fades } from '../scripts/camcover';
import { framedSpecies } from '../scripts/lib/silhouette';
import { SHAPES, shapeBody, type Shape } from './fixtures/shapes';

const D2R = Math.PI / 180, LASTING = ['stand', 'move'] as const;
const shape = (n: string) => shapeBody(n, SHAPES[n]);
const ALL: CoverBody[] = [...framedSpecies().map(pokemonBody), ...Object.keys(SHAPES).map(shape)];
const clear = (over: Partial<CameraValues['clear']>) => shippedCamera((c) => { Object.assign(c.clear, over); });
const A = clear({ on: true }), EVERY = clear({ on: true, every: true });
const worst = (b: CoverBody, m: Motion, sides: readonly number[], r: Rig3D) => Math.max(...sides.map((s) => covered(b, m, s, r).share));
/** one frame of a body on level ground at (x, z) */
const frame = (rig: Rig3D, b: CoverBody, x = 0, z = 0, dt = 1 / 60, outline: Outline = b.outline) =>
  rig.update({ dt, x, y: 0, z, grounded: true, eye: b.eye, height: b.height, outline, lookYaw: 0, lookPitch: 0, probe: null, support: 0 });

test('the experiment ships off, and while it is off a body\'s motion changes nothing', () => {
  assert.ok(!CAMERA.clear.on && !CAMERA.clear.every && !CAMERA.clear.attacks);
  for (const x of [shippedCamera(), clear({ every: true, share: 0, most: 3 })]) for (const b of ALL) {
    const r = restRig(b, x), plain = restRig({ ...b, outline: { ...b.outline, profile: undefined } }, x);
    assert.deepEqual(r.eye, plain.eye, b.name);
    assert.ok(r.raised === 0 && !r.staysFaded(true) && !r.staysFaded(false), b.name);
  }
});

test('the ring the camera keeps clear is the ring on the screen', () => {
  const radius = Number(/<circle r="(\d+)"/.exec(reticleSvg('plain'))![1]), box = Number(/viewBox="-?\d+ -?\d+ (\d+)/.exec(reticleSvg('plain'))![1]), vh = Number(/([\d.]+)vh/.exec(reticleSize())![1]) / 100;
  const deg = Math.atan((radius / box) * vh * 2 * Math.tan((CAMERA.fov / 2) * D2R)) / D2R;
  assert.ok(Math.abs(deg - RING) < 0.01, `${deg}° on the screen, ${RING}° in the rule`);
});

test('a motion\'s covered share counts each pose by its time', () => {
  const t = (h: number) => [h, h, h, h], poses = Object.fromEntries(['idle', 'walk', 'attack', 'shoot', 'charge', 'hurt', 'faint', 'sleep'].map((s) => [s, { seconds: [0.1, 0.3], hit: 0.1, loops: s === 'idle', up: 0, tops: Array.from({ length: 8 }, () => [t(10), t(40)]) }]));
  const P = spriteProfile(poses as never, 0.05), v = { back: 4, up: 1.5 };
  assert.ok(Math.abs(coverOfMotion(P, 'stand', v, 0, SIDES) - 0.75) < 1e-9);
  assert.equal(coverOfMotion(P, 'stand', { back: 4, up: 3 }, 0, SIDES), 0, 'a line over both poses');
  for (const m of MOTIONS) for (const part of P.motion(m, v).parts) for (const r of part.sides) assert.ok(r.under.every((u, i) => i === 0 || (u > r.under[i - 1] && r.heights[i] >= r.heights[i - 1])) && r.under.at(-1) === 1, m);
});

for (const [name, x, sides] of [['from behind', A, FROM_BEHIND], ['every side', EVERY, SIDES]] as const)
  test(`${name}: neither standing nor moving covers the crosshair for over the allowed share, or the camera is at its limit and the body fades`, () => {
    const C = x.clear, tally = { rose: 0, limit: 0 };
    for (const b of ALL) {
      const r = restRig(b, x), off = restRig(b, shippedCamera());
      assert.ok(r.raised >= 0 && r.raised <= C.most + 1e-9, `${b.name}: ${r.raised} m`);
      assert.ok(Math.abs(r.eye[1] - off.eye[1] - r.raised) < 1e-9 && Math.abs(r.eye[2] - off.eye[2]) < 1e-9, `${b.name}: it moves only up`);
      for (const m of LASTING) {
        const s = worst(b, m, sides, r);
        if (r.staysFaded(m === 'move')) assert.ok(Math.abs(r.raised - C.most) < 1e-9, `${b.name}: fades at ${r.raised} m`);
        else assert.ok(s <= C.share + 1e-9, `${b.name}: ${m} covers the crosshair for ${s} of its time`);
      }
      // no body that leaves the crosshair clear is moved, and no body is moved farther than the ring needs. (A gap under a raised
      // part, with the crosshair in it, counts as body. The pictures are read at 80 points of the ring, so near a half they
      // may be a few points off.)
      const reach = (v: View) => Math.max(...LASTING.map((m) => Math.max(...sides.map((s) => covered(b, m, s, v, undefined, { part: 0.4, filled: true }).share))));
      if (r.raised > 0) assert.ok(reach(off) > C.share, `${b.name}: rises ${r.raised} m for ${reach(off)}`);
      if (r.raised > 0) tally.rose++;
      if (r.staysFaded(true) || r.staysFaded(false)) tally.limit++;
      if (r.raised > 0 && r.raised < C.most - 1e-6) {
        const ring = Math.hypot(r.eye[0], r.eye[2]) * Math.tan(RING * D2R), low = Math.min(r.raised, 2 * ring + 0.02);
        const under = reach({ eye: [r.eye[0], r.eye[1] - low, r.eye[2]], yaw: r.yaw, viewPitch: r.viewPitch });
        assert.ok(under > C.share, `${b.name}: ${low} m lower it still covers the crosshair for only ${under} of the time`);
      }
    }
    assert.ok(tally.rose > tally.limit && tally.limit > 0 && tally.rose < ALL.length / 2, JSON.stringify(tally));
  });

test('at the lowest values of the rows, a body that never covers the crosshair neither rises nor fades', () => {
  const none = clear({ on: true, every: true, attacks: true, share: 0, pose: 0 });
  let still = 0, calm = 0;
  for (const b of ALL) {
    const off = restRig(b, shippedCamera()), r = restRig(b, none), never = (m: Motion, sides: readonly number[], v: View, wind?: number) => sides.every((s) => covered(b, m, s, v, wind, { part: 0.4, filled: true }).share === 0);
    if (LASTING.every((m) => never(m, SIDES, off))) { still++; assert.ok(r.raised === 0 && !r.staysFaded(true) && !r.staysFaded(false), `${b.name}: rises ${r.raised} m for nothing`); }
    for (const m of ['attack', 'shoot', 'charge'] as const) if (never(m, [BEHIND], r, 0.1)) {
      const F = new AttackFade();
      F.start(r.attackCover(b.outline.profile, m, 0.1, 0.26), 0.36, 0.36, none.clear);
      calm++; assert.equal(F.left, 0, `${b.name}: ${m} fades for nothing`);
    }
  }
  assert.ok(still > ALL.length / 3 && calm > ALL.length, `${still} bodies, ${calm} attacks`);
});

test('every side never stands lower than from behind, and the made-up movers do what they were made for', () => {
  for (const b of ALL) assert.ok(restRig(b, EVERY).raised >= restRig(b, A).raised - 1e-4, b.name);
  const low = restRig(shape('stands low and moves high'), A), hop = restRig(shape('hops while it attacks'), A), past = restRig(shape('moves higher than the camera may rise'), A);
  assert.ok(low.raised > 0 && !low.staysFaded(true), 'it moves high: the camera rises and the body stays solid');
  assert.equal(hop.raised, 0, 'an attack never raises the camera');
  assert.ok(past.staysFaded(true) && !past.staysFaded(false), 'past the limit it fades while it moves, and not while it stands');
});

test('a start, a stop and a turn do not change the camera\'s height', () => {
  for (const b of [pokemonBody('salamence'), pokemonBody('graveler'), shape('stands low and moves high')]) {
    const rig = new Rig3D(), rest = restRig(b, EVERY).eye[1];
    rig.x = EVERY; rig.snapTo(0, 0, 0, 0);
    for (let i = 0, x = 0, z = 0; i < 240; i++) {
      const go = i % 80 < 50 ? 5 / 60 : 0;
      if (i % 160 < 80) z += go; else x += go;
      frame(rig, b, x, z);
      assert.ok(Math.abs(rig.eye[1] - rest) < 1e-9, `${b.name}: ${rig.eye[1]} m, not ${rest}`);
    }
  }
});

test('the switches act at once in the same run: the camera eases to its new height and back, with no hop', () => {
  const b = pokemonBody('graveler'), rig = new Rig3D(), x = shippedCamera();
  rig.x = x; rig.snapTo(0, 0, 0, 0); frame(rig, b);
  const today = rig.eye[1], settle = (most: number) => { let last = rig.eye[1]; for (let i = 0; i < 180; i++) { frame(rig, b); most = Math.max(most, Math.abs(rig.eye[1] - last)); last = rig.eye[1]; } return most; };
  for (const [on, every] of [[true, false], [true, true], [false, true], [false, false]]) {
    x.clear.on = on; x.clear.every = every;
    assert.ok(settle(0) < 0.03, 'a step of the lens in one frame');
    assert.ok(Math.abs(rig.eye[1] - restRig(b, clear({ on, every })).eye[1]) < 1e-3);
  }
  assert.equal(rig.eye[1], today, 'off again: exactly today\'s camera');
});

/** the whole Pokémon's see-through while an attack repeats `shots` times and for 3 s after, `every` s apart, each pose `shown` s long */
function play(cover: number, shown: number, every: number, C: CameraValues, fps: number, shots = 8): { t: number; v: number }[] {
  const F = new AttackFade(), own = new OwnFade(), out: { t: number; v: number }[] = [];
  let n = 0;
  for (let t = 0; t < (shots - 1) * every + 4; t += 1 / fps) {
    if (n < shots && t >= n * every - 1e-9) { F.start(cover, shown, every, C.clear); n++; }
    out.push({ t, v: own.step(null, 0, C.fade.strength, C.fade, 1 / fps, F.step(1 / fps, C.clear)) });
  }
  return out;
}
const B = clear({ attacks: true });

test('quick attacks that cover the crosshair fade the body once, and it stays so until they stop', () => {
  const C = B.clear, shown = 0.3;
  for (const fps of [30, 60, 144]) for (const every of [0.2, 0.59, shown + C.hold - 0.02]) {
    const V = play(C.pose + 0.1, shown, every, B, fps), end = 7 * every + shown, deep = Math.max(...V.map((q) => q.v));
    assert.ok(deep > 0.4, `${fps} fps, every ${every} s: ${deep}`);
    V.forEach((q, i) => {
      const back = V.find((p) => p.t >= q.t - 0.05 - 1e-9)!;
      assert.ok(Math.abs(q.v - back.v) < 0.2, `${fps} fps, every ${every} s: ${back.v} to ${q.v} at ${q.t}`);
      if (i && q.t > 1 && q.t < end) assert.ok(q.v >= V[i - 1].v - 1e-9, `it pulses at ${q.t}: ${V[i - 1].v} to ${q.v}`);
    });
    assert.equal(V.at(-1)!.v, 0, 'solid again after the last shot');
  }
});

test('a slow attack, a pose that does not cover the crosshair and a switched-off fade leave the body solid', () => {
  const C = B.clear, solid = (v: { v: number }[]) => assert.ok(v.every((q) => q.v === 0));
  solid(play(1, 0.3, 0.3 + C.hold + 0.02, B, 60));
  solid(play(C.pose, 0.3, 0.3, B, 60));
  solid(play(1, 0.3, 1e6, B, 60, 1));
  solid(play(1, 0.3, 0.3, A, 60));
});

test('a hit taken between two shots does not let the fade of a held attack drop', () => {
  const page = { sheets: new Map(), playerId: '', time: 0, pAnim: { state: 'hurt', until: 1 }, rig: { attackCover: () => 1, x: B }, attackFade: new AttackFade() };
  Renderer.prototype.playerAttack.call(page as never, 'bolt', 0.1, 0.5);
  assert.ok(page.attackFade.left > 0, 'the attack counts');
  assert.equal(page.pAnim.state, 'hurt', 'and the flinch plays on');
});

test('each switch works alone, and only an attack\'s own pose counts for the attack fade', () => {
  const hop = shape('hops while it attacks'), share = (r: Rig3D, b: CoverBody, m: Motion) => r.attackCover(b.outline.profile, m, 0.1, 0.26);
  const alone = restRig(hop, B);
  assert.equal(alone.raised, 0);
  assert.ok(share(alone, hop, 'attack') > B.clear.pose && share(alone, hop, 'shoot') > B.clear.pose && share(alone, hop, 'charge') === 0);
  for (const b of ALL) assert.deepEqual(restRig(b, B).eye, restRig(b, shippedCamera()).eye, `${b.name}: the attack fade moves no camera`);
  const hurt: Shape = { height: 1.2, at: (_, c) => [[0, c === 'hurt' ? 0.5 : 0, 1, 1.2]] }, h = shapeBody('jumps when it is hit', hurt), r = restRig(h, clear({ on: true, every: true, attacks: true }));
  assert.ok(worst(h, 'hurt', [BEHIND], r) > 0.9, 'being hit covers the crosshair');
  assert.ok(r.raised === 0 && !r.staysFaded(true) && !r.staysFaded(false) && (['attack', 'shoot', 'charge'] as const).every((m) => share(r, h, m) === 0), 'and changes nothing');
});

test('the playable Pokémon\'s own attacks: the fade starts for the quick ones that cover the crosshair on the screen, and for no other', () => {
  const x = clear({ on: true, attacks: true }), C = x.clear, seen = { fades: 0, slow: 0, off: 0 };
  for (const id of PROTOTYPE) {
    const b = pokemonBody(id), ctx = coverRun(id), rig = restRig(b, x);
    for (const a of attacksOf(ctx, b)) {
      const s = covered(b, a.clip, BEHIND, rig, a.wind), quick = a.every <= a.wind + a.rest + C.hold, on = fades(rig, b, a);
      assert.ok(a.wind > 0, `${id} ${a.key}: an attack without a wind-up is never told to the page in time`);
      if (on) { seen.fades++; assert.ok(quick && s.share > C.pose - 0.1, `${id} ${a.key}: fades, covers ${s.share}`); }
      else if (!quick) seen.slow++;
      else { seen.off++; assert.ok(s.share < C.pose + 0.1, `${id} ${a.key}: no fade, covers ${s.share}`); }
    }
    disposeRun(ctx);
  }
  assert.ok(seen.fades > 0 && seen.slow > seen.fades && seen.off > seen.fades, JSON.stringify(seen));
});
