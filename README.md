# Elite The Vision · Interactive Office Explorer

**Live:** https://elite-vision-livid.vercel.app  ·  QR codes for print are in `qr/` (make new ones with `node tools/make-qr.mjs <link>`).

A single-link sales explorer for Elite The Vision (G+17, Jagatpur, Ahmedabad):
tower → furnished 3D floor (or plan) → office details → photo-style walk-through with the view from any floor → 3D fit-out,
ending in a WhatsApp enquiry. The furnished floors, interiors and floor views are rendered in Blender from the traced plans.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production files in dist/
```

## Update availability

Live from a Google Sheet: upload `sheet/Elite-The-Vision-Availability.xlsx` to Google Sheets, share it
(Anyone with the link → Viewer) and paste the link into `sheet.config.json`. `api/status.js` (a Vercel function)
reads it and the site re-checks every minute. Without a sheet the site uses `public/data/offices.json`.
Step by step in **HOW-TO-UPDATE.md** (plain language, no coding).

## Deep links

| Link | Opens |
|---|---|
| `/#floor-9` | 9th-floor plan (`#floor-g` for ground) |
| `/#office-905` | Office 905 with its details |
| `/#office-905-tour` | Walk through office 905 (interior renders, view from its floor) |
| `/#office-905-3d` | Office 905 in 3D |

## Where things live

| Path | What |
|---|---|
| `src/tower/` | Tower view and the floor-band calibration on the hero render |
| `src/floor/` | Furnished floor renders with tappable offices, floor plans (SVG), pan/zoom, the office details panel |
| `src/tour/` | Walk-through: interior renders with the chosen floor's 360° view behind the glass |
| `src/layout/engine.ts` | Auto-layout engine (capacity + furniture for any office) |
| `src/three/`, `src/office3d/` | 3D fit-out (Three.js, loaded only when opened) |
| `src/extras/` | Gallery and Project panel |
| `public/data/` | `offices.json` (status, sizes, outlines), `floorplans.json` (traced plans), `floor-renders.json` and `interiors.json` (Blender output) |
| `public/img/floors`, `interiors`, `views` | Blender renders (see tools/README.md → Blender renders) |
| `api/status.js`, `sheet.config.json`, `sheet/` | Live availability from the Google Sheet, and the sheet to upload |
| `tools/` | Scripts that extracted and traced everything from the brochure (see tools/README.md) |

All facts come from the brochure. Interiors are indicative; offices are handed over as per specifications.
The outside views are artist's impressions of the outlook at each height, not photographs; replace them with real
drone or on-site 360° photos when available (tools/README.md explains the file format).
