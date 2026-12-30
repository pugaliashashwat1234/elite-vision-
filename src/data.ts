// Project facts (verified against the brochure) and the office data loader.

export type Status = 'available' | 'hold' | 'booked';

export interface Outdoor { type: 'terrace' | 'balcony'; dims: string }

export interface Office {
  id: string;
  floor: number;
  slot: number | null;
  status: Status;
  price: string | null;
  position: string;
  widthFt: number;
  depthFt: number;
  dims: string;
  sqft: number;
  outdoor: Outdoor[];
  features: string[];
  polygon: [number, number][] | null;
  /** plan geometry: extents along plan x/y, glazed sides, door side, washroom rectangles (n/s/e/w; s = road) */
  geo: { x: number; y: number; glass: string[]; door: string | null; doorAt: number | null; wet: [number, number, number, number][] };
}

export interface Showroom { id: string; floor: number; status: Status; dims: string; sqft: number }

export type Poly = [number, number][];
export interface Plan {
  floors: number[];
  slab: Poly;
  lobby: Poly[];
  lifts: Poly[];
  stairs: Poly[];
  wet: { poly: Poly; office: number | null }[];
  terraces: Poly[];
  balconies: Poly[];
  showrooms: { id: string; poly: Poly }[];
}
export interface PlanSet {
  meta: { width: number; depth: number; roadY: number };
  plans: Record<string, Plan>;
  byFloor: Map<number, Plan>;
  bounds: { x0: number; y0: number; x1: number; y1: number };
}

export interface FloorSummary {
  floor: number;
  label: string;        // "9", "G"
  name: string;         // "9th Floor", "Ground Floor"
  offices: Office[];
  showrooms: Showroom[];
  minSqft: number;
  maxSqft: number;
  available: number;    // offices available
  showroomsAvailable: number;
  note: string;         // description for podium floors (card)
  shortNote: string;    // shorter version (floor list)
}

export const PROJECT = {
  name: 'Elite The Vision',
  tagline: 'Offices & Showrooms',
  locality: 'Jagatpur, Ahmedabad',
  phone: '+91 99987 55753',
  phoneHref: 'tel:+919998755753',
  whatsapp: '919998755753',
  email: 'elitethevision@gmail.com',
  instagram: 'elitegroupahmedabad',
  stats: [
    { value: '194', label: 'Offices', short: 'Offices' },
    { value: '24', label: 'Showrooms', short: 'Shops' },
    { value: 'G+17', label: 'Floors', short: 'Floors' },
    { value: '7', label: 'Lifts', short: 'Lifts' },
    { value: '6', label: 'Parking levels', short: 'Parking' },
    { value: '11 ft', label: 'Tall offices', short: 'Height' },
  ],
};

const PODIUM_SHORT: Record<number, string> = {
  0: 'Double-height foyer',
  1: '2-wheeler parking',
  2: 'Parking',
  3: 'Offices with terraces',
};

const PODIUM_NOTES: Record<number, string> = {
  0: 'Showrooms 01–06 · double-height foyer',
  1: 'Showrooms 101–106 · 2-wheeler parking',
  2: 'Showrooms 201–206 · parking',
  3: 'Showrooms on the road side · offices with terraces',
};

export const nf = new Intl.NumberFormat('en-IN');
export const fmt = (n: number) => nf.format(Math.round(n));
export const sqm = (sqft: number) => sqft * 0.09290304;

export function ordinal(n: number) {
  if (n === 0) return 'Ground';
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
export const floorLabel = (n: number) => (n === 0 ? 'G' : String(n));
export const floorName = (n: number) => (n === 0 ? 'Ground Floor' : `${ordinal(n)} Floor`);

let cache: { offices: Office[]; showrooms: Showroom[]; floors: FloorSummary[]; plans: PlanSet } | null = null;

export async function loadData() {
  if (cache) return cache;
  // no-store so a status change in offices.json shows up straight away
  const [json, planJson] = await Promise.all([
    fetch('/data/offices.json', { cache: 'no-store' }).then((r) => r.json()),
    fetch('/data/floorplans.json').then((r) => r.json()),
  ]);
  const plans = planJson as PlanSet;
  plans.byFloor = new Map();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of Object.values(plans.plans)) {
    for (const f of p.floors) plans.byFloor.set(f, p);
    for (const poly of [p.slab, ...p.terraces, ...p.balconies]) {
      for (const [x, y] of poly) {
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
    }
  }
  plans.bounds = { x0, y0, x1, y1 };
  const offices: Office[] = json.offices;
  const showrooms: Showroom[] = json.showrooms;
  const floors: FloorSummary[] = [];
  for (let f = 17; f >= 0; f--) {
    const o = offices.filter((x) => x.floor === f);
    const s = showrooms.filter((x) => x.floor === f);
    const sizes = o.map((x) => x.sqft);
    floors.push({
      floor: f,
      label: floorLabel(f),
      name: floorName(f),
      offices: o,
      showrooms: s,
      minSqft: sizes.length ? Math.min(...sizes) : 0,
      maxSqft: sizes.length ? Math.max(...sizes) : 0,
      available: o.filter((x) => x.status === 'available').length,
      showroomsAvailable: s.filter((x) => x.status === 'available').length,
      note: PODIUM_NOTES[f] ?? '',
      shortNote: PODIUM_SHORT[f] ?? '',
    });
  }
  cache = { offices, showrooms, floors, plans };
  // the Google Sheet wins over offices.json when it is connected (falls back silently if not)
  const d = await fetchLive(2500);
  if (d) applyLive(cache, d);
  return cache;
}

export function waLink(message: string) {
  return `https://wa.me/${PROJECT.whatsapp}?text=${encodeURIComponent(message)}`;
}

export function officeEnquiry(o: Office) {
  return `Hi, I'm interested in Office ${o.id} (${floorName(o.floor).replace(' Floor', ' floor')}, ${fmt(o.sqft)} sq ft) at Elite The Vision. Please share details.`;
}

export function showroomEnquiry(floor: number, id?: string) {
  const where = id ? `Showroom ${id} (${floorName(floor).replace(' Floor', ' floor')})` : `a showroom on the ${floorName(floor).replace(' Floor', ' floor')}`;
  return `Hi, I'm interested in ${where} at Elite The Vision. Please share details.`;
}

export const STATUS_LABEL: Record<Status, string> = { available: 'Available', hold: 'On hold', booked: 'Sold' };

// ---------------- live availability from the Google Sheet (via /api/status) ----------------
export interface LiveUnit { status: Status; price: string | null }
export interface LiveData { configured: boolean; updatedAt?: string; offices?: Record<string, LiveUnit>; showrooms?: Record<string, LiveUnit>; error?: string }
export const live = { source: 'file' as 'file' | 'sheet', updatedAt: null as Date | null };

async function fetchLive(timeoutMs: number): Promise<LiveData | null> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch('/api/status', { signal: ctl.signal, cache: 'no-store' });
    if (!r.ok) return null;
    const d = (await r.json()) as LiveData;
    return d && d.configured && !d.error ? d : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/** Copy sheet statuses/prices onto the loaded units; returns true if anything changed. */
function applyLive(c: NonNullable<typeof cache>, d: LiveData) {
  let changed = false;
  const put = (u: { status: Status; price?: string | null }, l?: LiveUnit) => {
    if (!l) return;
    if (u.status !== l.status) { u.status = l.status; changed = true; }
    if ('price' in u && l.price !== undefined && (u.price ?? null) !== (l.price ?? null)) { u.price = l.price; changed = true; }
  };
  for (const o of c.offices) put(o, d.offices?.[o.id]);
  for (const s of c.showrooms) put(s, d.showrooms?.[s.id]);
  for (const f of c.floors) {
    f.available = f.offices.filter((x) => x.status === 'available').length;
    f.showroomsAvailable = f.showrooms.filter((x) => x.status === 'available').length;
  }
  live.source = 'sheet';
  live.updatedAt = new Date();
  return changed;
}

/** Re-read the sheet every minute while the page is visible (and when it comes back into view). */
export function startLiveSync(onChange: () => void) {
  let busy = false;
  const tick = async () => {
    if (busy || document.hidden || !cache) return;
    busy = true;
    const d = await fetchLive(8000);
    busy = false;
    if (d && applyLive(cache, d)) onChange();
  };
  setInterval(tick, 60_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void tick(); });
}

export const GENERAL_ENQUIRY =
  "Hi, I'm interested in Elite The Vision, Jagatpur. Please share details.";
