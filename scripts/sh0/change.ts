// SPIKE SH0 (docs/tasks/SH0.md scope 3, 7): what one object's run-time change costs. On the rockfield (212 hulls, 128 m)
// and the range, one rock is moved 1.5 m, turned 30°, reshaped (scaled 0.7) and removed; for each: the physics swap
// (Rapier remove + create + broad-phase step, the 64-bit mesh), the navmesh's touched tiles (NavWorld.replace: the whole
// soup rebuilt, then only the tiles reading the old and new plan rectangles), and, apart, the soup alone and the tile
// rebuild alone. Against: the whole map's navmesh build. The obstacle path (a box obstacle and update()) beside it.
// Measurements, not gates. usage: npx tsx scripts/sh0/change.ts [map]
import '../../tests/setup/physics';
import '../../tests/setup/nav';
import { defaultRules } from '../../src/rules/defaults';
import { generateAuthored } from '../../src/world/gen';
import { AUTHORED_MAPS } from '../../src/rules/maps/range';
import { NavWorld, navConfig } from '../../src/nav/world';
import { NavSoup } from '../../src/nav/build';
import { PhysicsWorld } from '../../src/physics/world';
import type { Collider, HullCollider, WorldModel } from '../../src/world/model';

const id = process.argv[2] ?? 'rockfield';
if (process.argv[3]) (defaultRules.nav as { tileSize: number }).tileSize = Number(process.argv[3]);
const M = generateAuthored(AUTHORED_MAPS[id], defaultRules).model;
const now = () => performance.now();
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const fmt = (a: number[]) => `median ${med(a).toFixed(2)} ms, max ${Math.max(...a).toFixed(2)} ms`;

// the object: the first solid part (hull) or a box prop, nearest the plan point (6, 6) (inside a tile) and (12.8, 12.8)
// relative to the map's min corner (on a tile corner: four tiles)
const tile = defaultRules.nav.tileSize * defaultRules.nav.cs;
const pick = (px: number, pz: number): number => {
  let best = -1, bd = Infinity;
  M.colliders.forEach((c, i) => {
    if (!(c.shape === 'hull' || (c.shape === "box" && c.half[1] < 1.2 && c.half[1] > 0.3 && Math.max(c.half[0], c.half[2]) < 1.5))) return;
    const [x, z] = centre(c), d = Math.hypot(x - px, z - pz);
    if (d < bd) { bd = d; best = i; }
  });
  return best;
};
function centre(c: Collider): [number, number] {
  if (c.shape === 'box') return [c.centre[0], c.centre[2]];
  const P = c.positions; let x = 0, z = 0; for (let v = 0; v < P.length; v += 3) { x += P[v]; z += P[v + 2]; } return [x / (P.length / 3), z / (P.length / 3)];
}
function rectOf(c: Collider) {
  if (c.shape === 'box') { const r = Math.hypot(c.half[0], c.half[2]); return { x0: c.centre[0] - r, z0: c.centre[2] - r, x1: c.centre[0] + r, z1: c.centre[2] + r }; }
  const P = c.positions; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let v = 0; v < P.length; v += 3) { x0 = Math.min(x0, P[v]); x1 = Math.max(x1, P[v]); z0 = Math.min(z0, P[v + 2]); z1 = Math.max(z1, P[v + 2]); }
  return { x0, z0, x1, z1 };
}
/** the collider changed: moved (dx), turned (yaw about its centre), scaled about its centre and base */
function changed(c: Collider, dx: number, yaw: number, scale: number): Collider {
  const [cx, cz] = centre(c), cs = Math.cos(yaw), sn = Math.sin(yaw);
  if (c.shape === 'box') return { ...c, centre: [c.centre[0] + dx, c.centre[1] - c.half[1] + c.half[1] * scale, c.centre[2]], half: [c.half[0] * scale, c.half[1] * scale, c.half[2] * scale], yaw: c.yaw + yaw };
  const P = Float32Array.from(c.positions);
  let y0 = Infinity; for (let v = 1; v < P.length; v += 3) y0 = Math.min(y0, P[v]);
  for (let v = 0; v < P.length; v += 3) {
    const x = (P[v] - cx) * scale, z = (P[v + 2] - cz) * scale;
    P[v] = cx + dx + x * cs - z * sn; P[v + 2] = cz + x * sn + z * cs; P[v + 1] = y0 + (P[v + 1] - y0) * scale;
  }
  return { ...(c as HullCollider), positions: P };
}

const t0 = now(), N = NavWorld.build(M, defaultRules), full = now() - t0;
const P = PhysicsWorld.build(M);
const cfg = navConfig(defaultRules);
console.log(`${id}: ${M.colliders.length} colliders; tile ${tile} m; whole navmesh build (3 groups) ${full.toFixed(0)} ms`);
const soupT: number[] = [];
for (let k = 0; k < 5; k++) { const s0 = now(), S = new NavSoup(M, cfg.inset); soupT.push(now() - s0); S.dispose(); }
console.log(`  the whole soup alone (NavSoup): ${fmt(soupT)}`);
const minX = M.bounds.min[0], minZ = M.bounds.min[2];
for (const [where, px, pz] of [['inside a tile', minX + 0.5 * tile + 6.4 * 0, minZ + 0.5 * tile], ['on a tile corner', minX + tile, minZ + tile]] as [string, number, number][]) {
  const i = pick(px, pz);
  if (i < 0) { console.log(`  ${where}: no object`); continue; }
  const base = M.colliders[i];
  console.log(`  the object ${where}: collider ${i} (${base.shape}) at (${centre(base).map((v) => v.toFixed(1)).join(', ')})`);
  for (const [kind, dx, yaw, sc] of [['move 1.5 m', 1.5, 0, 1], ['turn 30°', 0, Math.PI / 6, 1], ['reshape ×0.7', 0, 0, 0.7], ['remove', 0, 0, 0]] as [string, number, number, number][]) {
    const phys: number[] = [], nav: number[] = []; let tiles = 0;
    for (let k = 0; k < 7; k++) {
      const next = sc === 0 ? null : changed(base, dx, yaw, sc);
      const cols = M.colliders.slice();
      if (next) cols[i] = next; else cols.splice(i, 1);
      const M2: WorldModel = { ...M, colliders: cols };
      if (next) { const a = now(); P.replaceCollider(i, next); phys.push(now() - a); P.replaceCollider(i, base); }
      const rects = [rectOf(base), ...(next ? [rectOf(next)] : [])];
      const b = now(), list = N.replace(M2, rects); nav.push(now() - b);
      tiles = list.length;
      N.replace(M, rects); // back
    }
    console.log(`    ${kind.padEnd(13)} physics swap ${phys.length ? fmt(phys) : '(remove: not timed)'}   navmesh ${tiles} tile(s) × 3 groups: ${fmt(nav)}`);
  }
}
// the obstacle path: a 2 × 2 × 1.5 m box obstacle placed and removed
const ob: number[] = [];
for (let k = 0; k < 7; k++) {
  const x = minX + 0.5 * tile, z = minZ + 0.5 * tile, a = now();
  const o = N.addObstacle({ kind: 'box', min: [x - 1, 0, z - 1], max: [x + 1, 1.5, z + 1] }); N.update(); ob.push(now() - a);
  N.removeObstacle(o); N.update();
}
console.log(`  a box obstacle added and its tiles rebuilt: ${fmt(ob)}`);
N.dispose(); P.dispose();
