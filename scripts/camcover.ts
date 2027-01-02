// How long a character covers the crosshair, and what the clear crosshair does about it (task CC; docs/CAMERA.md "The clear
// crosshair"). It looks at the drawn pictures through the real camera (scripts/lib/cover.ts), not at the body profile that the
// camera decides from. A diagnostic, never a gate: tests/clearview.test.ts holds the rules.
// usage: npx tsx scripts/camcover.ts [--species a,b|pro|all] [--cam k:v,…] [--strafe id] [--summary]
//   --cam      compares today's camera with that one alone (default: today, switch A, switch A with every side; each with switch B)
//   --strafe   the strafing table of that Pokémon alone (default graveler, after the other tables)
//   --summary  leaves out the lines per Pokémon
// "Covered": over half of the crosshair's ring is behind the body. A motion covers the crosshair when that is so for over a
// tenth of its time. Attacks are seen from behind, because an attacking Pokémon turns to the aim.
import '../tests/setup/physics';
import '../tests/setup/nav';
import { CAST_CLIP, attackTimes, clipLength, dirIndex, frameAt, type AnimState } from '../src/assets/art';
import { overlayReach } from '../src/assets/measure';
import { RANGE } from '../src/mods';
import { AttackFade, BEHIND, FROM_BEHIND, SIDES, type Motion } from '../src/render/clearview';
import { Rig3D } from '../src/render/rig3d';
import { applyCameraValues, cameraValuesFrom, shippedCamera, type CameraValues } from '../src/rules/camera';
import { PROTOTYPE } from '../src/rules/heroes';
import { slotSpec } from '../src/sim/moves';
import { createRun, disposeRun, step } from '../src/sim/run';
import { NO_INPUT, type InputFrame, type SimContext } from '../src/sim/types';
import { testMap } from '../tests/fixtures/testmaps';
import { SHAPES, shapeBody } from '../tests/fixtures/shapes';
import { COVERED, covered, pokemonBody, restRig, ringCover, type CoverBody } from './lib/cover';
import { framedSpecies } from './lib/silhouette';

const SHARE = 0.1;
const MAP = testMap([], 24);
export const coverRun = (id: string): SimContext => createRun({ mode: RANGE, seed: 1, species: id, targets: { id: 'none', targets: [] }, ruleOverrides: { world: { map: MAP } } } as never);

/** one attack of a kit, as the page shows it: the clip, the seconds to its hit and after it, and the seconds to the next one */
export interface Shown { key: string; clip: Motion; wind: number; rest: number; every: number }
export function attacksOf(ctx: SimContext, b: CoverBody): Shown[] {
  return ctx.player.moves.map((_, i) => {
    const s = slotSpec(ctx, i), clip = (CAST_CLIP[s.archetype] ?? 'attack') as Motion;
    return { key: s.key, clip, wind: ctx.rules.feel.windup[s.archetype] ?? 0, rest: attackTimes(b.clips[clip as AnimState]).rest, every: s.cd };
  });
}
/** does the attack start the fade of switch B? (from the camera's own profile, as the page decides it) */
export function fades(rig: Rig3D, b: CoverBody, a: Shown): boolean {
  const F = new AttackFade();
  F.start(rig.attackCover(b.outline.profile, a.clip, a.wind, a.rest), a.wind + a.rest, a.every, rig.x.clear);
  return F.left > 0;
}

/** the ring while the real sim moves a body over open ground for `secs`, the view held still: the share of the time it is covered and the
 *  longest stretch of it (s) */
export function strafe(ctx: SimContext, b: CoverBody, x: CameraValues, go: Partial<InputFrame>, secs = 6): { share: number; longest: number; lens: number } {
  const P = ctx.player, rig = new Rig3D(), walk = (clipLength(b.clips.walk) / Math.max(1, b.clips.walk.durations.length)) * 1.6;
  P.x = P.px = 0; P.z = P.pz = 0; P.vx = P.vz = P.vy = 0; P.facing = 0; P.animT = 0;
  for (let i = 0; i < 30; i++) step(ctx, { ...NO_INPUT, jumpPressed: false });
  rig.x = x; rig.snapTo(P.x, P.y, P.z, 0);
  let on = 0, run = 0, longest = 0;
  for (let i = 0; i < secs * 60; i++) {
    step(ctx, { ...NO_INPUT, jumpPressed: false, ...go });
    rig.update({ dt: 1 / 60, x: P.x, y: P.y, z: P.z, grounded: P.grounded, eye: b.eye, height: b.height, outline: b.outline, lookYaw: 0, lookPitch: 0, probe: null, support: P.y });
    const c = b.clips[P.moving ? 'walk' : 'idle'], row = c.frames[dirIndex(P.facing - (rig.yaw - Math.PI))] ?? c.frames[0], f = row[Math.min(frameAt(c, P.moving ? P.animT * walk : i / 60), row.length - 1)];
    const hit = ringCover(b, f, overlayReach(c).y, { eye: [rig.eye[0] - P.x, rig.eye[1] - P.y, rig.eye[2] - P.z], yaw: rig.yaw, viewPitch: rig.viewPitch }) > COVERED;
    run = hit ? run + 1 / 60 : 0; if (hit) on++; longest = Math.max(longest, run);
  }
  return { share: on / (secs * 60), longest, lens: rig.eye[1] - P.y };
}

/** how high a wall halfway to an enemy may be for the lens to see the middle of it over the wall (m): the enemy 1 m tall, 10 m ahead */
export const seesOver = (rig: { eye: readonly number[] }): number => { const D = Math.hypot(rig.eye[0], rig.eye[2]), y = rig.eye[1]; return y + ((0.5 - y) * (5 + D)) / (10 + D); };
export const VERSIONS: Record<string, CameraValues> = {
  today: shippedCamera(),
  'A, from behind': shippedCamera((c) => { c.clear.on = c.clear.attacks = true; }),
  'A, every side': shippedCamera((c) => { c.clear.on = c.clear.every = c.clear.attacks = true; }),
};

if (process.argv[1]?.endsWith('camcover.ts')) {
  const argv = process.argv.slice(2), flag = (k: string) => (argv.includes(k) ? argv[argv.lastIndexOf(k) + 1] : undefined);
  const pc = (v: number) => `${Math.round(100 * v)}%`, m2 = (v: number) => v.toFixed(2), table = (rows: string[][]) => {
    const w = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
    for (const r of rows) console.log(r.map((c, i) => (i ? c.padStart(w[i]) : c.padEnd(w[0]))).join('  '));
  };
  const versions = flag('--cam') ? { today: VERSIONS.today, [flag('--cam')!]: shippedCamera((c) => applyCameraValues(cameraValuesFrom(flag('--cam')!), c)) } : VERSIONS;
  const strafer = flag('--strafe'), which = flag('--species') ?? 'pro', listed = which === 'pro' ? [...PROTOTYPE] : which === 'all' ? framedSpecies() : which.split(',');
  const most = (b: CoverBody, m: Motion, S: readonly number[], r: Rig3D) => Math.max(...S.map((s) => covered(b, m, s, r).share));
  if (!strafer || argv.includes('--species')) {
    const all = framedSpecies().map(pokemonBody), sets: [string, CoverBody[]][] = [['playable', all.filter((b) => PROTOTYPE.includes(b.name))], ['all measured', all], ['made-up shapes', Object.keys(SHAPES).map((n) => shapeBody(n, SHAPES[n]))]];
    console.log(`Covered: for over ${pc(SHARE)} of the time. Limit: the camera may not rise far enough, so the whole body stays see-through while it stands or moves\n`);
    const rows = [['', 'bodies', 'stand', 'move', 'any side', 'rise', 'over 0.25 m', 'most', 'limit', 'covered and solid', 'see over 0.9 m', '1.2 m']];
    for (const [set, B] of sets) for (const [v, x] of Object.entries(versions)) {
      const R = B.map((b) => { const r = restRig(b, x), S = x.clear.every ? SIDES : FROM_BEHIND; return { b, r, stand: most(b, 'stand', FROM_BEHIND, r) > SHARE, move: most(b, 'move', FROM_BEHIND, r) > SHARE, side: Math.max(most(b, 'stand', SIDES, r), most(b, 'move', SIDES, r)) > SHARE,
        solid: (most(b, 'stand', S, r) > SHARE && !r.staysFaded(false)) || (most(b, 'move', S, r) > SHARE && !r.staysFaded(true)) }; });
      const n = (f: (q: (typeof R)[number]) => boolean) => String(R.filter(f).length), top = R.reduce((a, q) => (q.r.raised > a.r.raised ? q : a));
      rows.push([`${set}: ${v}`, String(B.length), n((q) => q.stand), n((q) => q.move), n((q) => q.side), n((q) => q.r.raised > 0.02), n((q) => q.r.raised > 0.25), top.r.raised ? `${top.b.name} ${m2(top.r.raised)}` : '-', n((q) => q.r.staysFaded(false) || q.r.staysFaded(true)), n((q) => q.solid), n((q) => seesOver(q.r) > 0.9), n((q) => seesOver(q.r) > 1.2)]);
    }
    table(rows);
    if (!argv.includes('--summary')) {
      console.log('\nPer Pokémon: the lens height (m), its rise, the largest wall it sees over, and the share of the time the crosshair is covered: standing and moving from behind, the same from the worst side,\nbeing hit, and each attack as s covered / s shown, every s (F: its fade starts with "Fade during quick attacks" on)');
      const lines = [['', 'version', 'lens', 'rise', 'sees over', 'stand', 'move', 'stand, any', 'move, any', 'hurt', 'attacks']];
      const add = (b: CoverBody, A: Shown[]) => { for (const [v, x] of Object.entries(versions)) {
        const r = restRig(b, x), on = shippedCamera((c) => { Object.assign(c, structuredClone(x)); c.clear.attacks = true; }), rf = restRig(b, on);
        lines.push([b.name, v, m2(r.eye[1]), m2(r.raised), m2(seesOver(r)), pc(most(b, 'stand', FROM_BEHIND, r)), pc(most(b, 'move', FROM_BEHIND, r)), pc(most(b, 'stand', SIDES, r)), pc(most(b, 'move', SIDES, r)), pc(covered(b, 'hurt', BEHIND, r).share),
          A.map((a) => { const c = covered(b, a.clip, BEHIND, r, a.wind); return `${a.key} ${m2(c.secs)}/${m2(c.of)}${a.every < Infinity ? ` every ${m2(a.every)}` : ''}${fades(rf, b, a) ? ' F' : ''}`; }).join(', ')]);
      } };
      for (const id of listed) { const b = pokemonBody(id), ctx = coverRun(id); add(b, attacksOf(ctx, b)); disposeRun(ctx); }
      for (const b of sets[2][1]) add(b, (['attack', 'shoot', 'charge'] as const).map((clip) => ({ key: clip, clip, wind: 0.1, rest: attackTimes(b.clips[clip]).rest, every: Infinity })));
      table(lines);
    }
  }
  const id = strafer ?? 'graveler', b = pokemonBody(id), ctx = coverRun(id);
  console.log(`\n${id} moves for 6 s without attacking, the view held still: how long the crosshair is covered (the longest stretch)`);
  const rows = [['', 'lens (m)', 'strafes left', 'strafes right', 'backs off', 'goes ahead']];
  for (const [v, x] of Object.entries(versions)) {
    const q = [{ mx: -1 }, { mx: 1 }, { mz: -1 }, { mz: 1 }].map((go) => strafe(ctx, b, x, go));
    rows.push([v, m2(q[0].lens), ...q.map((r) => `${pc(r.share)} (${m2(r.longest)} s)`)]);
  }
  table(rows); disposeRun(ctx);
}
