// Builds optimised web images in public/img from source/extracted.
// Run: npm run assets
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const SRC = 'source/extracted';
const OUT = 'public/img';
mkdirSync(OUT, { recursive: true });

async function variants(input, name, widths, { avif = true, quality = 78 } = {}) {
  for (const w of widths) {
    const base = sharp(input).resize({ width: w, withoutEnlargement: true });
    await base.clone().jpeg({ quality, mozjpeg: true, progressive: true }).toFile(`${OUT}/${name}-${w}.jpg`);
    await base.clone().webp({ quality: quality - 2 }).toFile(`${OUT}/${name}-${w}.webp`);
    if (avif) await base.clone().avif({ quality: quality - 28, effort: 5 }).toFile(`${OUT}/${name}-${w}.avif`);
  }
}

// Hero: the page-5 front elevation (2400 x 2400).
await variants(`${SRC}/img-003.jpg`, 'hero', [1200, 1800, 2400]);
// Tiny blurred backdrop that fills the screen behind the hero.
await sharp(`${SRC}/img-003.jpg`).resize(96, 96).blur(2.5).modulate({ brightness: 0.9 })
  .jpeg({ quality: 60 }).toFile(`${OUT}/hero-backdrop.jpg`);

// Logo (transparent PNG cut from the cover).
for (const w of [240, 480]) {
  await sharp(`${SRC}/logo-cutout.png`).resize({ width: w }).png({ compressionLevel: 9 }).toFile(`${OUT}/logo-${w}.png`);
  await sharp(`${SRC}/logo-cutout.png`).resize({ width: w }).webp({ quality: 90 }).toFile(`${OUT}/logo-${w}.webp`);
}
console.log('assets ready');

// ---- Gallery: renders + brochure interiors (cropped clear of the brochure's colour fades) ----
mkdirSync(`${OUT}/gallery`, { recursive: true });
const R = 'source/renders/WhatsApp Image 2026-12-01 at';
export const GALLERY = [
  ['front', `${SRC}/img-003.jpg`, null],
  ['podium-front', `${R} 5.05.16 PM (1).jpeg`, null],
  ['low-angle', `${R} 5.05.16 PM.jpeg`, null],
  ['approach', `${SRC}/img-002.jpg`, null],
  ['tower', `${SRC}/img-004.jpg`, null],
  ['side', `${R} 5.05.17 PM (1).jpeg`, null],
  ['facade', `${SRC}/img-001.jpg`, { left: 900, top: 0, width: 1500, height: 1697 }],
  ['retail', `${R} 5.05.18 PM.jpeg`, null],
  ['office-11ft', `${SRC}/img-005.jpg`, { left: 760, top: 0, width: 1640, height: 1697 }],
  ['foyer', `${SRC}/img-008.jpg`, { left: 820, top: 0, width: 1580, height: 1697 }],
  ['views', `${SRC}/img-007.jpg`, { left: 640, top: 0, width: 1760, height: 1697 }],
  ['parking', `${SRC}/img-006.jpg`, { left: 0, top: 0, width: 1620, height: 1697 }],
  // second set of renders from the developer (Dec 2026)
  ['lobby', 'source/renders2/lobby.jpeg', null],
  ['lift-lobby', 'source/renders2/lift-lobby.jpeg', null],
  ['corridor', 'source/renders2/corridor.jpeg', null],
  ['office-interior', 'source/renders2/office-interior.jpeg', null],
  ['director-cabin', 'source/renders2/director-cabin.jpeg', null],
  ['lake-view', 'source/renders2/lake-view.jpeg', null],
  ['across-lake', 'source/renders2/across-lake.jpeg', null],
  ['context', 'source/renders2/context.jpeg', null],
  ['aerial', 'source/renders2/aerial.jpeg', null],
];
for (const [name, file, crop] of GALLERY) {
  let img = sharp(file);
  if (crop) img = img.extract(crop);
  const buf = await img.toBuffer();
  await sharp(buf).resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toFile(`${OUT}/gallery/${name}.webp`);
  await sharp(buf).resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80, mozjpeg: true }).toFile(`${OUT}/gallery/${name}.jpg`);
  await sharp(buf).resize({ width: 360, height: 240, fit: 'cover' }).webp({ quality: 70 }).toFile(`${OUT}/gallery/${name}-t.webp`);
}
console.log('gallery ready');
