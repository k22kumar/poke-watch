"""EA2b: the pipeline's first family, the bench marker (docs/RENDER3D.md "Environment art (EA2b)").

A 1 m standing stone with a chamfered top and a seeded irregularity, three variants in one file. It exists to prove the
whole chain (script, pinned Blender, baked occlusion, quantized file, loader, instanced draw) and to stand on the art
bench as a scale reference. It is not a rock for the game (EA2d's) and never appears on the range.

Run (headless, from the repository root):
    blender -b --python tools/blender/ea2b_marker.py -- --out content/env/bench-marker.eam

The outputs are deterministic: the same seeds and the same Blender version give the same bytes. The version is pinned
(`PIN`); another version stops the script unless `--allow-version` is passed, because a changed bake would move the file
silently. Format EAM1 (src/render/three/envassets.ts reads it):
    'EAM1' | u32 json length | json (padded to 4) | vertex block | index block
    vertex  = 4 bytes: nx, ny, nz as int8 (x127), ao as uint8 (x255)   [after the u16 x3 positions, 8 bytes in all]
    positions: u16 x3 over the file's own bounds; indices: u16
"""
import json
import math
import random
import struct
import sys

import bpy  # noqa: F401  (the version check and the BVH tree need Blender)
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

PIN = (5, 3, 0)
SEEDS = [11, 23, 37]
AO_RAYS = 48
AO_REACH = 0.9  # m: what counts as touching, as the game's contact occlusion (src/rules/envart.ts aoReach, scaled)


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = a[a.index('--out') + 1] if '--out' in a else 'content/env/bench-marker.eam'
    return out, '--allow-version' in a


def build(seed):
    """one marker: a beveled box, its top face chamfered, every vertex pushed by a seeded amount; flat faces"""
    rnd = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= 0.30 + rnd.uniform(-0.03, 0.03)
        v.co.y *= 0.28 + rnd.uniform(-0.03, 0.03)
        v.co.z = (v.co.z + 0.5) * 1.0  # 0..1 m, standing on z = 0 (Blender's up)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.04, segments=2, affect='EDGES')
    for v in bm.verts:
        v.co.x += rnd.uniform(-0.012, 0.012)
        v.co.y += rnd.uniform(-0.012, 0.012)
        if v.co.z > 0.5:
            v.co.z += rnd.uniform(-0.03, 0.0)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.normal_update()
    return bm


def bake_ao(bm, tree, seed):
    """per-corner occlusion by a seeded cosine hemisphere over the piece itself, 0 (a crease) .. 1 (open); the ground
    under the piece counts as a surface (z < 0), so a foot reads dark as it does in the game"""
    rnd = random.Random(seed * 7919)
    out = {}
    for f in bm.faces:
        for loop in f.loops:
            p = loop.vert.co + f.normal * 1e-3
            n = f.normal
            t = n.cross(Vector((0, 0, 1)) if abs(n.z) < 0.9 else Vector((1, 0, 0))).normalized()
            b = n.cross(t)
            hit = 0.0
            for _ in range(AO_RAYS):
                u1, u2 = rnd.random(), rnd.random()
                r, phi = math.sqrt(u1), 2 * math.pi * u2
                d = (t * (r * math.cos(phi)) + b * (r * math.sin(phi)) + n * math.sqrt(max(0.0, 1 - u1))).normalized()
                loc, _, _, dist = tree.ray_cast(p, d, AO_REACH)
                ground = d.z < 0 and p.z / -d.z < AO_REACH if d.z < 0 else False
                if loc is not None or ground:
                    hit += 1.0 - (dist if loc is not None else p.z / -d.z) / AO_REACH
            out[loop.index] = max(0.0, 1.0 - hit / AO_RAYS)
    return out


def main():
    out, allow = args()
    ver = tuple(bpy.app.version)
    if ver != PIN and not allow:
        sys.exit('ea2b_marker: Blender %s is not the pinned %s; pass --allow-version to bake anyway' % ('.'.join(map(str, ver)), '.'.join(map(str, PIN))))
    variants, pos, nrm, ao, idx = [], [], [], [], []
    for seed in SEEDS:
        bm = build(seed)
        tree = BVHTree.FromBMesh(bm)
        bm.faces.ensure_lookup_table()
        loops = {}
        k = 0
        for f in bm.faces:
            for loop in f.loops:
                loops[loop.index] = k
                k += 1
        occl = bake_ao(bm, tree, seed)
        v0, i0 = len(pos), len(idx)
        for f in bm.faces:
            base = len(pos)
            for loop in f.loops:
                c = loop.vert.co
                # Blender is z-up; the game is y-up: (x, y, z) -> (x, z, -y)
                pos.append((c.x, c.z, -c.y))
                nrm.append((f.normal.x, f.normal.z, -f.normal.y))
                ao.append(occl[loop.index])
            idx.extend([base, base + 1, base + 2])
        variants.append({'name': 'marker-%d' % seed, 'seed': seed, 'vfirst': v0, 'vcount': len(pos) - v0, 'ifirst': i0, 'icount': len(idx) - i0})
        bm.free()
    lo = [min(p[i] for p in pos) for i in range(3)]
    hi = [max(p[i] for p in pos) for i in range(3)]
    span = [max(hi[i] - lo[i], 1e-9) for i in range(3)]
    q = lambda p: [int(round((p[i] - lo[i]) / span[i] * 65535)) for i in range(3)]
    meta = json.dumps({'name': 'bench-marker', 'blender': '.'.join(map(str, ver)), 'seeds': SEEDS, 'min': lo, 'max': hi, 'variants': variants,
                       'vertices': len(pos), 'indices': len(idx)}, separators=(',', ':')).encode()
    meta += b' ' * (-len(meta) % 4)
    blob = bytearray(b'EAM1' + struct.pack('<I', len(meta)) + meta)
    for p, n, a in zip(pos, nrm, ao):
        blob += struct.pack('<3H', *q(p)) + struct.pack('<3bB', *[int(round(max(-1, min(1, c)) * 127)) for c in n], int(round(max(0.0, min(1.0, a)) * 255)))
    # the vertex block is 3 x u16 + 4 bytes = 10 bytes; pad the block to 4 so the index block is aligned
    blob += b'\0' * (-len(blob) % 4)
    for i in idx:
        blob += struct.pack('<H', i)
    with open(out, 'wb') as fh:
        fh.write(bytes(blob))
    print('ea2b_marker: %s, %d vertices, %d triangles, %d bytes, Blender %s' % (out, len(pos), len(idx) // 3, len(blob), '.'.join(map(str, ver))))


if __name__ == '__main__':
    main()
