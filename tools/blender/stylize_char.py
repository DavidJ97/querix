"""Personnage Quaternius (CC0) -> version stylisée Quérix : maillage soudé et lissé, palette chaude,
grands yeux de dessin animé (blanc, iris, reflet), taille de jeu, animations utiles seulement."""
import bpy, bmesh, sys, json, math
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]
src, out, spec = a[0], a[1], json.loads(a[2])
HEIGHT = spec.get('height', 1.55)
def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1,)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for o in [o for o in bpy.data.objects if o.type == 'MESH' and o.parent is None]: bpy.data.objects.remove(o)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
body = next(o for o in bpy.data.objects if o.type == 'MESH')
bpy.context.view_layer.objects.active = body
# 1) souder (le pack est en facettes séparées) et repérer les traits du visage (matériau « Face »)
bm = bmesh.new(); bm.from_mesh(body.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
names = [s.material.name.split('.')[0] for s in body.material_slots]
fi = names.index('Face') if 'Face' in names else -1
skin_i = names.index('Skin') if 'Skin' in names else 0
feats = []
if fi >= 0:
    faces = {f for f in bm.faces if f.material_index == fi}; seen = set()
    for f in faces:
        if f in seen: continue
        comp, stack = [], [f]; seen.add(f)
        while stack:
            g = stack.pop(); comp.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h in faces and h not in seen: seen.add(h); stack.append(h)
        vs = {v for g in comp for v in g.verts}
        lo = Vector([min(v.co[i] for v in vs) for i in range(3)]); hi = Vector([max(v.co[i] for v in vs) for i in range(3)])
        feats.append((comp, lo, hi))
    # les yeux sont les traits plus hauts que larges ; on les remplace par de vrais yeux
    eyes = [(c, lo, hi) for c, lo, hi in feats if (hi.z - lo.z) > (hi.x - lo.x)]
    for c, lo, hi in eyes:
        for g in c: g.material_index = skin_i
bm.to_mesh(body.data); bm.free()
for p in body.data.polygons: p.use_smooth = True
# 2) lissage appliqué (poids des os interpolés par Blender)
sub = body.modifiers.new('Lissage', 'SUBSURF'); sub.levels = sub.render_levels = 1
while body.modifiers[0].name != 'Lissage': bpy.ops.object.modifier_move_up(modifier='Lissage')
bpy.ops.object.modifier_apply(modifier='Lissage')
# 3) palette
mats = {s.material.name.split('.')[0]: s.material for s in body.material_slots}
for k, hexc in spec.get('colors', {}).items():
    if k in mats:
        bs = mats[k].node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = lin(hexc)
        bs.inputs['Roughness'].default_value = 0.55 if k != 'Hair' else 0.42
if 'Face' in mats: mats['Face'].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = lin(spec.get('brows', '#2a1a12'))
# 4) yeux de dessin animé, collés à l'os de la tête
def mat(name, hexc, rough=0.25, emit=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(hexc); b.inputs['Roughness'].default_value = rough
    if emit: b.inputs['Emission Color'].default_value = lin(hexc); b.inputs['Emission Strength'].default_value = emit
    return m
M_W, M_I, M_P, M_H = mat('Oeil', '#fbf7f2', 0.3), mat('Iris', spec.get('iris', '#5a3a22'), 0.2), mat('Pupille', '#0d0806', 0.15), mat('Reflet', '#ffffff', 0.1, 2.0)
parts = []
if fi >= 0 and eyes:
    for c, lo, hi in eyes:
        cx, cz = (lo.x + hi.x) / 2, (lo.z + hi.z) / 2; front = lo.y      # l'avant du visage est vers -y
        hgt = (hi.z - lo.z); r = hgt * 0.85
        for nm, m, s, dz, dy, dx in (('blanc', M_W, (r * 0.8, r * 0.35, r), 0, 0.0, 0), ('iris', M_I, (r * 0.55, r * 0.2, r * 0.66), -r * 0.12, -r * 0.2, 0),
                                     ('pupille', M_P, (r * 0.3, r * 0.15, r * 0.36), -r * 0.14, -r * 0.31, 0), ('reflet', M_H, (r * 0.13, r * 0.08, r * 0.13), r * 0.18, -r * 0.4, r * 0.16)):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, location=(cx + dx * (1 if cx > 0 else -1), front + r * 0.12 + dy, cz + dz))
            e = bpy.context.object; e.scale = s; bpy.ops.object.transform_apply(scale=True)
            for p in e.data.polygons: p.use_smooth = True
            e.data.materials.append(m); parts.append(e)
    # sourire : un arc courbe sous les yeux (largeur proportionnelle à l'écart des yeux)
    cs = [((lo.x + hi.x) / 2, (lo.z + hi.z) / 2) for c, lo, hi in eyes]
    ez = sum(z for x, z in cs) / len(cs); eh = max(hi.z - lo.z for c, lo, hi in eyes)
    ex = (max(x for x, z in cs) - min(x for x, z in cs)) / 2 or eh
    zm = ez - eh * 1.75
    near = [v.co for v in body.data.vertices if abs(v.co.x) < ex * 0.4 and abs(v.co.z - zm) < eh * 0.5]
    fy = min(v.y for v in near) if near else eyes[0][1].y
    cu = bpy.data.curves.new('Sourire', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = eh * 0.09; cu.bevel_resolution = 3; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); n = 14; sp.points.add(n - 1)
    for i in range(n):
        t = -1 + 2 * i / (n - 1)
        sp.points[i].co = (t * ex * 0.5, fy + 0.002 + abs(t) * ex * 0.08, zm - (1 - t * t) * ex * 0.2, 1)
    mo = bpy.data.objects.new('Sourire', cu); bpy.context.collection.objects.link(mo)
    bpy.ops.object.select_all(action='DESELECT'); mo.select_set(True); bpy.context.view_layer.objects.active = mo
    bpy.ops.object.convert(target='MESH'); mo = bpy.context.object
    mo.data.materials.append(mat('Bouche', spec.get('mouth', '#4a1f1a'), 0.4)); parts.append(mo)
    for e in parts:
        vg = e.vertex_groups.new(name='Head'); vg.add(list(range(len(e.data.vertices))), 1.0, 'REPLACE')
    bpy.ops.object.select_all(action='DESELECT')
    for e in parts: e.select_set(True)
    body.select_set(True); bpy.context.view_layer.objects.active = body; bpy.ops.object.join()
# 5) taille de jeu
zs = [ (body.matrix_world @ v.co).z for v in body.data.vertices ]
k = HEIGHT / (max(zs) - min(zs)); arm.scale = [s * k for s in arm.scale]
bpy.context.view_layer.update()
# 6) animations utiles
keep = set(spec.get('anims', ['Idle', 'Walk', 'Run', 'SitDown', 'Victory']))
for act in list(bpy.data.actions):
    base = act.name.split('|')[-1].split('.')[0]
    if not any(base == k2 or act.name.endswith(k2) for k2 in keep): bpy.data.actions.remove(act)
print('actions', [x.name for x in bpy.data.actions], 'eyes', len(eyes) if fi >= 0 else 0, 'tris', sum(len(p.vertices) - 2 for p in body.data.polygons))
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animation_mode='ACTIONS', export_yup=True, export_apply=False)
