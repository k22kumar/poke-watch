# EA1 spike (never merged): offline programmatic modelling in Blender, headless.
# blender -b --factory-startup --python spike/ea1/blender/make.py -- <out dir>
# Writes rocks.glb (ten rocks after the rock sheet), root.glb (an arching root) and tree.glb (trunk + canopy), each
# with Cycles-baked ambient occlusion in a '_AO' vertex attribute, and prints counts and timings as JSON.
# Deterministic: a fixed seed per asset (random.Random), no clock in the geometry.
import bpy, bmesh, json, math, os, random, sys, time
from mathutils import Vector, Matrix

out = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'spike/ea1/blender/out'
os.makedirs(out, exist_ok=True)
report = {}

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def rock(seed, name):
    """A box cut by random planes (bisect, keep the inside), then a one-segment bevel on hard edges: broad faces,
    bevels, a tilted top, no symmetry (STYLE_NOTES §3)."""
    R = random.Random(seed)
    bm = bmesh.new()
    w, h, d = 1.0 + R.random() * 0.5, 0.7 + R.random() * 0.6, 0.8 + R.random() * 0.4
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(w, h, d), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(0, h / 2, 0), verts=bm.verts)
    # the top: one broad plane tilted 5–15°
    tilt = Vector((R.uniform(-0.25, 0.25), 1.0, R.uniform(-0.2, 0.2))).normalized()
    cuts = [(Vector((0, h * R.uniform(0.82, 0.95), 0)), tilt)]
    # sides lean inward and corners are cut: 6–9 planes around, each a little up-facing
    n = R.randint(6, 9)
    for i in range(n):
        a = i / n * math.tau + R.uniform(-0.25, 0.25)
        nrm = Vector((math.cos(a), R.uniform(0.15, 0.45), math.sin(a))).normalized()
        r = R.uniform(0.36, 0.46) * (w + d) / 2
        cuts.append((Vector((math.cos(a) * r, h * 0.4, math.sin(a) * r)), nrm))
    # a shoulder notch on some rocks: a step cut high on one side
    if R.random() < 0.4:
        a = R.random() * math.tau
        cuts.append((Vector((math.cos(a) * w * 0.15, h * 0.62, math.sin(a) * d * 0.15)), Vector((math.cos(a) * 0.55, 1.0, math.sin(a) * 0.55)).normalized()))
    for co, no in cuts:
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no, clear_outer=True)
        bmesh.ops.contextual_create(bm, geom=[e for e in bm.edges if e.is_boundary])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    bev = ob.modifiers.new('bevel', 'BEVEL')
    bev.width = 0.06; bev.segments = 1; bev.limit_method = 'ANGLE'; bev.angle_limit = math.radians(30)
    return ob

def root(seed, name):
    """An arching root: a Bézier curve with a 7-sided bevel profile, tapered, then converted to a mesh and faceted."""
    R = random.Random(seed)
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'
    sp = cu.splines.new('BEZIER'); pts = [(-4.5, -0.4, 0), (-2.4, 2.0, 0.4), (0.6, 2.7, -0.3), (3.2, 1.6, 0.2), (5.0, -0.4, -0.2)]
    sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = Vector(p); bp.handle_left_type = bp.handle_right_type = 'AUTO'
    for i, bp in enumerate(sp.bezier_points):
        t = i / (len(pts) - 1)
        bp.radius = 1.0 + 1.1 * max(0, 1 - t * 3.2) ** 2 + 0.8 * max(0, t * 3.2 - 2.2) ** 2
    cu.bevel_depth = 0.38; cu.bevel_resolution = 2; cu.resolution_u = 5; cu.use_fill_caps = True
    ob = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.convert(target='MESH')
    ob = bpy.context.view_layer.objects.active
    # irregular section: displace by a coarse noise texture, then flatten the section a little
    tex = bpy.data.textures.new(name + '_n', 'VORONOI'); tex.noise_scale = 0.9
    dm = ob.modifiers.new('disp', 'DISPLACE'); dm.texture = tex; dm.strength = 0.14
    ob.scale = (1, 0.82, 1)
    return ob

def tree(seed, name):
    """A short thick trunk with a root flare and a canopy of 6 clusters joined by a voxel remesh and reduced by a
    planar decimate: one closed, faceted crown (STYLE_NOTES §5)."""
    R = random.Random(seed)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.45, depth=3.4, location=(0, 1.5, 0), rotation=(math.pi / 2, 0, 0))
    tr = bpy.context.active_object; tr.name = name + '_trunk'
    bm = bmesh.new(); bm.from_mesh(tr.data)
    for v in bm.verts:
        # local y of the rotated cylinder is world -z before apply: use the vertex's z after rotation instead
        pass
    bm.free()
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    for v in tr.data.vertices:
        y = v.co.y + 1.5
        k = 1 + 1.3 * max(0, 1 - (y + 0.2) / 1.3) ** 2
        v.co.x *= k; v.co.z *= k
    parts = []
    for i in range(6):
        a = i / 6 * math.tau + R.uniform(0, 0.6); rr = 0 if i == 0 else R.uniform(1.0, 1.9)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1.0, location=(math.cos(a) * rr, 3.4 + (0.9 if i == 0 else R.uniform(-0.1, 0.7)), math.sin(a) * rr))
        o = bpy.context.active_object; s = R.uniform(1.4, 1.9); o.scale = (s, s * R.uniform(0.5, 0.65), s * R.uniform(0.85, 1.1)); parts.append(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    cn = bpy.context.active_object; cn.name = name + '_canopy'
    rm = cn.modifiers.new('remesh', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = 0.22
    dc = cn.modifiers.new('decimate', 'DECIMATE'); dc.decimate_type = 'COLLAPSE'; dc.ratio = 0.14
    tex = bpy.data.textures.new(name + '_n', 'CLOUDS'); tex.noise_scale = 0.8
    dm = cn.modifiers.new('disp', 'DISPLACE'); dm.texture = tex; dm.strength = 0.25
    return [tr, cn]

def finish(objs):
    """Apply modifiers, split edges for flat shading, bake AO to a '_AO' colour attribute with Cycles."""
    for ob in objs:
        bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
        for m in list(ob.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        # flat shading: every face its own normal
        for p in ob.data.polygons: p.use_smooth = False
    # AO bake: a ground plane occludes, as the game's ground will
    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0))
    gp = bpy.context.active_object; gp.name = 'bake_ground'
    gp.rotation_euler = (0, 0, 0)
    scn = bpy.context.scene; scn.render.engine = 'CYCLES'; scn.cycles.samples = 64; scn.cycles.device = 'CPU'
    t0 = time.time()
    for ob in objs:
        ca = ob.data.color_attributes.new('_AO', 'FLOAT_COLOR', 'POINT')
        ob.data.color_attributes.active_color = ca
        mat = bpy.data.materials.new(ob.name + '_m'); ob.data.materials.append(mat)
        bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    bake_s = time.time() - t0
    bpy.data.objects.remove(gp)
    return bake_s

def export(path, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                              export_normals=True, export_texcoords=False, export_materials='NONE', export_attributes=True, export_vertex_color='NONE')

def tris(objs):
    n = 0
    for o in objs:
        o.data.calc_loop_triangles(); n += len(o.data.loop_triangles)
    return n

# Blender is z-up: the builders above use y as up, so rotate each object into Blender's frame before baking
def yup_to_zup(objs):
    for o in objs:
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        # first move the origin to the world origin (apply location and scale), then turn about it
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        o.rotation_euler = (math.pi / 2, 0, 0)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)

for kind in ('rocks', 'root', 'tree'):
    clear(); t0 = time.time()
    if kind == 'rocks':
        objs = []
        for i in range(10):
            o = rock(100 + i, f'rock{i}'); o.location = (i * 3.2, 0, 0); objs.append(o)
    elif kind == 'root':
        objs = [root(5, 'root')]
    else:
        objs = tree(31, 'tree')
    for o in objs:
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    yup_to_zup(objs)
    if kind == 'rocks':
        for i, o in enumerate(objs): o.location = (0, 0, 0)
    model_s = time.time() - t0
    bake_s = finish(objs)
    path = os.path.join(out, kind + '.glb'); export(path, objs)
    report[kind] = {'objects': len(objs), 'triangles': tris(objs), 'model_s': round(model_s, 2), 'bake_s': round(bake_s, 2), 'bytes': os.path.getsize(path)}
print('EA1REPORT ' + json.dumps(report))
