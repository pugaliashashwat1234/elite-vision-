"""Draws public/data/floorplans.json + office polygons to work/seg/preview_<plan>.png for checking."""
import json, sys
from PIL import Image, ImageDraw
S = 6  # px per ft
plans = json.load(open("public/data/floorplans.json"))
offices = json.load(open("public/data/offices.json"))["offices"]
meta = plans["meta"]
for name, p in plans["plans"].items():
    W, H = int(meta["width"] * S), int(meta["depth"] * S)
    im = Image.new("RGB", (W, H), (245, 245, 245)); d = ImageDraw.Draw(im)
    sc = lambda poly: [(x * S, y * S) for x, y in poly]
    d.rectangle([0, meta["roadY"] * S, W, H], fill=(200, 200, 205))
    d.polygon(sc(p["slab"]), fill=(60, 60, 70))
    for t in p["terraces"]: d.polygon(sc(t), fill=(170, 210, 160))
    for t in p["balconies"]: d.polygon(sc(t), fill=(150, 110, 80))
    for t in p["lobby"]: d.polygon(sc(t), fill=(215, 215, 215))
    for t in p["lifts"]: d.polygon(sc(t), fill=(110, 110, 120), outline=(255, 255, 255))
    for t in p["stairs"]: d.polygon(sc(t), fill=(150, 150, 170))
    for s in p["showrooms"]: d.polygon(sc(s["poly"]), fill=(150, 140, 130)); d.text(sc(s["poly"])[0], "S" + s["id"], fill=(0, 0, 0))
    fl = p["floors"][0]
    for o in offices:
        if o["floor"] != fl: continue
        pts = sc(o["polygon"]); d.polygon(pts, fill=(205, 185, 165), outline=(120, 80, 40))
        cx = sum(x for x, _ in pts) / len(pts); cy = sum(y for _, y in pts) / len(pts)
        d.text((cx - 10, cy - 6), o["id"] + (" W" if "washroom" in o["features"] else ""), fill=(0, 0, 0))
    for w in p["wet"]: d.polygon(sc(w["poly"]), fill=(160, 200, 220), outline=(0, 0, 0))
    im.save(f"work/seg/preview_{name}.png")
