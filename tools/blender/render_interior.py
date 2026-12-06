# Eye-level interior renders of each office (entrance, director's cabin, workspace, meeting room).
# Windows render see-through (alpha) so the website can show the view from any floor behind them.
# Usage: venv/bin/python tools/blender/render_interior.py <plan> <outdir> <ids|all> [w h spp]
import bpy, json, math, os, sys
from mathutils import Vector, Euler
from shapely.geometry import Point, box

sys.path.insert(0, os.path.dirname(__file__))
import scene as S
import kit
from kit import FT

plan, outdir, which = sys.argv[1], sys.argv[2], sys.argv[3]
W = int(sys.argv[4]) if len(sys.argv) > 4 else 1600
H = int(sys.argv[5]) if len(sys.argv) > 5 else 900
SPP = int(sys.argv[6]) if len(sys.argv) > 6 else 96
os.makedirs(outdir, exist_ok=True)

S.reset()
F, P, offices, slab = S.build_floor(plan, wall_h=S.FULL_H, ceiling=True)
M = kit.materials()
S.setup_render(W, H, SPP, transparent=True, exposure=0.6)
sc = bpy.context.scene
sc.cycles.max_bounces = 8
sc.cycles.diffuse_bounces = 4

# daylight: soft sky + low warm sun coming through the glass
S.world((0.55, 0.68, 0.9), 1.2)
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 5.0; sun.angle = math.radians(2); sun.color = (1.0, 0.88, 0.72)
so = bpy.data.objects.new('sun', sun); so.rotation_euler = (math.radians(62), 0, math.radians(150))
sc.collection.objects.link(so)

# ceiling: recessed downlights (visible discs) and a soft fill panel per office
LC = bpy.data.collections['lights']
for oid, poly in offices.items():
    minx, miny, maxx, maxy = poly.bounds
    S.area_light(f'fill{oid}', (minx + maxx) / 2, (miny + maxy) / 2, S.FULL_H - 0.05, (maxx - minx) * 0.7, (maxy - miny) * 0.7, 7 * poly.area, c=LC)
    inner = poly.buffer(-0.7)
    step = 2.2
    x = minx + 1.1
    B = kit.Builder(LC)
    while x < maxx:
        y = miny + 1.1
        while y < maxy:
            if inner.contains(Point(x, y)):
                B.at(x, y, 0)
                B.cyl(M['softLight'], 0, 0, S.FULL_H - 0.008, 0.07, 0.012, seg=16)
            y += step
        x += step
    B.flush()


def to_world(o, u, v):
    """Canonical office coords (ft) -> Blender metres."""
    px = o['frame']['o'][0] + u * o['frame']['u'][0] + v * o['frame']['v'][0]
    py = o['frame']['o'][1] + u * o['frame']['u'][1] + v * o['frame']['v'][1]
    return Vector((*F.p(px, py), 0))


def blocked(o, u, v, margin=1.4):
    for it in o['canon']['items']:
        if it['kind'] in ('rug', 'pendant'):
            continue
        if abs(u - it['x']) < it['w'] / 2 + margin and abs(v - it['z']) < it['d'] / 2 + margin:
            return True
    for z in o['canon']['zones']:
        r = z['rect']
        if z['kind'] in ('washroom', 'pantry') and r['x0'] - 0.8 < u < r['x1'] + 0.8 and r['z0'] - 0.8 < v < r['z1'] + 0.8:
            return True
    return False


def inside_zone(o, u, v, kinds):
    for z in o['canon']['zones']:
        r = z['rect']
        if z['kind'] in kinds and r['x0'] < u < r['x1'] and r['z0'] < v < r['z1']:
            return True
    return False


WETS = [S.Polygon([F.p(*q) for q in w['poly']]).buffer(0.35) for w in P['plan']['wet']]


def valid(o, u, v):
    """The eye point must be well inside the office and clear of washrooms."""
    w = to_world(o, u, v)
    pt = Point(w.x, w.y)
    return offices[o['id']].buffer(-0.5).contains(pt) and not any(g.contains(pt) for g in WETS)


def pick(o, cands, avoid_rooms=True, margin=1.4):
    for u, v in cands:
        if valid(o, u, v) and not blocked(o, u, v, margin) and not (avoid_rooms and inside_zone(o, u, v, ('cabin', 'meeting', 'conference', 'washroom', 'pantry'))):
            return u, v
    return None


cam = bpy.data.cameras.new('cam'); cam.sensor_width = 36; cam.lens = 17
co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
cam.clip_start = 0.1


def shoot(o, name, label, pos, target, lens=17):
    eye = pos + Vector((0, 0, 1.45))
    d = (target - eye)
    yaw = math.atan2(d.y, d.x)
    co.location = eye
    co.rotation_euler = Euler((math.radians(90), 0, yaw - math.radians(90)))  # level camera: verticals stay straight
    cam.lens = lens
    cam.shift_y = -0.06
    bpy.context.view_layer.update()
    path = os.path.join(outdir, f"{o['id']}-{name}.png")
    sc.render.filepath = os.path.abspath(path)
    bpy.ops.render.render(write_still=True)
    vfov = 2 * math.atan((cam.sensor_width * H / W) / 2 / cam.lens)
    return {'file': os.path.basename(path), 'name': name, 'label': label, 'yaw': yaw, 'vfov': vfov,
            'shiftY': cam.shift_y, 'pos': [eye.x, eye.y, eye.z]}


ids = [o['id'] for o in P['offices']] if which == 'all' else which.split(',')
meta_path = os.path.join(outdir, 'shots.json')
meta = json.load(open(meta_path)) if os.path.exists(meta_path) else {}
for o in P['offices']:
    if o['id'] not in ids:
        continue
    Wd, Dd = o['W'], o['D']
    shots = []
    def openness(eye, target):
        """Mean free distance (m) of a fan of level rays towards the target; walls close to the lens score low."""
        dg = bpy.context.evaluated_depsgraph_get()
        d = (target - eye); yaw = math.atan2(d.y, d.x)
        dists = []
        for off in (-24, -12, 0, 12, 24):
            a = yaw + math.radians(off)
            hit, loc, *_ = sc.ray_cast(dg, eye, Vector((math.cos(a), math.sin(a), 0)), distance=14)
            dists.append((loc - eye).length if hit else 14)
        return dists[2], sum(dists) / len(dists)

    def best(cands, target, avoid_rooms=True, margin=1.4, need=3.2):
        """Highest-scoring candidate spot with a clear view; target(u, v) gives the look-at point."""
        top = None
        for u, v in cands:
            if not valid(o, u, v) or blocked(o, u, v, margin):
                continue
            if avoid_rooms and inside_zone(o, u, v, ('cabin', 'meeting', 'conference', 'washroom', 'pantry')):
                continue
            eye = to_world(o, u, v) + Vector((0, 0, 1.45))
            tg = target(u, v)
            centre, mean = openness(eye, tg)
            if centre < need or mean < need * 0.6:
                continue
            score = mean + 0.5 * centre
            if not top or score > top[0]:
                top = (score, (u, v), tg)
        return top

    # 1. entrance: from near the door / back wall, looking across the office to the windows
    back = [(Wd / 2 + du, Dd - dv) for dv in (2.2, 3.0, 4.0, 5.0, 6.5, 8.0) for du in (0, -2, 2, -4, 4, -6, 6) if 1.2 < Wd / 2 + du < Wd - 1.2]
    b = best(back, lambda u, v: to_world(o, Wd / 2, 0) + Vector((0, 0, 1.4)), need=3.2)
    if b:
        shots.append(shoot(o, 'entrance', 'Entrance view', to_world(o, *b[1]), b[2]))
    # 2. director's cabin: from the cabin's back corner towards the desk and window
    cabins = [z for z in o['canon']['zones'] if z['kind'] == 'cabin']
    if cabins:
        r = cabins[0]['rect']
        cx = (r['x0'] + r['x1']) / 2
        cands = [(x, r['z1'] - dz) for dz in (1.0, 1.4, 1.8, 2.4) for x in (r['x0'] + 1.0, r['x1'] - 1.0, cx)]
        tgt = lambda u, v: to_world(o, ((r['x1'] - 1.5 if u < cx else r['x0'] + 1.5) + cx) / 2, 0.5) + Vector((0, 0, 1.2))
        b = best(cands, tgt, avoid_rooms=False, margin=0.6, need=2.2)
        if b:
            shots.append(shoot(o, 'cabin', "Director's cabin", to_world(o, *b[1]), b[2], lens=15))
    # 3. workspace: from near the windows looking back into the office
    ws = [z for z in o['canon']['zones'] if z['kind'] == 'workspace']
    if ws:
        r = ws[0]['rect']
        cx = (r['x0'] + r['x1']) / 2
        cands = [(u, v) for v in (r['z0'] + 1.2, r['z0'] + 2.0, r['z0'] + 3.0, 1.5, 2.5) for u in (r['x0'] + 1.2, r['x1'] - 1.2, cx)]
        tgt = lambda u, v: to_world(o, ((r['x1'] if u < cx else r['x0']) + Wd / 2) / 2, Dd) + Vector((0, 0, 1.3))
        b = best(cands, tgt, need=3.2)
        if b:
            shots.append(shoot(o, 'workspace', 'Workspace', to_world(o, *b[1]), b[2]))
    # 4. conference / meeting room for larger offices
    rooms = [z for z in o['canon']['zones'] if z['kind'] in ('conference', 'meeting')]
    if rooms and o['sqft'] > 900:
        r = rooms[0]['rect']
        cands = [(x, r['z1'] - dz) for dz in (0.9, 1.3) for x in (r['x0'] + 0.9, r['x1'] - 0.9)]
        tgt = lambda u, v: to_world(o, (r['x0'] + r['x1']) / 2, (r['z0'] + r['z1']) / 2 - 1) + Vector((0, 0, 0.9))
        b = best(cands, tgt, avoid_rooms=False, margin=0.5, need=2.0)
        if b:
            shots.append(shoot(o, 'meeting', rooms[0]['label'], to_world(o, *b[1]), b[2], lens=16))
    meta[o['id']] = shots
    json.dump(meta, open(meta_path, 'w'), indent=1)
    print('office', o['id'], [s['name'] for s in shots], flush=True)
