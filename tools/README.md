# Tools

| Script | What it does |
|---|---|
| `extract-brochure.sh` | Pulls the embedded images out of `source/brochure.pdf` into `source/extracted/` (`pdfimages -j`). |
| `prepare-assets.mjs` (`npm run assets`) | Makes the AVIF/WebP/JPEG hero sizes, the blurred backdrop and the logo PNGs in `public/img/`. |
| `build_offices.py` | Writes `public/data/offices.json` from the brochure plan dimensions. Re-running it **keeps** every status/price/polygon already in the file. |
| `segment_plans.py` | Debug: finds the office fill colour (≈ RGB 200,184,170) on each plan and labels connected components (scipy). Writes `work/seg/*.png`. |
| `trace_plans.py` | Traces every plan into feet (road at the bottom): office outlines, lift lobby, lifts, stairs, washrooms, terraces, balconies, 3rd-floor showrooms. Writes `public/data/floorplans.json` and the office polygons/features in `offices.json`. |
| `preview_plan.py` | Draws the traced data to `work/seg/preview_*.png` to compare against the brochure. |
| `check_data.py` | Checks 194 offices, per-floor counts, areas vs dimensions, statuses and polygons. |

Order after changing dimensions: `build_offices.py` → `trace_plans.py` → `check_data.py`.

## Plan tracing notes

* Plans are the 3600 px images embedded on brochure pages 12–15; scale 12.85 px per foot (checked on 501, 505, 507).
* Offices are matched to numbers by position against the typical floor (x01–x14). 1205 is the merged 05+06 slot.
* A washroom/pantry belongs to the office whose outline contains it. Pantries are listed by hand from the plan labels
  (x03, x04 on typical floors; 404, 1203, 1204, 1703) because they share the washroom colour.
* The lift/stair core is identical on floors 3–17, so all floors use the typical floor's core.

## Hero calibration (src/tower/calibration.ts)

The hero is brochure page 5 (`img-003.jpg`, 2400 × 2400, front elevation).

* A brightness profile down the grey facade (x ≈ 1150–1550) shows 13 window rows, 94.4 px apart.
  The lowest row is partly hidden by the planters on the 4th-floor terrace, so the rows are floors 4–16.
* Floor 17 is set back behind its 11′0″ road-side terrace (17th-floor plan), so from the front it is the
  parapet and pergola band under the roof canopy (y 228–355).
* The podium slabs, read from the shop-sign fascias, are at y = 1582 (3rd), 1690 (2nd), 1798 (1st), 1920 (G),
  and the pavement is at y ≈ 2058.

## Blender renders (furnished floors, walk-throughs, floor views)

Everything is built from the real plan data, so the offices in the renders line up with the tappable outlines.
Blender runs as a Python module (`pip install bpy==5.3.0 shapely mapbox_earcut numpy` in a Python 3.13 venv).

| Script | What it does |
|---|---|
| `blender/export-layouts.ts` | `npx tsx tools/blender/export-layouts.ts` → `work/blender/scene.json`: plan geometry plus every piece of furniture the layout engine places, in plan feet. |
| `blender/kit.py` | Materials (walnut, oak, travertine, marble-look tiles, leather, bouclé…) and furniture builders. |
| `blender/scene.py` | Builds one floor: slab, office floors, walls cut to height, glazing with mullions, glass cabins, lifts, stairs, furniture; optional ceiling with cove lighting for eye-level shots. |
| `blender/render_floor.py` | The dollhouse view of a floor type, `wide` (laptops) and `tall` (phones), plus each office's outline in image pixels. |
| `blender/render_interior.py` | Eye-level shots of each office (entrance, director's cabin, workspace, meeting room). Windows render see-through so the site can show any floor's view behind them. |
| `blender/render_views.py` | A 360° panorama at each floor's eye height over an illustrative setting (artist's impression, not a photo). |
| `blender/render-all.sh` | Runs all of the above in order (about 3–4 hours on 4 CPU cores). |
| `blender/publish.py` | `floors` / `interiors` / `views`: compresses the output into `public/img/…` and writes `public/data/floor-renders.json` and `interiors.json`. |

Floor heights used for the views (read off the front elevation): G 5.6 m, 1st 4.9 m, 2nd and 3rd 4.35 m, offices 3.8 m floor to floor.
Eye height on floor *n* ≥ 4 is about 19.2 + 3.8 × (n − 4) + 1.45 m. Replace these if the architect's section drawing gives exact levels.

To use real photographs for the views instead: save a 2:1 360° photo for each floor as `public/img/views/floor-N.jpg`
(centre of the image looking along the plan's +x direction, i.e. to the right of the brochure plan with the road at the bottom).

## Terrace and balcony labels

`outdoor_labels.py` lists every terrace and balcony printed on the brochure plans (3rd, 4th, 12th and 17th floors) with
its size exactly as printed, at the brochure position converted to plan feet → `public/data/outdoor.json`.
`blender/render_floor.py` projects them into the furnished floor images; re-project without re-rendering with
`PROJECT_ONLY=1 …/python tools/blender/render_floor.py <plan> work/blender/out/<plan>-wide.png 2400 1350 64 wide`
(and `1200 1800 64 tall`), then `python3 tools/blender/publish.py floors`.
