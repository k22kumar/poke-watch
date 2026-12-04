"""EA2c: the vegetation families (docs/RENDER3D.md "Environment art (EA2c)"; src/rules/envart.ts VEG_FAMILIES).

Trees with flared trunks and leaf-cluster canopies, the berry tree and bushes, bamboo, low plants (tufts, broad-leaf
clumps, ferns, daisies, foxgloves, reeds), logs and stumps, the great tree (three presets) with its knoll and boulders: faceted (flat faces),
coloured by slot (each part is drawn in one colour slot of the palette, src/rules/envart.ts ENV_SLOTS), with a painted
value per vertex (lighter outer leaves, darker inner ones) and a baked occlusion. One EAM2 file per family, every seeded
variant inside.

Run (headless, from the repository root):
    blender -b --python tools/blender/ea2c_vegetation.py -- --out content/env [--only fern,tuft]

The geometry is plain Python from seeded `random.Random` streams; Blender supplies the ray tree for the occlusion bake.
The same seeds and the same Blender version give the same bytes. The version is pinned (`PIN`); another version stops
the script unless `--allow-version` is passed.

Fits (the drawn asset over a gameplay piece's proxy, src/rules/archetypes.ts; tolerance 0.10 m):
  tree   the trunk stands inside the 0.80 x 0.80 m box to 3.70 m, drawn as a 7-sided column of circumradius 0.45 m (its
         sides 0.04 m outside the box's, its corners 0.12 m inside... within the tolerance's spirit, measured in the
         record); the flare at its foot stays under 0.20 m (below the decoration limit, 0.231 m); nothing leafy below
         3.75 m (the canopy is dressing above reach, G1b)
  stump  a 7-sided stump of circumradius 0.43 m and a flat top at 0.45 m (a walked step), the flare under 0.15 m
Format EAM2 (src/render/world3d/eam.ts): 'EAM2' | u32 json length | json (padded to 4) | vertices | pad | indices;
vertex = u16 x3 position over the file's bounds, int8 x3 normal, u8 occlusion, u8 shade (0.5 + b / 255).
"""
import json
import math
import os
import random
import struct
import sys

import bpy  # noqa: F401  (the version check needs Blender)
from mathutils import Vector
from mathutils.bvhtree import BVHTree

PIN = (5, 3, 0)
AO_RAYS = 20
TAU = math.tau


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = a[a.index('--out') + 1] if '--out' in a else 'content/env'
    only = a[a.index('--only') + 1].split(',') if '--only' in a else None
    return out, only, '--allow-version' in a


# ---- a mesh as faces: each face a list of points (x, y, z: Blender's z up), a slot, a shade per point ------------------

class Mesh:
    def __init__(self):
        self.faces = []  # (points, slot, shades)

    def face(self, pts, slot, shade=1.0):
        sh = shade if isinstance(shade, (list, tuple)) else [shade] * len(pts)
        # fan-triangulate (every face here is convex)
        for i in range(1, len(pts) - 1):
            self.faces.append(([pts[0], pts[i], pts[i + 1]], slot, [sh[0], sh[i], sh[i + 1]]))

    def tris(self):
        return len(self.faces)


def v(x, y, z):
    return Vector((x, y, z))


def rot_z(p, a):
    c, s = math.cos(a), math.sin(a)
    return Vector((p.x * c - p.y * s, p.x * s + p.y * c, p.z))


def frame(d):
    """two unit vectors perpendicular to d"""
    d = d.normalized()
    t = d.cross(Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))).normalized()
    return t, d.cross(t)


def tube(m, path, radii, sides, slot, rnd, jitter=0.0, shade=None, cap_top=True, cap_slot=None, twist=0.0):
    """a faceted tube along a polyline: `sides` corners a ring, a radius per point; capped at its end (`cap_slot`)"""
    rings = []
    for k, (p, r) in enumerate(zip(path, radii)):
        d = (path[min(k + 1, len(path) - 1)] - path[max(k - 1, 0)])
        t, b = frame(d)
        ring = []
        for i in range(sides):
            a = TAU * i / sides + twist * k
            rr = r * (1 + rnd.uniform(-jitter, jitter))
            ring.append(p + t * (math.cos(a) * rr) + b * (math.sin(a) * rr))
        rings.append(ring)
    n = len(rings)
    for k in range(n - 1):
        s0 = shade(k / max(1, n - 1)) if shade else 1.0
        s1 = shade((k + 1) / max(1, n - 1)) if shade else 1.0
        for i in range(sides):
            j = (i + 1) % sides
            m.face([rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]], slot, [s0, s0, s1, s1])
    if cap_top:
        top = rings[-1]
        m.face(top, cap_slot or slot, 1.0)
    return rings


def ico(subdiv):
    """an icosphere's unit vertices and faces"""
    t = (1 + 5 ** 0.5) / 2
    vs = [Vector(p).normalized() for p in [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]]
    fs = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    for _ in range(subdiv):
        cache, nf = {}, []

        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in cache:
                vs.append((vs[a] + vs[b]).normalized())
                cache[k] = len(vs) - 1
            return cache[k]
        for a, b, c in fs:
            ab, bc, ca = mid(a, b), mid(b, c), mid(c, a)
            nf += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
        fs = nf
    return vs, fs


def cluster(m, centre, size, rnd, slot, subdiv=1, jitter=0.22, light=None, flat=0.72):
    """a leaf cluster: a jittered, flattened icosphere whose facets read as large leaves; its painted value lighter on top
    and toward the outside of the canopy (`light(point)` gives the value), darker under"""
    vs, fs = ico(subdiv)
    pts = []
    for p in vs:
        q = Vector((p.x * size[0], p.y * size[1], p.z * size[2] * flat))
        q = q * (1 + rnd.uniform(-jitter, jitter))
        # flatten the underside: a canopy cluster is a dome over its shade
        if q.z < -size[2] * 0.25:
            q.z = -size[2] * 0.25 + (q.z + size[2] * 0.25) * 0.35
        pts.append(centre + q)
    for a, b, c in fs:
        P = [pts[a], pts[b], pts[c]]
        sh = [light(p) if light else 1.0 for p in P]
        m.face(P, slot, sh)


def berries(m, centre, size, rnd, n, r=0.06, slot='berry', flat=0.72):
    """small red octahedra on a cluster's surface (its upper two thirds)"""
    for _ in range(n):
        a, e = rnd.uniform(0, TAU), rnd.uniform(-0.1, 1.1)
        d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))).normalized()
        p = centre + Vector((d.x * size[0], d.y * size[1], d.z * size[2] * flat)) * 1.02
        q = [p + Vector(o) * r for o in [(1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0)]]
        top, bot = p + Vector((0, 0, r)), p - Vector((0, 0, r))
        for i in range(4):
            m.face([top, q[i], q[(i + 1) % 4]], slot, 1.15)
            m.face([bot, q[(i + 1) % 4], q[i]], slot, 0.8)


def blade(m, base, yaw, lean, length, width, slot, rnd, bend=0.35, shade=(0.8, 1.15), segs=2):
    """a grass blade or a narrow leaf: a tapering strip that bends outward, `segs` segments, a point at its tip"""
    d = Vector((math.cos(yaw), math.sin(yaw), 0))
    side = Vector((-d.y, d.x, 0))
    pts = []
    for k in range(segs + 1):
        f = k / (segs + 1)
        ang = lean + bend * f * f
        p = base + d * (math.sin(ang) * length * f) + Vector((0, 0, math.cos(ang) * length * f))
        pts.append((p, width * (1 - f)))
    tip_ang = lean + bend
    tip = base + d * (math.sin(tip_ang) * length) + Vector((0, 0, math.cos(tip_ang) * length))
    for k in range(segs):
        (p0, w0), (p1, w1) = pts[k], pts[k + 1]
        s0, s1 = shade[0] + (shade[1] - shade[0]) * k / segs, shade[0] + (shade[1] - shade[0]) * (k + 1) / segs
        m.face([p0 - side * (w0 / 2), p0 + side * (w0 / 2), p1 + side * (w1 / 2), p1 - side * (w1 / 2)], slot, [s0, s0, s1, s1])
    pl, wl = pts[-1]
    m.face([pl - side * (wl / 2), pl + side * (wl / 2), tip], slot, [shade[1] * 0.97, shade[1] * 0.97, shade[1]])


def leaf(m, base, yaw, lift, length, width, slot, shade=(0.85, 1.15), cup=0.25):
    """a broad leaf: a diamond, folded along its midrib (two faces each side of it), lifted by `lift` radians"""
    d = Vector((math.cos(yaw) * math.cos(lift), math.sin(yaw) * math.cos(lift), math.sin(lift)))
    side = Vector((-math.sin(yaw), math.cos(yaw), 0))
    up = d.cross(side).normalized()
    mid = base + d * (length * 0.45)
    tip = base + d * length - Vector((0, 0, length * 0.12))
    l = mid + side * (width / 2) + up * (width * cup)
    r = mid - side * (width / 2) + up * (width * cup)
    m.face([base, mid, l], slot, [shade[0], shade[1] * 0.95, shade[1]])
    m.face([mid, tip, l], slot, [shade[1] * 0.95, shade[1], shade[1]])
    m.face([base, r, mid], slot, [shade[0], shade[1] * 0.9, shade[1] * 0.92])
    m.face([mid, r, tip], slot, [shade[1] * 0.92, shade[1] * 0.9, shade[1] * 0.95])


# ---- the families --------------------------------------------------------------------------------------------------

def canopy_light(centre, radius, height):
    """the painted value of a canopy point: lighter on top and outside, darker underneath and inside"""
    def f(p):
        up = (p.z - centre.z) / max(1e-6, height)
        out = math.hypot(p.x - centre.x, p.y - centre.y) / max(1e-6, radius)
        return max(0.62, min(1.32, 0.86 + 0.34 * up + 0.16 * out))
    return f


def trunk(m, rnd, base_r, top_r, height, sides=7, flare=0.0, flare_h=0.0, lean=(0.0, 0.0), slot='bark'):
    """a faceted trunk: a flared foot (roots spread under `flare_h`), a column tapering to `top_r` at `height`"""
    zs = [0.0, flare_h * 0.5, flare_h] + [flare_h + (height - flare_h) * f for f in (0.25, 0.5, 0.75, 1.0)]
    path, radii = [], []
    for z in zs:
        f = z / height
        path.append(v(lean[0] * f * f * height, lean[1] * f * f * height, z))
        if z <= flare_h and flare_h > 0:
            g = 1 - z / flare_h
            radii.append(base_r + flare * g * g)
        else:
            radii.append(base_r + (top_r - base_r) * ((z - flare_h) / max(1e-6, height - flare_h)))
    tube(m, path, radii, sides, slot, rnd, jitter=0.04, shade=lambda f: 0.82 + 0.25 * f, cap_top=False)
    return path[-1]


def tree_broadleaf(seed):
    """a tree for the `tree` archetype: the trunk inside its proxy to 3.70 m, a round crown of leaf clusters above reach
    (3.85 m and up): clusters on the shell of an ellipsoid round the crown's centre, so the crown reads as one rounded mass
    of large leaf facets (concept 02, 05), lighter on top and outside"""
    rnd, m = random.Random(seed), Mesh()
    H = rnd.uniform(7.6, 9.8)
    top = trunk(m, rnd, 0.45, 0.33, 3.8, sides=7, flare=0.32, flare_h=0.18)
    lo = 3.85
    Rz = (H - lo) / 2
    Rx = rnd.uniform(2.5, 3.2)
    cc = v(rnd.uniform(-0.3, 0.3), rnd.uniform(-0.3, 0.3), lo + Rz)
    light = canopy_light(cc, Rx + 1.4, Rz * 2)
    n = rnd.randint(9, 11)
    centres = []
    for k in range(n):
        a = TAU * k / n + rnd.uniform(-0.25, 0.25)
        e = rnd.uniform(-0.15, 0.95)  # elevation on the shell: from just under the equator to near the top
        d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
        centres.append(cc + Vector((d.x * Rx * 0.62, d.y * Rx * 0.62, d.z * Rz * 0.55)))
    centres.append(cc + v(0, 0, Rz * 0.25))
    # limbs from the trunk's top to the lower clusters
    for c in [q for q in centres if q.z < cc.z + Rz * 0.2][:5]:
        mid = top.lerp(c, 0.5) + v(0, 0, 0.25)
        tube(m, [top, mid, c * 0.8 + top * 0.2], [0.2, 0.13, 0.08], 5, 'bark', rnd, jitter=0.05, cap_top=False, shade=lambda f: 0.9 + 0.2 * f)
    for c in centres:
        s = rnd.uniform(1.35, 1.8)
        size = (s * rnd.uniform(0.95, 1.12), s * rnd.uniform(0.95, 1.12), s)
        lowest = c.z - size[2] * 0.85 * 0.25
        if lowest < lo:
            c = c + v(0, 0, lo - lowest)
        cluster(m, c, size, rnd, 'leaf', subdiv=1, light=light, flat=0.85)
    return m


def tree_berry(seed):
    rnd, m = random.Random(seed), Mesh()
    H = rnd.uniform(3.6, 4.6)
    top = trunk(m, rnd, 0.17, 0.12, 1.5, sides=6, flare=0.12, flare_h=0.12)
    R = rnd.uniform(1.3, 1.7)
    cc = v(0, 0, (1.5 + H) / 2 + 0.3)
    light = canopy_light(cc, R + 0.8, H - 1.5)
    n = rnd.randint(4, 6)
    for k in range(n):
        a = TAU * k / n + rnd.uniform(-0.3, 0.3)
        c = v(math.cos(a) * R * 0.55, math.sin(a) * R * 0.55, rnd.uniform(2.2, H - 0.9))
        tube(m, [top, c * 0.8 + top * 0.2], [0.09, 0.05], 5, 'bark', rnd, cap_top=False)
        s = rnd.uniform(0.85, 1.15)
        size = (s, s, s * 0.95)
        cluster(m, c, size, rnd, 'leaf', subdiv=1, light=light)
        berries(m, c, size, rnd, rnd.randint(4, 7))
    c = v(0, 0, H - 0.8)
    cluster(m, c, (1.0, 1.0, 0.9), rnd, 'leaf', subdiv=1, light=light)
    berries(m, c, (1.0, 1.0, 0.9), rnd, 6)
    return m


def bush(seed, with_berries):
    rnd, m = random.Random(seed), Mesh()
    n = rnd.randint(3, 5)
    cc = v(0, 0, 0.6)
    light = canopy_light(cc, 1.2, 1.2)
    for k in range(n):
        a = TAU * k / n + rnd.uniform(-0.4, 0.4)
        rr = rnd.uniform(0.25, 0.55)
        s = rnd.uniform(0.5, 0.75)
        c = v(math.cos(a) * rr, math.sin(a) * rr, s * 0.55 + rnd.uniform(0.05, 0.35))
        size = (s, s, s * 0.9)
        cluster(m, c, size, rnd, 'leaf' if with_berries else 'leaf-low', subdiv=1, light=light)
        if with_berries:
            berries(m, c, size, rnd, rnd.randint(3, 5), r=0.05)
    return m


def bamboo(seed):
    rnd, m = random.Random(seed), Mesh()
    n = rnd.randint(5, 8)
    for k in range(n):
        a, rr = rnd.uniform(0, TAU), rnd.uniform(0, 0.55)
        base = v(math.cos(a) * rr, math.sin(a) * rr, 0)
        h = rnd.uniform(4.2, 6.2)
        lean = v(rnd.uniform(-0.25, 0.25), rnd.uniform(-0.25, 0.25), 0)
        nodes = 5
        path = [base + lean * ((i / nodes) ** 2) + v(0, 0, h * i / nodes) for i in range(nodes + 1)]
        r = rnd.uniform(0.05, 0.075)
        tube(m, path, [r * (1 - 0.25 * i / nodes) for i in range(nodes + 1)], 5, 'bamboo', rnd, cap_top=False, shade=lambda f: 0.85 + 0.3 * f)
        # node rings: a slightly wider short band at each node (two faces a side would cost; a darker shade instead)
        for i in range(2, nodes + 1):
            p = path[i]
            for _ in range(2):
                yaw = rnd.uniform(0, TAU)
                blade(m, p, yaw, rnd.uniform(0.9, 1.3), rnd.uniform(0.45, 0.7), 0.09, 'bamboo-leaf', rnd, bend=0.6, segs=1, shade=(0.85, 1.2))
    return m


def tuft(seed):
    rnd, m = random.Random(seed), Mesh()
    for _ in range(rnd.randint(7, 10)):
        a, rr = rnd.uniform(0, TAU), rnd.uniform(0, 0.06)
        blade(m, v(math.cos(a) * rr, math.sin(a) * rr, 0), rnd.uniform(0, TAU), rnd.uniform(0.15, 0.55), rnd.uniform(0.17, 0.25), 0.035, 'grass', rnd, bend=0.4, segs=1, shade=(0.72, 1.18))
    return m


def leaf_clump(seed):
    rnd, m = random.Random(seed), Mesh()
    n = rnd.randint(4, 6)
    for k in range(n):
        yaw = TAU * k / n + rnd.uniform(-0.3, 0.3)
        leaf(m, v(0, 0, 0.01), yaw, rnd.uniform(0.35, 0.7), rnd.uniform(0.2, 0.26), rnd.uniform(0.09, 0.13), 'leaf-low')
    return m


def fern(seed):
    rnd, m = random.Random(seed), Mesh()
    n = rnd.randint(5, 7)
    for k in range(n):
        yaw = TAU * k / n + rnd.uniform(-0.25, 0.25)
        d = Vector((math.cos(yaw), math.sin(yaw), 0))
        side = Vector((-d.y, d.x, 0))
        L = rnd.uniform(0.42, 0.55)
        # a frond: an arching spine with leaflets either side, a strip of alternating faces
        segs = 4
        prev = None
        for i in range(segs + 1):
            f = i / segs
            ang = 0.45 + 0.9 * f * f
            p = d * (math.sin(ang) * L * f) + Vector((0, 0, math.cos(ang) * L * f * 0.9))
            w = 0.09 * math.sin(math.pi * min(1, f * 1.1 + 0.05))
            if prev is not None:
                (pp, pw) = prev
                sh0, sh1 = 0.8 + 0.3 * (i - 1) / segs, 0.8 + 0.3 * i / segs
                m.face([pp, pp + side * pw + d * 0.02, p], 'leaf-low', [sh0, sh1, sh1])
                m.face([pp, p, pp - side * pw + d * 0.02], 'leaf-low', [sh0, sh1, sh1 * 0.95])
            prev = (p, w)
    return m


def daisy(seed):
    rnd, m = random.Random(seed), Mesh()
    for k in range(rnd.randint(2, 3)):
        a, rr = rnd.uniform(0, TAU), rnd.uniform(0.02, 0.09)
        base = v(math.cos(a) * rr, math.sin(a) * rr, 0)
        h = rnd.uniform(0.12, 0.18)
        head = base + v(rnd.uniform(-0.02, 0.02), rnd.uniform(-0.02, 0.02), h)
        side = Vector((math.cos(a + 1.57), math.sin(a + 1.57), 0)) * 0.006
        m.face([base - side, base + side, head + side, head - side], 'stem', [0.8, 0.8, 1.0, 1.0])
        tilt = Vector((rnd.uniform(-0.2, 0.2), rnd.uniform(-0.2, 0.2), 1)).normalized()
        t, b = frame(tilt)
        pr = rnd.uniform(0.042, 0.052)
        np_ = 6
        ring = [head + (t * math.cos(TAU * i / np_) + b * math.sin(TAU * i / np_)) * pr for i in range(np_)]
        for i in range(np_):
            j = (i + 1) % np_
            mid = (ring[i] + ring[j]) * 0.5
            m.face([head, ring[i], mid + (mid - head) * 0.15, ring[j]], 'petal-white', 1.05)
        cr = pr * 0.35
        c = [head + tilt * 0.006 + (t * math.cos(TAU * i / 5) + b * math.sin(TAU * i / 5)) * cr for i in range(5)]
        m.face(c, 'petal-yellow', 1.0)
    for _ in range(2):
        leaf(m, v(0, 0, 0.005), rnd.uniform(0, TAU), 0.25, 0.08, 0.035, 'stem', cup=0.1)
    return m


def foxglove(seed):
    rnd, m = random.Random(seed), Mesh()
    for k in range(rnd.randint(1, 2)):
        a, rr = rnd.uniform(0, TAU), rnd.uniform(0, 0.06)
        base = v(math.cos(a) * rr, math.sin(a) * rr, 0)
        h = rnd.uniform(0.75, 0.95)
        topp = base + v(rnd.uniform(-0.04, 0.04), rnd.uniform(-0.04, 0.04), h)
        side = Vector((math.cos(a + 1.57), math.sin(a + 1.57), 0)) * 0.012
        m.face([base - side, base + side, topp + side * 0.5, topp - side * 0.5], 'stem', [0.8, 0.8, 1.0, 1.0])
        nb = rnd.randint(6, 8)
        for i in range(nb):
            f = 0.35 + 0.6 * i / nb
            p = base.lerp(topp, f)
            yaw = rnd.uniform(0, TAU) if i % 2 else (i * 2.4)
            d = Vector((math.cos(yaw), math.sin(yaw), -0.35)).normalized()
            s = 0.05 * (1.2 - 0.6 * f)
            tip = p + d * s * 2.2
            t, b = frame(d)
            ring = [p + d * s * 0.6 + (t * math.cos(TAU * j / 3) + b * math.sin(TAU * j / 3)) * s for j in range(3)]
            for j in range(3):
                m.face([ring[j], ring[(j + 1) % 3], tip], 'petal-pink', [1.1, 1.1, 0.8])
    for _ in range(2):
        leaf(m, v(0, 0, 0.01), rnd.uniform(0, TAU), 0.3, rnd.uniform(0.2, 0.28), 0.08, 'leaf-low')
    return m


def reed(seed):
    rnd, m = random.Random(seed), Mesh()
    for _ in range(rnd.randint(7, 10)):
        a, rr = rnd.uniform(0, TAU), rnd.uniform(0, 0.1)
        blade(m, v(math.cos(a) * rr, math.sin(a) * rr, 0), rnd.uniform(0, TAU), rnd.uniform(0.03, 0.2), rnd.uniform(0.7, 1.05), 0.04, 'reed', rnd, bend=0.25, segs=2, shade=(0.75, 1.15))
    return m


def stump(seed):
    """the `stump` archetype's drawn form: inside the 0.80 m box, a flat top at 0.45 m (a walked step)"""
    rnd, m = random.Random(seed), Mesh()
    sides, R = 7, 0.43
    rings = tube(m, [v(0, 0, 0), v(0, 0, 0.07), v(0, 0, 0.15), v(0, 0, 0.45)], [R + 0.17, R + 0.07, R, R * 0.97], sides, 'bark', rnd, jitter=0.03, cap_top=False, shade=lambda f: 0.8 + 0.25 * f)
    top = rings[-1]
    c = v(0, 0, 0.45)
    # the cut top: endgrain, its painted value in rings (pale centre, darker rings)
    inner = [c.lerp(p, 0.55) for p in top]
    for i in range(sides):
        j = (i + 1) % sides
        m.face([c, inner[i], inner[j]], 'endgrain', [1.12, 0.98, 0.98])
        m.face([inner[i], top[i], top[j], inner[j]], 'endgrain', [0.92, 0.82, 0.82, 0.92])
    return m


def log(seed):
    rnd, m = random.Random(seed), Mesh()
    L, r = rnd.uniform(2.0, 2.8), rnd.uniform(0.24, 0.3)
    path = [v(-L / 2 + L * i / 3, 0, r * 0.92 + rnd.uniform(-0.02, 0.02)) for i in range(4)]
    rings = tube(m, path, [r, r * 0.97, r * 0.95, r * 0.93], 7, 'bark', rnd, jitter=0.04, cap_top=False, shade=lambda f: 0.95)
    for ring, end in ((rings[0], path[0]), (rings[-1], path[-1])):
        for i in range(7):
            m.face([end, ring[i], ring[(i + 1) % 7]], 'endgrain', [1.1, 0.88, 0.88])
    # a branch stub
    p = path[1] + v(0, 0, r * 0.8)
    tube(m, [p, p + v(rnd.uniform(-0.1, 0.1), rnd.uniform(-0.15, 0.15), 0.25)], [0.06, 0.04], 5, 'bark', rnd, cap_slot='endgrain')
    return m


def oriented(m, pts, slot, shade, centre):
    """a face wound so its normal points away from `centre` (a tube's ring centre): a section drawn in any order or frame
    still faces out"""
    n = normal_of(pts[:3])
    c = sum(pts, Vector((0, 0, 0))) / len(pts)
    if n.dot(c - centre) < 0:
        pts = pts[::-1]
        shade = shade[::-1] if isinstance(shade, (list, tuple)) else shade
    m.face(pts, slot, shade)


def loft(m, rings, slot_of, shade_of, caps=()):
    """faces between consecutive rings of equal length, each wound outward from its rings' centre; `caps` the ring
    indices to close (a buried root's tip, so it never reads as an open tube)"""
    cen = [sum(r, Vector((0, 0, 0))) / len(r) for r in rings]
    for k in range(len(rings) - 1):
        n = len(rings[k])
        c = (cen[k] + cen[k + 1]) / 2
        for i in range(n):
            j = (i + 1) % n
            pts = [rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]]
            oriented(m, pts, slot_of(pts), [shade_of(k, i), shade_of(k, j), shade_of(k + 1, j), shade_of(k + 1, i)], c)
    for k in caps:
        out = cen[k] + (cen[k] - cen[k - 1 if k > 0 else 1])
        pts = list(rings[k])
        n = normal_of(pts[:3])
        if n.dot(out - cen[k]) < 0:
            pts = pts[::-1]
        m.face(pts, slot_of(pts), 0.8)


def mossy(limit, wave=0.0, moss='gt-moss', bark='gt-bark'):
    """a face's slot: moss where it faces up more than `limit` (the cosine of its slope), bark elsewhere. `wave` moves
    the limit by a slow field over the face's centre, so the moss lies in coherent patches along a root's back (a
    painted stripe if 0); a field, not a random draw per face, which would read as a checkerboard"""
    def f(pts):
        n = normal_of(pts[:3])
        c = (pts[0] + pts[1] + pts[2]) / 3
        w = math.sin(c.x * 0.9 + c.y * 0.4 + 1.3) * math.sin(c.y * 0.8 - c.z * 0.7 + 0.4)
        return moss if n.z > limit + wave * w else bark
    return f


def catmull(ctl, t):
    """a point on a Catmull-Rom curve through `ctl` (tuples or Vectors), t from 0 to 1 over the whole curve"""
    u = t * (len(ctl) - 1)
    q = min(int(u), len(ctl) - 2)
    s = u - q
    P = [Vector(ctl[max(q - 1, 0)]), Vector(ctl[q]), Vector(ctl[q + 1]), Vector(ctl[min(q + 2, len(ctl) - 1)])]
    return 0.5 * (2 * P[1] + (P[2] - P[0]) * s + (2 * P[0] - 5 * P[1] + 4 * P[2] - P[3]) * s * s + (3 * P[1] - P[0] - 3 * P[2] + P[3]) * s * s * s)


# ---- the great tree (task GT; docs/looksheet/2026-12-03-great-tree) ------------------------------------------------------
# Three parts, each its own function and parameters: the trunk (a lobed, leaning column), the buttress roots (a ridge
# falling from high on the trunk to the ground, the section widening down to below the ground, so a root always meets
# the ground and never arches), and the crown (limbs; a volume per limb, its foliage the shared foliage system's in the
# preset's style). The presets are the
# design reference's variation options; the seeds pick them (GT_SEEDS), one family (file) each. The ground under it (the knoll) and the rocks
# among its roots are families of their own (gt_knoll, gt_boulder): placed beside it, never part of it.

GT_PRESETS = {
    # height: the crown's top (m); crotch: where the trunk divides; trunk: its radius at the foot, at 4 m, at the crotch;
    # buttress: how many, the height they leave the trunk (m), their reach from the axis (m); limbs: how many (one crown
    # volume each). crown: `radius` (m), `base` the limbs' lowest tips (m), `rise` how much higher a limb may end (m),
    # `reach` a limb's reach as a share of the radius, `puff` a cluster's radius (m), `leaders` how many limbs are heavy
    # (the rest lighter), `secondaries` side branches (each with a cluster) per limb, `upper` clusters in a volume's upper
    # layer, `top` clusters in the volume over the crotch, `foliage` the style (FOLIAGE) its clusters and leaves take
    'balanced': dict(height=32.0, crotch=13.0, trunk=(6.6, 4.3, 3.5), lean=(1.6, 0.7), buttress=(6, (6.0, 7.8), (12.5, 14.5)),
                     minor=5, limbs=5, crown=dict(radius=22.0, base=15.5, rise=(0.5, 6.5), reach=(0.55, 0.72), puff=5.4,
                                                  leaders=3, secondaries=2, upper=2, top=4, foliage='great')),
    'wide': dict(height=31.0, crotch=11.5, trunk=(6.8, 4.5, 3.6), lean=(1.0, -0.9), buttress=(7, (6.0, 7.5), (13.0, 14.5)),
                 minor=6, limbs=6, crown=dict(radius=26.0, base=18.5, rise=(0.0, 4.5), reach=(0.55, 0.72), puff=5.8,
                                              leaders=3, secondaries=2, upper=2, top=4, foliage='great')),
    'tall': dict(height=38.0, crotch=16.0, trunk=(6.2, 4.0, 3.2), lean=(-1.2, 1.3), buttress=(6, (6.0, 8.0), (12.0, 14.0)),
                 minor=4, limbs=4, crown=dict(radius=17.0, base=18.5, rise=(1.0, 7.5), reach=(0.55, 0.72), puff=4.8,
                                              leaders=2, secondaries=1, upper=1, top=3, foliage='great')),
}
GT_SEEDS = {701: 'balanced', 702: 'wide', 703: 'tall'}
GT_ROOT_DEPTH = 0.8     # how far under the ground every root's section reaches (m): the ground may undulate this much
GT_MOSS = (0.62, 0.14)  # the moss's slope limit and its patches' wave
GT_RUN = 1.5            # the height of a buttress's long low run before its tip sinks (m)
GT_MIN_PIECE = 40       # the crown drops any piece a union leaves smaller than this (triangles)


def gt_trunk(m, rnd, P, roots):
    """the trunk: a curving column whose section is lobed toward the buttresses (deep at the foot, fading by 8 m) and
    uneven round its girth; it swells at the crotch, where the limbs leave. Returns the crotch's centre and radius"""
    H, (r0, r4, rc) = P['crotch'], P['trunk']
    zs = [-GT_ROOT_DEPTH, 0.0, 1.2, 2.6, 4.2, 6.0, 8.0, 10.0, H - 1.2, H, H + 1.4]
    lean = Vector((P['lean'][0], P['lean'][1], 0))
    ph1, ph2 = rnd.uniform(0, TAU), rnd.uniform(0, TAU)

    def radius(z):
        if z <= 4.0:
            return r4 + (r0 - r4) * (1 - max(0.0, z) / 4.0) ** 2.2   # the foot flares hard into the roots
        if z > H:   # over the crotch the trunk rounds off into the limbs (no lip where they leave)
            return rc * (1 - 0.5 * (z - H) / 1.4)
        f = (z - 4.0) / (H - 4.0)
        return r4 + (rc - r4) * f + 0.35 * max(0.0, f - 0.75) / 0.25   # the crotch's swell

    def lobes(th, z):
        # deep at the foot, then a shallow fluting that twists up to the crotch (the buttresses' ribs carried up)
        a = min(1.0, max(0.0, 1 - z / 8.5)) ** 1.4 * 0.36 + 0.11
        tw = 0.035 * max(0.0, z)
        return a * sum(max(0.0, math.cos(th - b - tw)) ** 8 for b in roots)
    sides = 28
    rings = []
    for z in zs:
        f = min(1.0, max(0.0, z) / H)
        c = lean * (3 * f * f - 2 * f * f * f) + Vector((0, 0, z))   # an S-curve: upright at the foot, leaning at the top
        ring = []
        for i in range(sides):
            th = TAU * i / sides
            # uneven round its girth, with broad bulges up the trunk (an old trunk is never a clean column)
            uneven = 1 + 0.09 * math.sin(th + ph1 + z * 0.15) + 0.06 * math.sin(2 * th + ph2) + 0.06 * math.sin(max(0.0, z) * 0.55 + ph1) * math.cos(2 * th + ph2)
            r = radius(z) * uneven * (1 + lobes(th, z)) * (1 + rnd.uniform(-0.025, 0.025))
            ring.append(c + Vector((math.cos(th) * r, math.sin(th) * r, 0)))
        rings.append(ring)
    # bark grooves: valleys between the lobes and between uneven faces darker, ridges lighter; lighter toward the crotch
    def shade(k, i):
        th, z = TAU * i / sides, zs[k]
        return max(0.62, min(1.22, 0.82 + 0.25 * min(1.0, lobes(th, z) / 0.3) + 0.1 * math.sin(th * 3 + ph1) + 0.1 * z / H))
    loft(m, rings, mossy(0.92, 0.04), shade, caps=(0, len(rings) - 1))   # closed under the ground, so no column finds a gap
    top = rings[-3]
    return sum(top, Vector((0, 0, 0))) / sides, radius(H)


def gt_root(m, rnd, start, d, reach, h0, width, depth, steps=12, split=None, sub=0):
    """a buttress root: its ridge leaves the trunk at height `h0` and falls, steep then long, to under the ground `reach`
    metres from `start` along the plan direction `d` (wandering sideways); its section is a bell, narrow at the ridge
    and widening to `width` at the ground, its bottom `depth` under the ground. So it always meets the ground: no
    arch, no gap under it. At `split` (a share of its length) it throws two smaller roots off its sides. Returns the
    point where its ridge meets the ground (a socket)"""
    side = Vector((-d.y, d.x, 0))
    wander = rnd.uniform(0.6, 1.4) * (1 if rnd.random() < 0.5 else -1)
    ph = rnd.uniform(0, TAU)
    rings, sock = [], None
    n_sec = 10
    for j in range(steps + 1):
        f = j / steps
        # the ground track: out along d, curving sideways (stronger out at the tip)
        p = start + d * (reach * f) + side * (wander * math.sin(math.pi * f * 0.9 + ph * 0.2) * f * 1.6)
        # steep off the trunk, then a long low run (GT_RUN high) to the tip, which sinks under the ground
        ridge = (h0 - GT_RUN) * (1 - f) ** 2.6 + GT_RUN * (1 - f) ** 0.45 - 0.35 * f ** 4
        w = width * (0.28 + 0.72 * (1 - f) ** 0.8) * (1 + 0.08 * math.sin(f * 9 + ph))
        top = max(0.15, w * 0.5)
        # the bell: (side offset, height) from the ridge down one flank, across the bottom, up the other
        sec = []
        for i in range(n_sec):
            g = i / (n_sec - 1)                       # 0 at the ridge, 1 at the bottom
            hz = ridge + 0.15 - (ridge + 0.15 + depth) * g
            u = top + (w - top) * math.sin(g * math.pi / 2) ** 0.7   # a rounded back flaring to the ground
            sec.append((u, hz))
        ring = [p + side * u + Vector((0, 0, hz)) for u, hz in sec] + [p - side * u + Vector((0, 0, hz)) for u, hz in reversed(sec)]
        rings.append(ring)
        if sock is None and ridge <= 0:
            sock = (p, d, 2 * w)
    shade = lambda k, i: 0.78 + 0.3 * (1 - k / steps) * (1 - abs(i - n_sec) / n_sec)
    loft(m, rings, mossy(GT_MOSS[0] - 0.14, GT_MOSS[1]), shade, caps=(len(rings) - 1,))
    if split is not None and sub < 1:
        js = int(steps * split)
        f = js / steps
        p = start + d * (reach * f)
        ridge = (h0 - GT_RUN) * (1 - f) ** 2.6 + GT_RUN * (1 - f) ** 0.45
        for s in (-1, 1):
            a = math.atan2(d.y, d.x) + s * rnd.uniform(0.45, 0.8)
            dd = Vector((math.cos(a), math.sin(a), 0))
            gt_root(m, rnd, p - dd * 0.4, dd, reach * rnd.uniform(0.38, 0.5), ridge * 0.8, width * 0.5, depth, steps=7, sub=sub + 1)
    return sock if sock else (start + d * reach, d, 2 * width * 0.28)


def gt_limb(m, rnd, ctl, r0, r1, sides=9, steps=8):
    """a limb along a Catmull-Rom curve through `ctl`, tapering from `r0` to `r1`; its top faces mossy where level"""
    rings = []
    t_prev = None
    for j in range(steps + 1):
        f = j / steps
        p = catmull(ctl, f)
        d = (catmull(ctl, min(1, f + 0.02)) - catmull(ctl, max(0, f - 0.02))).normalized()
        if t_prev is None:
            t = frame(d)[0]
        else:
            t = t_prev - d * t_prev.dot(d)
            t = t.normalized() if t.length > 1e-6 else frame(d)[0]
        b = d.cross(t)
        t_prev = t
        r = r0 + (r1 - r0) * f ** 1.15   # the limb keeps its mass well out before it tapers
        rings.append([p + t * (math.cos(TAU * i / sides) * r * (1 + rnd.uniform(-0.05, 0.05))) + b * (math.sin(TAU * i / sides) * r) for i in range(sides)])
    loft(m, rings, mossy(0.86, 0.06), lambda k, i: 0.86 + 0.12 * k / steps, caps=(len(rings) - 1,))
    return catmull(ctl, 1.0)


# ---- the foliage system (GT round 5, D41): reusable by every tree family ------------------------------------------------
# A crown is built from data: a family's branching code gives the clusters' anchors (where, how big, which way), and a
# FOLIAGE style says how its foliage looks. Three levels, each its own treatment:
#   clusters   closed, faceted foliage forms with an irregular, lobed outline (foliage_cluster), each with smaller
#              secondary forms on its shoulders; all merged into one shell (shell_union), so nothing cuts through anything
#   leaves     sprays of simplified polygonal leaves (leaf_sprays), rooted in the shell where a style asks for them: its
#              tops, its outer edges, its undersides; a slot of their own, lighter at the tips
#   tone       vertex colour: each volume a shade apart, lighter on top and outside (canopy_light), leaves darker at the base
# Universal requirements (every family): the shell is closed and whole; leaves start on the shell, never float. The
# artistic choices (shape, lobes, leaf shape and density, zones, angles, tones) are the style's.

FOLIAGE = {
    # the great tree: broad, lobed clusters with secondary forms on their shoulders; big pointed leaves in sprays along
    # the outer edges and the tops, a few hanging from the undersides
    'great': dict(
        cluster=dict(segments=8, flat=(0.62, 0.8), lobes=(3, 5), lobe_depth=(0.12, 0.22), jitter=0.04, tilt=0.18, lip=0.12),
        secondary=dict(count=(1, 2), size=(0.45, 0.62), lift=(0.2, 0.5), out=(0.4, 0.65)),
        leaves=dict(length=(2.0, 3.0), width=0.64, fold=0.16, outline=((0.28, 0.42), (0.62, 0.5)), sink=0.3,
                    spacing=2.3, density=dict(top=0.07, edge=0.12, under=0.03),
                    arrange=dict(top='row', edge='row', under='fan'), count=dict(top=(2, 4), edge=(3, 5), under=(2, 3)),
                    step=0.82, stack=0.12, fan=0.35, lift=dict(top=(0.04, 0.2), edge=(-0.6, -0.25), under=(-1.3, -0.95)),
                    tone=(0.8, 1.14)),
        tone=0.06),
    # a younger broadleaf: rounder, tighter clusters, smaller leaves, denser on the tops (a second family's look through
    # the same system: rendered by tools/blender/gt_preview.py --family demo-broadleaf, not baked)
    'broadleaf': dict(
        cluster=dict(segments=9, flat=(0.75, 0.95), lobes=(2, 4), lobe_depth=(0.08, 0.15), jitter=0.04, tilt=0.1, lip=0.08),
        secondary=dict(count=(1, 2), size=(0.45, 0.6), lift=(0.25, 0.55), out=(0.4, 0.6)),
        leaves=dict(length=(0.6, 0.85), width=0.5, fold=0.1, outline=((0.3, 0.42), (0.6, 0.5)), sink=0.12,
                    spacing=0.75, density=dict(top=0.18, edge=0.45, under=0.06),
                    arrange=dict(top='fan', edge='row', under='fan'), count=dict(top=(3, 4), edge=(3, 4), under=(2, 3)),
                    step=0.6, stack=0.1, fan=0.55, lift=dict(top=(0.2, 0.5), edge=(-0.5, -0.15), under=(-1.2, -0.9)),
                    tone=(0.82, 1.14)),
        tone=0.05),
}


def foliage_cluster(rnd, c, s, d, F):
    """one foliage cluster: a closed, faceted form `s` m across its main axis, longer along its branch `d` and leaning
    out along it. Its outline is lobed (a few broad lobes of their own sizes, not a smooth wave, not a scallop), its top
    domed by two shoulders, its rim a short lip, its underside drawn up into it. Every corner moves a little at random
    (`jitter`): facets that read as made, not machined. Returns (vertices, triangles), closed and manifold"""
    K = F['cluster']
    n = K['segments']
    up = Vector((0, 0, 1))
    u = Vector((d.x, d.y, 0)).normalized()
    w = (up + u * K['tilt']).normalized()
    u = (u - w * u.dot(w)).normalized()
    v = w.cross(u)
    rx, ry = s * rnd.uniform(1.0, 1.25), s * rnd.uniform(0.8, 1.0)
    h = s * rnd.uniform(*K['flat'])
    lobes = [(rnd.randint(*K['lobes']), rnd.uniform(*K['lobe_depth']), rnd.uniform(0, TAU)) for _ in range(2)]
    shape = lambda th: 1 + lobes[0][1] * max(0.0, math.cos(lobes[0][0] * th + lobes[0][2])) ** 1.5 - lobes[1][1] * 0.6 * max(0.0, math.sin(lobes[1][0] * th + lobes[1][2]))

    def P(th, rf, zf):
        j = 1 + rnd.uniform(-K['jitter'], K['jitter'])
        return c + u * (math.cos(th) * rx * rf * shape(th) * j) + v * (math.sin(th) * ry * rf * shape(th) * j) + w * (h * zf * (1 + rnd.uniform(-K['jitter'], K['jitter'])))
    dt = TAU / n
    verts = [P(0, 0, 1.0)]

    def ring(rf, zf, off):
        first = len(verts)
        verts.extend(P(dt * (i + off), rf, zf) for i in range(n))
        return list(range(first, first + n))
    r1 = ring(0.48, 0.82, 0.0)
    r2 = ring(0.84, 0.46, 0.5)
    rim = ring(1.0, 0.0, 0.0)
    lip = ring(0.9, -K['lip'], 0.5)
    verts.append(c + w * (h * 0.1))
    bot = len(verts) - 1
    tris = [(0, r1[i], r1[(i + 1) % n]) for i in range(n)]
    for i in range(n):
        j = (i + 1) % n
        tris += [(r1[i], r2[i], r1[j]), (r1[j], r2[i], r2[j])]
        tris += [(r2[i], rim[j], r2[j]), (r2[i], rim[i], rim[j])]
        tris += [(rim[i], lip[i], rim[j]), (rim[j], lip[i], lip[j])]
        tris.append((lip[i], bot, lip[j]))
    inside = c + w * (h * 0.3)
    out = []
    for t in tris:
        a, b, cc = verts[t[0]], verts[t[1]], verts[t[2]]
        out.append(t if (b - a).cross(cc - a).dot((a + b + cc) / 3 - inside) >= 0 else (t[0], t[2], t[1]))
    return verts, out


def foliage_secondaries(rnd, c, s, d, F):
    """the smaller, irregular forms on a cluster's shoulders (the crown's secondary level): each its own size and lean,
    raised part way out of its parent, so the merged shell's outline breaks into lumps of several sizes"""
    S = F['secondary']
    up = Vector((0, 0, 1))
    out = []
    h = s * sum(F['cluster']['flat']) / 2
    for _ in range(rnd.randint(*S['count'])):
        a = rnd.uniform(0, TAU)
        rr = s * rnd.uniform(*S['out'])
        p = c + Vector((math.cos(a) * rr, math.sin(a) * rr, 0)) + up * (h * rnd.uniform(*S['lift']))
        out.append((p, s * rnd.uniform(*S['size']), Vector((math.cos(a), math.sin(a), 0))))
    return out


def shell_union(parts, min_piece):
    """clusters merged into one closed shell (Blender's boolean union, the manifold solver): no surface cuts through
    another; the seams where clusters meet are real edges. Drops any piece smaller than `min_piece` triangles (the
    slivers a union can leave). Returns its triangles"""
    objs = []
    for k, (vs, ts) in enumerate(parts):
        me = bpy.data.meshes.new('fol-part-%d' % k)
        me.from_pydata([tuple(p) for p in vs], [], [tuple(t) for t in ts])
        me.update()
        ob = bpy.data.objects.new('fol-part-%d' % k, me)
        bpy.context.scene.collection.objects.link(ob)
        objs.append(ob)
    coll = None
    if len(objs) > 1:
        coll = bpy.data.collections.new('fol-operands')
        bpy.context.scene.collection.children.link(coll)
        for ob in objs[1:]:
            bpy.context.scene.collection.objects.unlink(ob)
            coll.objects.link(ob)
        mod = objs[0].modifiers.new('union', 'BOOLEAN')
        mod.operation, mod.operand_type, mod.collection, mod.solver = 'UNION', 'COLLECTION', coll, 'MANIFOLD'
    dg = bpy.context.evaluated_depsgraph_get()
    ev = objs[0].evaluated_get(dg)
    me = ev.to_mesh()
    me.calc_loop_triangles()
    tris = [[Vector(me.vertices[i].co) for i in lt.vertices] for lt in me.loop_triangles]
    parent = list(range(len(me.vertices)))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x
    for lt in me.loop_triangles:
        a, b, c = (find(i) for i in lt.vertices)
        parent[b] = a
        parent[find(c)] = a
    size = {}
    for lt in me.loop_triangles:
        r = find(lt.vertices[0])
        size[r] = size.get(r, 0) + 1
    tris = [t for t, lt in zip(tris, me.loop_triangles) if size[find(lt.vertices[0])] >= min_piece]
    ev.to_mesh_clear()
    for ob in objs:
        mesh = ob.data
        bpy.data.objects.remove(ob)
        bpy.data.meshes.remove(mesh)
    if coll:
        bpy.data.collections.remove(coll)
    return tris


def leaf_sprays(m, rnd, shell, F, centre, light, slot):
    """sprays of simplified leaves rooted in the shell (the crown's finest level), placed by zone: the tops (faces
    facing up), the outer edges (facing out), the undersides (facing down), each zone its own density (sprays per square
    metre of shell) and angle; never closer than `spacing` to another spray. A spray is a fan of `spray` folded,
    pointed leaves leaving one point a little inside the shell; top leaves lie along the surface, edge leaves reach out
    and down, under leaves hang. Lighter at the tips, darker at the base. Returns the sprays' roots (for the tests)"""
    L = F['leaves']
    up = Vector((0, 0, 1))
    cand = []
    for tri in shell:
        n = normal_of(tri)
        area = (tri[1] - tri[0]).cross(tri[2] - tri[0]).length / 2
        zone = 'top' if n.z > 0.55 else 'under' if n.z < -0.55 else 'edge'
        k = area * L['density'][zone]
        while k > 0:
            if rnd.random() < k:
                a, b = rnd.random(), rnd.random()
                if a + b > 1:
                    a, b = 1 - a, 1 - b
                cand.append((tri[0] + (tri[1] - tri[0]) * a + (tri[2] - tri[0]) * b, n, zone))
            k -= 1
    grid, roots = {}, []
    sp = L['spacing']
    # every leaf's base is snapped onto the shell (a row runs along a curved rim: unsnapped, its outer leaves would
    # leave the surface)
    surf = BVHTree.FromPolygons([tuple(q) for tri in shell for q in tri], [[3 * i, 3 * i + 1, 3 * i + 2] for i in range(len(shell))], all_triangles=True)
    for p, n, zone in cand:
        key = (int(p.x // sp), int(p.y // sp), int(p.z // sp))
        near = [q for dx in (-1, 0, 1) for dy in (-1, 0, 1) for dz in (-1, 0, 1) for q in grid.get((key[0] + dx, key[1] + dy, key[2] + dz), [])]
        if any((q - p).length < sp for q in near):
            continue
        grid.setdefault(key, []).append(p)
        roots.append(p)
        out = Vector((p.x - centre.x, p.y - centre.y, 0))
        out = out.normalized() if out.length > 1e-6 else Vector((1, 0, 0))
        if zone == 'top':                              # along the slope, outward, lifted off the surface
            fwd = out - n * out.dot(n)
            fwd = fwd.normalized() if fwd.length > 1e-6 else frame(n)[0]
            axis = n
        else:                                          # out from the edge, drooping; or hanging from the underside
            fwd, axis = out, up
        base0 = p - n * L['sink']
        k = rnd.randint(*L['count'][zone])
        row = L['arrange'][zone] == 'row'
        along = axis.cross(fwd).normalized()          # the rim's direction at the spray (a row runs along it)
        for i in range(k):
            off = (i - (k - 1) / 2)
            fan = off * (L['fan'] * 0.35 if row else L['fan']) + rnd.uniform(-0.1, 0.1)
            lift = rnd.uniform(*L['lift'][zone])
            if row:                                    # shingled: each leaf along the row lies a little over the last
                lift += L['stack'] * (i - (k - 1) / 2)
            ln = rnd.uniform(*L['length'])
            wd = L['width'] * ln * rnd.uniform(0.88, 1.08)
            # a row: leaves side by side along the rim, each overlapping the next by a share (`step` of a leaf's width);
            # a fan: leaves from one point
            base = base0
            if row:
                hit = surf.find_nearest(p + along * (off * wd * L['step']))
                base = (hit[0] - hit[1].normalized() * L['sink']) if hit[0] is not None else base0
            d0 = fwd * math.cos(fan) + axis.cross(fwd) * math.sin(fan)
            dirl = (d0 * math.cos(lift) + axis * math.sin(lift)).normalized()
            side = dirl.cross(axis)
            side = side.normalized() if side.length > 1e-6 else frame(dirl)[0]
            nn = side.cross(dirl).normalized()
            if nn.dot(axis if zone != 'under' else out) < 0:
                nn = -nn
            # the leaf: a pointed oval (its outline: pairs of (share of its length, share of its width) between base and
            # tip), folded along its midrib
            T = base + dirl * ln
            ribs = [base + dirl * (ln * f) + nn * (L['fold'] * ln * math.sin(math.pi * f)) for f, _ in L['outline']]
            left = [base + dirl * (ln * f) + side * (wd * w) for f, w in L['outline']]
            right = [base + dirl * (ln * f) - side * (wd * w) for f, w in L['outline']]
            t0, t1 = L['tone']
            g = light(T) * rnd.uniform(0.95, 1.05)
            chain = [base] + ribs + [T]
            tone = lambda j: t0 + (t1 - t0) * j / (len(chain) - 1)
            tris = []
            for j in range(len(ribs) + 1):
                a0, a1 = chain[j], chain[j + 1]
                for edge in (left, right):
                    if j < len(ribs):
                        tris.append(([a0, edge[j], a1], [tone(j), tone(j + 1) * 0.95, tone(j + 1)]))
                    if j > 0:
                        e0 = edge[j - 1]
                        e1 = edge[j] if j < len(ribs) else T
                        if j < len(ribs):
                            tris.append(([a0, e0, edge[j]], [tone(j), tone(j) * 0.95, tone(j + 1) * 0.95]))
                        else:
                            tris.append(([a0, e0, T], [tone(j), tone(j) * 0.95, t1 * 1.03]))
            for tri, sh in tris:
                if normal_of(tri).dot(nn) < 0:
                    tri, sh = tri[::-1], sh[::-1]
                m.face(tri, slot, [x * g for x in sh])
    return roots


def foliage_crown(m, rnd, anchors, F, light, centre, shell_slot, leaf_slot, min_piece=40):
    """a crown from its anchors (a list of volumes, each a list of (centre, size, direction) clusters) in style `F`:
    each cluster with its secondary forms, all merged into one shell, each volume a tone of its own; then the leaf
    sprays on it. Returns the shell's triangles and the sprays' roots"""
    tones = [rnd.uniform(1 - F['tone'], 1 + F['tone']) for _ in anchors]
    owners, parts = [], []
    for vi, vol in enumerate(anchors):
        for c, s, d in vol:
            owners.append((c, vi))
            parts.append(foliage_cluster(rnd, c, s, d, F))
            for c2, s2, d2 in foliage_secondaries(rnd, c, s, d, F):
                owners.append((c2, vi))
                parts.append(foliage_cluster(rnd, c2, s2, d2, F))
    shell = shell_union(parts, min_piece)
    for tri in shell:
        g = (tri[0] + tri[1] + tri[2]) / 3
        tone = tones[min(owners, key=lambda o: (o[0] - g).length_squared)[1]]
        m.face(tri, shell_slot, [light(p) * tone for p in tri])
    roots = leaf_sprays(m, rnd, shell, F, centre, light, leaf_slot)
    return shell, roots


def gt_crown(m, rnd, P, crotch, cr):
    """the great tree's limbs and crown. The branching is this family's: a few heavy leaders and lighter limbs climb out
    of the crotch in S-bends and spread; each carries one crown volume, anchored at its tip, at its side branches' tips,
    above the limb short of its tip (so the limb passes under it) and in an upper layer set back and higher; a top
    volume sits over the crotch. The foliage is the shared system's (foliage_crown) in the preset's style (FOLIAGE)"""
    C = P['crown']
    F = FOLIAGE[C['foliage']]
    R, base, H = C['radius'], C['base'], P['height']
    up = Vector((0, 0, 1))
    volumes = []
    nl = P['limbs']
    offs = rnd.uniform(0, TAU)
    leaders = set(rnd.sample(range(nl), min(nl, C['leaders'])))
    flat = sum(F['cluster']['flat']) / 2
    for k in range(nl):
        a = offs + TAU * k / nl + rnd.uniform(-0.3, 0.3)
        d = Vector((math.cos(a), math.sin(a), 0))
        side = Vector((-d.y, d.x, 0))
        reach = R * rnd.uniform(*C['reach'])
        rise = base - crotch.z + rnd.uniform(*C['rise'])
        swing = side * rnd.uniform(1.0, 2.2) * (1 if rnd.random() < 0.5 else -1)
        # an S-bend: out one way, back the other, out again at the tip; a kink up where it turns
        ctl = [crotch - up * 2.4 + d * cr * 0.2, crotch + d * cr * 0.65 + up * 0.5,
               crotch + d * reach * 0.3 + up * (rise * 0.55) - swing * 0.6,
               crotch + d * reach * 0.62 + up * (rise * 0.95) + swing * 0.5,
               crotch + d * reach + up * rise + swing * 1.3]
        r0 = cr * (rnd.uniform(0.78, 0.9) if k in leaders else rnd.uniform(0.55, 0.66))
        tip = gt_limb(m, rnd, ctl, r0, 0.42, steps=10)
        s = C['puff'] * rnd.uniform(1.0, 1.25)
        vol = [(tip + up * (s * flat * 0.25), s, d)]
        for j in range(C['secondaries']):
            t = (0.5, 0.74)[j % 2]
            p = catmull(ctl, t)
            sg = (-1, 1)[(j + k) % 2]
            a2 = a + sg * rnd.uniform(0.6, 1.0)
            d2 = Vector((math.cos(a2), math.sin(a2), 0))
            L2 = reach * rnd.uniform(0.3, 0.42)
            r2 = rnd.uniform(1.5, 3.5)
            end = p + d2 * L2 + up * r2
            gt_limb(m, rnd, [p, p + d2 * (L2 * 0.5) + up * (r2 * 0.6) - side * 0.6, end], (r0 + (0.42 - r0) * t ** 1.2) * 0.55, 0.24, sides=7, steps=6)
            s2 = C['puff'] * rnd.uniform(0.7, 0.92)
            vol.append((end + up * (s2 * flat * 0.2), s2, d2))
        p = catmull(ctl, 0.62)
        s1 = C['puff'] * rnd.uniform(0.8, 1.0)
        vol.append((p + up * (s1 * flat * 0.95), s1, d))
        low = list(vol)
        for j in range(C['upper']):
            q0, q1 = low[j % len(low)][0], low[(j + 1) % len(low)][0]
            q = q0.lerp(q1, rnd.uniform(0.35, 0.65))
            q = q + (Vector((crotch.x, crotch.y, q.z)) - q) * rnd.uniform(0.12, 0.25)
            su = C['puff'] * rnd.uniform(0.75, 0.95)
            vol.append((q + up * (s * flat * rnd.uniform(0.95, 1.3)), su, d))
        volumes.append(vol)
    top = []
    for k in range(C['top']):
        a = offs + TAU * (k + 0.5) / max(1, C['top']) + rnd.uniform(-0.4, 0.4)
        d = Vector((math.cos(a), math.sin(a), 0))
        s = C['puff'] * rnd.uniform(0.95, 1.15)
        top.append((crotch + d * (R * 0.18) + up * (H - crotch.z - s * flat * rnd.uniform(0.9, 1.3)), s, d))
    if top:
        # a central leader carries the top volume (no volume floats: every one sits on a limb)
        mid = sum((c for c, _, _ in top), Vector((0, 0, 0))) / len(top)
        lean = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0))
        gt_limb(m, rnd, [crotch - up * 2.0, crotch + up * ((mid.z - crotch.z) * 0.4) + lean, mid - up * (C['puff'] * flat * 0.3)], cr * 0.6, 0.45, steps=8)
        volumes.append(top)
    light = canopy_light(Vector((crotch.x, crotch.y, H - 3.0)), R + 2.0, H - base)
    foliage_crown(m, rnd, volumes, F, light, Vector((crotch.x, crotch.y, 0)), 'gt-leaf', 'gt-leaves', GT_MIN_PIECE)


def great_tree(seed):
    """the great tree: trunk, buttress roots and crown by the preset its seed names (GT_SEEDS). Its sockets are where its
    roots' ridges meet the ground (the shape system's later solid roots fit to them, EA2d)"""
    P = GT_PRESETS[GT_SEEDS[seed]]
    rnd, m = random.Random(seed), Mesh()
    nb, (h_lo, h_hi), (r_lo, r_hi) = P['buttress']
    roots = [TAU * k / nb + rnd.uniform(-0.3, 0.3) for k in range(nb)]
    crotch, cr = gt_trunk(m, rnd, P, roots)
    r0 = P['trunk'][0]
    sockets = []
    for a in roots:
        d = Vector((math.cos(a), math.sin(a), 0))
        p, dd, w = gt_root(m, rnd, d * r0 * 0.35, d, rnd.uniform(r_lo, r_hi) - r0 * 0.35, rnd.uniform(h_lo, h_hi), r0 * rnd.uniform(0.42, 0.52), GT_ROOT_DEPTH, split=rnd.uniform(0.55, 0.68))
        sockets.append({'at': [round(p.x, 3), 0, round(-p.y, 3)], 'dir': [round(dd.x, 3), 0, round(-dd.y, 3)], 'width': round(w, 3)})
    # minor roots between the buttresses: low, short, surfacing from the foot
    for k in range(P['minor']):
        a = roots[k % nb] + TAU / nb * 0.5 + rnd.uniform(-0.2, 0.2)
        d = Vector((math.cos(a), math.sin(a), 0))
        gt_root(m, rnd, d * r0 * 0.6, d, rnd.uniform(4.0, 6.5), rnd.uniform(1.4, 2.4), r0 * 0.22, GT_ROOT_DEPTH, steps=7, sub=1)
    gt_crown(m, rnd, P, crotch, cr)
    m.sockets = sockets
    return m


def demo_broadleaf(seed):
    """a second tree family's crown through the same foliage system, in the `broadleaf` style: a younger tree, a plain
    trunk and a few limbs, rounder clusters, small dense leaves. Rendered by tools/blender/gt_preview.py to show the
    system serves other families; not baked (DEMOS)"""
    rnd, m = random.Random(seed), Mesh()
    top = trunk(m, rnd, 0.6, 0.42, 4.5, sides=9, flare=0.4, flare_h=0.4)
    up = Vector((0, 0, 1))
    vols = []
    for k in range(4):
        a = TAU * k / 4 + rnd.uniform(-0.3, 0.3)
        d = Vector((math.cos(a), math.sin(a), 0))
        tip = gt_limb(m, rnd, [top - up * 0.5, top + d * 1.2 + up * 1.2, top + d * 2.6 + up * 2.6], 0.3, 0.12, sides=7, steps=5)
        vols.append([(tip + up * 0.4, rnd.uniform(1.5, 1.9), d), (tip - d * 1.0 + up * 1.4, rnd.uniform(1.2, 1.5), d)])
    vols.append([(top + up * 4.2, 1.9, Vector((1, 0, 0)))])
    light = canopy_light(top + up * 4.0, 4.0, 4.0)
    foliage_crown(m, rnd, vols, FOLIAGE['broadleaf'], light, Vector((top.x, top.y, 0)), 'gt-leaf', 'gt-leaves', 30)
    return m


DEMOS = {'demo-broadleaf': ([901], demo_broadleaf)}


# ---- the ground and the rocks it stands among: families of their own, placed beside the tree -------------------------

KNOLL = dict(top=1.0, dome=0.2, plateau=(16.0, 18.0), shoulder=6.0, outer=32.0, rim=-3.0, sides=56, rings=14)


def gt_knoll(seed):
    """a raised, grassy knoll: a near-level top (undulating by under a third of the roots' depth) of uneven outline,
    a rounded shoulder, then a long fall to `rim` under the ground at `outer` (beyond the play edge no ground meets it).
    Steep faces show soil. Temporary context for the great tree on the bench; the pool basin's terrain replaces it"""
    K, rnd, m = KNOLL, random.Random(seed), Mesh()
    n, nr = K['sides'], K['rings']
    ph = [rnd.uniform(0, TAU) for _ in range(3)]
    edge = [K['plateau'][0] + (K['plateau'][1] - K['plateau'][0]) * (0.5 + 0.3 * math.sin(TAU * i / n * 2 + ph[0]) + 0.2 * math.sin(TAU * i / n * 5 + ph[1])) for i in range(n)]

    def height(r, i):
        e = edge[i]
        if r <= e:
            th = TAU * i / n
            return K['top'] + K['dome'] * (1 - (r / e) ** 2) + 0.12 * math.sin(r * 0.45 + ph[2]) * math.cos(th * 3) * min(1.0, r / 6)
        if r <= e + K['shoulder']:
            g = (r - e) / K['shoulder']
            return K['top'] * (1 - g * g * (3 - 2 * g)) * 1.0
        g = (r - e - K['shoulder']) / max(1e-6, K['outer'] - e - K['shoulder'])
        return K['rim'] * g ** 1.3
    pts = []
    for k in range(nr + 1):
        rows = []
        for i in range(n):
            f = k / nr
            if k == 0:
                r = 0.0
            else:
                e = edge[i]
                # rings dense across the shoulder, sparse on the top and the fall
                knots = [0, e * 0.45, e * 0.8, e, e + K['shoulder'] * 0.35, e + K['shoulder'] * 0.7, e + K['shoulder'], (e + K['shoulder'] + K['outer']) / 2, K['outer']]
                r = catmull([(x, 0, 0) for x in knots], f).x
            th = TAU * i / n + (rnd.uniform(-0.02, 0.02) if 0 < k < nr else 0)
            jit = rnd.uniform(-0.25, 0.25) if 0 < k < nr else 0
            rows.append(Vector((math.cos(th) * (r + jit), math.sin(th) * (r + jit), height(r, i))))
        pts.append(rows)
    for k in range(nr):
        for i in range(n):
            j = (i + 1) % n
            q = [pts[k][i], pts[k + 1][i], pts[k + 1][j], pts[k][j]] if k else [pts[0][0], pts[1][i], pts[1][j]]
            for tri in ([q[0], q[1], q[2]], [q[0], q[2], q[3]]) if k else ([q[0], q[1], q[2]],):
                nz = normal_of(tri)
                if nz.z < 0:
                    tri = tri[::-1]
                    nz = -nz
                slot = 'gt-soil' if nz.z < 0.6 else 'gt-turf'
                m.face(tri, slot, [0.92 + 0.08 * (p.z - K['rim']) / (K['top'] - K['rim']) for p in tri])
    return m


def gt_boulder(seed):
    """a faceted boulder: an icosphere squashed and jittered, then cut by a few planes into large flat faces (the
    concept's stones); its top faces mossy. About 1 m across before its placement's scale; its foot 0.12 m under its
    origin, so it sits into the ground"""
    rnd, m = random.Random(seed), Mesh()
    vs, fs = ico(1)
    sx, sy, sz = rnd.uniform(0.9, 1.2), rnd.uniform(0.75, 1.0), rnd.uniform(0.55, 0.8)
    cuts = []
    for _ in range(rnd.randint(4, 6)):
        a, e = rnd.uniform(0, TAU), rnd.uniform(-0.2, 1.2)
        cuts.append((Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))), rnd.uniform(0.32, 0.42)))
    pts = []
    for p in vs:
        q = Vector((p.x * sx, p.y * sy, p.z * sz)) * 0.5 * (1 + rnd.uniform(-0.08, 0.08))
        for nrm, dist in cuts:
            o = q.dot(nrm) - dist
            if o > 0:
                q -= nrm * o
        q.z = max(q.z, -0.25)
        pts.append(q + Vector((0, 0, 0.25 * 0.5)))
    for a, b, c in fs:
        tri = [pts[a], pts[b], pts[c]]
        nz = normal_of(tri)
        if nz.length < 1e-9:
            continue
        m.face(tri, 'gt-moss' if nz.z > 0.88 else 'gt-rock', [0.95 + 0.1 * (p.z + 0.25) for p in tri])
    return m


FAMILIES = {
    'tree-broadleaf': ([101, 102, 103, 104, 105, 106], tree_broadleaf),
    'tree-berry': ([201, 202, 203], tree_berry),
    'bush-berry': ([301, 302, 303], lambda s: bush(s, True)),
    'bush-broadleaf': ([311, 312, 313], lambda s: bush(s, False)),
    'bamboo': ([401, 402, 403], bamboo),
    'tuft': ([501, 502, 503, 504], tuft),
    'leaf-clump': ([511, 512, 513, 514], leaf_clump),
    'fern': ([521, 522, 523, 524], fern),
    'daisy': ([531, 532, 533, 534], daisy),
    'foxglove': ([541, 542, 543, 544], foxglove),
    'reed': ([551, 552, 553, 554], reed),
    'stump': ([601, 602], stump),
    'log': ([611, 612], log),
    # the great tree's presets, a file each (one would overflow 16-bit indices; a map fetches only the one it places)
    'great-tree': ([701], great_tree),
    'great-tree-wide': ([702], great_tree),
    'great-tree-tall': ([703], great_tree),
    'gt-knoll': ([801], gt_knoll),
    'gt-boulder': ([811, 812, 813, 814], gt_boulder),
}


# ---- the bake and the file -----------------------------------------------------------------------------------------

def normal_of(p):
    n = (p[1] - p[0]).cross(p[2] - p[0])
    return n.normalized() if n.length > 1e-12 else Vector((0, 0, 1))


def bake(m, seed):
    """per-corner occlusion by a seeded cosine hemisphere over the piece itself and the ground (z < 0), 0 .. 1; the reach
    scales with the piece's size (a canopy's inside darkens, a blade's foot)"""
    verts, polys = [], []
    for pts, _, _ in m.faces:
        polys.append([len(verts), len(verts) + 1, len(verts) + 2])
        verts += [tuple(p) for p in pts]
    tree = BVHTree.FromPolygons(verts, polys, all_triangles=True)
    zs = [p[2] for p in verts]
    reach = max(0.08, min(1.0, (max(zs) - min(zs)) * 0.35))
    rnd = random.Random(seed * 7919)
    out = []
    for pts, _, _ in m.faces:
        n = normal_of(pts)
        t, b = frame(n)
        c = (pts[0] + pts[1] + pts[2]) / 3
        row = []
        for p in pts:
            q = p.lerp(c, 0.08) + n * 1e-3
            hit = 0.0
            for _ in range(AO_RAYS):
                u1, u2 = rnd.random(), rnd.random()
                r, phi = math.sqrt(u1), TAU * u2
                d = (t * (r * math.cos(phi)) + b * (r * math.sin(phi)) + n * math.sqrt(max(0.0, 1 - u1))).normalized()
                loc, _, _, dist = tree.ray_cast(q, d, reach)
                gd = q.z / -d.z if d.z < 0 else float('inf')
                if loc is not None and (gd > dist):
                    hit += 1.0 - dist / reach
                elif gd < reach:
                    hit += 1.0 - gd / reach
            row.append(max(0.0, 1.0 - hit / AO_RAYS))
        out.append(row)
    return out


def write(name, seeds, build, outdir, ver):
    variants, pos, nrm, ao, sh, idx, extra = [], [], [], [], [], [], {}
    for seed in seeds:
        m = build(seed)
        if hasattr(m, 'sockets'):
            extra.setdefault('sockets', []).append(m.sockets)
        occl = bake(m, seed)
        # parts: faces sorted by slot (stable), so each slot's indices are one range
        order = sorted(range(len(m.faces)), key=lambda i: m.faces[i][1])
        v0, i0, parts = len(pos), len(idx), []
        for fi in order:
            pts, slot, shades = m.faces[fi]
            if not parts or parts[-1]['slot'] != slot:
                parts.append({'slot': slot, 'ifirst': len(idx), 'icount': 0})
            n = normal_of(pts)
            base = len(pos) - v0
            for p, s, a in zip(pts, shades, occl[fi]):
                pos.append((p.x, p.z, -p.y))  # Blender z-up -> the game's y-up
                nrm.append((n.x, n.z, -n.y))
                ao.append(a)
                sh.append(s)
            idx.extend([v0 + base, v0 + base + 1, v0 + base + 2])
            parts[-1]['icount'] += 3
        variants.append({'name': '%s-%d' % (name, seed), 'seed': seed, 'vfirst': v0, 'vcount': len(pos) - v0, 'ifirst': i0, 'icount': len(idx) - i0, 'parts': parts})
    lo = [min(p[i] for p in pos) for i in range(3)]
    hi = [max(p[i] for p in pos) for i in range(3)]
    span = [max(hi[i] - lo[i], 1e-9) for i in range(3)]
    q = lambda p: [int(round((p[i] - lo[i]) / span[i] * 65535)) for i in range(3)]
    meta = {'name': name, 'blender': '.'.join(map(str, ver)), 'seeds': seeds, 'min': lo, 'max': hi, 'variants': variants, 'vertices': len(pos), 'indices': len(idx)}
    wide = len(pos) > 65535                  # a file over 65,535 vertices takes 32-bit indices (src/render/world3d/eam.ts)
    if wide:
        meta['index32'] = True
    meta.update(extra)
    js = json.dumps(meta, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    blob = bytearray(b'EAM2' + struct.pack('<I', len(js)) + js)
    for p, n, a, s in zip(pos, nrm, ao, sh):
        blob += struct.pack('<3H', *q(p)) + struct.pack('<3bBB', *[int(round(max(-1, min(1, c)) * 127)) for c in n], int(round(max(0.0, min(1.0, a)) * 255)), int(round(max(0.0, min(1.0, s - 0.5)) * 255)))
    blob += b'\0' * (-len(blob) % 4)
    for i in idx:
        blob += struct.pack('<I' if wide else '<H', i)
    path = os.path.join(outdir, name + '.eam')
    with open(path, 'wb') as fh:
        fh.write(bytes(blob))
    tri = [vv['icount'] // 3 for vv in variants]
    print('ea2c_vegetation: %s: %d variants, triangles %s, %d vertices, %d bytes' % (path, len(variants), tri, len(pos), len(blob)))


def main():
    outdir, only, allow = args()
    ver = tuple(bpy.app.version)
    if ver != PIN and not allow:
        sys.exit('ea2c_vegetation: Blender %s is not the pinned %s; pass --allow-version to bake anyway' % ('.'.join(map(str, ver)), '.'.join(map(str, PIN))))
    os.makedirs(outdir, exist_ok=True)
    for name, (seeds, build) in FAMILIES.items():
        if only and name not in only:
            continue
        write(name, seeds, build, outdir, ver)


if __name__ == '__main__':
    main()
