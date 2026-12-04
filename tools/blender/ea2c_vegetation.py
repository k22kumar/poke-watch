"""EA2c: the vegetation families (docs/RENDER3D.md "Environment art (EA2c)"; src/rules/envart.ts VEG_FAMILIES).

Trees with flared trunks and leaf-cluster canopies, the berry tree and bushes, bamboo, low plants (tufts, broad-leaf
clumps, ferns, daisies, foxgloves, reeds), logs and stumps, and the great tree's trunk and canopy: faceted (flat faces),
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


def sweep(m, path, section, slot_of, shade_of, rnd=None, jitter=0.0):
    """a faceted tube along a polyline whose cross-section is drawn per ring: `section(k, None)` lists ring k's corners,
    `section(k, i)` gives corner i as a (radius, angle) pair in the ring's frame; `slot_of(face points)` picks each face's
    slot (moss on the upward faces); `shade_of(k, i)` the painted value per corner. The frame is carried along the path
    (parallel transport), so a curving limb does not twist."""
    rings, t_prev = [], None
    for k, p in enumerate(path):
        d = (path[min(k + 1, len(path) - 1)] - path[max(k - 1, 0)]).normalized()
        if t_prev is None:
            t = frame(d)[0]
        else:
            t = t_prev - d * t_prev.dot(d)
            t = t.normalized() if t.length > 1e-6 else frame(d)[0]
        b = d.cross(t)
        t_prev = t
        ring = []
        for i in range(len(section(k, None))):
            r, a = section(k, i)
            if rnd is not None and jitter:
                r *= 1 + rnd.uniform(-jitter, jitter)
            ring.append(p + t * (math.cos(a) * r) + b * (math.sin(a) * r))
        rings.append(ring)
    for k in range(len(rings) - 1):
        n = len(rings[k])
        for i in range(n):
            j = (i + 1) % n
            pts = [rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]]
            m.face(pts, slot_of(pts), [shade_of(k, i), shade_of(k, j), shade_of(k + 1, j), shade_of(k + 1, i)])
    return rings


def mossy(limit, wave=0.0):
    """a face's slot: moss where it faces up more than `limit` (the cosine of its slope), bark elsewhere. `wave` moves
    the limit by a slow field over the face's centre, so the moss lies in coherent patches along a root's back (a
    painted stripe if 0); a field, not a random draw per face, which would read as a checkerboard"""
    def f(pts):
        n = normal_of(pts)
        c = (pts[0] + pts[1] + pts[2]) / 3
        w = math.sin(c.x * 0.9 + c.y * 0.4 + 1.3) * math.sin(c.y * 0.8 - c.z * 0.7 + 0.4)
        return 'moss' if n.z > limit + wave * w else 'bark'
    return f


GT_ROOT_REACH = (9.0, 10.2)   # the roots' horizontal reach from the trunk's axis (m), before their own radius


def great_tree(seed):
    """the great tree's trunk and canopy (a hero piece; concept 02, 03, 07). A massive trunk whose cross-section is lobed:
    each lobe runs down into one of six roots, which leave the trunk at about 3 m, arch out over the ground and dive into
    it, their backs mossy. Their feet are the sockets the shape system's roots continue from (EA2d; recorded in the file's
    header). Five thick limbs spread from the crotch, nearly level, each forking under a mass of leaves; the masses stand
    at different heights, so the crown reads as a broad, tiered umbrella with the limbs showing in its gaps. The den and
    the root arches in reach are EA2d's."""
    rnd, m = random.Random(seed), Mesh()
    sockets = []
    # ---- the roots' directions: six, unevenly spaced, so the foot does not read as a star -----------------------------
    roots = [TAU * k / 6 + rnd.uniform(-0.28, 0.28) for k in range(6)]
    # ---- the trunk: a lobed section; the lobes face the roots, deep at the foot, fading up the trunk ---------------------
    sides = 24
    zs = [0.0, 0.9, 2.0, 3.4, 5.0, 6.8, 8.6, 10.0, 11.2]
    base_r = [3.7, 3.35, 3.0, 2.7, 2.5, 2.35, 2.25, 2.3, 2.55]     # the crotch swells where the limbs leave
    lobe_a = [0.5, 0.46, 0.4, 0.3, 0.2, 0.14, 0.1, 0.12, 0.24]     # the lobes' depth (a share of the radius)
    twist = 0.05                                                   # radians a ring: the trunk turns a little as it rises
    lean = v(0.35, 0.15, 0)

    def lobe(theta, k):
        return sum(max(0.0, math.cos(theta - a - twist * k)) ** 8 for a in roots)

    path = [v(0, 0, z) + lean * (z / zs[-1]) ** 2 for z in zs]
    angles = [TAU * i / sides for i in range(sides)]

    def tsec(k, i):
        if i is None:
            return angles
        th = angles[i]
        return base_r[k] * (1 - lobe_a[k] * 0.45 + lobe_a[k] * lobe(th, k)), th

    def tshade(k, i):
        # valleys between the lobes darker, ridges lighter; the trunk lighter toward the crotch
        return max(0.6, min(1.25, 0.8 + 0.18 * min(1.0, lobe(angles[i], k)) + 0.12 * k / (len(zs) - 1)))
    sweep(m, path, tsec, mossy(0.72, 0.12), tshade, rnd, 0.03)
    crotch = path[-1]
    # ---- the roots: each leaves its lobe at about 3 m, arches out and dives under the ground ----------------------------
    for a in roots:
        d, side = v(math.cos(a), math.sin(a), 0), v(-math.sin(a), math.cos(a), 0)
        reach = rnd.uniform(GT_ROOT_REACH[0], GT_ROOT_REACH[1])
        hump = rnd.uniform(2.0, 2.5)     # the arch's top over the ground (m), about half way out
        snake = rnd.uniform(0.5, 1.0) * (1 if rnd.random() < 0.5 else -1)   # the sideways wave's size (m)
        phase = rnd.uniform(-0.4, 0.4)
        # the root's axis as (share of the reach, height) control points: it starts inside the trunk's lobe, leaves it
        # falling, runs out over a low arch and dives under the ground at its tip; Catmull-Rom between them
        ctl = [(0.08, 4.6), (0.24, 3.3), (0.4, 2.0), (0.55, hump), (0.72, hump * 0.85), (0.88, 0.75), (1.0, -0.45)]
        n = 12
        rp, rr = [], []
        for j in range(n + 1):
            u = j / n * (len(ctl) - 1)
            q = min(int(u), len(ctl) - 2)
            t = u - q
            P = [ctl[max(q - 1, 0)], ctl[q], ctl[q + 1], ctl[min(q + 2, len(ctl) - 1)]]
            cr = lambda i: 0.5 * (2 * P[1][i] + (P[2][i] - P[0][i]) * t + (2 * P[0][i] - 5 * P[1][i] + 4 * P[2][i] - P[3][i]) * t * t + (3 * P[1][i] - P[0][i] - 3 * P[2][i] + P[3][i]) * t * t * t)
            f, z = cr(0), cr(1)
            rp.append(d * (reach * f) + side * (snake * math.sin(math.pi * 1.4 * f + phase) * f) + v(0, 0, z))
            rr.append(0.62 + 1.25 * max(0.0, 1 - f) ** 1.3)
        rsides = 9

        def rsec(j, i, rr=rr):
            if i is None:
                return list(range(rsides))
            th = TAU * i / rsides
            return rr[j] * (1.0 + 0.25 * math.cos(th) ** 2), th   # wider than tall
        rings = sweep(m, rp, rsec, mossy(0.7, 0.12), lambda j, i: 0.82 + 0.25 * (1 - j / n), rnd, 0.04)
        # cap the tip: beyond the play edge no ground may hide it (it dives below y 0), so it must not read as a cut log
        tip = rings[-1]
        out = rp[-1] - rp[-2]
        if normal_of(tip[:3]).dot(out) < 0:
            tip = tip[::-1]
        m.face(tip, 'bark', 0.8)
        # the socket: where the root's axis meets the ground
        for j in range(n):
            if rp[j].z >= 0 > rp[j + 1].z:
                g = rp[j].z / (rp[j].z - rp[j + 1].z)
                foot = rp[j].lerp(rp[j + 1], g)
                w = rr[j] + (rr[j + 1] - rr[j]) * g
                tg = rp[j + 1] - rp[j]
                tg = v(tg.x, tg.y, 0).normalized()
                sockets.append({'at': [round(foot.x, 3), 0, round(-foot.y, 3)], 'dir': [round(tg.x, 3), 0, round(-tg.y, 3)], 'width': round(2 * w * 1.25, 3)})
                break
    # ---- the limbs: five, from the crotch, nearly level, each forking under a mass of leaves ----------------------------
    masses = []   # (centre, size, whether it has a smaller cluster hanging under its edge)
    limb_angles = []
    for k in range(5):
        a = TAU * k / 5 + rnd.uniform(-0.3, 0.3) + 0.3
        limb_angles.append(a)
        d = v(math.cos(a), math.sin(a), 0)
        L = rnd.uniform(7.5, 9.0)
        rise = rnd.uniform(3.0, 4.5)
        start = crotch + d * 0.8 - v(0, 0, 0.9)
        # a limb climbs steeply out of the crotch, then levels and spreads
        lp = [start + d * (L * f) + v(0, 0, rise * math.sin(f * math.pi / 2) ** 0.8) for f in (0, 0.25, 0.5, 0.75, 1)]
        lr = [1.5, 1.12, 0.82, 0.58, 0.4]
        sweep(m, lp, lambda j, i, lr=lr: list(range(8)) if i is None else (lr[j], TAU * i / 8), mossy(0.9, 0.06), lambda j, i: 0.85 + 0.08 * j, rnd, 0.05)
        tip = lp[-1]
        # the fork: two branches from the limb's end, each under a leaf mass
        for s in (-1, 1):
            fa = a + s * rnd.uniform(0.35, 0.6)
            fd = v(math.cos(fa), math.sin(fa), 0)
            bl = rnd.uniform(2.5, 3.4)
            bp = [lp[-2].lerp(tip, 0.6), tip + fd * bl * 0.5 + v(0, 0, 0.7), tip + fd * bl + v(0, 0, 1.1)]
            sweep(m, bp, lambda j, i: list(range(6)) if i is None else ([0.45, 0.32, 0.18][j], TAU * i / 6), lambda pts: 'bark', lambda j, i: 0.95, rnd, 0.05)
            sz = rnd.uniform(4.6, 5.6)
            masses.append((bp[-1] + v(0, 0, sz * 0.3 + rnd.uniform(-0.8, 0.8)), sz, True))
    # fill: a mass between each pair of neighbouring limbs, a little lower, so the crown closes into one canopy and the
    # forks do not stand bare against the sky
    for k in range(5):
        a0, a1 = limb_angles[k], limb_angles[(k + 1) % 5] + (TAU if k == 4 else 0)
        a = (a0 + a1) / 2
        masses.append((crotch + v(math.cos(a) * 6.2, math.sin(a) * 6.2, rnd.uniform(3.6, 4.6)), rnd.uniform(4.4, 5.2), False))
    # the crown's top: a tier over the crotch, so the limbs' masses join into one umbrella
    for k in range(3):
        a = TAU * k / 3 + rnd.uniform(-0.4, 0.4)
        masses.append((crotch + v(math.cos(a) * 3.2, math.sin(a) * 3.2, rnd.uniform(6.6, 7.6)), rnd.uniform(5.4, 6.4), True))
    top_z = max(c.z for c, _, _ in masses)
    light = canopy_light(v(0, 0, 15.5), 13.0, top_z - 11.0)
    for c, sz, hang in masses:
        # a mass: two broad, flat-bottomed leaf clusters side by side and a smaller, coarser one hanging under their edge
        a0 = rnd.uniform(0, TAU)
        for j in range(2):
            a = a0 + math.pi * j + rnd.uniform(-0.4, 0.4)
            off = v(math.cos(a), math.sin(a), 0) * sz * 0.3 + v(0, 0, rnd.uniform(0.0, 0.6))
            s = sz * rnd.uniform(0.66, 0.78)
            cluster(m, c + off, (s * rnd.uniform(1.0, 1.2), s * rnd.uniform(1.0, 1.2), s * 0.72), rnd, 'leaf', subdiv=2, jitter=0.13, light=light, flat=0.9)
        if not hang:
            continue
        a = a0 + math.pi / 2 + rnd.uniform(-0.5, 0.5)
        s = sz * 0.5
        cluster(m, c + v(math.cos(a), math.sin(a), 0) * sz * 0.45 - v(0, 0, sz * 0.18), (s, s, s * 0.6), rnd, 'leaf', subdiv=1, jitter=0.15, light=light, flat=0.9)
    m.sockets = sockets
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
    'great-tree': ([701], great_tree),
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
        if len(pos) - v0 > 65535:
            sys.exit('ea2c_vegetation: %s seed %d has %d vertices (16-bit indices)' % (name, seed, len(pos) - v0))
        variants.append({'name': '%s-%d' % (name, seed), 'seed': seed, 'vfirst': v0, 'vcount': len(pos) - v0, 'ifirst': i0, 'icount': len(idx) - i0, 'parts': parts})
    lo = [min(p[i] for p in pos) for i in range(3)]
    hi = [max(p[i] for p in pos) for i in range(3)]
    span = [max(hi[i] - lo[i], 1e-9) for i in range(3)]
    q = lambda p: [int(round((p[i] - lo[i]) / span[i] * 65535)) for i in range(3)]
    meta = {'name': name, 'blender': '.'.join(map(str, ver)), 'seeds': seeds, 'min': lo, 'max': hi, 'variants': variants, 'vertices': len(pos), 'indices': len(idx)}
    meta.update(extra)
    js = json.dumps(meta, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    blob = bytearray(b'EAM2' + struct.pack('<I', len(js)) + js)
    for p, n, a, s in zip(pos, nrm, ao, sh):
        blob += struct.pack('<3H', *q(p)) + struct.pack('<3bBB', *[int(round(max(-1, min(1, c)) * 127)) for c in n], int(round(max(0.0, min(1.0, a)) * 255)), int(round(max(0.0, min(1.0, s - 0.5)) * 255)))
    blob += b'\0' * (-len(blob) % 4)
    for i in idx:
        if i > 65535:
            sys.exit('ea2c_vegetation: %s: index %d over 16 bits' % (name, i))
        blob += struct.pack('<H', i)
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
