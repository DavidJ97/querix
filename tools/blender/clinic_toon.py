"""CLSC stylisé de Quérix (direction artistique « réalisme stylisé » : formes arrondies, couleurs chaudes et saturées,
éclairage cinématographique précalculé). Construit depuis le plan partagé apps/web/app/clinicToon.mjs (JSON : QX_LAYOUT).

  --preview <png> [samples] [small]   rendu de contrôle depuis la caméra du joueur
  --bake <dossier> [taille] [samples] lightmap (Cycles) + export glTF du décor
  --env <dossier>                     panorama d'environnement (reflets dans le navigateur)

Repère Blender : Z vers le haut, y = -z (Three.js). Le joueur part de l'entrée et regarde les cinq arches (vers +Y).
Ressources : signalétique et textures générées (tools/blender/toon_textures.py), plantes Quaternius (CC0).
"""
import bpy, bmesh, math, os, sys, time, json
from mathutils import Vector

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
T = os.environ.get('QX_TOON', '/home/claude/toon')
LAY = json.load(open(os.environ.get('QX_LAYOUT', f'{T}/layout.json')))
R = LAY['room']; H = R['height']
X0, X1 = R['x0'], R['x1']
YB = -R['z0']            # mur du fond (arches) : y = +4
YF = -R['z1']            # mur d'entrée : y = -7
A = LAY['arch']; AW, AR, ADEP = A['w'], A['rect'], A['depth']
RAD = AW / 2

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene; col = scene.collection
STATIC = []

def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

# ---------------------------------------------------------------- matériaux
def material(name, color='#cccccc', rough=0.5, metal=0.0, tex=None, scale=1.0, emission=None, strength=0.0, unit_uv=False):
    m = bpy.data.materials.new(name); nt = m.node_tree
    b = nt.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*lin(color), 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    uv = nt.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'UVMap'
    if tex:
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(f'{T}/{tex}', check_existing=True)
        nt.links.new(uv.outputs['UV'], n.inputs['Vector']); nt.links.new(n.outputs['Color'], b.inputs['Base Color'])
        if emission == 'tex': nt.links.new(n.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = strength
    if emission and emission != 'tex':
        b.inputs['Emission Color'].default_value = (*lin(emission), 1); b.inputs['Emission Strength'].default_value = strength
    m['uvscale'] = scale; m['unit_uv'] = unit_uv
    return m

M = {
    'floor': material('Sol dalles', tex='floor.png', rough=0.22, scale=2.4),
    'runner': material('Allee', color='#3f5f96', rough=0.35),
    'plaster': material('Enduit creme', tex='plaster.png', rough=0.85, scale=2.0),
    'plaster_cool': material('Enduit alcove', color='#dfe9ee', rough=0.85),
    'wood': material('Bois chaud', tex='wood.png', rough=0.45, scale=1.2),
    'trim': material('Moulure ivoire', color='#f3ead9', rough=0.4),
    'arch_navy': material('Arche marine', color='#1f4a78', rough=0.4),
    'arch_teal': material('Arche sarcelle', color='#1d7c86', rough=0.35),
    'ceiling': material('Plafond', color='#f1e8dc', rough=0.9),
    'downlight': material('Spot', color='#fff4dc', emission='#ffe2b0', strength=14.0),
    'cove': material('Bandeau lumineux', color='#fff1d6', emission='#ffd59a', strength=7.0),
    'sconce': material('Applique', color='#fff3dc', emission='#ffcf8a', strength=9.0),
    'daylight': material('Porte vitree', color='#cfe8ff', emission='#d9eeff', strength=3.5, rough=0.05),
    'top': material('Plateau blanc', color='#f7f5f1', rough=0.25),
    'black': material('Noir doux', color='#23262d', rough=0.35),
    'chrome': material('Chrome', color='#d8dde3', rough=0.12, metal=1.0),
    'belt': material('Sangle bleue', color='#2050c8', rough=0.5),
    'cushion': material('Coussin bleu', color='#3b66c4', rough=0.55),
    'curtain': material('Rideau bleu', color='#3d7fd6', rough=0.75),
    'planter': material('Jardiniere', color='#f4efe6', rough=0.35),
    'soil': material('Terreau', color='#4a3222', rough=0.95),
    'led': material('Lisere chaud', color='#ffe3b4', emission='#ffc976', strength=6.0),
    'screen': material('Ecran poste', tex='screen_pc.png', emission='tex', strength=1.6, unit_uv=True),
    'queue': material('Ecran file', tex='screen_queue.png', emission='tex', strength=1.8, unit_uv=True),
    'clsc': material('Enseigne CLSC', tex='sign_clsc.png', rough=0.4, unit_uv=True),
    'route': material('Panneau parcours', tex='sign_route.png', emission='tex', strength=0.25, unit_uv=True),
    'front': material('Facade accueil', tex='reception_front.png', rough=0.4, unit_uv=True),
    'binder': [material(f'Classeur {i}', color=c, rough=0.5) for i, c in enumerate(['#e0553f', '#f2b134', '#3fa36b', '#3f7fd6', '#9b59b6'])],
}
for s in LAY['stations']:
    M[f'st{s["num"]}'] = material(f'Poste {s["num"]}', tex=f'station_{s["num"]}.png', emission='tex', strength=0.35, rough=0.4, unit_uv=True)

# ---------------------------------------------------------------- géométrie arrondie
def finish(ob, mat, bevel=0.0, seg=4, smooth=True, static=True):
    ob.data.materials.append(mat)
    if bevel:
        mod = ob.modifiers.new('Arrondi', 'BEVEL'); mod.width = bevel; mod.segments = seg; mod.limit_method = 'ANGLE'
    if smooth:
        for p in ob.data.polygons: p.use_smooth = True
        if bevel: ob.modifiers.new('Normales', 'WEIGHTED_NORMAL').keep_sharp = True
    if static: STATIC.append(ob)
    return ob

def mesh_obj(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); col.objects.link(ob); return ob

def rbox(name, sx, sy, sz, x, y, z, mat, bevel=0.03, rz=0.0, static=True):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts); bmesh.ops.translate(bm, vec=(0, 0, sz / 2), verts=bm.verts)
    ob = mesh_obj(name, bm); ob.location = (x, y, z); ob.rotation_euler.z = rz
    return finish(ob, mat, min(bevel, sx / 2.05, sy / 2.05, sz / 2.05) if bevel else 0, static=static)

def cyl(name, r, h, x, y, z, mat, seg=32, bevel=0.0, r2=None, rx=0.0, static=True):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts)
    ob = mesh_obj(name, bm); ob.location = (x, y, z); ob.rotation_euler.x = rx
    return finish(ob, mat, min(bevel, h / 2.05) if bevel else 0, static=static)

def sphere(name, r, x, y, z, mat, static=True):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=14, radius=r)
    ob = mesh_obj(name, bm); ob.location = (x, y, z); return finish(ob, mat, static=static)

def panel(name, w, h, x, y, z, mat, ry=0.0, rz=0.0, static=True):
    """Plan vertical (face vers -Y par défaut), image 0–1."""
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
    bmesh.ops.scale(bm, vec=(w, h, 1), verts=bm.verts)
    ob = mesh_obj(name, bm); ob.location = (x, y, z); ob.rotation_euler = (math.pi / 2, ry, rz)
    return finish(ob, mat, smooth=False, static=static)

def tube(name, pts, r, mat, closed=False, static=True):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 4; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts): sp.points[i].co = (*p, 1)
    sp.use_cyclic_u = closed
    ob = bpy.data.objects.new(name, cu); col.objects.link(ob)
    for o in bpy.context.selected_objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.convert(target='MESH')
    ob = bpy.context.view_layer.objects.active
    return finish(ob, mat, static=static)

def arch_path(cx, y, w, rect, n=24, z0=0.0):
    r = w / 2; pts = [(cx - r, y, z0), (cx - r, y, rect)]
    for i in range(1, n): a = math.pi - math.pi * i / n; pts.append((cx + r * math.cos(a), y, rect + r * math.sin(a)))
    return pts + [(cx + r, y, rect), (cx + r, y, z0)]

# ---------------------------------------------------------------- sol, plafond, murs
YA = YB + ADEP                         # fond des alcôves
rbox('Sol', X1 - X0, YB - YF, 0.1, 0, (YB + YF) / 2, -0.1, M['floor'], bevel=0)
rbox('Allee', 2.2, YB - YF - 0.3, 0.012, 0, (YB + YF) / 2 + 0.15, 0, M['runner'], bevel=0.005)
for sx in (-1, 1): rbox(f'Allee bord {sx}', 0.08, YB - YF - 0.3, 0.016, sx * 1.14, (YB + YF) / 2 + 0.15, 0, M['trim'], bevel=0.006)
# poutres de bois arrondies au plafond (profondeur et chaleur)
for k, yy in enumerate((-5.4, -2.6, 0.2, 2.9)):
    rbox(f'Poutre {k}', X1 - X0, 0.32, 0.3, 0, yy, H - 0.3, M['wood'], bevel=0.07)
rbox('Plafond', X1 - X0, YB - YF, 0.1, 0, (YB + YF) / 2, H, M['ceiling'], bevel=0)
TH = 0.2
rbox('Mur entree', X1 - X0, TH, H, 0, YF - TH / 2, 0, M['plaster'], bevel=0)
rbox('Mur gauche', TH, YB - YF, H, X0 - TH / 2, (YB + YF) / 2, 0, M['plaster'], bevel=0)
rbox('Mur droit', TH, YB - YF, H, X1 + TH / 2, (YB + YF) / 2, 0, M['plaster'], bevel=0)
# mur du fond avec cinq ouvertures en arche (booléen)
back = rbox('Mur arches', X1 - X0, 0.4, H, 0, YB + 0.2, 0, M['plaster'], bevel=0)
STATIONS = LAY['stations']
for s in STATIONS:
    bm = bmesh.new(); prof = arch_path(s['x'], 0, AW, AR, 32, -0.1)
    verts = [bm.verts.new((p[0], -1, p[2])) for p in prof]; f = bm.faces.new(verts)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, vec=(0, 2, 0), verts=[v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    cutter = mesh_obj('Decoupe', bm); cutter.location.y = YB + 0.2
    mod = back.modifiers.new('Arche', 'BOOLEAN'); mod.operation = 'DIFFERENCE'; mod.object = cutter; mod.solver = 'EXACT'
    bpy.context.view_layer.objects.active = back; bpy.ops.object.modifier_apply(modifier='Arche'); bpy.data.objects.remove(cutter)
# lambris de bois et moulures sur les murs
for nm, sx, sy, x, y in (('Lambris gauche', 0.05, YB - YF, X0 + 0.025, (YB + YF) / 2), ('Lambris droit', 0.05, YB - YF, X1 - 0.025, (YB + YF) / 2), ('Lambris entree', X1 - X0, 0.05, 0, YF + 0.025)):
    rbox(nm, sx, sy, 1.05, x, y, 0, M['wood'], bevel=0.01)
    rbox(nm + ' moulure', sx + 0.04 * (sx < 1), sy + 0.04 * (sy < 1), 0.06, x, y, 1.05, M['trim'], bevel=0.02)
# piliers de bois entre les arches, frise lumineuse en haut des murs
xs = [s['x'] for s in STATIONS]
for i, x in enumerate([(xs[k] + xs[k + 1]) / 2 for k in range(len(xs) - 1)] + [X0 + 0.55, X1 - 0.55]):
    rbox(f'Pilier {i}', 0.55, 0.22, 1.05, x, YB - 0.1, 0, M['wood'], bevel=0.04)
    rbox(f'Pilier {i} chapiteau', 0.62, 0.26, 0.08, x, YB - 0.12, 1.05, M['trim'], bevel=0.03)
    # applique murale chaleureuse
    cyl(f'Applique {i} socle', 0.09, 0.05, x, YB - 0.02, 2.45, M['wood'], bevel=0.015, rx=math.pi / 2)
    sphere(f'Applique {i}', 0.13, x, YB - 0.14, 2.55, M['sconce'])
for nm, p in (('Frise fond', [(X0, YB - 0.05, H - 0.2), (X1, YB - 0.05, H - 0.2)]), ('Frise gauche', [(X0 + 0.05, YF, H - 0.2), (X0 + 0.05, YB, H - 0.2)]),
              ('Frise droite', [(X1 - 0.05, YF, H - 0.2), (X1 - 0.05, YB, H - 0.2)]), ('Frise entree', [(X0, YF + 0.05, H - 0.2), (X1, YF + 0.05, H - 0.2)])):
    tube(nm, p, 0.04, M['cove'])
    tube(nm + ' corniche', [(q[0], q[1], q[2] + 0.12) for q in p], 0.07, M['trim'])

# ---------------------------------------------------------------- arches, alcôves et postes
for s in STATIONS:
    cx, n = s['x'], s['num']
    tube(f'Arche {n} moulure', arch_path(cx, YB - 0.06, AW + 0.2, AR, 28), 0.16, M['arch_navy'])
    tube(f'Arche {n} filet', arch_path(cx, YB - 0.22, AW - 0.02, AR, 28), 0.05, M['trim'])
    for sx in (-1, 1): rbox(f'Arche {n} base {sx}', 0.42, 0.42, 0.22, cx + sx * (RAD + 0.1), YB - 0.06, 0, M['arch_navy'], bevel=0.06)
    # panneau du poste au-dessus de l'arche (cadre arrondi + image)
    pw, ph = 1.95, 1.22; pz = AR + RAD + 0.32
    rbox(f'Panneau {n} cadre', pw + 0.16, 0.14, ph + 0.16, cx, YB - 0.05, pz - 0.08, M['arch_navy'], bevel=0.05)
    panel(f'Panneau {n}', pw, ph, cx, YB - 0.125, pz + ph / 2, M[f'st{n}'])
    # alcôve : murs, plafond, rideaux, bureau, écran, chaise, étagère
    rbox(f'Alcove {n} fond', AW + 0.2, 0.15, H, cx, YA + 0.075, 0, M['plaster_cool'], bevel=0)
    # côtés de l'alcôve : commencent derrière l'épaisseur du mur à arches (sinon deux faces superposées scintillent en damier noir)
    for sx in (-1, 1): rbox(f'Alcove {n} cote {sx}', 0.12, ADEP - 0.4, H, cx + sx * (RAD + 0.06), YB + 0.4 + (ADEP - 0.4) / 2, 0, M['plaster_cool'], bevel=0)
    rbox(f'Alcove {n} sol', AW, ADEP, 0.1, cx, YB + ADEP / 2, -0.1, M['floor'], bevel=0)
    rbox(f'Alcove {n} plafond', AW, ADEP, 0.1, cx, YB + ADEP / 2, AR + RAD + 0.05, M['ceiling'], bevel=0)
    sphere(f'Alcove {n} lampe', 0.16, cx, YB + ADEP * 0.55, AR + RAD - 0.05, M['downlight'])
    for sx in (-1, 1):
        bm = bmesh.new(); m = 36
        rows = [[bm.verts.new((cx + sx * (RAD - 0.06) + 0.035 * math.sin(i * 1.3), YB + 0.25 + i / m * 1.0, z)) for z in (0.05, 2.25)] for i in range(m + 1)]
        for i in range(m): bm.faces.new((rows[i][0], rows[i + 1][0], rows[i + 1][1], rows[i][1]))
        ob = mesh_obj(f'Rideau {n}{sx}', bm); ob.modifiers.new('Ep', 'SOLIDIFY').thickness = 0.015; finish(ob, M['curtain'])
        cyl(f'Tringle {n}{sx}', 0.02, 1.1, cx + sx * (RAD - 0.06), YB + 0.2, 2.3, M['chrome'], seg=12, rx=-math.pi / 2)
    dy = YB + LAY['desk']['dz']; DW, DD = LAY['desk']['w'], LAY['desk']['d']
    rbox(f'Bureau {n} facade', DW, DD - 0.08, 0.92, cx, dy, 0, M['wood'], bevel=0.06)
    rbox(f'Bureau {n} plateau', DW + 0.1, DD + 0.06, 0.06, cx, dy, 0.92, M['top'], bevel=0.03)
    tube(f'Bureau {n} lisere', [(cx - DW / 2, dy - DD / 2 + 0.02, 0.1), (cx + DW / 2, dy - DD / 2 + 0.02, 0.1)], 0.015, M['led'])
    rbox(f'Ecran {n}', 0.62, 0.05, 0.4, cx - 0.2, dy + 0.12, 1.12, M['black'], bevel=0.025, rz=math.radians(-8))
    panel(f'Ecran {n} image', 0.56, 0.34, cx - 0.2 - 0.004, dy + 0.12 - 0.028, 1.32, M['screen'], rz=math.radians(-8))
    cyl(f'Ecran {n} pied', 0.03, 0.18, cx - 0.2, dy + 0.15, 0.98, M['black'], seg=12)
    cyl(f'Ecran {n} socle', 0.12, 0.02, cx - 0.2, dy + 0.15, 0.98, M['black'], bevel=0.008)
    rbox(f'Clavier {n}', 0.44, 0.15, 0.025, cx - 0.15, dy - 0.15, 0.98, M['black'], bevel=0.01)
    for k in range(3): rbox(f'Dossier {n}{k}', 0.24, 0.32, 0.03, cx + 0.45, dy - 0.05, 0.98 + k * 0.03, M['binder'][(n + k) % 5], bevel=0.008, rz=0.2 * k)
    cy = YB + LAY['staffDz']
    rbox(f'Chaise {n} assise', 0.52, 0.5, 0.1, cx, cy, 0.46, M['cushion'], bevel=0.045)
    rbox(f'Chaise {n} dossier', 0.5, 0.1, 0.55, cx, cy + 0.27, 0.6, M['cushion'], bevel=0.045)
    cyl(f'Chaise {n} verin', 0.03, 0.4, cx, cy, 0.06, M['chrome'], seg=12)
    cyl(f'Chaise {n} base', 0.28, 0.05, cx, cy, 0.03, M['black'], bevel=0.02)
    rbox(f'Etagere {n}', 1.3, 0.3, 0.05, cx + 0.2, YA - 0.15, 1.6, M['wood'], bevel=0.015)
    for k in range(6): rbox(f'Classeur {n}{k}', 0.08, 0.24, 0.3, cx - 0.3 + k * 0.1, YA - 0.15, 1.65, M['binder'][(k + n) % 5], bevel=0.012)
    rbox(f'Boite {n}', 0.24, 0.2, 0.22, cx + 0.6, YA - 0.15, 1.65, M['binder'][1], bevel=0.03)

# ---------------------------------------------------------------- accueil courbe
RC = LAY['reception']; rcx, rcy, rr = RC['cx'], -RC['cz'], RC['r']
def sector(name, r0, r1, z0, z1, a0, a1, mat, bevel, n=40):
    bm = bmesh.new(); ring = []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        ring.append([bm.verts.new((rcx + r * math.cos(a), rcy + r * math.sin(a), z)) for r, z in ((r0, z0), (r1, z0), (r1, z1), (r0, z1))])
    for i in range(n):
        for k in range(4): bm.faces.new((ring[i][k], ring[i + 1][k], ring[i + 1][(k + 1) % 4], ring[i][(k + 1) % 4]))
    bm.faces.new(list(reversed(ring[0]))); bm.faces.new(ring[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return finish(mesh_obj(name, bm), mat, bevel)
sector('Accueil corps', rr - 0.5, rr, 0, 1.0, -RC['a1'], -RC['a0'], M['wood'], 0.05)
sector('Accueil plateau', rr - 0.62, rr + 0.1, 1.0, 1.07, -RC['a1'] - 3, -RC['a0'] + 3, M['top'], 0.03)
sector('Accueil lisere', rr + 0.005, rr + 0.03, 0.08, 0.12, -RC['a1'], -RC['a0'], M['led'], 0.0)
sector('Accueil socle', rr - 0.48, rr - 0.05, 0, 0.08, -RC['a1'], -RC['a0'], M['black'], 0.02)
panel('Accueil facade', 1.2, 0.38, rcx + rr + 0.012, rcy, 0.58, M['front'], rz=math.pi / 2)
rbox('Accueil ecran', 0.05, 0.6, 0.38, rcx + rr - 0.45, rcy + 0.3, 1.22, M['black'], bevel=0.025, rz=math.radians(15))
panel('Enseigne CLSC', 3.0, 2.0, X0 + 0.04, rcy, 2.0 + 1.0, M['clsc'], rz=-math.pi / 2)
rbox('Enseigne cadre', 0.06, 3.2, 2.2, X0 + 0.02, rcy, 1.9, M['wood'], bevel=0.03)
panel('Ecran file', 1.6, 1.0, X0 + 0.06, 0.9, 3.0, M['queue'], rz=-math.pi / 2)
rbox('Ecran file cadre', 0.08, 1.72, 1.12, X0 + 0.03, 0.9, 2.44, M['black'], bevel=0.04)

# ---------------------------------------------------------------- salle d'attente : banquettes tournées vers l'allée
for b, bn in enumerate(LAY['benches']):
    x = bn['x']
    for i in range(bn['n']):
        y = -(bn['z0'] + i * LAY['seatStep'])
        rbox(f'Banc {b} assise {i}', 0.56, 0.6, 0.12, x, y, 0.42, M['cushion'], bevel=0.05)
        rbox(f'Banc {b} dossier {i}', 0.12, 0.6, 0.55, x + 0.3, y, 0.55, M['cushion'], bevel=0.05, rz=0)
    y0, y1 = -bn['z0'] + 0.35, -(bn['z0'] + (bn['n'] - 1) * LAY['seatStep']) - 0.35
    rbox(f'Banc {b} poutre', 0.1, abs(y1 - y0), 0.06, x + 0.05, (y0 + y1) / 2, 0.34, M['chrome'], bevel=0.02)
    for yy in (y0 - 0.05, y1 + 0.05):
        rbox(f'Banc {b} pied {yy:.1f}', 0.5, 0.06, 0.36, x + 0.05, yy, 0, M['chrome'], bevel=0.025)
        rbox(f'Banc {b} accoudoir {yy:.1f}', 0.56, 0.08, 0.06, x + 0.02, yy, 0.66, M['chrome'], bevel=0.03)

# ---------------------------------------------------------------- file d'attente (poteaux chromés + sangles bleues)
Q = LAY['queue']
for qi, qx in enumerate(Q['xs']):
    zs = []; z = Q['z0']
    while z <= Q['z1'] + 1e-6: zs.append(z); z += Q['step']
    for k, z in enumerate(zs):
        y = -z
        cyl(f'File {qi} socle {k}', 0.17, 0.035, qx, y, 0, M['chrome'], bevel=0.015)
        cyl(f'File {qi} poteau {k}', 0.032, 0.92, qx, y, 0.03, M['chrome'], seg=20)
        sphere(f'File {qi} tete {k}', 0.05, qx, y, 0.97, M['chrome'])
        if k < len(zs) - 1:
            tube(f'File {qi} sangle {k}', [(qx, y - 0.04, 0.9), (qx, -zs[k + 1] + 0.04, 0.88)], 0.025, M['belt'])

# ---------------------------------------------------------------- plafond : spots chauds + lumières ; entrée vitrée
DL = LAY['downlights']
for i, x in enumerate(DL['xs']):
    for j, z in enumerate(DL['zs']):
        y = -z
        cyl(f'Spot {i}{j} anneau', 0.2, 0.03, x, y, H - 0.03, M['trim'], bevel=0.01)
        cyl(f'Spot {i}{j}', 0.15, 0.02, x, y, H - 0.045, M['downlight'])
        L = bpy.data.lights.new(f'Spot {i}{j}', 'AREA'); L.shape = 'DISK'; L.size = 0.3
        L.energy = float(os.environ.get('QX_LAMP', 90)); L.color = (1.0, 0.84, 0.66)
        o = bpy.data.objects.new(L.name, L); col.objects.link(o); o.location = (x, y, H - 0.06)
for s in STATIONS:
    L = bpy.data.lights.new(f'Alcove {s["num"]}', 'POINT'); L.energy = 55; L.color = (1.0, 0.9, 0.78); L.shadow_soft_size = 0.3
    o = bpy.data.objects.new(L.name, L); col.objects.link(o); o.location = (s['x'], YB + ADEP * 0.55, AR + RAD - 0.3)
panel('Porte vitree', 3.2, 2.7, 0, YF + 0.11, 1.35, M['daylight'], rz=math.pi)
for sx in (-1.6, 0, 1.6): rbox(f'Montant porte {sx}', 0.1, 0.12, 2.75, sx, YF + 0.06, 0, M['chrome'], bevel=0.03)
rbox('Linteau porte', 3.4, 0.14, 0.12, 0, YF + 0.07, 2.7, M['chrome'], bevel=0.04)
# panneau suspendu « Parcours de vaccination »
hy = -2.6
rbox('Panneau parcours cadre', 1.86, 0.1, 0.74, 0, hy, 3.8, M['arch_navy'], bevel=0.05)
panel('Panneau parcours', 1.7, 0.64, 0, hy - 0.055, 4.17, M['route'])
panel('Panneau parcours dos', 1.7, 0.64, 0, hy + 0.055, 4.17, M['route'], rz=math.pi)
for sx in (-0.7, 0.7): cyl(f'Fil parcours {sx}', 0.006, H - 4.54, sx, hy, 4.54, M['chrome'], seg=6)

# ---------------------------------------------------------------- plantes Quaternius (CC0) dans des jardinières arrondies
NAT = f'{T}/nature'
def plant(kind, x, y, rz, k):
    cyl(f'Jardiniere {x:.1f}', 0.42, 0.62, x, y, 0, M['planter'], seg=40, bevel=0.06, r2=0.36)
    cyl(f'Terreau {x:.1f}', 0.36, 0.02, x, y, 0.58, M['soil'])
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{NAT}/{kind}.gltf')
    for r in [o for o in bpy.data.objects if o not in before and o.parent is None]:
        r.location = (x, y, 0.58); r.rotation_euler.z = rz; r.scale = (k, k, k)
for i, (x, z, rz) in enumerate(LAY['plants']):
    plant(['Plant_7_Big', 'Bush_Common_Flowers', 'Plant_1_Big'][i % 3], x, -z, rz, [0.8, 0.7, 0.9][i % 3])

# ---------------------------------------------------------------- faces cachées retirées
def keep_facing(ob, *dirs):
    me = ob.data; bm = bmesh.new(); bm.from_mesh(me)
    dead = [f for f in bm.faces if not any(f.normal.dot(Vector(d)) > 0.9 for d in dirs)]
    bmesh.ops.delete(bm, geom=dead, context='FACES'); bm.to_mesh(me); bm.free()
SHELL = {'Sol': [(0, 0, 1)], 'Plafond': [(0, 0, -1)], 'Mur entree': [(0, 1, 0)], 'Mur gauche': [(1, 0, 0)], 'Mur droit': [(-1, 0, 0)]}
for ob in STATIC:
    nm = ob.name
    if nm in SHELL: keep_facing(ob, *SHELL[nm])
    elif nm == 'Mur arches':   # garde la façade et l'intérieur des ouvertures, retire le dos, le dessus et le dessous
        me = ob.data; bm = bmesh.new(); bm.from_mesh(me)
        dead = [f for f in bm.faces if f.normal.y > 0.9 or abs(f.normal.z) > 0.9 and (f.calc_center_median().z < 0.01 or f.calc_center_median().z > H - 0.01)]
        bmesh.ops.delete(bm, geom=dead, context='FACES'); bm.to_mesh(me); bm.free()
    elif nm.startswith('Alcove') and nm.endswith(' fond'): keep_facing(ob, (0, -1, 0))
    elif nm.startswith('Alcove') and ' cote ' in nm: keep_facing(ob, (1 if nm.endswith('-1') else -1, 0, 0))
    elif nm.startswith('Alcove') and nm.endswith(' sol'): keep_facing(ob, (0, 0, 1))
    elif nm.startswith('Alcove') and nm.endswith(' plafond'): keep_facing(ob, (0, 0, -1))

# ---------------------------------------------------------------- UV
def apply_and_uv(ob):
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects: o.select_set(False)
    ob.select_set(True)
    for mod in list(ob.modifiers): bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    me = ob.data; m0 = me.materials[0] if me.materials else None
    s = m0.get('uvscale', 1.0) if m0 else 1.0; unit = m0.get('unit_uv', False) if m0 else False
    uv = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    if unit:   # image posée exactement sur la face (panneaux, écrans)
        vs = [v.co for v in me.vertices]; lo = [min(c[i] for c in vs) for i in range(3)]; hi = [max(c[i] for c in vs) for i in range(3)]
        hor = 0 if (hi[0] - lo[0]) > (hi[1] - lo[1]) else 1
        for poly in me.polygons:
            for li in poly.loop_indices:
                co = me.vertices[me.loops[li].vertex_index].co
                u = (co[hor] - lo[hor]) / max(hi[hor] - lo[hor], 1e-6); v = (co.z - lo[2]) / max(hi[2] - lo[2], 1e-6)
                if (hor == 0 and poly.normal.y > 0.5) or (hor == 1 and poly.normal.x > 0.5): u = 1 - u
                uv.data[li].uv = (u, v)
        return
    for poly in me.polygons:
        n = poly.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            u, v = [(co.y, co.z), (co.x, co.z), (co.x, co.y)][ax]
            if ax == 0 and n.x < 0: u = -u
            if ax == 1 and n.y > 0: u = -u
            uv.data[li].uv = (u / s, v / s)
for ob in STATIC: apply_and_uv(ob)

# ---------------------------------------------------------------- caméra et rendu
cam = bpy.data.cameras.new('Camera'); cam.lens = 20
co = bpy.data.objects.new('Camera', cam); col.objects.link(co)
co.location = (0.0, -LAY['start']['z'] - 1.2, 2.3); co.rotation_euler = (math.radians(80), 0, 0)
scene.camera = co
world = bpy.data.worlds.new('Ambiance'); scene.world = world
bg = world.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (*lin('#ffd9b0'), 1); bg.inputs['Strength'].default_value = 0.35
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.use_denoising = True
scene.view_settings.view_transform = 'AgX'; scene.view_settings.look = os.environ.get('QX_LOOK', 'AgX - Punchy')
scene.view_settings.exposure = float(os.environ.get('QX_EXPO', 0.0))

if ARGS and ARGS[0] == '--preview':
    scene.cycles.samples = int(ARGS[2]) if len(ARGS) > 2 else 64
    scene.render.resolution_x, scene.render.resolution_y = (960, 540) if len(ARGS) < 4 else (640, 360)
    scene.render.filepath = ARGS[1]
    t = time.time(); bpy.ops.render.render(write_still=True); print('preview s', round(time.time() - t, 1))

if ARGS and ARGS[0] == '--env':
    out = ARGS[1]; os.makedirs(out, exist_ok=True)
    cam.type = 'PANO'; cam.panorama_type = 'EQUIRECTANGULAR'
    co.location = (0, -1.0, 1.5); co.rotation_euler = (math.radians(90), 0, math.radians(-90))
    scene.render.resolution_x, scene.render.resolution_y = 1024, 512; scene.cycles.samples = 64
    scene.view_settings.view_transform = 'Standard'; scene.view_settings.look = 'None'
    scene.render.image_settings.file_format = 'OPEN_EXR'; scene.render.image_settings.color_depth = '16'
    scene.render.filepath = f'{out}/env.exr'; bpy.ops.render.render(write_still=True); print('env done')

if ARGS and ARGS[0] == '--bake':
    out = ARGS[1]; os.makedirs(out, exist_ok=True)
    size = int(ARGS[2]) if len(ARGS) > 2 else 2048; samples = int(ARGS[3]) if len(ARGS) > 3 else 64
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in STATIC: o.select_set(True)
    bpy.context.view_layer.objects.active = STATIC[0]
    bpy.ops.object.join(); clinic = bpy.context.view_layer.objects.active; clinic.name = 'Clinique'
    me = clinic.data
    for i, m in enumerate(me.materials):
        if m is None: me.materials[i] = M['trim']          # emplacements vides (courbes converties)
    lm = me.uv_layers.new(name='Lightmap'); me.uv_layers.active = lm
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.002, area_weight=1.0, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(margin=0.003, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    img = bpy.data.images.new('Lightmap', size, size, float_buffer=True)
    for m in me.materials:
        nt = m.node_tree; n = nt.nodes.new('ShaderNodeTexImage'); n.image = img; n.name = 'BakeTarget'
        uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'Lightmap'; nt.links.new(uvn.outputs['UV'], n.inputs['Vector'])
        for x in nt.nodes: x.select = False
        n.select = True; nt.nodes.active = n
    for o in bpy.context.selected_objects: o.select_set(False)
    clinic.select_set(True); bpy.context.view_layer.objects.active = clinic
    scene.cycles.samples = samples; scene.render.bake.margin = 6; scene.cycles.use_denoising = False
    t = time.time()
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=True, margin=6)
    print('bake s', round(time.time() - t, 1), flush=True)
    img.filepath_raw = f'{out}/lightmap.exr'; img.file_format = 'OPEN_EXR'; img.save()
    for m in me.materials:
        nt = m.node_tree
        for n in [n for n in nt.nodes if n.name.startswith('BakeTarget') or (n.bl_idname == 'ShaderNodeUVMap' and n.uv_map == 'Lightmap')]: nt.nodes.remove(n)
    for o in bpy.context.selected_objects: o.select_set(False)
    clinic.select_set(True)
    bpy.ops.export_scene.gltf(filepath=f'{out}/clinic.glb', use_selection=True, export_format='GLB', export_texcoords=True,
                              export_normals=True, export_lights=False, export_cameras=False, export_image_format='AUTO')
    print('done', flush=True)
