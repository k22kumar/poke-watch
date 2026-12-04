// Gate classes A and C (docs/WORLDGEN3D.md Q12.4, Q22.3; task G1a): the hard gates of a finished WorldModel, measured
// with the game's own structures through the Probe (Q12.2). Never repaired (Q13.5). Classes B, D and E are G2a's.
//
//   A  reach and bounds   every station is reached, and left again, by each width group it declares, from the spawn,
//                         and refused by each it refuses (reach and return); a capability station is checked by its
//                         rule (a jump: the top within the jump's reach less the keep-away; a swim: a liquid at the
//                         station with a bank a body climbs out on) or reported as waiting for the task its mechanic
//                         is (owner, answer 2); every ramp and stairs link joins its two spaces for every group its
//                         width admits (planned links exist); no polygon of any group's navmesh is without a way back
//                         to the spawn (no pits, Q21.3)
//   C  budgets            the emitted counts against rules.gen.budgets (emit refuses a map over them; this reports)
import type { AuthoredMap, IRStation } from '../ir';
import type { WorldModel, Vec3 } from '../model';
import type { Probe } from '../probe';
import type { Rules } from '../../rules/defaults';
import { WIDTH_GROUPS, admitsWidth, groupOf, type Envelope, type WidthGroup } from '../../rules/envelope';
import type { EmitCounts } from './emit';

export interface GateResult {
  cls: 'A' | 'C';
  gate: string;
  where: string;
  ok: boolean;
  detail: string;
  /** a station whose mechanic does not exist yet: built and marked, checked when its task lands (answer 2) */
  waits?: string;
}

/** the capabilities whose rule class A knows (every other one waits for its mechanic's task) */
const KNOWN = new Set(['jump', 'swim']);

export function classA(map: AuthoredMap, M: WorldModel, P: Probe, E: Envelope, rules: Rules): GateResult[] {
  const out: GateResult[] = [];
  const push = (gate: string, where: string, ok: boolean, detail: string, waits?: string) => out.push({ cls: 'A', gate, where, ok, detail, waits });
  const spawnM = M.markers.find((m) => m.kind === 'spawn');
  if (!spawnM) { push('spawn', map.id, false, 'no spawn marker'); return out; }
  const home = spawnM.position as Vec3;
  const at = (st: IRStation): Vec3 => M.markers.find((m) => m.kind === 'station' && m.name === st.id)!.position as Vec3;
  const r = (x: number) => (x === Infinity ? '∞' : x.toFixed(1));
  // the jump's reach: the apex of a full jump (v² / 2g) less the keep-away (Q15.6)
  const apex = (rules.player.jumpVelocity * rules.player.jumpVelocity) / (2 * rules.player.gravity), reach = apex - E.keepAway;

  for (const st of map.ir.stations) {
    const p = at(st);
    for (const g of st.reach) {
      const there = P.route(g, home, p), back = P.route(g, p, home);
      push('reach', `${st.id}/${g}`, there < Infinity && back < Infinity, `there ${r(there)} m, back ${r(back)} m`);
    }
    for (const g of st.refuse ?? []) {
      const there = P.route(g, home, p);
      push('refuse', `${st.id}/${g}`, there === Infinity, there === Infinity ? 'refused' : `reached in ${r(there)} m`);
    }
    for (const cap of st.needs ?? []) {
      if (!KNOWN.has(cap)) {
        push('capability', `${st.id}/${cap}`, !!st.waits, st.waits ? `waits for ${st.waits}` : `no rule for '${cap}' and no task named`, st.waits);
        continue;
      }
      if (cap === 'jump') {
        // the station stands on a top a jump reaches from the floor around it, and every group walks back off it
        const top = P.support(p[0], p[1] + 0.01, p[2]);
        let ground = -Infinity;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let d = 1; d <= 12; d++) {
          const s = P.support(p[0] + dx * d, top + 0.01, p[2] + dz * d);
          if (s < top - 0.05) { ground = Math.max(ground, s); break; }
        }
        const rise = top - ground;
        push('jump', st.id, rise <= reach + 1e-9 && rise > 0, `top ${top.toFixed(3)} m over ${ground.toFixed(3)} m: ${rise.toFixed(3)} m, the jump reaches ${reach.toFixed(3)} m`);
        for (const g of WIDTH_GROUPS) { const back = P.route(g, p, home); push('return', `${st.id}/${g}`, back < Infinity, `back ${r(back)} m`); }
      } else {
        // a swim: in a liquid, with a bank a body climbs out onto (rules.hazards.climbOut over the surface)
        const lv = M.volumes.find((v) => v.kind === 'liquid' && p[0] > v.box.min[0] && p[0] < v.box.max[0] && p[2] > v.box.min[2] && p[2] < v.box.max[2]);
        if (!lv) { push('swim', st.id, false, 'no liquid at the station'); continue; }
        let bank = Infinity;
        const B = lv.box;
        for (const [x, z] of [[B.min[0] - 0.5, (B.min[2] + B.max[2]) / 2], [B.max[0] + 0.5, (B.min[2] + B.max[2]) / 2], [(B.min[0] + B.max[0]) / 2, B.min[2] - 0.5], [(B.min[0] + B.max[0]) / 2, B.max[2] + 0.5]]) {
          const s = P.support(x, lv.level! + 4, z);
          if (s > -Infinity && P.liquid(x, s - 1e-3, z) === 0) bank = Math.min(bank, s - lv.level!);
        }
        push('swim', st.id, bank <= rules.hazards.climbOut, `in ${lv.liquid ?? lv.element}; the lowest bank ${bank === Infinity ? 'none' : bank.toFixed(2) + ' m'} over the surface, a body climbs ${rules.hazards.climbOut} m`);
      }
    }
  }

  // planned links exist (Q1e): every ramp and stairs joins its spaces for the groups its width admits
  const spaceOf = new Map(map.ir.spaces.map((s) => [s.id, s]));
  const m = (c: number) => c / Math.round(1 / E.lattice);
  for (const l of map.ir.links) {
    if ((l.kind !== 'ramp' && l.kind !== 'stairs') || !l.rect || !l.rise) continue;
    const R = l.rect, ns = l.rise === 'n' || l.rise === 's', width = m(ns ? R.x1 - R.x0 : R.z1 - R.z0);
    const groups = [...new Set(admitsWidth(E, width).map((c) => groupOf(E, c)))];
    const cx = m((R.x0 + R.x1) / 2), cz = m((R.z0 + R.z1) / 2), half = m(ns ? R.z1 - R.z0 : R.x1 - R.x0) / 2 + 1.5;
    const dir = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[l.rise];
    const lo: Vec3 = [cx - dir[0] * half, m(spaceOf.get(l.a)!.floor), cz - dir[1] * half], hi: Vec3 = [cx + dir[0] * half, m(spaceOf.get(l.b)!.floor), cz + dir[1] * half];
    for (const g of groups) {
      const up = P.route(g, lo, hi), down = P.route(g, hi, lo);
      push('link', `${l.id}/${g}`, up < Infinity && down < Infinity, `up ${r(up)} m, down ${r(down)} m (${width.toFixed(2)} m wide)`);
    }
  }

  // no pits (Q21.3): every polygon of every group's navmesh has a way back to the spawn, but those inside a kill volume
  // (a lethal pit), those in a space only a future ability reaches (a waiting station's space: answer 2), and a group's
  // polygons in a space that refuses that group (Q7: a size-gated space no body of it enters)
  const kills = M.volumes.filter((v) => v.kind === 'kill').map((v) => v.box);
  const waiting = map.ir.spaces.filter((s) => map.ir.stations.some((st) => st.space === s.id && st.waits && !st.reach.length)).map((s) => s.rect);
  const inBox = (q: Vec3) => kills.some((b) => q[0] >= b.min[0] && q[0] <= b.max[0] && q[2] >= b.min[2] && q[2] <= b.max[2] && q[1] <= b.max[1] + 0.5);
  const inWaiting = (q: Vec3) => waiting.some((r) => q[0] >= m(r.x0) && q[0] <= m(r.x1) && q[2] >= m(r.z0) && q[2] <= m(r.z1));
  for (const g of WIDTH_GROUPS) {
    // a formed space (SH3) is one layer: only the polygons between its floor and its ceiling are in it
    const gated = map.ir.spaces.filter((s) => map.ir.stations.some((st) => st.space === s.id && st.refuse?.includes(g)));
    const inGated = (q: Vec3) => gated.some((s) => q[0] >= m(s.rect.x0) && q[0] <= m(s.rect.x1) && q[2] >= m(s.rect.z0) && q[2] <= m(s.rect.z1)
      && (!s.formed || (q[1] >= m(s.floor) - 0.5 && (s.ceiling === null || q[1] <= m(s.ceiling)))));
    const all = P.noReturn(g, home), stuck = all.filter((q) => !inBox(q) && !inWaiting(q) && !inGated(q)), exempt = all.length - stuck.length;
    push('pits', `${map.id}/${g}`, stuck.length === 0, (stuck.length ? `${stuck.length} polygons with no way back, e.g. (${stuck[0].map((v) => v.toFixed(1)).join(', ')})` : 'every polygon returns') + (exempt ? `; ${exempt} in a kill volume, a waiting station's space or a space that refuses the group` : ''));
  }
  return out;
}

export function classC(map: AuthoredMap, counts: EmitCounts, rules: Rules): GateResult[] {
  const B = rules.gen.budgets, out: GateResult[] = [];
  const row = (gate: string, n: number, cap: number, unit = '') => out.push({ cls: 'C', gate, where: map.id, ok: n <= cap, detail: `${Number.isInteger(n) ? n : n.toFixed(2)}${unit} of ${cap}${unit}` });
  row('colliders', counts.colliders, B.colliders);
  row('trimesh triangles', counts.trimeshTris, B.trimeshTris);
  row('off-mesh links', counts.links, B.links);
  row('render triangles', counts.renderTris, B.renderTris);
  row('plan x', counts.planX, B.plan, ' m'); row('plan z', counts.planZ, B.plan, ' m');
  row('vertical span', counts.span, B.span, ' m');
  row('model bytes', counts.bytes, B.bytes);
  return out;
}

export type { WidthGroup };
