# Builds a furnished floor of Elite The Vision in Blender from work/blender/scene.json.
# Shared by the isometric floor renders and the eye-level interior renders.
import bpy, bmesh, json, math, os, sys
from mathutils import Vector
import numpy as np
import mapbox_earcut as earcut
from shapely.geometry import Polygon, LineString, MultiPolygon, Point, box
from shapely.ops import unary_union

sys.path.insert(0, os.path.dirname(__file__))
import kit
from kit import FT, Builder

WALL_H = 2.4          # cut height for the dollhouse view (m)
FULL_H = 11 * FT      # 11 ft floor-to-ceiling


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    kit._mats.clear()


def load(plan_name):
    root = os.path.join(os.path.dirname(__file__), '..', '..', 'work', 'blender', 'scene.json')
    d = json.load(open(root))
    return d['meta'], d['plans'][plan_name]


class Frame:
    """Plan feet (x right, y down) -> Blender metres (X right, Y up), centred on the slab."""

    def __init__(self, slab):
        xs = [p[0] for p in slab]; ys = [p[1] for p in slab]
        self.cx = (min(xs) + max(xs)) / 2
        self.cy = (min(ys) + max(ys)) / 2

    def p(self, x, y):
        return ((x - self.cx) * FT, -(y - self.cy) * FT)

    def poly(self, pts):
        return Polygon([self.p(*q) for q in pts]).buffer(0)

    def ang(self, a):
        # plan facing angle (y down) -> Blender rotation about Z so local +Y faces that way
        dx, dy = math.cos(a), -math.sin(a)
        return math.atan2(-dx, dy)


def coll(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c


def extrude(geom, z0, z1, mat_side, mat_top=None, mat_bottom=None, c=None, name='x'):
    """Extrude a shapely (Multi)Polygon with holes between z0 and z1."""
    if geom.is_empty:
        return None
    polys = list(geom.geoms) if hasattr(geom, 'geoms') else [geom]
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    mats = [mat_side, mat_top or mat_side, mat_bottom or mat_side]
    for poly in polys:
        if poly.geom_type != 'Polygon' or poly.area < 1e-4:
            continue
        poly = poly.simplify(0.003)
        rings = [list(poly.exterior.coords)[:-1]] + [list(r.coords)[:-1] for r in poly.interiors]
        rings = [r for r in rings if len(r) >= 3]
        if not rings:
            continue
        verts2 = np.array([v for r in rings for v in r], dtype=np.float64)
        ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
        tris = earcut.triangulate_float64(verts2, ends).reshape(-1, 3)
        top = [bm.verts.new((x, y, z1)) for x, y in verts2]
        bot = [bm.verts.new((x, y, z0)) for x, y in verts2]
        for a, b, cc in tris:
            try:
                f = bm.faces.new((top[a], top[b], top[cc])); f.material_index = 1
                f = bm.faces.new((bot[cc], bot[b], bot[a])); f.material_index = 2
            except ValueError:
                pass
        start = 0
        for r in rings:
            n = len(r)
            for i in range(n):
                a, b = start + i, start + (i + 1) % n
                try:
                    f = bm.faces.new((bot[a], bot[b], top[b], top[a])); f.material_index = 0
                except ValueError:
                    pass
            start += n
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    (c or bpy.context.scene.collection).objects.link(ob)
    return ob


def segs(poly):
    """Edges of a shapely polygon exterior as LineStrings."""
    cs = list(poly.exterior.coords)
    return [LineString([cs[i], cs[i + 1]]) for i in range(len(cs) - 1) if Point(cs[i]).distance(Point(cs[i + 1])) > 0.05]


def build_floor(plan_name, wall_h=WALL_H, ceiling=False, furnish=True):
    meta, P = load(plan_name)
    M = kit.materials()
    plan = P['plan']
    F = Frame(plan['slab'])
    C = coll('building'); CF = coll('furniture'); CL = coll('lights')

    slab = F.poly(plan['slab'])
    extras = [F.poly(t) for t in plan.get('terraces', []) + plan.get('balconies', []) if len(t) >= 3]
    slab_all = unary_union([slab] + extras)
    extrude(slab_all, -0.38, -0.005, M['slabEdge'], M['slabEdge'], c=C, name='slab')
    for e in extras:
        extrude(e, -0.004, 0.0, M['tiles'], c=C, name='terrace')
        # glass balustrade along the outer edge
        for s in segs(e):
            if s.length > 0.3 and slab.buffer(0.05).contains(s) is False:
                extrude(s.buffer(0.015, cap_style=2), 0, 1.05, M['glass'], c=C, name='balus')

    offices = {}
    for o in P['offices']:
        offices[o['id']] = F.poly(o['polygon'])
    lobby = unary_union([F.poly(l) for l in plan['lobby'] if len(l) >= 3]) if plan['lobby'] else Polygon()
    lifts = [F.poly(l) for l in plan['lifts']]
    stairs = [F.poly(s) for s in plan['stairs']]
    wets = [(F.poly(w['poly']), w.get('office')) for w in plan['wet']]

    shops = [F.poly(sr['poly']) for sr in plan.get('showrooms', []) if len(sr['poly']) >= 3]
    # floors
    office_union = unary_union(list(offices.values()) + shops)
    common = slab.difference(office_union).buffer(-0.02)
    for sp in shops:
        extrude(sp, -0.004, 0.0, M['tiles'], c=C, name='shop-floor')
    extrude(common, -0.004, 0.0, M['lobbyStone'], c=C, name='common')
    for oid, poly in offices.items():
        extrude(poly, -0.004, 0.0, M['tiles'], c=C, name=f'floor-{oid}')

    # core: lifts and stairs as solid volumes, dark tops
    for l in lifts:
        extrude(l.buffer(-0.05), 0, wall_h + 0.3, M['core'], M['wallCap'], c=C, name='lift')
    for s in stairs:
        extrude(s.buffer(-0.05), 0, wall_h + 0.3, M['core'], M['wallCap'], c=C, name='stair')

    # lift doors (brass) on the face of each lift that opens onto the lobby
    for l in lifts:
        for sgm in segs(l):
            mid = sgm.interpolate(0.5, normalized=True)
            (x0, y0), (x1, y1) = sgm.coords[0], sgm.coords[1]
            nx, ny = (y1 - y0), -(x1 - x0)
            ln = math.hypot(nx, ny) or 1
            probe = Point(mid.x + nx / ln * 0.6, mid.y + ny / ln * 0.6)
            probe2 = Point(mid.x - nx / ln * 0.6, mid.y - ny / ln * 0.6)
            if (common.contains(probe) or common.contains(probe2)) and sgm.length > 1.2:
                door = sgm.interpolate(0.5, normalized=True).buffer(0.55, cap_style=3).intersection(sgm.buffer(0.07, cap_style=2))
                extrude(door, 0, 2.1, M['liftDoor'], c=C, name='liftdoor')
    # lobby decor: planter benches at the most open spots of the common area
    open_area = common.buffer(-1.6)
    from shapely.ops import polylabel
    for k in range(3):
        if open_area.is_empty:
            break
        pieces = list(open_area.geoms) if hasattr(open_area, 'geoms') else [open_area]
        big = max(pieces, key=lambda g: g.area)
        if big.area < 6:
            break
        c0 = polylabel(big, tolerance=0.2)
        minx_, miny_, maxx_, maxy_ = big.bounds
        theta = 0.0 if (maxx_ - minx_) > (maxy_ - miny_) else math.pi / 2
        B = kit.Builder(CF).at(c0.x, c0.y, theta)
        B.box(M['greyMarble'], 0, 0, 0.22, 2.6, 0.7, 0.44, bevel=0.01)
        B.box(M['walnut'], 0, -0.62, 0.23, 2.4, 0.42, 0.06, bevel=0.01)
        B.box(M['walnut'], 0, 0.62, 0.23, 2.4, 0.42, 0.06, bevel=0.01)
        for dx in (-0.8, 0, 0.8):
            B.sphere(M['leaf'], dx, 0, 0.62, 0.34, sz=0.8, seg=10)
        B.flush()
        open_area = open_area.difference(c0.buffer(4.5))

    # ---- walls ----
    slab_in = slab.buffer(-0.35)
    solid, glassy = [], []
    for o in P['offices']:
        poly = offices[o['id']]
        for s in segs(poly):
            mid = s.interpolate(0.5, normalized=True)
            exterior = not slab_in.contains(mid)
            if exterior:
                (glassy if exterior_glazed(o, s, F) else solid).append(s)
            else:
                solid.append(s)
    # showrooms: glass shopfront on the outside, solid walls between units
    for sp in shops:
        for sg in segs(sp):
            mid = sg.interpolate(0.5, normalized=True)
            (glassy if not slab_in.contains(mid) else solid).append(sg)
    # washrooms / pantries: solid walls
    for wp, _ in wets:
        solid.extend(segs(wp))
    doors = []
    for o in P['offices']:
        dx, dy = F.p(o['door']['x'], o['door']['y'])
        doors.append(Point(dx, dy).buffer(0.55, cap_style=3))
    door_cut = unary_union(doors)
    glass_geom = unary_union([g.buffer(0.03, cap_style=2) for g in glassy])
    wall_geom = unary_union([s.buffer(0.08, cap_style=3) for s in solid]).difference(door_cut).difference(glass_geom.buffer(0.02))
    extrude(wall_geom, 0, wall_h, M['wall'], M['wallCap'], c=C, name='walls')
    # outer facade: thin solid upstand along the slab edge where it is not glass
    facade = slab.exterior.buffer(0.12, cap_style=3).intersection(slab)
    facade = facade.difference(unary_union([g.buffer(0.7, cap_style=2) for g in glassy])).difference(door_cut)
    extrude(facade, 0, wall_h, M['wall'], M['wallCap'], c=C, name='facade')
    # glazing: low dark sill + glass + mullions every 1.5 m
    extrude(glass_geom, 0, 0.08, M['mullion'], c=C, name='sill')
    extrude(glass_geom, 0.08, wall_h, M['glass'], c=C, name='glazing')
    mull = []
    for g in glassy:
        n = max(1, int(g.length / 1.5))
        for i in range(n + 1):
            pt = g.interpolate(i / n, normalized=True)
            mull.append(pt.buffer(0.045, cap_style=3))
    extrude(unary_union(mull), 0, wall_h + 0.02, M['mullion'], c=C, name='mullions')

    # glass partitions around cabins / meeting rooms
    part = []
    for o in P['offices']:
        poly = offices[o['id']]
        edge = poly.exterior.buffer(0.35)
        for z in o['zones']:
            if z['enclosed'] != 'glass':
                continue
            x0, y0 = F.p(z['rect'][0], z['rect'][1]); x1, y1 = F.p(z['rect'][2], z['rect'][3])
            r = box(min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1))
            lines = r.exterior.difference(edge)
            if lines.is_empty:
                continue
            ls = list(lines.geoms) if hasattr(lines, 'geoms') else [lines]
            for l in ls:
                if l.length < 0.4:
                    continue
                # door gap in the middle of the longest inner side
                part.append(l)
    if part:
        gaps = []
        longest = {}
        for l in part:
            if l.length > 2.2:
                c0 = l.interpolate(0.5, normalized=True)
                gaps.append(c0.buffer(0.5, cap_style=3))
        pg = unary_union([l.buffer(0.025, cap_style=2) for l in part]).difference(unary_union(gaps) if gaps else Polygon())
        extrude(pg, 0, wall_h, M['glass'], c=C, name='partitions')
        frame = unary_union([l.buffer(0.03, cap_style=2) for l in part]).difference(unary_union(gaps) if gaps else Polygon())
        extrude(frame, 0, 0.05, M['mullion'], c=C, name='partition-base')
        extrude(frame, wall_h - 0.04, wall_h, M['mullion'], c=C, name='partition-top')

    # wet room floors (darker stone)
    for wp, _ in wets:
        extrude(wp.buffer(-0.05), -0.003, 0.002, M['greyMarble'], c=C, name='wet')

    # cabin / meeting floors: warm wood inlay
    for o in P['offices']:
        for z in o['zones']:
            if z['kind'] in ('cabin', 'conference', 'meeting', 'lounge', 'reception'):
                x0, y0 = F.p(z['rect'][0], z['rect'][1]); x1, y1 = F.p(z['rect'][2], z['rect'][3])
                r = box(min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1)).intersection(offices[o['id']].buffer(-0.08))
                extrude(r, -0.002, 0.003, M['oakFloor'], c=C, name='wood')

    if furnish:
        for sp in shops:
            furnish_shop(sp, CF, M)
        for o in P['offices']:
            for it in o['items']:
                x, y = F.p(it['x'], it['y'])
                kit.build({'kind': it['kind'], 'x': x, 'y': y, 'theta': F.ang(it['ang']),
                           'L': it['len'] * FT, 'D': it['dep'] * FT, 'zone': it.get('zone')}, CF, M)

    if ceiling:
        extrude(slab, FULL_H, FULL_H + 0.3, M['ceiling'], c=C, name='ceiling')
        # dropped gypsum band with a warm cove line round each office (premium ceiling detail)
        for oid, poly in offices.items():
            band = poly.buffer(-0.02).difference(poly.buffer(-0.62))
            extrude(band, FULL_H - 0.28, FULL_H, M['ceiling'], c=C, name='cove')
            line = poly.buffer(-0.62).difference(poly.buffer(-0.68))
            extrude(line, FULL_H - 0.03, FULL_H - 0.02, M['coveLight'], c=C, name='coveLight')
        # skirting along every wall face
        sk = wall_geom.buffer(0.012).difference(wall_geom)
        extrude(sk, 0, 0.1, M['walnut'], c=C, name='skirting')

    return F, P, offices, slab


def furnish_shop(sp, CF, M):
    """Indicative retail fit-out: wall shelving, display tables and a cash counter."""
    from shapely.geometry import Point as Pt
    r = sp.minimum_rotated_rectangle
    cs = list(r.exterior.coords)[:4]
    e0 = (Vector(cs[1]) - Vector(cs[0])); e1 = (Vector(cs[2]) - Vector(cs[1]))
    if e0.length < e1.length:
        e0, e1 = e1, e0
        o = Vector(cs[1])
    else:
        o = Vector(cs[0])
    L, D = e0.length, e1.length
    u, v = e0.normalized(), e1.normalized()
    theta = math.atan2(u.y, u.x)
    P = lambda a, b: o + u * a + v * b
    inner = sp.buffer(-0.4)
    B = Builder(CF)
    # shelving along the long side
    for side in (0.35, D - 0.35):
        p = P(L / 2, side)
        if inner.buffer(0.3).contains(Pt(p.x, p.y)):
            B.at(p.x, p.y, theta + (0 if side < D / 2 else math.pi))
            B.box(M['walnut'], 0, 0, 0.9, L * 0.7, 0.4, 1.8, bevel=0.01)
            for z in (0.5, 1.0, 1.5):
                B.box(M['warmLight'], 0, 0.19, z, L * 0.68, 0.01, 0.01, bevel=0)
    # display tables down the middle
    n = max(1, int(L / 4.5))
    for i in range(n):
        p = P((i + 0.5) * L / n, D / 2)
        if inner.contains(Pt(p.x, p.y)):
            B.at(p.x, p.y, theta)
            B.box(M['travertine'], 0, 0, 0.45, 1.6, 0.8, 0.9, bevel=0.015)
            B.box(M['brass'], 0, 0, 0.91, 1.62, 0.82, 0.02, bevel=0)
    B.flush()


def exterior_glazed(o, seg, F):
    """Is this exterior edge on one of the office's glazed sides (n/s/e/w in plan)?"""
    (x0, y0), (x1, y1) = seg.coords[0], seg.coords[1]
    horiz = abs(y1 - y0) < abs(x1 - x0)
    poly = Polygon([F.p(*q) for q in o['polygon']])
    c = poly.centroid
    m = seg.interpolate(0.5, normalized=True)
    if horiz:
        side = 'n' if m.y > c.y else 's'   # Blender +Y is plan north (up the page)
    else:
        side = 'e' if m.x > c.x else 'w'
    return side in (o.get('glass') or [])


def setup_render(w, h, samples=64, transparent=True, exposure=0.0):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.025
    sc.cycles.max_bounces = 6
    sc.cycles.diffuse_bounces = 3
    sc.cycles.glossy_bounces = 2
    sc.cycles.transparent_max_bounces = 8
    sc.cycles.transmission_bounces = 4
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.cycles.blur_glossy = 1.0
    sc.render.resolution_x = w
    sc.render.resolution_y = h
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = transparent
    sc.view_settings.view_transform = 'AgX'
    for look in ('AgX - Punchy', 'AgX - Medium High Contrast', 'Punchy'):
        try:
            sc.view_settings.look = look
            break
        except TypeError:
            pass
    sc.view_settings.exposure = exposure
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'


def world(color=(0.03, 0.05, 0.1), strength=0.6):
    w = bpy.data.worlds.new('w')
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (*color, 1)
    bg.inputs['Strength'].default_value = strength
    return w


def area_light(name, x, y, z, sx, sy, power, color=(1.0, 0.78, 0.55), c=None):
    ld = bpy.data.lights.new(name, 'AREA')
    ld.shape = 'RECTANGLE'
    ld.size = sx; ld.size_y = sy
    ld.energy = power
    ld.color = color
    ob = bpy.data.objects.new(name, ld)
    ob.location = (x, y, z)
    (c or bpy.context.scene.collection).objects.link(ob)
    ob.visible_camera = False
    return ob
