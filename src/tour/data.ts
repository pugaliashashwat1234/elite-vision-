// Interior renders (from Blender) and which office layout each office shares.
import type { Office } from '../data';

export interface Shot { name: string; label: string; img: string; yaw: number; vfov: number; shiftY: number; pos: number[] }
export interface Interiors { layouts: Record<string, Shot[]>; offices: Record<string, string> }

let cache: Promise<Interiors | null> | null = null;
export function loadInteriors() {
  cache ??= fetch('/data/interiors.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return cache;
}

export function shotsFor(I: Interiors, o: Office): Shot[] {
  const k = I.offices[o.id];
  return (k && I.layouts[k]) || [];
}

/** Floors (3–17) that have an office with the same layout as `o`, for the "view from floor" picker. */
export function sameLayout(I: Interiors, o: Office, all: Office[]): Office[] {
  const k = I.offices[o.id];
  return all.filter((x) => I.offices[x.id] === k && x.slot === o.slot).sort((a, b) => a.floor - b.floor);
}

/** Approx. eye height above the road on each floor (m), read off the elevation render. */
export function eyeHeight(floor: number) {
  const lv = [0, 5.6, 10.5, 14.85, 19.2];
  const l = floor < lv.length ? lv[floor] : 19.2 + (floor - 4) * 3.8;
  return Math.round(l + 1.45);
}

export const VIEW_FLOORS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
