// Live availability: reads the Google Sheet named in sheet.config.json (or the SHEET_URL
// environment variable) and returns each unit's status and price as JSON for the website.
// Cached at Vercel's edge for 15 s, so a change in the sheet shows on the site within about a minute.
import { createRequire } from 'node:module';

const config = createRequire(import.meta.url)('../sheet.config.json');

const STATUS_WORDS = {
  available: ['available', 'unsold', 'open', 'vacant', 'free', 'for sale', 'avl', 'yes'],
  hold: ['hold', 'on hold', 'onhold', 'reserved', 'blocked', 'booked token', 'token', 'negotiation'],
  booked: ['sold', 'booked', 'sold out', 'closed', 'no'],
};

export function parseStatus(v) {
  const s = String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!s) return null;
  for (const [k, words] of Object.entries(STATUS_WORDS)) if (words.includes(s)) return k;
  if (s.includes('sold') && !s.includes('unsold')) return 'booked';
  if (s.includes('hold') || s.includes('reserv')) return 'hold';
  if (s.includes('avail') || s.includes('unsold')) return 'available';
  return null;
}

/** Any Google Sheets link -> a CSV URL. Works with "Anyone with the link can view" links and "Publish to web" links. */
export function csvUrl(link) {
  const u = String(link || '').trim();
  if (!u) return null;
  if (/\/spreadsheets\/d\/e\//.test(u)) {               // published to the web
    const base = u.split('?')[0].replace(/\/pubhtml$/, '/pub');
    const gid = u.match(/[?&#]gid=(\d+)/);
    return `${base}?output=csv${gid ? `&gid=${gid[1]}` : ''}`;
  }
  const id = u.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!id) return /^https:\/\//.test(u) ? u : null;    // already a CSV URL
  const gid = u.match(/[?&#]gid=(\d+)/);
  // the export endpoint returns cells exactly as shown (no type guessing that could blank mixed columns)
  return `https://docs.google.com/spreadsheets/d/${id[1]}/export?format=csv${gid ? `&gid=${gid[1]}` : ''}`;   // no gid: the first tab
}

/** Small RFC 4180 CSV parser (quoted fields, commas and newlines inside quotes). */
export function parseCsv(text) {
  const rows = [];
  let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { f += '"'; i++; }
      else if (c === '"') q = false;
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f); rows.push(row); row = []; f = '';
    } else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

/** Rows -> { offices: {id: {status, price}}, showrooms: {...}, skipped: [...] } */
export function toUnits(rows) {
  const head = rows.findIndex((r) => r.some((c) => /status/i.test(c)));
  if (head < 0) throw new Error('No "Status" column found in the sheet');
  const h = rows[head].map((c) => c.trim().toLowerCase());
  const col = (...names) => h.findIndex((c) => names.some((n) => c === n || c.startsWith(n)));
  const cUnit = col('unit', 'office', 'shop', 'showroom', 'no', 'number', 'id');
  const cType = col('type', 'category');
  const cStatus = col('status');
  const cPrice = col('price', 'rate', 'amount');
  if (cUnit < 0) throw new Error('No "Unit" column found in the sheet');
  const offices = {}, showrooms = {}, skipped = [];
  for (const r of rows.slice(head + 1)) {
    const raw = (r[cUnit] ?? '').trim();
    if (!raw) continue;
    const type = ((cType >= 0 ? r[cType] : '') + ' ' + raw).toLowerCase();
    const shop = /show ?room|shop|retail/.test(type);
    let id = raw.replace(/[^0-9]/g, '');
    const status = parseStatus(r[cStatus]);
    if (!id || !status) { skipped.push(raw); continue; }
    if (shop && id.length === 1) id = '0' + id;   // ground-floor showrooms are 01-06
    const price = cPrice >= 0 ? (r[cPrice] ?? '').trim() || null : undefined;
    (shop ? showrooms : offices)[id] = price === undefined ? { status } : { status, price };
  }
  return { offices, showrooms, skipped };
}

export default async function handler(req, res) {
  const link = process.env.SHEET_URL || config.sheetUrl;
  const url = csvUrl(link);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (!url) {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(200).send(JSON.stringify({ configured: false }));
  }
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'elite-the-vision-status' }, redirect: 'follow' });
    const text = await r.text();
    if (!r.ok || /^\s*<!doctype html|<html/i.test(text)) throw new Error(`The sheet could not be read (HTTP ${r.status}). Is it shared as "Anyone with the link can view"?`);
    const units = toUnits(parseCsv(text));
    res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=60');
    return res.status(200).send(JSON.stringify({ configured: true, updatedAt: new Date().toISOString(), ...units }));
  } catch (e) {
    res.setHeader('Cache-Control', 'public, s-maxage=10');
    return res.status(200).send(JSON.stringify({ configured: true, error: String(e.message || e) }));
  }
}
