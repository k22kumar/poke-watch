// Navigation determinism (task I3; docs/OVERHAUL_3D.md "Navigation (I3)"): builds every width group's navmesh on the
// authored 3D maps (X1b-1: the training range and the shape test ground, from their own WorldModels; the tile adapter's
// maps before) and hashes what the sim reads of them (polygons, adjacency, portals), the fields toward each map's goals
// and the straight paths from a lattice of start points. The same inputs must give the same hash on every platform:
// the workflow .github/workflows/nav-determinism.yml runs this on Linux (Node 22 and 24) and checks it against
// tests/fixtures/navhash.json, recorded on the owner's Mac (Apple M3 Max, Node 24.21), like S1's controller course.
//   npx tsx scripts/navhash.ts [--check] [--update]
// --check exits 1 when a map's hash differs from the fixture; --update rewrites the fixture.
import fs from 'node:fs';
import path from 'node:path';
import { initNavNode } from '../src/nav/node';
import { NavWorld } from '../src/nav/world';
import { defaultRules, type Rules } from '../src/rules/defaults';
import { deepMerge } from '../src/core/util';
import { mapById } from '../src/rules/maps';
import { authoredModel } from '../src/world/gen';

/** the maps hashed (X1b-1): the training range and the shape test ground (its shapes on). The seed is not read (an
 *  authored map has one layout); it stays in the fixture's key */
export const NAVHASH_MAPS: [string, number][] = [['range', 1], ['shapeground', 1]];

function rulesFor(id: string): Rules {
  return deepMerge(defaultRules, { world: { source: 'mesh', map: id, shapes: id === 'shapeground' } } as never) as Rules;
}

/** FNV-1a over the float64 bits of every number */
class Hash {
  private h = 0x811c9dc5 >>> 0;
  private f = new Float64Array(1); private b = new Uint8Array(this.f.buffer);
  num(v: number) { this.f[0] = v; for (let i = 0; i < 8; i++) { this.h ^= this.b[i]; this.h = Math.imul(this.h, 0x01000193) >>> 0; } }
  all(a: ArrayLike<number>) { this.num(a.length); for (let i = 0; i < a.length; i++) this.num(a[i]); }
  get hex() { return this.h.toString(16).padStart(8, '0'); }
}

/** the navigation hash of one map, with its polygon counts */
export function navHash(id: string, _seed: number): { hash: string; polys: number[]; paths: number } {
  const rules = rulesFor(id), map = mapById(id);
  if (!map) throw new Error(`navhash: no authored map ${id}`);
  const M = authoredModel(map, rules).model, N = NavWorld.build(M, rules);
  try {
    const H = new Hash(), P = new Float64Array(3);
    let paths = 0;
    // the goals: the spawn marker and the landmark marker (each at its own floor), as the player's field is asked
    const goals: [number, number, number][] = M.markers.filter((m) => m.kind === 'spawn' || m.kind === 'landmark').map((m) => [m.position[0], m.position[1], m.position[2]]);
    const [x0, , z0] = M.bounds.min, [x1, , z1] = M.bounds.max;
    for (let g = 0; g < N.graphs.length; g++) {
      const G = N.graphs[g];
      H.all(G.vx); H.all(G.vy); H.all(G.vz); H.all(G.area); H.all(G.aTo); H.all(G.pl); H.all(G.pr);
      goals.forEach(([gx, gy, gz], k) => {
        const F = N.field(g, `goal${k}`, gx, gy, gz, 4);
        if (!F) { H.num(-1); return; }
        H.all(F.cost); H.all(F.next);
        // a lattice of start points every 8 m over the plan; each located on any layer of the group's navmesh
        for (let z = z0 + 4; z < z1; z += 8) for (let x = x0 + 4; x < x1; x += 8) {
          const p = N.locate(g, x, undefined, z, 2, P);
          const pts = G.straight(F, p, P[0], P[2]);
          if (pts.length) paths++;
          H.num(p); for (const [a, b] of pts) { H.num(a); H.num(b); }
        }
      });
    }
    return { hash: H.hex, polys: N.graphs.map((G) => G.n), paths };
  } finally { N.dispose(); }
}

if (process.argv[1]?.endsWith('navhash.ts')) {
  await initNavNode();
  const fixture = path.resolve(import.meta.dirname, '../tests/fixtures/navhash.json');
  const want: Record<string, string> = fs.existsSync(fixture) ? JSON.parse(fs.readFileSync(fixture, 'utf8')).hashes : {};
  const got: Record<string, string> = {};
  let bad = 0;
  for (const [id, seed] of NAVHASH_MAPS) {
    const key = `${id}@${seed}`, r = navHash(id, seed);
    got[key] = r.hash;
    const ok = want[key] === r.hash;
    if (!ok) bad++;
    console.log(`HASH ${key.padEnd(20)} ${r.hash} ${ok ? '(as recorded)' : want[key] ? `MOVED from ${want[key]}` : '(new)'}  polygons ${r.polys.join('/')}  paths ${r.paths}`);
  }
  console.log(`platform ${process.platform}-${process.arch} node ${process.version}`);
  if (process.argv.includes('--update')) {
    fs.writeFileSync(fixture, JSON.stringify({ recorded: `${process.platform}-${process.arch} node ${process.version}`, hashes: got }, null, 2) + '\n');
    console.log(`wrote ${fixture}`);
  } else if (process.argv.includes('--check') && bad) process.exitCode = 1;
}
