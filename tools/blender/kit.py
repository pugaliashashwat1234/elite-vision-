# Materials and furniture builders for the Elite The Vision Blender scenes.
# Units: metres. Furniture faces local +Y (the direction its user looks).
import bpy, bmesh, math
from mathutils import Vector, Matrix

FT = 0.3048

# ---------------------------------------------------------------- materials
_mats = {}


def _bsdf(name, color, rough=0.5, metal=0.0, spec=0.5, sheen=0.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if sheen:
        b.inputs['Sheen Weight'].default_value = sheen
    if coat:
        b.inputs['Coat Weight'].default_value = coat
    return m


def _wood(name, c1, c2, scale=6.0, rough=0.38, planks=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1.0, 14.0, 1.0)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    wave = nt.nodes.new('ShaderNodeTexWave')
    wave.wave_type = 'BANDS'
    wave.inputs['Scale'].default_value = scale
    wave.inputs['Distortion'].default_value = 9
    wave.inputs['Detail'].default_value = 4
    wave.inputs['Detail Scale'].default_value = 1.4
    nt.links.new(mp.outputs['Vector'], wave.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (*c1, 1)
    ramp.color_ramp.elements[1].color = (*c2, 1)
    nt.links.new(wave.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    return m


def _marble(name, base, vein, scale=2.5, rough=0.18):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = scale
    n.inputs['Detail'].default_value = 8
    n.inputs['Distortion'].default_value = 2.5
    nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.45
    ramp.color_ramp.elements[0].color = (*base, 1)
    ramp.color_ramp.elements[1].position = 0.75
    ramp.color_ramp.elements[1].color = (*vein, 1)
    nt.links.new(n.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    return m


def _tiles(name, c1, c2, size=0.6, grout=(0.55, 0.52, 0.48), rough=0.22):
    """Large-format floor tiles with a thin grout line (object coords, metres)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    br = nt.nodes.new('ShaderNodeTexBrick')
    br.offset = 0.0
    br.inputs['Scale'].default_value = 1.0 / size
    br.inputs['Mortar Size'].default_value = 0.004
    br.inputs['Brick Width'].default_value = 1.0
    br.inputs['Row Height'].default_value = 1.0
    br.inputs['Color1'].default_value = (*c1, 1)
    br.inputs['Color2'].default_value = (*c2, 1)
    br.inputs['Mortar'].default_value = (*grout, 1)
    nt.links.new(tc.outputs['Object'], br.inputs['Vector'])
    nt.links.new(br.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    return m


def _marble_tiles(name, base, vein, size=1.2, grout=(0.3, 0.28, 0.26), rough=0.12):
    """Large polished marble-look tiles: veined noise, thin grout grid."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = 1.6
    n.inputs['Detail'].default_value = 9
    n.inputs['Distortion'].default_value = 3.0
    nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.42; ramp.color_ramp.elements[0].color = (*base, 1)
    ramp.color_ramp.elements[1].position = 0.78; ramp.color_ramp.elements[1].color = (*vein, 1)
    nt.links.new(n.outputs['Fac'], ramp.inputs['Fac'])
    br = nt.nodes.new('ShaderNodeTexBrick')
    br.offset = 0.0
    br.inputs['Scale'].default_value = 1.0 / size
    br.inputs['Mortar Size'].default_value = 0.0025
    br.inputs['Brick Width'].default_value = 1.0
    br.inputs['Row Height'].default_value = 1.0
    br.inputs['Mortar'].default_value = (*grout, 1)
    nt.links.new(tc.outputs['Object'], br.inputs['Vector'])
    nt.links.new(ramp.outputs['Color'], br.inputs['Color1'])
    nt.links.new(ramp.outputs['Color'], br.inputs['Color2'])
    nt.links.new(br.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    return m


def _emit(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type == 'BSDF_PRINCIPLED':
            nt.nodes.remove(n)
    e = nt.nodes.new('ShaderNodeEmission')
    e.inputs['Color'].default_value = (*color, 1)
    e.inputs['Strength'].default_value = strength
    nt.links.new(e.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
    return m


def _glass(name, tint=(0.75, 0.85, 0.9), alpha=0.12):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*tint, 1)
    b.inputs['Roughness'].default_value = 0.05
    b.inputs['Alpha'].default_value = alpha
    b.inputs['Metallic'].default_value = 0.0
    m.blend_method = 'BLEND' if hasattr(m, 'blend_method') else None
    return m


def materials():
    if _mats:
        return _mats
    M = _mats
    M['oakFloor'] = _wood('oakFloor', (0.42, 0.29, 0.18), (0.55, 0.40, 0.26), scale=3, rough=0.35)
    M['walnut'] = _wood('walnut', (0.12, 0.065, 0.035), (0.22, 0.13, 0.075), scale=5, rough=0.32)
    M['oak'] = _wood('oak', (0.45, 0.32, 0.2), (0.6, 0.46, 0.3), scale=5, rough=0.4)
    M['tiles'] = _marble_tiles('tiles', (0.42, 0.39, 0.35), (0.58, 0.55, 0.5), size=1.2)
    M['ceiling'] = _bsdf('ceiling', (0.72, 0.7, 0.66), rough=0.9)
    M['coveLight'] = _emit('coveLight', (1.0, 0.75, 0.45), 9)
    M['lobbyStone'] = _marble('lobbyStone', (0.2, 0.19, 0.19), (0.34, 0.33, 0.32), scale=1.2, rough=0.12)
    M['travertine'] = _marble('travertine', (0.62, 0.53, 0.42), (0.74, 0.66, 0.55), scale=3, rough=0.35)
    M['quartz'] = _marble('quartz', (0.82, 0.8, 0.77), (0.62, 0.6, 0.58), scale=4, rough=0.12)
    M['greyMarble'] = _marble('greyMarble', (0.16, 0.16, 0.17), (0.4, 0.4, 0.42), scale=2, rough=0.15)
    M['wall'] = _bsdf('wall', (0.56, 0.5, 0.43), rough=0.8)
    M['wallCap'] = _bsdf('wallCap', (0.16, 0.11, 0.075), rough=0.5)
    M['core'] = _bsdf('core', (0.5, 0.47, 0.43), rough=0.7)
    M['slabEdge'] = _bsdf('slabEdge', (0.42, 0.4, 0.37), rough=0.7)
    M['glass'] = _glass('glass')
    M['mullion'] = _bsdf('mullion', (0.08, 0.08, 0.09), rough=0.35, metal=0.8)
    M['brass'] = _bsdf('brass', (0.78, 0.58, 0.3), rough=0.25, metal=1.0)
    M['black'] = _bsdf('black', (0.02, 0.02, 0.022), rough=0.4)
    M['metal'] = _bsdf('metal', (0.08, 0.08, 0.085), rough=0.3, metal=0.9)
    M['leather'] = _bsdf('leather', (0.16, 0.08, 0.045), rough=0.45, coat=0.2)
    M['leatherBlack'] = _bsdf('leatherBlack', (0.03, 0.03, 0.032), rough=0.4, coat=0.2)
    M['boucle'] = _bsdf('boucle', (0.72, 0.66, 0.56), rough=0.95, sheen=0.6)
    M['fabricTaupe'] = _bsdf('fabricTaupe', (0.36, 0.3, 0.25), rough=0.9, sheen=0.5)
    M['fabricGrey'] = _bsdf('fabricGrey', (0.2, 0.2, 0.21), rough=0.9, sheen=0.4)
    M['mesh'] = _bsdf('mesh', (0.04, 0.04, 0.045), rough=0.7)
    M['whiteTop'] = _bsdf('whiteTop', (0.7, 0.67, 0.62), rough=0.35)
    M['rug'] = _bsdf('rug', (0.42, 0.36, 0.3), rough=1.0, sheen=0.7)
    M['rugDark'] = _bsdf('rugDark', (0.14, 0.13, 0.13), rough=1.0, sheen=0.6)
    M['leaf'] = _bsdf('leaf', (0.05, 0.16, 0.06), rough=0.55, sheen=0.2)
    M['pot'] = _bsdf('pot', (0.32, 0.28, 0.24), rough=0.6)
    M['screen'] = _bsdf('screen', (0.01, 0.012, 0.016), rough=0.08)
    M['liftDoor'] = _bsdf('liftDoor', (0.55, 0.4, 0.22), rough=0.3, metal=1.0)
    M['warmLight'] = _emit('warmLight', (1.0, 0.72, 0.42), 12)
    M['softLight'] = _emit('softLight', (1.0, 0.82, 0.6), 4)
    M['logo'] = _emit('logo', (1.0, 0.78, 0.45), 6)
    return M


# ---------------------------------------------------------------- primitives
def _link(obj, coll):
    coll.objects.link(obj)
    return obj


class Builder:
    """Collects meshes for one piece of furniture, then joins them per material."""

    def __init__(self, coll):
        self.coll = coll
        self.parts = []
        self.base = Matrix.Identity(4)

    def at(self, x, y, theta, z=0.0):
        self.base = Matrix.Translation((x, y, z)) @ Matrix.Rotation(theta, 4, 'Z')
        return self

    def box(self, mat, x, y, z, sx, sy, sz, bevel=0.006, rz=0.0, rx=0.0):
        """Box centred at (x, y, z) local; sx along local x, sy along local y (facing), sz up."""
        me = bpy.data.meshes.new('b')
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
        if bevel > 0 and min(sx, sy, sz) > bevel * 2.5:
            bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=bevel, segments=2, affect='EDGES')
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new('b', me)
        ob.matrix_world = self.base @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(rx, 4, 'X')
        ob.data.materials.append(mat)
        self.parts.append(ob)
        return ob

    def cyl(self, mat, x, y, z, r, h, seg=24, rx=0.0, ry=0.0, bevel=0.0):
        me = bpy.data.meshes.new('c')
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=h)
        if bevel > 0:
            bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2 and abs(e.calc_face_angle(0)) > 0.8], offset=bevel, segments=2, affect='EDGES')
        bm.to_mesh(me)
        bm.free()
        for p in me.polygons:
            p.use_smooth = True
        ob = bpy.data.objects.new('c', me)
        ob.matrix_world = self.base @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(ry, 4, 'Y')
        ob.data.materials.append(mat)
        self.parts.append(ob)
        return ob

    def sphere(self, mat, x, y, z, r, sz=1.0, seg=16):
        me = bpy.data.meshes.new('s')
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(6, seg // 2), radius=r)
        bmesh.ops.scale(bm, vec=(1, 1, sz), verts=bm.verts)
        bm.to_mesh(me)
        bm.free()
        for p in me.polygons:
            p.use_smooth = True
        ob = bpy.data.objects.new('s', me)
        ob.matrix_world = self.base @ Matrix.Translation((x, y, z))
        ob.data.materials.append(mat)
        self.parts.append(ob)
        return ob

    def flush(self, name='furn'):
        for ob in self.parts:
            self.coll.objects.link(ob)
        self.parts = []


# ---------------------------------------------------------------- furniture
# Sizes come in metres: L along local x, D along local y (the facing direction).

def star_base(B, M, r=0.3):
    for k in range(5):
        a = k * math.tau / 5
        B.box(M['metal'], math.cos(a) * r / 2, math.sin(a) * r / 2, 0.075, r, 0.045, 0.03, bevel=0.008, rz=a)
        B.sphere(M['black'], math.cos(a) * r, math.sin(a) * r, 0.03, 0.028, seg=8)
    B.cyl(M['metal'], 0, 0, 0.09, 0.05, 0.05, seg=12)
    B.cyl(M['metal'], 0, 0, 0.28, 0.022, 0.36, seg=12)


def task_chair(B, M):
    star_base(B, M, 0.31)
    B.box(M['fabricGrey'], 0, 0.03, 0.47, 0.5, 0.48, 0.075, bevel=0.032)
    B.box(M['mesh'], 0, -0.215, 0.62, 0.05, 0.06, 0.24, bevel=0.01)
    B.box(M['mesh'], 0, -0.25, 0.86, 0.46, 0.035, 0.5, bevel=0.016, rx=math.radians(-9))
    for s in (-1, 1):
        B.box(M['metal'], s * 0.26, 0.0, 0.56, 0.025, 0.04, 0.16, bevel=0.006)
        B.box(M['black'], s * 0.26, 0.02, 0.645, 0.06, 0.26, 0.025, bevel=0.01)


def exec_chair(B, M):
    star_base(B, M, 0.34)
    B.box(M['leatherBlack'], 0, 0.03, 0.49, 0.56, 0.54, 0.11, bevel=0.045)
    B.box(M['leatherBlack'], 0, -0.27, 0.95, 0.54, 0.08, 0.82, bevel=0.04, rx=math.radians(-8))
    B.box(M['leatherBlack'], 0, -0.29, 1.38, 0.4, 0.07, 0.14, bevel=0.03, rx=math.radians(-8))
    for s in (-1, 1):
        B.box(M['metal'], s * 0.3, -0.02, 0.6, 0.03, 0.04, 0.2, bevel=0.006)
        B.box(M['leatherBlack'], s * 0.3, 0.0, 0.7, 0.07, 0.34, 0.035, bevel=0.012)


def visitor_chair(B, M):
    for sx in (-1, 1):
        for sy in (-1, 1):
            B.cyl(M['brass'], sx * 0.2, sy * 0.2, 0.22, 0.011, 0.44, seg=8)
    B.box(M['leather'], 0, 0.01, 0.48, 0.5, 0.5, 0.08, bevel=0.035)
    B.box(M['leather'], 0, -0.23, 0.74, 0.5, 0.06, 0.42, bevel=0.03, rx=math.radians(-8))
    for s in (-1, 1):
        B.box(M['leather'], s * 0.25, -0.03, 0.62, 0.05, 0.42, 0.22, bevel=0.02)


def desk(B, M, L, D):
    # workstation bench: white top, oak modesty/privacy panel at the far edge
    B.box(M['oak'], 0, 0, 0.74, L - 0.03, D - 0.03, 0.03, bevel=0.004)
    B.box(M['metal'], -L / 2 + 0.04, 0, 0.37, 0.04, D - 0.12, 0.72, bevel=0)
    B.box(M['fabricTaupe'], 0, D / 2 - 0.02, 0.98, L - 0.04, 0.03, 0.45, bevel=0.008)
    B.box(M['black'], 0.1, D / 2 - 0.22, 0.95, 0.55, 0.02, 0.33, bevel=0)  # monitor
    B.box(M['metal'], 0.1, D / 2 - 0.18, 0.8, 0.05, 0.05, 0.12, bevel=0)


def exec_desk(B, M, L, D):
    B.box(M['walnut'], 0, 0, 0.745, L, D, 0.05, bevel=0.01)
    B.box(M['travertine'], -L / 2 + 0.25, 0, 0.36, 0.42, D * 0.75, 0.72, bevel=0.01)
    B.box(M['brass'], L / 2 - 0.12, 0, 0.36, 0.06, D * 0.7, 0.72, bevel=0)
    B.box(M['black'], 0, D / 2 - 0.25, 0.98, 0.6, 0.02, 0.38, bevel=0)
    B.box(M['metal'], 0, D / 2 - 0.2, 0.82, 0.06, 0.06, 0.14, bevel=0)
    B.cyl(M['brass'], L / 2 - 0.3, D / 2 - 0.2, 0.9, 0.06, 0.24, seg=16)
    B.sphere(M['softLight'], L / 2 - 0.3, D / 2 - 0.2, 1.08, 0.09, seg=12)


def credenza(B, M, L, D):
    B.box(M['walnut'], 0, 0, 0.38, L, D, 0.66, bevel=0.008)
    B.box(M['brass'], 0, 0, 0.04, L - 0.06, D - 0.06, 0.06, bevel=0)
    B.cyl(M['travertine'], L * 0.25, 0, 0.84, 0.08, 0.28, seg=16)


def storage(B, M, L, D):
    B.box(M['walnut'], 0, 0, 1.0, L, D, 2.0, bevel=0.008)


def reception_desk(B, M, L, D):
    # fluted walnut front, travertine top, brass kick line
    B.box(M['travertine'], 0, 0, 1.06, L, D * 0.9, 0.05, bevel=0.008)
    B.box(M['walnut'], 0, D * 0.25, 0.53, L - 0.04, D * 0.35, 1.02, bevel=0.01)
    n = max(6, int(L / 0.08))
    for i in range(n):
        x = -L / 2 + (i + 0.5) * L / n
        B.cyl(M['walnut'], x, D * 0.43, 0.53, 0.03, 1.0, seg=8)
    B.box(M['brass'], 0, D * 0.45, 0.03, L - 0.04, 0.04, 0.05, bevel=0)
    B.box(M['whiteTop'], 0, -D * 0.15, 0.74, L - 0.1, D * 0.45, 0.03, bevel=0.004)
    B.box(M['black'], 0.2, D * 0.05, 0.95, 0.5, 0.02, 0.32, bevel=0)


def feature_wall(B, M, L, D):
    B.box(M['walnut'], 0, 0, 1.4, L, 0.08, 2.8, bevel=0.005)
    B.box(M['travertine'], 0, 0.05, 1.45, min(L * 0.55, 2.4), 0.04, 1.6, bevel=0.004)
    B.box(M['logo'], 0, 0.08, 1.55, min(L * 0.3, 1.1), 0.02, 0.22, bevel=0)
    B.box(M['warmLight'], 0, 0.06, 2.7, L - 0.1, 0.03, 0.02, bevel=0)


def table(B, M, L, D, kind):
    top = M['walnut'] if kind == 'confTable' else M['quartz']
    B.box(top, 0, 0, 0.745, L, D, 0.05, bevel=0.02)
    for s in (-1, 1):
        B.box(M['metal'], s * (L / 2 - min(0.5, L * 0.2)), 0, 0.36, 0.12, D * 0.5, 0.72, bevel=0.01)


def round_table(B, M, L, D):
    B.cyl(M['quartz'], 0, 0, 0.74, L / 2, 0.04, seg=40)
    B.cyl(M['brass'], 0, 0, 0.37, 0.04, 0.72, seg=12)
    B.cyl(M['brass'], 0, 0, 0.015, 0.25, 0.03, seg=24)


def sofa(B, M, L, D, mat=None):
    mat = mat or M['boucle']
    B.box(mat, 0, 0, 0.2, L, D, 0.3, bevel=0.06)
    B.box(mat, 0, -D / 2 + 0.12, 0.5, L, 0.24, 0.55, bevel=0.08)
    for s in (-1, 1):
        B.box(mat, s * (L / 2 - 0.1), 0.04, 0.38, 0.2, D - 0.1, 0.42, bevel=0.07)
    n = max(1, round((L - 0.4) / 0.75))
    for i in range(n):
        x = -L / 2 + 0.2 + (i + 0.5) * (L - 0.4) / n
        B.box(mat, x, 0.06, 0.4, (L - 0.4) / n - 0.03, D - 0.36, 0.14, bevel=0.05)


def armchair(B, M, L, D):
    sofa(B, M, min(L, 0.82), min(D, 0.82), mat=M['leather'])


def coffee_table(B, M, L, D):
    B.cyl(M['travertine'], 0, 0, 0.4, 0.42, 0.06, seg=40, bevel=0.01)
    B.cyl(M['travertine'], 0, 0, 0.18, 0.3, 0.36, seg=32)
    B.cyl(M['walnut'], 0.55, 0.1, 0.27, 0.25, 0.04, seg=32)
    B.cyl(M['brass'], 0.55, 0.1, 0.13, 0.03, 0.24, seg=8)


def plant(B, M, L):
    r = max(0.18, L * 0.32)
    B.cyl(M['pot'], 0, 0, 0.22, r * 0.75, 0.44, seg=24, bevel=0.01)
    import random
    rnd = random.Random(int(L * 1000))
    for i in range(9):
        a = rnd.random() * math.tau
        rr = rnd.random() * r * 0.8
        z = 0.7 + rnd.random() * 0.9
        B.sphere(M['leaf'], math.cos(a) * rr, math.sin(a) * rr, z, r * (0.55 + rnd.random() * 0.35), sz=1.3, seg=10)


def rug(B, M, L, D, dark=False):
    B.box(M['rugDark'] if dark else M['rug'], 0, 0, 0.006, L, D, 0.012, bevel=0)


def pendant(B, M, L, D):
    n = max(1, round(L / 0.85))
    B.box(M['metal'], 0, 0, 2.25, L * 0.92, 0.05, 0.04, bevel=0)
    B.box(M['warmLight'], 0, 0, 2.225, L * 0.9, 0.03, 0.01, bevel=0)


def screen(B, M, L, D):
    B.box(M['screen'], 0, 0, 1.4, min(L, 1.45), 0.04, 0.82, bevel=0.004)


def build(item, coll, M):
    """item: dict with kind, x, y (metres, Blender), theta, L, D (metres)."""
    B = Builder(coll).at(item['x'], item['y'], item['theta'])
    k, L, D = item['kind'], item['L'], item['D']
    if k == 'desk': desk(B, M, L, D)
    elif k == 'chair': task_chair(B, M)
    elif k == 'execChair': exec_chair(B, M)
    elif k == 'visitorChair': visitor_chair(B, M)
    elif k == 'execDesk': exec_desk(B, M, L, D)
    elif k == 'credenza': credenza(B, M, L, D)
    elif k == 'storage': storage(B, M, L, D)
    elif k == 'receptionDesk': reception_desk(B, M, L, D)
    elif k == 'featureWall': feature_wall(B, M, L, D)
    elif k in ('confTable', 'meetTable'): table(B, M, L, D, k)
    elif k == 'roundTable': round_table(B, M, L, D)
    elif k == 'sofa': sofa(B, M, L, D)
    elif k == 'armchair': armchair(B, M, L, D)
    elif k == 'coffeeTable': coffee_table(B, M, L, D)
    elif k == 'plant': plant(B, M, L)
    elif k == 'rug': rug(B, M, L, D, dark=item.get('zone') == 'lounge')
    elif k == 'pendant': pendant(B, M, L, D)
    elif k == 'screen': screen(B, M, L, D)
    B.flush()
