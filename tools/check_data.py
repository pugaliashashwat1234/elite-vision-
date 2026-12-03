"""Sanity checks for public/data/offices.json. Run: python3 tools/check_data.py"""
import json, sys
d = json.load(open("public/data/offices.json"))
offs = d["offices"]
ok = True
def fail(m):
    global ok; ok = False; print("FAIL:", m)
if len(offs) != 194: fail(f"{len(offs)} offices, expected 194")
if len(d["showrooms"]) != 24: fail("showroom count")
ids = [o["id"] for o in offs]
if len(set(ids)) != len(ids): fail("duplicate office ids")
per = {}
for o in offs:
    per[o["floor"]] = per.get(o["floor"], 0) + 1
    if o["status"] not in ("available", "hold", "booked"): fail(f"{o['id']} bad status {o['status']}")
    if round(o["widthFt"] * o["depthFt"] + 1e-9) not in (o["sqft"], o["sqft"] - 1, o["sqft"] + 1): fail(f"{o['id']} area")
    if not o["polygon"]: fail(f"{o['id']} has no polygon"); continue
    p = o["polygon"]
    a = 0.5 * abs(sum(p[i][0] * p[i - 1][1] - p[i - 1][0] * p[i][1] for i in range(len(p))))
    o["_ratio"] = a / o["sqft"]
expected = {3: 10, 4: 14, 12: 13, 17: 3, **{f: 14 for f in list(range(5, 12)) + list(range(13, 17))}}
if per != expected: fail(f"per-floor counts {per}")
r = sorted(offs, key=lambda o: o.get("_ratio", 0))
print("traced outline area / brochure W×D: min %.2f (%s)  max %.2f (%s)" % (r[0]["_ratio"], r[0]["id"], r[-1]["_ratio"], r[-1]["id"]))
print("washroom:", sum("washroom" in o["features"] for o in offs), " pantry:", sum("pantry" in o["features"] for o in offs))
print("OK" if ok else "PROBLEMS FOUND")
sys.exit(0 if ok else 1)
