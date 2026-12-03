"""
Generates public/data/offices.json from the dimensions printed on the brochure plans.

Re-running it keeps whatever `status` and `price` are already in the JSON file,
so sales updates are never lost. Run with:  python3 tools/build_offices.py
"""
import json
import os
from fractions import Fraction

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "data", "offices.json")


def ft(s: str) -> float:
    """Parse brochure notation like 39'7½" into decimal feet."""
    s = s.replace("″", '"').replace("′", "'")
    feet, rest = s.split("'")
    rest = rest.replace('"', "")
    inches = Fraction(0)
    if "½" in rest:
        inches += Fraction(1, 2)
        rest = rest.replace("½", "")
    if rest:
        inches += int(rest)
    return float(int(feet) + inches / 12)


def pretty(s: str) -> str:
    return s.replace("'", "′").replace('"', "″")


def rnd(x: float) -> int:
    return int(Fraction(x).limit_denominator(1000) + Fraction(1, 2))


# Position slot on a typical floor (x01..x14) -> description, relative to the 30 m road.
# "w" = frontage (the side with windows), "d" = depth, exactly as printed on the plans.
TYPICAL = {
    1: ("26'3\"", "46'0\"", "Front corner · faces 30 m road"),
    2: ("13'0\"", "46'0\"", "Front · faces 30 m road"),
    3: ("13'0\"", "40'6\"", "Front · faces 30 m road"),
    4: ("26'3\"", "49'10½\"", "Front corner · faces 30 m road"),
    5: ("15'0\"", "39'7½\"", "Side"),
    6: ("15'0\"", "39'7½\"", "Side"),
    7: ("14'0\"", "32'3\"", "Side"),
    8: ("14'0\"", "32'3\"", "Side"),
    9: ("14'0\"", "32'3\"", "Side"),
    10: ("14'0\"", "32'3\"", "Side"),
    11: ("14'0\"", "26'10½\"", "Side"),
    12: ("14'0\"", "26'10½\"", "Side"),
    13: ("14'0\"", "32'1½\"", "Rear corner"),
    14: ("28'0\"", "21'9\"", "Rear corner"),
}


def office(floor, num, w, d, position, extras=None, slot=None, depth_first=None):
    # the brochure prints x01-x04 (and 1701) as depth x frontage; show them the same way
    if depth_first is None:
        depth_first = slot in (1, 2, 3, 4) and floor != 17
    o = {
        "id": str(num),
        "floor": floor,
        "slot": slot,
        "status": "available",
        "price": None,
        "position": position,
        "widthFt": round(ft(w), 4),
        "depthFt": round(ft(d), 4),
        "dims": f"{pretty(d)} × {pretty(w)}" if depth_first else f"{pretty(w)} × {pretty(d)}",
        "sqft": rnd(ft(w) * ft(d)),
        "outdoor": [],
        "features": [],
        "polygon": None,
    }
    if extras:
        o.update(extras)
    return o


def dump(doc):
    """One office per line, so a non-technical person can find and edit it easily."""
    lines = ["{", f'  "_howToUpdate": {json.dumps(doc["_howToUpdate"], ensure_ascii=False)},', '  "offices": [']
    for i, o in enumerate(doc["offices"]):
        comma = "," if i < len(doc["offices"]) - 1 else ""
        lines.append("    " + json.dumps(o, ensure_ascii=False, separators=(", ", ": ")) + comma)
    lines.append("  ],")
    lines.append('  "showrooms": [')
    for i, s in enumerate(doc["showrooms"]):
        comma = "," if i < len(doc["showrooms"]) - 1 else ""
        lines.append("    " + json.dumps(s, ensure_ascii=False, separators=(", ", ": ")) + comma)
    lines.append("  ]")
    lines.append("}")
    return "\n".join(lines) + "\n"


def main():
    offices = []

    # 3rd floor: offices 301-310 (shops 301-306 are separate, on the road side).
    offices.append(office(3, 301, "15'0\"", "32'3\"", "Side", {"outdoor": [{"type": "balcony", "dims": "15′0″ × 7′0″"}]}, slot=5))
    offices.append(office(3, 302, "15'0\"", "32'3\"", "Side", {"outdoor": [{"type": "balcony", "dims": "15′4½″ × 7′0″"}]}, slot=6))
    third_terraces = {303: "13′1½″ × 7′0″", 304: "14′1½″ × 7′0″", 305: "13′9″ × 7′0″", 306: "14′10½″ × 7′0″",
                      307: "14′4½″ × 12′4½″", 308: "13′9″ × 12′4½″", 309: "24′9″ × 12′4½″", 310: "21′9″ × 10′4½″"}
    for i, slot in enumerate(range(7, 15)):
        num = 303 + i
        w, d, pos = TYPICAL[slot]
        offices.append(office(3, num, w, d, pos, {"outdoor": [{"type": "terrace", "dims": third_terraces[num]}]}, slot=slot))

    # 4th floor: like a typical floor, with terraces over the podium on the road side.
    fourth_terraces = {401: "28′10½″ × 10′0″", 402: "11′3″ × 10′0″", 403: "13′6″ × 10′0″", 404: "35′0″ × 7′0″ + 18′4½″ × 13′0″"}
    for slot in range(1, 15):
        w, d, pos = TYPICAL[slot]
        ex = {"outdoor": [{"type": "terrace", "dims": fourth_terraces[400 + slot]}]} if 400 + slot in fourth_terraces else None
        offices.append(office(4, 400 + slot, w, d, pos, ex, slot=slot))

    # Typical floors 5-11 and 13-16.
    for fl in list(range(5, 12)) + list(range(13, 17)):
        for slot in range(1, 15):
            w, d, pos = TYPICAL[slot]
            offices.append(office(fl, fl * 100 + slot, w, d, pos, slot=slot))

    # 12th floor: 05 + 06 merged into 1205 with a balcony; 1203 and 1213 differ slightly on the plan.
    for slot, (w, d, pos) in [(1, TYPICAL[1]), (2, TYPICAL[2]), (3, ("13'0\"", "40'3\"", TYPICAL[3][2])), (4, TYPICAL[4])]:
        offices.append(office(12, 1200 + slot, w, d, pos, slot=slot))
    offices.append(office(12, 1205, "30'4½\"", "32'3\"", "Side", {"outdoor": [{"type": "balcony", "dims": "30′4½″ × 7′0″"}]}, slot=5))
    for num, slot in zip(range(1206, 1214), range(7, 15)):
        w, d, pos = TYPICAL[slot]
        if num == 1213:
            w = "28'9\""
        offices.append(office(12, num, w, d, pos, slot=slot))

    # 17th floor: three large offices with private terraces.
    offices.append(office(17, 1701, "79'9\"", "34'6\"", "Full front · faces 30 m road", depth_first=True, extras={"outdoor": [
        {"type": "terrace", "dims": "11′0″ × 47′6″"}, {"type": "balcony", "dims": "Covered balconies, 5′6″ and 4′0″ wide"}]}, slot=1))
    offices.append(office(17, 1702, "28'10½\"", "32'3\"", "Side", {"outdoor": [
        {"type": "terrace", "dims": "29′0″ × 31′10½″"}, {"type": "terrace", "dims": "29′3″ × 29′3″"}]}, slot=7))
    offices.append(office(17, 1703, "42'10½\"", "37'3\"", "Rear corner", {"outdoor": [
        {"type": "terrace", "dims": "28′0″ × 16′6″"}]}, slot=13))

    # Showrooms: 6 per podium floor (G, 1, 2, 3); sizes as printed on the podium plans (all 13'0" deep).
    SHOP_W = {
        0: ["48'4½\"", "53'9\"", "53'9\"", "53'9\"", "53'9\"", "44'0\""],
        1: ["48'0\"", "46'4½\"", "46'4½\"", "46'4½\"", "46'4½\"", "43'7½\""],
        2: ["48'0\"", "46'4½\"", "46'4½\"", "46'4½\"", "46'4½\"", "43'7½\""],
        3: ["48'0\"", "46'4½\"", "46'4½\"", "46'4½\"", "46'4½\"", "39'3\""],
    }
    showrooms = []
    for fl in range(4):
        for n in range(1, 7):
            w = SHOP_W[fl][n - 1]
            showrooms.append({"id": f"{fl}{n:02d}" if fl else f"{n:02d}", "floor": fl, "status": "available",
                              "dims": f"{pretty(w)} × 13′0″", "sqft": rnd(ft(w) * 13)})

    # Keep statuses/prices already set by the sales team.
    if os.path.exists(OUT):
        with open(OUT) as f:
            old = json.load(f)
        prev = {o["id"]: o for o in old.get("offices", [])}
        for o in offices:
            if o["id"] in prev:
                o["status"] = prev[o["id"]].get("status", "available")
                o["price"] = prev[o["id"]].get("price")
                if prev[o["id"]].get("polygon"):
                    o["polygon"] = prev[o["id"]]["polygon"]
                if prev[o["id"]].get("features"):
                    o["features"] = prev[o["id"]]["features"]
        prev_s = {(s["floor"], s["id"]): s for s in old.get("showrooms", [])}
        for s in showrooms:
            if (s["floor"], s["id"]) in prev_s:
                s["status"] = prev_s[(s["floor"], s["id"])].get("status", "available")

    assert len(offices) == 194, len(offices)
    assert len(showrooms) == 24

    doc = {
        "_howToUpdate": "Change \"status\" to available, hold or booked. Optional \"price\" e.g. \"₹ 85 Lakh\". See HOW-TO-UPDATE.md.",
        "offices": offices,
        "showrooms": showrooms,
    }


    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        f.write(dump(doc))

    by_floor = {}
    for o in offices:
        by_floor.setdefault(o["floor"], []).append(o["sqft"])
    for fl in sorted(by_floor):
        v = by_floor[fl]
        print(f"floor {fl:2d}: {len(v):2d} offices  {min(v):,}–{max(v):,} sq ft")
    print("total offices", len(offices), "showrooms", len(showrooms))


if __name__ == "__main__":
    main()
