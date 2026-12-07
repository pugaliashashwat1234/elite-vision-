# Renders the furnished dollhouse view of one floor type, plus the screen outline of every office.
# Usage: venv/bin/python tools/blender/render_floor.py <plan> <out.png> [width height samples view]
import bpy, json, math, os, sys
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

sys.path.insert(0, os.path.dirname(__file__))
import scene as S
from kit import FT

plan = sys.argv[1]
out = sys.argv[2]
W = int(sys.argv[3]) if len(sys.argv) > 3 else 1200
H = int(sys.argv[4]) if len(sys.argv) > 4 else 675
SPP = int(sys.argv[5]) if len(sys.argv) > 5 else 48
VIEW = sys.argv[6] if len(sys.argv) > 6 else 'wide'   # wide (landscape) | tall (portrait)

S.reset()
F, P, offices, slab = S.build_floor(plan)
S.setup_render(W, H, SPP, transparent=True, exposure=0.25)
S.world((0.05, 0.07, 0.14), 0.35)

# warm interior light: one soft panel per office, a little above the cut walls
L = bpy.data.collections['lights']
for oid, poly in offices.items():
    minx, miny, maxx, maxy = poly.bounds
    a = poly.area
    S.area_light(f'L{oid}', (minx + maxx) / 2, (miny + maxy) / 2, 3.1, (maxx - minx) * 0.8, (maxy - miny) * 0.8, 5.5 * a, c=L)
for i, sr in enumerate(P['plan'].get('showrooms', [])):
    sp = F.poly(sr['poly'])
    minx, miny, maxx, maxy = sp.bounds
    S.area_light(f'S{i}', (minx + maxx) / 2, (miny + maxy) / 2, 3.1, (maxx - minx) * 0.8, (maxy - miny) * 0.8, 6.5 * sp.area, c=L)
# common areas: cooler, dimmer
minx, miny, maxx, maxy = slab.bounds
S.area_light('Lcore', (minx + maxx) / 2, (miny + maxy) / 2, 4.0, (maxx - minx) * 0.6, (maxy - miny) * 0.6, 900, color=(0.85, 0.88, 1.0), c=L)
# key light for shadows and form
sun = bpy.data.lights.new('sun', 'SUN')
sun.energy = 1.4
sun.angle = math.radians(8)
sun.color = (1.0, 0.86, 0.7)
so = bpy.data.objects.new('sun', sun)
so.rotation_euler = (math.radians(58), math.radians(0), math.radians(205))
bpy.context.scene.collection.objects.link(so)

# camera: long side of the floor runs across the image
cx, cy = (minx + maxx) / 2, (miny + maxy) / 2
span_x, span_y = maxx - minx, maxy - miny
cam = bpy.data.cameras.new('cam')
cam.lens = 60
cam.sensor_width = 36
co = bpy.data.objects.new('cam', cam)
bpy.context.scene.collection.objects.link(co)
bpy.context.scene.camera = co
if VIEW == 'wide':
    # look from the east (plan right), slightly from the road side, so plan y runs left-right
    az = math.radians(-8)          # direction from target to camera, measured from +X
    el = math.radians(52)
else:
    az = math.radians(-82)         # from the road side: plan y runs top-bottom
    el = math.radians(55)
dirv = Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el)))
target = Vector((cx, cy, 0.4))


def fit(dist):
    co.location = target + dirv * dist
    co.rotation_euler = (-dirv).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.view_layer.update()


# roll so the floor's long axis is horizontal (wide) or vertical (tall)
fit(80)
sc = bpy.context.scene
pts = [Vector((x, y, z)) for x, y in slab.exterior.coords for z in (0.0, S.WALL_H)]
# binary search the distance that fits the slab with a margin
lo, hi = 10.0, 400.0
for _ in range(40):
    mid = (lo + hi) / 2
    fit(mid)
    uv = [world_to_camera_view(sc, co, p) for p in pts]
    xs = [u.x for u in uv]; ys = [u.y for u in uv]
    m = 0.04
    ok = min(xs) > m and max(xs) < 1 - m and min(ys) > m * 1.6 and max(ys) < 1 - m * 1.6
    if ok:
        hi = mid
    else:
        lo = mid
fit(hi)
# re-centre: shift the camera so the slab's screen bbox is centred
uv = [world_to_camera_view(sc, co, p) for p in pts]
du = (min(u.x for u in uv) + max(u.x for u in uv)) / 2 - 0.5
dv = (min(u.y for u in uv) + max(u.y for u in uv)) / 2 - 0.5
cam.shift_x = du
cam.shift_y = dv * H / W
bpy.context.view_layer.update()

sc.render.filepath = os.path.abspath(out)
PROJECT_ONLY = bool(os.environ.get('PROJECT_ONLY'))  # only re-compute label positions, keep the existing image
if not PROJECT_ONLY:
    bpy.ops.render.render(write_still=True)

# terrace / balcony labels (public/data/outdoor.json, plan feet) in image pixels
od_path = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'data', 'outdoor.json')
outdoor = []
if os.path.exists(od_path):
    for l in json.load(open(od_path)).get(plan, []):
        x, y = F.p(l['x'], l['y'])
        u = world_to_camera_view(sc, co, Vector((x, y, 0.05)))
        outdoor.append([round(u.x * W, 1), round((1 - u.y) * H, 1)])
json.dump(outdoor, open(os.path.splitext(out)[0] + '.outdoor.json', 'w'))
if PROJECT_ONLY:
    print('done', out, 'labels', len(outdoor))
    sys.exit(0)

# office outlines in image pixels (0,0 = top-left)
res = {'plan': plan, 'width': W, 'height': H, 'offices': {}}
for o in P['offices']:
    poly = offices[o['id']]
    ring = []
    for x, y in list(poly.exterior.coords)[:-1]:
        u = world_to_camera_view(sc, co, Vector((x, y, 0.0)))
        ring.append([round(u.x * W, 1), round((1 - u.y) * H, 1)])
    res['offices'][o['id']] = ring
json.dump(res, open(os.path.splitext(out)[0] + '.json', 'w'))
print('done', out)
