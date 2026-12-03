"""
Traces the brochure floor plans into clean vector data.

Input : source/extracted/img-0xx.jpg (the 3600 px plan images embedded in the brochure)
Output: public/data/floorplans.json  (slab outline, lobby, lifts, stairs, washrooms, terraces… per plan)
        public/data/offices.json     (each office gets its polygon + washroom/pantry features)

All coordinates are in FEET, rotated so the 30 m road is at the bottom, exactly like the brochure.
Run:  python3 tools/trace_plans.py   (then check work/seg/*.png and the floor view)
"""
import json
import os
import subprocess
import sys

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
SRC = "source/extracted"
OUT_PLANS = "public/data/floorplans.json"
OUT_OFFICES = "public/data/offices.json"
DBG = "work/seg"
os.makedirs(DBG, exist_ok=True)

PX_PER_FT = 12.85  # from 501 (46'0" = 591 px), 505 (39'7½" = 509 px), 507 (32'3" = 415 px)

PLANS = {
    "third": {"img": "img-013", "floors": [3]},
    "fourth": {"img": "img-014", "floors": [4]},
    "typical": {"img": "img-015", "floors": [5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16]},
    "twelfth": {"img": "img-016", "floors": [12]},
    "seventeenth": {"img": "img-017", "floors": [17]},
}

# Stairs are hatched, so colour won't find them; they sit in the same place on every floor (raw px).
STAIRS_RAW = [(985, 997, 1140, 1222), (1578, 952, 1778, 1222)]


def load(key):
    return np.asarray(Image.open(f"{SRC}/{key}.jpg").convert("RGB")).astype(np.int16)


def near(im, rgb, tol):
    return np.abs(im - np.array(rgb)).max(2) <= tol


def components(mask, min_area, max_area=10**9, fill=True, open_it=2):
    if fill:
        mask = ndi.binary_fill_holes(mask)
    if open_it:
        mask = ndi.binary_opening(mask, iterations=open_it)
    lab, n = ndi.label(mask)
    out = []
    for i, sl in enumerate(ndi.find_objects(lab), start=1):
        if sl is None:
            continue
        m = lab[sl] == i
        a = int(m.sum())
        if a < min_area or a > max_area:
            continue
        out.append((sl, m, a))
    return out


def ortho_poly(sl, m, eps=4.0):
    """Contour of a component, simplified and snapped to horizontal/vertical edges."""
    pad = np.pad(m.astype(np.uint8), 2)
    cs, _ = cv2.findContours(pad, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    c = max(cs, key=cv2.contourArea)
    ap = cv2.approxPolyDP(c, eps, True)[:, 0, :].astype(float)
    ap[:, 0] += sl[1].start - 2
    ap[:, 1] += sl[0].start - 2
    # snap nearly-axis-aligned edges
    pts = ap.tolist()
    n = len(pts)
    for k in range(n):
        a, b = pts[k], pts[(k + 1) % n]
        if abs(a[0] - b[0]) < abs(a[1] - b[1]):
            x = (a[0] + b[0]) / 2
            a[0] = b[0] = x
        else:
            y = (a[1] + b[1]) / 2
            a[1] = b[1] = y
    # drop collinear points
    clean = []
    for k in range(n):
        p0, p1, p2 = pts[k - 1], pts[k], pts[(k + 1) % n]
        if (abs(p0[0] - p1[0]) < 0.5 and abs(p1[0] - p2[0]) < 0.5) or (abs(p0[1] - p1[1]) < 0.5 and abs(p1[1] - p2[1]) < 0.5):
            continue
        clean.append(p1)
    return clean


# rotation: raw (x, y) -> rotated (H - y, x): the road (raw right) ends up at the bottom.
class Frame:
    def __init__(self, H, ox, oy):
        self.H, self.ox, self.oy = H, ox, oy

    def ft(self, x, y):
        return (round((self.H - y - self.ox) / PX_PER_FT, 2), round((x - self.oy) / PX_PER_FT, 2))

    def poly(self, pts):
        return [list(self.ft(x, y)) for x, y in pts]

    def rect(self, x0, y0, x1, y1):
        return self.poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])


def classify(im):
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    return {
        "office": near(im, (200, 184, 170), 14),
        "wet": near(im, (203, 217, 220), 10),
        "lobby": near(im, (224, 224, 224), 3),
        "lift": near(im, (129, 129, 129), 9),
        "terrace": (g > r + 7) & (g > b + 10) & (g > 165),
        "balcony": (r > 100) & (r < 180) & (r - b > 12) & (r - b < 50) & (g < r) & (g > b - 4) & ~near(im, (200, 184, 170), 20),
        "shop": near(im, (175, 172, 163), 7),
    }


def poly_area(p):
    p = np.array(p)
    return 0.5 * abs(np.dot(p[:, 0], np.roll(p[:, 1], 1)) - np.dot(p[:, 1], np.roll(p[:, 0], 1)))


def trace(name, key):
    im = load(key)
    H, W = im.shape[:2]
    cls = classify(im)
    res = {"offices": [], "wet": [], "lobby": [], "lifts": [], "terraces": [], "balconies": [], "shops": []}
    for sl, m, a in components(cls["office"], 20000, open_it=3):
        res["offices"].append({"poly": ortho_poly(sl, m), "area": a, "bbox": (sl[1].start, sl[0].start, sl[1].stop, sl[0].stop)})
    for sl, m, a in components(cls["wet"], 1200, 30000, open_it=1):
        res["wet"].append(ortho_poly(sl, m, 2.5))
    for sl, m, a in components(cls["lobby"], 40000, open_it=2):
        # the lobby is inside the building (raw x 800..2400); skip site paving
        cx = (sl[1].start + sl[1].stop) / 2
        if 800 < cx < 3300 and sl[0].start > 600:
            res["lobby"].append(ortho_poly(sl, m, 5))
    for sl, m, a in components(cls["lift"], 5000, 60000, fill=True, open_it=2):
        x0, y0, x1, y1 = sl[1].start, sl[0].start, sl[1].stop, sl[0].stop
        w, h = x1 - x0, y1 - y0
        n = 3 if max(w, h) / min(w, h) > 1.8 else 1  # each core bank holds three lifts
        for k in range(n):
            if w >= h:
                a0, a1 = x0 + w * k / n, x0 + w * (k + 1) / n
                res["lifts"].append([(a0 + 4, y0), (a1 - 4, y0), (a1 - 4, y1), (a0 + 4, y1)])
            else:
                a0, a1 = y0 + h * k / n, y0 + h * (k + 1) / n
                res["lifts"].append([(x0, a0 + 4), (x1, a0 + 4), (x1, a1 - 4), (x0, a1 - 4)])
    for sl, m, a in components(cls["terrace"], 8000, open_it=2):
        res["terraces"].append(ortho_poly(sl, m, 5))
    for sl, m, a in components(cls["balcony"], 6000, open_it=3):
        res["balconies"].append(ortho_poly(sl, m, 5))
    for sl, m, a in components(cls["shop"], 30000, open_it=3):
        res["shops"].append({"poly": ortho_poly(sl, m), "bbox": (sl[1].start, sl[0].start, sl[1].stop, sl[0].stop)})
    # building slab: everything that belongs to the building, closed into one outline
    allm = cls["office"] | cls["wet"] | cls["lift"] | cls["shop"]
    lob = np.zeros_like(allm)
    for sl, m, a in components(cls["lobby"], 40000, open_it=2):
        cx = (sl[1].start + sl[1].stop) / 2
        if 800 < cx < 3300 and sl[0].start > 600:
            lob[sl] |= m
    allm = allm | lob
    for x0, y0, x1, y1 in STAIRS_RAW:
        allm[y0:y1, x0:x1] = True
    allm = ndi.binary_closing(allm, iterations=16)
    allm = ndi.binary_fill_holes(allm)
    allm = ndi.binary_opening(allm, iterations=10)
    lab, n = ndi.label(allm)
    sizes = ndi.sum(allm, lab, range(1, n + 1))
    big = lab == (int(np.argmax(sizes)) + 1)
    sl = ndi.find_objects(big.astype(int))[0]
    res["slab"] = ortho_poly(sl, big[sl], 14)
    return res, H


def office_geo(po, o, plan_num):
    """Which sides of an office are glazed / open to the lobby, and where its washrooms are.

    Works in plan orientation (n = top/rear, s = bottom/road, w = left, e = right), in feet.
    The 3D view and the layout engine turn this into a furnished room.
    """
    from shapely.geometry import Point, Polygon, box
    from shapely.ops import unary_union
    slab = Polygon(po["slab"]).buffer(0)
    lobby = unary_union([Polygon(p).buffer(0) for p in po["lobby"]])
    body = Polygon(o["polygon"]).buffer(0)
    wets = [Polygon(w["poly"]).buffer(0) for w in po["wet"] if w["office"] == plan_num]
    full = unary_union([body] + wets)
    x0, y0, x1, y1 = full.bounds
    sides = {
        "n": [((x0 + (x1 - x0) * t), y0 - 2.4) for t in (0.15, 0.3, 0.5, 0.7, 0.85)],
        "s": [((x0 + (x1 - x0) * t), y1 + 2.4) for t in (0.15, 0.3, 0.5, 0.7, 0.85)],
        "w": [(x0 - 2.4, (y0 + (y1 - y0) * t)) for t in (0.15, 0.3, 0.5, 0.7, 0.85)],
        "e": [(x1 + 2.4, (y0 + (y1 - y0) * t)) for t in (0.15, 0.3, 0.5, 0.7, 0.85)],
    }
    glass, lob = [], {}
    for k, pts in sides.items():
        ext = sum(not slab.contains(Point(p)) for p in pts)
        lb = [p for p in pts if lobby.contains(Point(p))]
        if ext >= 3:
            glass.append(k)
        if lb:
            lob[k] = lb
    door = max(lob, key=lambda k: len(lob[k])) if lob else None
    door_at = None
    if door is None:
        # entered through a short passage (behind washrooms/ducts): use the nearest point of the lobby
        from shapely.ops import nearest_points
        q = nearest_points(full, lobby)[1]
        dists = {"n": abs(q.y - y0), "s": abs(q.y - y1), "w": abs(q.x - x0), "e": abs(q.x - x1)}
        door = min((k for k in dists if k not in glass), key=lambda k: dists[k])
        door_at = round(min(0.9, max(0.1, ((q.x - x0) / (x1 - x0)) if door in ("n", "s") else ((q.y - y0) / (y1 - y0)))), 2)
    elif door:
        pts = lob[door]
        if door in ("n", "s"):
            door_at = round((sum(p[0] for p in pts) / len(pts) - x0) / (x1 - x0), 2)
        else:
            door_at = round((sum(p[1] for p in pts) / len(pts) - y0) / (y1 - y0), 2)
    # labelled dimensions aligned to the plan axes
    a, b = o["widthFt"], o["depthFt"]
    bx, by = x1 - x0, y1 - y0
    px, py = (a, b) if abs(a - bx) + abs(b - by) <= abs(a - by) + abs(b - bx) else (b, a)
    sx, sy = px / bx, py / by
    wet = []
    for w in wets:
        wx0, wy0, wx1, wy1 = w.bounds
        wet.append([round((wx0 - x0) * sx, 2), round((wy0 - y0) * sy, 2), round((wx1 - x0) * sx, 2), round((wy1 - y0) * sy, 2)])
    return {"x": round(px, 3), "y": round(py, 3), "glass": sorted(glass), "door": door, "doorAt": door_at, "wet": wet}


def main():
    raw = {}
    for name, p in PLANS.items():
        raw[name], H = trace(name, p["img"])
        print(name, {k: len(v) for k, v in raw[name].items() if isinstance(v, list)})

    # One frame for all plans (they share the site framing), from the typical slab with 6 ft margin.
    slab = np.array(raw["typical"]["slab"])
    ox = H - slab[:, 1].max() - 6 * PX_PER_FT
    oy = slab[:, 0].min() - 6 * PX_PER_FT
    fr = Frame(H, ox, oy)
    width_ft = round((slab[:, 1].max() - slab[:, 1].min()) / PX_PER_FT + 12, 1)
    road_y = round((3342 - oy) / PX_PER_FT, 1)  # raw x where the road strip starts
    depth_ft = round(road_y + 32.0, 1)

    # ---- assign office numbers by matching to the typical floor's slots ----
    typ = raw["typical"]["offices"]
    # manual identification of the typical floor components (verified against the plan image)
    def cxy(o):
        x0, y0, x1, y1 = o["bbox"]
        return ((x0 + x1) / 2, (y0 + y1) / 2)

    TYP_BBOX_SLOT = {  # bbox x0,y0 (raw px) -> slot
        (2309, 663): 1, (2309, 1007): 2, (2380, 1179): 3, (2309, 1351): 4, (2112, 1351): 5, (1913, 1351): 6,
        (1727, 1351): 7, (1542, 1351): 8, (1356, 1351): 9, (1170, 1351): 10, (985, 1351): 11, (799, 1351): 12,
        (612, 1284): 13, (612, 1000): 14,
    }
    slot_ref = {}
    for o in typ:
        k = min(TYP_BBOX_SLOT, key=lambda b: abs(b[0] - o["bbox"][0]) + abs(b[1] - o["bbox"][1]))
        slot_ref[TYP_BBOX_SLOT[k]] = cxy(o)
    assert len(slot_ref) == 14, slot_ref

    expected = {
        "third": {**{301: 5, 302: 6}, **{303 + i: 7 + i for i in range(8)}},
        "fourth": {400 + s: s for s in range(1, 15)},
        "typical": {500 + s: s for s in range(1, 15)},  # template; copied to every typical floor
        "twelfth": {**{1200 + s: s for s in range(1, 5)}, 1205: 5.5, **{1206 + i: 7 + i for i in range(8)}},
    }

    def ref(slot):
        if slot == 5.5:
            a, b = slot_ref[5], slot_ref[6]
            return ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        return slot_ref[slot]

    polys = {}  # (plan, officeNumberOnThatPlan) -> poly in feet
    for plan, exp in expected.items():
        comps = raw[plan]["offices"]
        assert len(comps) == len(exp), (plan, len(comps), len(exp))
        used = set()
        for num, slot in exp.items():
            rx, ry = ref(slot)
            best = min((c for c in range(len(comps)) if c not in used),
                       key=lambda c: (cxy(comps[c])[0] - rx) ** 2 + (cxy(comps[c])[1] - ry) ** 2)
            used.add(best)
            polys[(plan, num)] = comps[best]
    # 17th: left to right in brochure orientation = raw y descending... use raw x: 1703 smallest, 1701 largest
    c17 = sorted(raw["seventeenth"]["offices"], key=lambda o: cxy(o)[0])
    assert len(c17) == 3
    for num, o in zip([1703, 1702, 1701], c17):
        polys[("seventeenth", num)] = o

    # ---- features: a washroom/pantry belongs to the office whose outline it sits in or touches ----
    def wet_owner(plan, wpoly_raw):
        """A washroom/pantry belongs to the office whose outer rectangle contains its centre."""
        wx = np.mean([p[0] for p in wpoly_raw]); wy = np.mean([p[1] for p in wpoly_raw])
        best, bd = None, 1e9
        for (pl, num), o in polys.items():
            if pl != plan:
                continue
            x0, y0, x1, y1 = o["bbox"]
            dx = max(x0 - wx, 0, wx - x1); dy = max(y0 - wy, 0, wy - y1)
            d = (dx * dx + dy * dy) ** 0.5
            if d < bd:
                best, bd = num, d
        return best if bd <= 12 else None

    plans_out = {}
    owners = {}
    for plan in PLANS:
        r = raw[plan]
        wet = []
        for w in r["wet"]:
            own = wet_owner(plan, w)
            if own:
                owners.setdefault((plan, own), 0)
                owners[(plan, own)] += 1
            wet.append({"poly": fr.poly(w), "office": own})
        stairs = [fr.rect(*s) for s in STAIRS_RAW]
        plans_out[plan] = {
            "floors": PLANS[plan]["floors"],
            "slab": None,
            "lobby": [fr.poly(p) for p in r["lobby"]],
            # the lift/stair core is identical on floors 3-17: take it from the typical plan
            "lifts": [fr.poly(p) for p in raw["typical"]["lifts"]],
            "stairs": stairs,
            "wet": wet,
            "terraces": [fr.poly(p) for p in r["terraces"] if poly_area(p) > 8000],
            "balconies": [fr.poly(p) for p in r["balconies"]],
            "showrooms": [{"id": f"3{i + 1:02d}", "poly": fr.poly(s["poly"])} for i, s in enumerate(
                sorted(r["shops"], key=lambda s: (s["bbox"][1], -s["bbox"][0])))] if plan == "third" else [],
        }

    # ---- clean slab outline: union of every traced room, grown by the wall thickness ----
    from shapely.geometry import Polygon
    from shapely.ops import unary_union
    for plan, po in plans_out.items():
        fl = PLANS[plan]["floors"][0]
        shapes = [Polygon(polys[k]["poly"] and fr.poly(polys[k]["poly"])) for k in polys if k[0] == plan]
        for key in ("lobby", "lifts", "stairs"):
            shapes += [Polygon(p) for p in po[key]]
        shapes += [Polygon(w["poly"]) for w in po["wet"]]
        shapes += [Polygon(s["poly"]) for s in po["showrooms"]]
        u = unary_union([s.buffer(0) for s in shapes]).buffer(2.2, join_style=2).buffer(-1.2, join_style=2)
        if u.geom_type != "Polygon":
            u = max(u.geoms, key=lambda g: g.area)
        u = Polygon(u.exterior).simplify(0.35)
        po["slab"] = [[round(x, 2), round(y, 2)] for x, y in list(u.exterior.coords)[:-1]]
        # terraces: merge the pieces split by dimension text and dashed lines
        def merged(polys_ft, grow):
            if not polys_ft:
                return []
            g = unary_union([Polygon(p).buffer(0) for p in polys_ft]).buffer(grow, join_style=2).buffer(-grow, join_style=2)
            geoms = [g] if g.geom_type == "Polygon" else list(g.geoms)
            return [[[round(x, 2), round(y, 2)] for x, y in list(Polygon(q.exterior).simplify(0.3).exterior.coords)[:-1]]
                    for q in geoms if q.area > 25]
        po["terraces"] = merged(po["terraces"], 1.6)
        po["balconies"] = merged(po["balconies"], 0.8)

    meta = {"units": "feet", "width": width_ft, "depth": depth_ft, "roadY": road_y, "pxPerFt": PX_PER_FT,
            "note": "Traced from the brochure plans by tools/trace_plans.py. Road is at the bottom."}
    with open(OUT_PLANS, "w") as f:
        json.dump({"meta": meta, "plans": plans_out}, f, separators=(",", ":"))

    # ---- write polygons + features into offices.json (keeps status/price) ----
    doc = json.load(open(OUT_OFFICES))
    plan_of_floor = {f: p for p, v in PLANS.items() for f in v["floors"]}
    for o in doc["offices"]:
        fl = o["floor"]
        plan = plan_of_floor[fl]
        num = int(o["id"])
        key = (plan, 500 + num % 100) if plan == "typical" else (plan, num)
        c = polys[key]
        o["polygon"] = fr.poly(c["poly"])
        feats = []
        if owners.get(key):
            feats.append("washroom")
        # pantries are labelled on the plans (same colour as washrooms, so listed by hand)
        if (plan == "typical" and num % 100 in (3, 4)) or num in (404, 1203, 1204, 1703):
            feats.append("pantry")
        o["features"] = sorted(set(feats + [f for f in o.get("features", []) if f not in ("washroom",)]))
        o["geo"] = office_geo(plans_out[plan], o, key[1])
    # reuse the generator's one-line-per-office writer
    sys.path.insert(0, os.path.join(ROOT, "tools"))
    from build_offices import dump  # noqa: E402
    with open(OUT_OFFICES, "w") as f:
        f.write(dump(doc))
    print("width", width_ft, "depth", depth_ft, "road", road_y)
    print("washroom owners:", sorted(k[1] for k in owners))


if __name__ == "__main__":
    main()
