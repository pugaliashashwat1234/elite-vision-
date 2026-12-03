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
