// Makes print-ready QR codes for the brochure, and sets the site URL in the link-preview tags.
// Usage: node tools/make-qr.mjs https://elitethevision.in
import QRCode from 'qrcode';
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const url = process.argv[2];
if (!url || !/^https:\/\//.test(url)) { console.error('Give the full https:// link, e.g. node tools/make-qr.mjs https://elitethevision.in'); process.exit(1); }
const site = url.replace(/\/+$/, '');
mkdirSync('qr', { recursive: true });

// 1. plain black-on-white (safest for printing), high error correction so a logo could sit on top
const opts = { errorCorrectionLevel: 'H', margin: 4, width: 2000, color: { dark: '#0D1117', light: '#FFFFFF' } };
await QRCode.toFile('qr/elite-the-vision-qr.png', site, opts);
await QRCode.toFile('qr/elite-the-vision-qr.svg', site, { ...opts, type: 'svg' });

// 2. branded version: navy card, gold frame, logo above, link below
const qr = await QRCode.toBuffer(site, { errorCorrectionLevel: 'H', margin: 2, width: 1100, color: { dark: '#0D1117', light: '#FFFFFF' } });
const logo = await sharp('public/img/logo-480.png').resize({ width: 520 }).toBuffer();
const label = Buffer.from(`<svg width="1400" height="160" xmlns="http://www.w3.org/2000/svg">
  <text x="700" y="70" font-family="DejaVu Sans, Arial" font-size="44" fill="#F1DF8A" text-anchor="middle" letter-spacing="6">SCAN TO EXPLORE IN 3D</text>
  <text x="700" y="130" font-family="DejaVu Sans, Arial" font-size="34" fill="#E6E9EE" text-anchor="middle">${site.replace(/^https:\/\//, '')}</text></svg>`);
const frame = Buffer.from(`<svg width="1180" height="1180" xmlns="http://www.w3.org/2000/svg"><rect x="4" y="4" width="1172" height="1172" rx="36" fill="#FFFFFF" stroke="#D8B04A" stroke-width="8"/></svg>`);
await sharp({ create: { width: 1400, height: 1900, channels: 4, background: '#0D1117' } })
  .composite([
    { input: logo, top: 90, left: 440 },
    { input: frame, top: 430, left: 110 },
    { input: qr, top: 470, left: 150 },
    { input: label, top: 1650, left: 0 },
  ])
  .png().toFile('qr/elite-the-vision-qr-branded.png');

// 3. absolute link-preview URLs (WhatsApp needs full URLs)
let html = readFileSync('index.html', 'utf8');
html = html.replace(/<meta property="og:image" content="[^"]*" \/>/, `<meta property="og:image" content="${site}/img/og.jpg" />`);
if (!html.includes('og:url')) html = html.replace('<meta property="og:type"', `<meta property="og:url" content="${site}/" />\n    <meta property="og:type"`);
else html = html.replace(/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${site}/" />`);
writeFileSync('index.html', html);
console.log('QR codes in qr/ and link-preview tags set for', site);
