"""
Finds office outlines on the brochure floor plans.

The plans are the embedded 3600 px images (source/extracted/img-010..017.jpg).
Offices are filled with a warm grey-beige (about RGB 200,184,170); we threshold that
colour, close the holes left by text, and label connected components (scipy).
Output: work/seg/<name>.json with each component's bbox, area and simplified polygon,
plus a debug PNG. The final, hand-checked polygons live in public/data/.
"""
import json, sys, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

PLANS = {"ground": "img-011", "first": "img-010", "second": "img-012", "third": "img-013",
         "fourth": "img-014", "typical": "img-015", "twelfth": "img-016", "seventeenth": "img-017"}
SRC = "source/extracted"
OUT = "work/seg"
os.makedirs(OUT, exist_ok=True)


def mask_for(im, rgb, tol):
    d = np.abs(im - np.array(rgb)).max(2)
    return d < tol


def run(name, key, rgb=(200, 184, 170), tol=14, min_area=20000):
    im = np.asarray(Image.open(f"{SRC}/{key}.jpg").convert("RGB")).astype(int)
    m = mask_for(im, rgb, tol)
    m = ndi.binary_fill_holes(m)          # text and dimension labels
    m = ndi.binary_opening(m, iterations=3)  # break hairline bridges across walls
    lab, n = ndi.label(m)
    comps = []
    for i, sl in enumerate(ndi.find_objects(lab), start=1):
        area = int((lab[sl] == i).sum())
        if area < min_area:
            continue
        ys, xs = sl
        comps.append({"i": i, "x0": xs.start, "y0": ys.start, "x1": xs.stop, "y1": ys.stop, "area": area,
                      "cx": float(np.mean(np.where(lab == i)[1])), "cy": float(np.mean(np.where(lab == i)[0]))})
    dbg = Image.open(f"{SRC}/{key}.jpg").convert("RGB")
    d = ImageDraw.Draw(dbg)
    for k, c in enumerate(comps):
        d.rectangle([c["x0"], c["y0"], c["x1"], c["y1"]], outline=(255, 0, 0), width=6)
        d.text((c["x0"] + 10, c["y0"] + 10), str(k), fill=(255, 0, 0))
    dbg.resize((1440, int(1440 * dbg.height / dbg.width))).save(f"{OUT}/{name}.png")
    np.save(f"{OUT}/{name}_lab.npy", lab.astype(np.int32))
    json.dump(comps, open(f"{OUT}/{name}.json", "w"))
    return comps


if __name__ == "__main__":
    for name, key in PLANS.items():
        c = run(name, key)
        print(name, len(c), "components")
