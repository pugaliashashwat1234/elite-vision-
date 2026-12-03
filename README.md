# Elite The Vision · Interactive Office Explorer

**Live:** https://elite-vision-livid.vercel.app  ·  QR codes for print are in `qr/` (make new ones with `node tools/make-qr.mjs <link>`).

A single-link sales explorer for Elite The Vision (G+17, Jagatpur, Ahmedabad):
tower → floor plan → office details → 3D fit-out, ending in a WhatsApp enquiry.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production files in dist/
```

## Update availability

Edit `public/data/offices.json` — see **HOW-TO-UPDATE.md** (plain language, no coding).

## Deep links

| Link | Opens |
|---|---|
| `/#floor-9` | 9th-floor plan (`#floor-g` for ground) |
| `/#office-905` | Office 905 with its details |
| `/#office-905-3d` | Office 905 in 3D |

## Where things live

| Path | What |
|---|---|
| `src/tower/` | Tower view and the floor-band calibration on the hero render |
| `src/floor/` | Floor plans (SVG), pan/zoom, the office details panel |
| `src/layout/engine.ts` | Auto-layout engine (capacity + furniture for any office) |
| `src/three/`, `src/office3d/` | 3D fit-out (Three.js, loaded only when opened) |
| `src/extras/` | Gallery and Project panel |
| `public/data/` | `offices.json` (status, sizes, outlines) and `floorplans.json` (traced plans) |
| `tools/` | Scripts that extracted and traced everything from the brochure (see tools/README.md) |

All facts come from the brochure. Interiors are indicative; offices are handed over as per specifications.
