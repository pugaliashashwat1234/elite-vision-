# Artist's-impression outlook from each office floor: a 360° panorama rendered at that floor's eye height
# over an illustrative suburban setting (trees, roads, mid-rise towers), in the same axes as the interiors.
# Usage: venv/bin/python tools/blender/render_views.py <outdir> <floors e.g. 3,4,5> [w spp]
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.dirname(__file__))
import scene as S
import kit

outdir = sys.argv[1]
floors = [int(x) for x in sys.argv[2].split(',')]
PW = int(sys.argv[3]) if len(sys.argv) > 3 else 3072
SPP = int(sys.argv[4]) if len(sys.argv) > 4 else 48
os.makedirs(outdir, exist_ok=True)

# approximate floor levels (m above road), read off the elevation render: podium G 5.6, 1st 4.9, 2nd/3rd 4.35, offices 3.8
def level(n):
    lv = [0.0, 5.6, 10.5, 14.85, 19.2]
    return lv[n] if n < len(lv) else 19.2 + (n - 4) * 3.8

S.reset()
sc = bpy.context.scene
rnd = random.Random(42)
C = S.coll('context')
FT = kit.FT

HAZE = (0.62, 0.7, 0.8)


def mat(name, color, rough=0.8, haze=True, emit=None):
    """Principled material that fades into haze with distance (atmospheric perspective)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    if isinstance(color, tuple):
        b.inputs['Base Color'].default_value = (*color, 1)
        col_out = None
    else:
        col_out = color(nt)
        nt.links.new(col_out, b.inputs['Base Color'])
    if haze:
        out = nt.nodes['Material Output']
        cam = nt.nodes.new('ShaderNodeCameraData')
        mr = nt.nodes.new('ShaderNodeMapRange')
        mr.inputs['From Min'].default_value = 60
        mr.inputs['From Max'].default_value = 2600
        nt.links.new(cam.outputs['View Distance'], mr.inputs['Value'])
        pw = nt.nodes.new('ShaderNodeMath'); pw.operation = 'POWER'; pw.inputs[1].default_value = 0.8
        nt.links.new(mr.outputs['Result'], pw.inputs[0])
        em = nt.nodes.new('ShaderNodeEmission')
        em.inputs['Color'].default_value = (*HAZE, 1)
        em.inputs['Strength'].default_value = 1.15
        mix = nt.nodes.new('ShaderNodeMixShader')
        nt.links.new(pw.outputs[0], mix.inputs['Fac'])
        nt.links.new(b.outputs[0], mix.inputs[1])
        nt.links.new(em.outputs[0], mix.inputs[2])
        nt.links.new(mix.outputs[0], out.inputs['Surface'])
    return m


def noise_col(c1, c2, scale):
    def f(nt):
        tc = nt.nodes.new('ShaderNodeTexCoord')
        n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 6
        nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
        r = nt.nodes.new('ShaderNodeValToRGB')
        r.color_ramp.elements[0].color = (*c1, 1); r.color_ramp.elements[1].color = (*c2, 1)
        nt.links.new(n.outputs['Fac'], r.inputs['Fac'])
        return r.outputs['Color']
    return f


def facade_col(base, win):
    """Window grid for towers: 3 m floors, ~3.5 m bays."""
    def f(nt):
        tc = nt.nodes.new('ShaderNodeTexCoord')
        br = nt.nodes.new('ShaderNodeTexBrick')
        br.offset = 0; br.squash = 1
        br.inputs['Scale'].default_value = 1.0
        br.inputs['Brick Width'].default_value = 3.4
        br.inputs['Row Height'].default_value = 3.0
        br.inputs['Mortar Size'].default_value = 0.9
        br.inputs['Color1'].default_value = (*win, 1); br.inputs['Color2'].default_value = (*win, 1)
        br.inputs['Mortar'].default_value = (*base, 1)
        sp = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], sp.inputs[0])
        ad = nt.nodes.new('ShaderNodeMath'); ad.operation = 'ADD'
        nt.links.new(sp.outputs['X'], ad.inputs[0]); nt.links.new(sp.outputs['Y'], ad.inputs[1])
        cb = nt.nodes.new('ShaderNodeCombineXYZ')
        nt.links.new(ad.outputs[0], cb.inputs['X']); nt.links.new(sp.outputs['Z'], cb.inputs['Y'])
        nt.links.new(cb.outputs[0], br.inputs['Vector'])
        return br.outputs['Color']
    return f


M_ground = mat('ground', noise_col((0.16, 0.2, 0.08), (0.3, 0.27, 0.16), 0.02), rough=1)
M_road = mat('road', (0.09, 0.09, 0.095), rough=0.9)
M_tree = [mat(f'tree{i}', c, rough=0.9) for i, c in enumerate([(0.05, 0.13, 0.04), (0.07, 0.15, 0.05), (0.09, 0.14, 0.04), (0.11, 0.12, 0.05)])]
M_bld = [mat(f'bld{i}', facade_col(b, w), rough=0.7) for i, (b, w) in enumerate([
    ((0.6, 0.5, 0.38), (0.1, 0.12, 0.15)), ((0.7, 0.62, 0.5), (0.13, 0.15, 0.19)), ((0.5, 0.4, 0.31), (0.09, 0.1, 0.12)),
    ((0.66, 0.63, 0.58), (0.16, 0.2, 0.25)), ((0.55, 0.36, 0.26), (0.1, 0.1, 0.12))])]
M_roof = mat('roof', (0.45, 0.42, 0.4), rough=0.9)


def add_box(m, x, y, z, sx, sy, sz, rz=0.0, name='b'):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bm.to_mesh(me); bm.free()
    # object-space texture coords for the facade grid: scale the mesh, not the object
    ob = bpy.data.objects.new(name, me)
    ob.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z')
    me.materials.append(m)
    C.objects.link(ob)
    return ob


# ground and roads (the 30 m road runs along the front, ~32 m south of the floor's centre)
add_box(M_ground, 0, 0, -0.5, 8000, 8000, 1.0, name='ground')
ROAD_Y = -32.0
roads = [('x', ROAD_Y, 30)]
for k in range(-6, 7):
    if k != 0:
        roads.append(('x', ROAD_Y + k * 260 + rnd.uniform(-30, 30), 18))
for k in range(-6, 7):
    roads.append(('y', 150 + k * 300 + rnd.uniform(-40, 40), 18))
ROADS_PENDING = True


def on_road(x, y, pad):
    for ax, c, w in roads:
        v = y if ax == 'x' else x
        if abs(v - c) < w / 2 + pad:
            return True
    return False


# the lake lies behind the building (opposite the road, +Y), with a promenade and a ring of trees
from shapely.geometry import Point as SPt, box as sbox
from shapely.ops import unary_union as sunion
from shapely import affinity
def ellipse(cx, cy, rx, ry):
    return affinity.scale(SPt(cx, cy).buffer(1.0, 64), rx, ry)
LAKE = sunion([ellipse(-20, 235, 270, 165), ellipse(-190, 150, 125, 92), ellipse(150, 170, 140, 100), ellipse(-30, 120, 150, 62)]).simplify(0.5)
LAKE_KEEP = LAKE.buffer(14)
M_water = mat('water', (0.035, 0.07, 0.085), rough=0.035)
nt = M_water.node_tree
bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.06
wn = nt.nodes.new('ShaderNodeTexNoise'); wn.inputs['Scale'].default_value = 1.5; wn.inputs['Detail'].default_value = 4
tcw = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tcw.outputs['Object'], wn.inputs['Vector'])
nt.links.new(wn.outputs['Fac'], bump.inputs['Height'])
nt.links.new(bump.outputs['Normal'], nt.nodes['Principled BSDF'].inputs['Normal'])
M_pave = mat('pave', (0.56, 0.52, 0.47), rough=0.7)
S.extrude(LAKE, 0.0, 0.06, M_water, c=C, name='lake')
S.extrude(LAKE.buffer(9).difference(LAKE), 0.0, 0.12, M_pave, c=C, name='promenade')


def in_lake(x, y, pad=0.0):
    return (LAKE_KEEP.buffer(pad) if pad else LAKE_KEEP).contains(SPt(x, y))


for ax, c, w in roads:
    r = sbox(-4000, c - w / 2, 4000, c + w / 2) if ax == 'x' else sbox(c - w / 2, -4000, c + w / 2, 4000)
    S.extrude(r.difference(LAKE.buffer(20)), 0.0, 0.04 if ax == 'x' else 0.05, M_road, c=C, name='road')

# towers and lower buildings
foot = []
def free(x, y, r):
    if on_road(x, y, r + 4) or in_lake(x, y, r + 10):
        return False
    if abs(x) < 45 and abs(y) < 45:      # our own plot
        return False
    return all((x - fx) ** 2 + (y - fy) ** 2 > (r + fr + 6) ** 2 for fx, fy, fr in foot)


for i in range(2600):
    d = 80 + (rnd.random() ** 1.1) * 2600
    a = rnd.random() * math.tau
    x, y = math.cos(a) * d, math.sin(a) * d
    tall = rnd.random() < (0.6 if d < 1200 else 0.4)
    if tall:
        sx, sy = rnd.uniform(18, 30), rnd.uniform(18, 45)
        h = rnd.choice([12, 13, 14, 15, 16, 18]) * 3.0
    else:
        sx, sy = rnd.uniform(10, 25), rnd.uniform(10, 25)
        h = rnd.choice([2, 3, 4, 4, 5]) * 3.2
    r = max(sx, sy) / 2
    if not free(x, y, r):
        continue
    foot.append((x, y, r))
    rz = rnd.choice([0, 0, math.pi / 2]) + rnd.uniform(-0.05, 0.05)
    add_box(rnd.choice(M_bld), x, y, h / 2, sx, sy, h, rz, name='bld')
    add_box(M_roof, x, y, h + 0.4, sx * 0.4, sy * 0.4, 0.8, rz, name='roof')

# trees: shared meshes, many instances
tree_meshes = []
for k in range(5):
    me = bpy.data.meshes.new(f'tree{k}')
    bm = bmesh.new()
    for j in range(5):
        r = rnd.uniform(1.6, 2.8)
        m = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r)
        off = Vector((rnd.uniform(-1.6, 1.6), rnd.uniform(-1.6, 1.6), rnd.uniform(-0.6, 1.4)))
        bmesh.ops.translate(bm, verts=m['verts'], vec=off + Vector((0, 0, 5.5)))
    trunk = bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.25, radius2=0.18, depth=5)
    bmesh.ops.translate(bm, verts=trunk['verts'], vec=Vector((0, 0, 2.5)))
    bm.to_mesh(me); bm.free()
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(M_tree[k % len(M_tree)])
    tree_meshes.append(me)

n = 0
for i in range(15000):
    d = 40 + (rnd.random() ** 1.5) * 2400
    a = rnd.random() * math.tau
    x, y = math.cos(a) * d, math.sin(a) * d
    if on_road(x, y, 2) or (abs(x) < 40 and abs(y) < 36) or in_lake(x, y):
        continue
    if any((x - fx) ** 2 + (y - fy) ** 2 < (fr + 2) ** 2 for fx, fy, fr in foot[:400] if abs(x - fx) < 60):
        continue
    ob = bpy.data.objects.new('t', rnd.choice(tree_meshes))
    s = rnd.uniform(0.8, 1.6)
    ob.matrix_world = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(rnd.random() * 6.3, 4, 'Z') @ Matrix.Scale(s, 4)
    C.objects.link(ob)
    n += 1
ring = LAKE.buffer(17).exterior
k = 0.0
while k < ring.length:
    p = ring.interpolate(k)
    if not on_road(p.x, p.y, 2) and not (abs(p.x) < 40 and abs(p.y) < 36):
        ob = bpy.data.objects.new('t', rnd.choice(tree_meshes))
        sc_ = rnd.uniform(0.9, 1.3)
        ob.matrix_world = Matrix.Translation((p.x, p.y, 0)) @ Matrix.Rotation(rnd.random() * 6.3, 4, 'Z') @ Matrix.Scale(sc_, 4)
        C.objects.link(ob)
    k += rnd.uniform(9, 14)
print('trees', n, 'buildings', len(foot))
if os.environ.get('MARKERS'):
    for (x, y, c) in [(150, 0, (1, 0, 0)), (0, 150, (0, 0, 1)), (0, -150, (0, 1, 0))]:
        add_box(mat('mk', c, haze=False), x, y, 60, 8, 8, 120, name='mk')

# sky and sun (late afternoon, matching the interiors)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
nt = w.node_tree
bg = nt.nodes['Background']
grad = nt.nodes.new('ShaderNodeTexGradient'); grad.gradient_type = 'LINEAR'
tc = nt.nodes.new('ShaderNodeTexCoord')
sep = nt.nodes.new('ShaderNodeSeparateXYZ')
nt.links.new(tc.outputs['Generated'], sep.inputs[0])
ramp = nt.nodes.new('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].position = 0.5; ramp.color_ramp.elements[0].color = (*HAZE, 1)
ramp.color_ramp.elements[1].position = 0.75; ramp.color_ramp.elements[1].color = (0.25, 0.42, 0.75, 1)
nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
bg.inputs['Strength'].default_value = 1.0
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.5; sun.angle = math.radians(1.5); sun.color = (1.0, 0.88, 0.72)
so = bpy.data.objects.new('sun', sun); so.rotation_euler = (math.radians(62), 0, math.radians(150)); sc.collection.objects.link(so)

S.setup_render(PW, PW // 2, SPP, transparent=False, exposure=0.3)
cam = bpy.data.cameras.new('pano'); cam.type = 'PANO'
try:
    cam.panorama_type = 'EQUIRECTANGULAR'
except AttributeError:
    cam.cycles.panorama_type = 'EQUIRECTANGULAR'
cam.clip_end = 6000
co = bpy.data.objects.new('pano', cam); sc.collection.objects.link(co); sc.camera = co
# looking along +X at the image centre, level horizon
co.rotation_euler = (math.radians(90), 0, math.radians(-90))
for f in floors:
    co.location = (0, 0, level(f) + 1.45)
    sc.render.filepath = os.path.abspath(os.path.join(outdir, f'floor-{f}.png'))
    bpy.ops.render.render(write_still=True)
    print('floor', f, round(level(f) + 1.45, 1), 'm', flush=True)
