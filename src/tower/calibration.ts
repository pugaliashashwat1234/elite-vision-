// Floor bands on the hero render (brochure page 5 front elevation, 2400 × 2400 px).
//
// Measured from a brightness profile down the facade (see tools/README.md):
//  • The tower shows 13 evenly spaced window rows, 94.4 px apart. The lowest
//    (partly behind the planters on the 4th-floor terrace) is floor 4 and the
//    highest is floor 16.
//  • Floor 17 is set back behind its 11 ft road-side terrace, so from the front
//    it reads as the parapet and pergola band under the roof canopy.
//  • The podium slabs (from the shop-sign fascias) are at y = 1582, 1690, 1798, 1920
//    and the pavement is at about y = 2058.

export const IMG_W = 2400;
export const IMG_H = 2400;

/** Horizontal extent of the tower and the glass podium. */
const TOWER_X0 = 821;
const TOWER_X1 = 1580;
const PODIUM_X0 = 727;
const PODIUM_X1 = 1579;

const FLOOR4_BOTTOM = 1582;
const FLOOR_PITCH = 94.4;

export interface Band { floor: number; x0: number; x1: number; y0: number; y1: number }

export const BANDS: Band[] = (() => {
  const b: Band[] = [];
  // Floor 17: from the canopy top down to the top of floor 16.
  const f16Top = FLOOR4_BOTTOM - FLOOR_PITCH * 13;
  b.push({ floor: 17, x0: TOWER_X0, x1: 1586, y0: 228, y1: f16Top });
  for (let f = 16; f >= 4; f--) {
    const y1 = FLOOR4_BOTTOM - FLOOR_PITCH * (f - 4);
    b.push({ floor: f, x0: TOWER_X0, x1: TOWER_X1, y0: y1 - FLOOR_PITCH, y1 });
  }
  const podium: [number, number, number][] = [
    [3, 1582, 1690],
    [2, 1690, 1798],
    [1, 1798, 1920],
    [0, 1920, 2058],
  ];
  for (const [floor, y0, y1] of podium) b.push({ floor, x0: PODIUM_X0, x1: PODIUM_X1, y0, y1 });
  return b;
})();

/** Vertical span of the whole building, used to frame it on any screen. */
export const BUILDING = { top: 200, bottom: 2075, centerX: (TOWER_X0 + TOWER_X1) / 2 };
