"""The great tree's comparison renders (task GT): one family from a vegetation script, rendered from fixed cameras under
fixed light at a fixed scale, so two versions of the script (this one and an older copy) compare frame for frame.

    blender -b --python tools/blender/gt_preview.py -- --script tools/blender/ea2c_vegetation.py --family great-tree \\
        --out <dir> [--modes colour,neutral,wire] [--views front,side,elevated,under] [--seed <n>] [--scale <s>]

Modes: `colour` (the slots' colours times the painted shade; no baked occlusion, so the geometry reads alone),
`neutral` (one grey material: the facets and their normals alone), `wire` (neutral with the triangle edges drawn).
Views (metres, the tree's foot at the origin): `front` and `side` level at 12 m from 75 m; `elevated` from 45 m up;
`under` from 2 m up, 9 m from the trunk, looking up into the crown; `close` the crown's front from 34 m. It prints the crown's diagnostics: foliage
triangles, its pieces (connected parts), the smallest piece, and the pieces whose triangles cut through another's.
Output: <out>/<family>-<mode>-<view>.png and <out>/<family>-diag.json.
"""
import importlib.util
import json
import math
import os
import re
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

a = sys.argv[sys.argv.index('--') + 1:]
arg = lambda k, d=None: a[a.index(k) + 1] if k in a else d
script, fam, out = arg('--script'), arg('--family'), arg('--out')
modes = arg('--modes', 'colour,neutral,wire').split(',')
views = arg('--views', 'front,side,elevated,under').split(',')
os.makedirs(out, exist_ok=True)

spec = importlib.util.spec_from_file_location('veg', script)
veg = importlib.util.module_from_spec(spec)
argv, sys.argv = sys.argv, ['x']
spec.loader.exec_module(veg)
sys.argv = argv
seeds, build = (veg.FAMILIES.get(fam) or veg.DEMOS[fam])
m = build(int(arg('--seed', seeds[0])))

# the slots' colours from the game's own data (src/rules/envart.ts ENV_SLOTS), so a render and the game agree; a slot
# without a colour of its own (it takes its role's, like gt-rock) falls back to the table here
SLOT = {'gt-rock': 'd8b2aa'}
_envart = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'rules', 'envart.ts')
for _m in re.finditer(r"^\s*'?([a-z-]+)'?: \{ role: '[a-z]+', colour: rgb\('([0-9a-f]{6})'\)", open(_envart).read(), re.M):
    SLOT[_m.group(1)] = _m.group(2)
rgb = lambda h: tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))

# ---- the crown's diagnostics -------------------------------------------------------------------------------------
# the shell (slot gt-leaf, or every leaf-ish slot of an older script) and, apart, the leaf sprays (slot gt-leaves)
leaves = [f for f in m.faces if f[1] == 'gt-leaves']
leaf = [f for f in m.faces if 'leaf' in f[1] and f[1] != 'gt-leaves']
key = lambda p: (round(p.x, 3), round(p.y, 3), round(p.z, 3))
parent = {}
def find(x):
    while parent.setdefault(x, x) != x:
        parent[x] = parent[parent[x]]
        x = parent[x]
    return x
for pts, _, _ in leaf:
    ks = [key(p) for p in pts]
    for k in ks[1:]:
        parent[find(k)] = find(ks[0])
pieces = {}
for i, (pts, _, _) in enumerate(leaf):
    pieces.setdefault(find(key(pts[0])), []).append(i)
trees = {}
for r, idx in pieces.items():
    vs, ps = [], []
    for i in idx:
        ps.append([len(vs), len(vs) + 1, len(vs) + 2])
        vs += [tuple(p) for p in leaf[i][0]]
    trees[r] = BVHTree.FromPolygons(vs, ps, all_triangles=True)
roots = list(trees)
cutting = set()
for i in range(len(roots)):
    for j in range(i + 1, len(roots)):
        if trees[roots[i]].overlap(trees[roots[j]]):
            cutting.add(roots[i])
            cutting.add(roots[j])
sizes = sorted(len(v) for v in pieces.values())
diag = {'family': fam, 'triangles': m.tris(), 'foliageTriangles': len(leaf), 'pieces': len(pieces),
        'smallestPiece': sizes[0] if sizes else 0, 'medianPiece': sizes[len(sizes) // 2] if sizes else 0,
        'piecesCutting': len(cutting)}
if leaves:
    # the leaves: 8 triangles each (leaf_sprays), so `leaves` is their triangles / 8; `leafGroups` joins leaves that touch
    # at a corner (a fan shares its base). Per group: its nearest corner to the shell (attachment), and how many groups
    # cut through another (a row's shingles overlap by design: counted too, and named)
    lp = {}
    def lf(x):
        while lp.setdefault(x, x) != x:
            lp[x] = lp[lp[x]]
            x = lp[x]
        return x
    for pts, _, _ in leaves:
        ks = [key(p) for p in pts]
        for k in ks[1:]:
            lp[lf(k)] = lf(ks[0])
    groups = {}
    for f in leaves:
        groups.setdefault(lf(key(f[0][0])), []).append(f)
    groups = list(groups.values())
    shell_tree = BVHTree.FromPolygons([tuple(p) for f in leaf for p in f[0]], [[3 * i, 3 * i + 1, 3 * i + 2] for i in range(len(leaf))], all_triangles=True)
    dist = sorted(min(shell_tree.find_nearest(p)[3] for f in g for p in f[0]) for g in groups)
    ltrees = [BVHTree.FromPolygons([tuple(p) for f in g for p in f[0]], [[3 * i, 3 * i + 1, 3 * i + 2] for i in range(len(g))], all_triangles=True) for g in groups]
    cent = [sum((p for f in g for p in f[0]), Vector()) / (3 * len(g)) for g in groups]
    cross = 0
    for i in range(len(groups)):
        for j in range(i + 1, len(groups)):
            if (cent[i] - cent[j]).length < 5.0 and ltrees[i].overlap(ltrees[j]):
                cross += 1
    diag.update({'leaves': len(leaves) // 8, 'leafGroups': len(groups), 'leafTriangles': len(leaves), 'leafToShellMax': round(dist[-1], 3),
                 'leafToShellMedian': round(dist[len(dist) // 2], 3), 'leafGroupPairsCrossing': cross})
print('gt_preview:', json.dumps(diag))
with open(os.path.join(out, fam + '-diag.json'), 'w') as fh:
    json.dump(diag, fh, indent=1)

# ---- the scene ---------------------------------------------------------------------------------------------------
def scene(mode):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    verts, faces, cols = [], [], []
    for pts, slot, shades in m.faces:
        b = len(verts)
        verts += [tuple(p) for p in pts]
        faces.append((b, b + 1, b + 2))
        c = rgb(SLOT.get(slot, 'ff00ff')) if mode == 'colour' else (0.62, 0.62, 0.62)
        for s in shades:
            f = s if mode == 'colour' else 1.0
            cols.append(tuple(min(1, ch * f) ** 2.2 for ch in c) + (1,))
    me = bpy.data.meshes.new('t')
    me.from_pydata(verts, [], faces)
    at = me.color_attributes.new('col', 'FLOAT_COLOR', 'CORNER')
    for i, c in enumerate(cols):
        at.data[i].color = c
    ob = bpy.data.objects.new('t', me)
    sc = bpy.context.scene
    sc.collection.objects.link(ob)
    mat = bpy.data.materials.new('m')
    mat.use_nodes = True
    nt = mat.node_tree
    bs = nt.nodes['Principled BSDF']
    vc = nt.nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'col'
    nt.links.new(vc.outputs['Color'], bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value = 1.0
    me.materials.append(mat)
    if mode == 'wire':
        w = ob.copy()
        w.data = me.copy()
        sc.collection.objects.link(w)
        mod = w.modifiers.new('w', 'WIREFRAME')
        mod.thickness = 0.04
        mod.use_even_offset = False   # even thickness spikes at the slivers a boolean leaves
        mod.use_replace = True
        wm = bpy.data.materials.new('wm')
        wm.use_nodes = True
        wm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.02, 0.02, 0.03, 1)
        w.data.materials.clear()
        w.data.materials.append(wm)
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.01))
    g = bpy.context.object
    gm = bpy.data.materials.new('g')
    gm.use_nodes = True
    gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.36, 0.55, 0.12, 1) if mode == 'colour' else (0.5, 0.5, 0.5, 1)
    g.data.materials.append(gm)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 4.0
    sun.data.angle = 0.05
    sun.rotation_euler = (math.radians(50), 0, math.radians(-35))
    sc.collection.objects.link(sun)
    wd = bpy.data.worlds.new('w')
    wd.use_nodes = True
    wd.node_tree.nodes['Background'].inputs['Color'].default_value = (0.45, 0.65, 1.0, 1)
    wd.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
    sc.world = wd
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 960, 720
    sc.view_settings.view_transform = 'Standard'
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    return sc, cam

VIEWS = {  # camera position, target, lens (mm)
    'front': ((0, -75, 12), (0, 0, 14), 30),
    'side': ((75, 0, 12), (0, 0, 14), 30),
    'elevated': ((-38, -52, 45), (0, 0, 12), 30),
    'under': ((0, -9, 2), (0, 0, 22), 16),
    'close': ((-14, -34, 24), (0, 0, 22), 45),
}
scale = float(arg('--scale', '1'))   # a smaller family: the same cameras scaled about its foot
for mode in modes:
    sc, cam = scene(mode)
    for v in views:
        loc, tgt, lens = VIEWS[v]
        loc, tgt = tuple(x * scale for x in loc), tuple(x * scale for x in tgt)
        cam.location = Vector(loc)
        cam.data.lens = lens
        cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(out, '%s-%s-%s.png' % (fam, mode, v))
        bpy.ops.render.render(write_still=True)
print('gt_preview: done')
