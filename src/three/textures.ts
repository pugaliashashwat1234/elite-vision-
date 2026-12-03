// Procedural canvas textures (no downloads): tiles, wood grain, felt, rug, sky.
import * as THREE from 'three';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!] as const;
}

// small deterministic random so textures look the same every time
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function tex(c: HTMLCanvasElement, srgb = true, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** 2 ft x 2 ft vitrified tiles, 4 x 4 tiles per texture (8 ft x 8 ft). Soft marble veining. */
export function tileTexture() {
  const N = 4, S = 256;
  const [c, g] = canvas(N * S, N * S);
  const r = rng(7);
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const x = i * S, y = j * S;
      const base = 216 + Math.floor(r() * 8);
      g.fillStyle = `rgb(${base},${base - 6},${base - 14})`;
      g.fillRect(x, y, S, S);
      // cloudy variation
      for (let k = 0; k < 18; k++) {
        const gx = x + r() * S, gy = y + r() * S, rad = 30 + r() * 90;
        const gr = g.createRadialGradient(gx, gy, 0, gx, gy, rad);
        gr.addColorStop(0, `rgba(255,252,246,${0.08 + r() * 0.1})`);
        gr.addColorStop(1, 'rgba(255,252,246,0)');
        g.fillStyle = gr;
        g.fillRect(x, y, S, S);
      }
      // faint veins
      g.strokeStyle = 'rgba(160,150,140,.16)';
      g.lineWidth = 1.1;
      for (let v = 0; v < 2; v++) {
        g.beginPath();
        let vx = x + r() * S, vy = y;
        g.moveTo(vx, vy);
        while (vy < y + S) { vx += (r() - 0.5) * 28; vy += 14 + r() * 18; g.lineTo(Math.min(x + S, Math.max(x, vx)), Math.min(y + S, vy)); }
        g.stroke();
      }
    }
  }
  // grout
  g.fillStyle = 'rgba(150,142,132,.85)';
  for (let i = 0; i <= N; i++) { g.fillRect(i * S - 1, 0, 2, N * S); g.fillRect(0, i * S - 1, N * S, 2); }
  return tex(c);
}

/** Wood grain; `kind` walnut (dark warm) or oak (light). Grain runs along u. */
export function woodTexture(kind: 'walnut' | 'oak') {
  const [c, g] = canvas(1024, 512);
  const r = rng(kind === 'walnut' ? 3 : 11);
  const base = kind === 'walnut' ? [92, 60, 40] : [196, 164, 122];
  g.fillStyle = `rgb(${base.join(',')})`;
  g.fillRect(0, 0, 1024, 512);
  for (let y = 0; y < 512; y += 1) {
    const n = Math.sin(y * 0.09 + Math.sin(y * 0.013) * 6) * 0.5 + 0.5;
    const d = (n - 0.5) * (kind === 'walnut' ? 26 : 20) + (r() - 0.5) * 6;
    g.fillStyle = `rgba(${base[0] + d},${base[1] + d * 0.8},${base[2] + d * 0.6},.55)`;
    g.fillRect(0, y, 1024, 1);
  }
  // long streaks
  for (let k = 0; k < 140; k++) {
    const y = r() * 512, len = 200 + r() * 800, x = r() * 1024;
    g.strokeStyle = kind === 'walnut' ? `rgba(40,24,14,${0.08 + r() * 0.12})` : `rgba(120,88,52,${0.06 + r() * 0.1})`;
    g.lineWidth = 0.6 + r() * 1.6;
    g.beginPath(); g.moveTo(x, y);
    g.bezierCurveTo(x + len * 0.3, y + (r() - 0.5) * 10, x + len * 0.6, y + (r() - 0.5) * 10, x + len, y + (r() - 0.5) * 6);
    g.stroke();
  }
  return tex(c);
}

/** Soft felt / fabric noise, tinted by the material colour. */
export function fabricTexture() {
  const [c, g] = canvas(256, 256);
  const r = rng(5);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 256);
  const img = g.getImageData(0, 0, 256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 215 + r() * 40;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
  }
  g.putImageData(img, 0, 0);
  return tex(c);
}

/** Area rug: warm neutral with a fine border. */
export function rugTexture() {
  const [c, g] = canvas(512, 512);
  const r = rng(9);
  g.fillStyle = '#b9ab99'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `rgba(${r() > 0.5 ? '255,250,240' : '90,80,70'},${0.05 + r() * 0.06})`;
    g.fillRect(r() * 512, r() * 512, 2, 2);
  }
  g.strokeStyle = 'rgba(70,58,46,.55)'; g.lineWidth = 6; g.strokeRect(26, 26, 460, 460);
  g.strokeStyle = 'rgba(70,58,46,.3)'; g.lineWidth = 2; g.strokeRect(44, 44, 424, 424);
  return tex(c, true, false);
}

/** Vertical sky gradient for the backdrop sphere. */
export function skyTexture() {
  const [c, g] = canvas(16, 512);
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#6f9fd0');
  gr.addColorStop(0.38, '#a9c8e6');
  gr.addColorStop(0.49, '#f2e2c9');
  gr.addColorStop(0.5, '#d9d2c4');
  gr.addColorStop(1, '#8f8a80');
  g.fillStyle = gr; g.fillRect(0, 0, 16, 512);
  return tex(c, true, false);
}
