import path from 'node:path';
import sharp from 'sharp';
import { mixHex } from './utils.mjs';

function rgbToHsv(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const s = max === 0 ? 0 : d / max;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s, v: max };
}

function luma(r, g, b) {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function rgbDist(a, b) {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Derive 7 distinct accent shades from the theme's 5-level square palette.
 * Index 0 = darkest face pixel (hair/eyes/shadows), Index 6 = brightest face pixel (lit skin/highlights).
 * Flipped between light & dark mode so the portrait always reads as a positive face.
 */
export function buildPortraitPalette(theme, mode) {
  const sq = theme.squares;
  if (mode === 'light') {
    // On light card (#FBF3EC): dark pixels -> deep crimson, bright pixels -> pale blush
    return [
      mixHex(sq[4], theme.text, 0.45), // 0: deepest shadow / hair / pupils
      mixHex(sq[4], theme.text, 0.2),  // 1: dark hair / brows
      sq[4],                           // 2: mid-dark shadow (#9A0B10)
      mixHex(sq[4], sq[3], 0.55),      // 3: deep midtone
      sq[3],                           // 4: vivid accent midtone (#E1141A)
      sq[2],                           // 5: soft lit skin (#F08A80)
      sq[1],                           // 6: brightest highlight / collar (#F7C6BF)
    ];
  }
  // On dark card (#140A0B): flipped! dark pixels -> deep maroon, bright pixels -> luminous coral-red
  return [
    mixHex(sq[0], sq[1], 0.45),        // 0: deepest shadow / hair / suit
    sq[1],                             // 1: dark shadow (#5A0D12)
    mixHex(sq[1], sq[2], 0.55),        // 2: mid-dark
    sq[2],                             // 3: midtone (#9A1218)
    mixHex(sq[2], sq[3], 0.55),        // 4: warm mid-highlight
    sq[3],                             // 5: bright skin (#E1141A)
    mixHex(sq[4], theme.text, 0.22),   // 6: brightest highlight / lit skin & collar
  ];
}

/**
 * Reads the user's photo via sharp, crops to the face, resizes to 40x40,
 * removes plain/colorful border backgrounds into empty squares (-1),
 * and quantizes foreground pixels into 7 shades (0..6, dark -> bright).
 */
export async function buildPortraitGrid(photoConfig, rootDir) {
  const GRID = 40;
  const imagePath = path.resolve(rootDir, photoConfig.path);
  const meta = await sharp(imagePath).metadata();
  const srcW = meta.width ?? 400;
  const srcH = meta.height ?? 400;

  const crop = photoConfig.crop ?? { left: 0.14, top: 0.03, size: 0.72 };
  const baseDim = Math.min(srcW, srcH);
  const cropSize = Math.max(40, Math.min(baseDim, Math.round(baseDim * crop.size)));
  const cropLeft = Math.max(0, Math.min(srcW - cropSize, Math.round(srcW * crop.left)));
  const cropTop = Math.max(0, Math.min(srcH - cropSize, Math.round(srcH * crop.top)));

  const { data } = await sharp(imagePath)
    .extract({ left: cropLeft, top: cropTop, width: cropSize, height: cropSize })
    .resize(GRID, GRID, { fit: 'cover', kernel: 'lanczos3' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const pixels = [];
  for (let i = 0; i < GRID * GRID; i++) {
    pixels.push({
      r: data[i * 4],
      g: data[i * 4 + 1],
      b: data[i * 4 + 2],
      a: data[i * 4 + 3],
    });
  }

  // Sample average corner colors to also handle solid neutral studio backdrops
  const cornerIndices = [
    0,
    1,
    GRID - 2,
    GRID - 1,
    GRID,
    GRID * 2 - 1,
  ];
  const cornerRef = cornerIndices
    .map((idx) => pixels[idx])
    .filter((p) => p.a > 128);

  const isBgCandidate = (p) => {
    if (p.a < 140) return true;
    const { h, s, v } = rgbToHsv(p.r, p.g, p.b);
    const L = luma(p.r, p.g, p.b);
    // Pure white / bright neutral margin
    if (L > 236 && s < 0.09) return true;
    // Vivid colorful gradient backdrop (coral/pink/magenta/purple/cyan/blue/green)
    // Distinct from warm skin (hue 12-40, sat < 0.36) and dark hair/suit (v < 0.40)
    const isWarmSkin = h >= 10 && h <= 45 && s < 0.44 && v < 0.88;
    if (!isWarmSkin && s > 0.30 && v > 0.42) return true;
    // Solid studio backdrop similar to top corners
    if (cornerRef.length) {
      for (const c of cornerRef) {
        if (rgbDist(p, c) < 28) return true;
      }
    }
    return false;
  };

  // Flood-fill background strictly from border pixels so internal white shirt/highlights stay foreground!
  const isBg = new Uint8Array(GRID * GRID);
  const queue = [];
  const trySeed = (idx) => {
    if (isBg[idx]) return;
    if (isBgCandidate(pixels[idx])) {
      isBg[idx] = 1;
      queue.push(idx);
    }
  };

  for (let x = 0; x < GRID; x++) {
    trySeed(x);
    trySeed((GRID - 1) * GRID + x);
  }
  for (let y = 0; y < GRID; y++) {
    trySeed(y * GRID);
    trySeed(y * GRID + (GRID - 1));
  }

  let head = 0;
  while (head < queue.length) {
    const idx = queue[head++];
    const x = idx % GRID;
    const y = (idx - x) / GRID;
    const neighbors = [
      x > 0 ? idx - 1 : -1,
      x < GRID - 1 ? idx + 1 : -1,
      y > 0 ? idx - GRID : -1,
      y < GRID - 1 ? idx + GRID : -1,
    ];
    for (const n of neighbors) {
      if (n < 0 || isBg[n]) continue;
      if (isBgCandidate(pixels[n])) {
        isBg[n] = 1;
        queue.push(n);
      }
    }
  }

  // Also absorb 1-pixel anti-aliased pinkish fringe touching background
  const fringe = [];
  for (let idx = 0; idx < GRID * GRID; idx++) {
    if (isBg[idx]) continue;
    const x = idx % GRID;
    const y = (idx - x) / GRID;
    const touchesBg =
      (x > 0 && isBg[idx - 1]) ||
      (x < GRID - 1 && isBg[idx + 1]) ||
      (y > 0 && isBg[idx - GRID]) ||
      (y < GRID - 1 && isBg[idx + GRID]);
    if (!touchesBg) continue;
    const p = pixels[idx];
    const { h, s, v } = rgbToHsv(p.r, p.g, p.b);
    if ((h > 260 || h < 12) && s > 0.22 && v > 0.4) {
      fringe.push(idx);
    }
  }
  for (const idx of fringe) isBg[idx] = 1;

  // Gather foreground luminances for percentile contrast stretch into 7 shades (0..6)
  const fgLumas = [];
  for (let i = 0; i < GRID * GRID; i++) {
    if (!isBg[i]) {
      fgLumas.push(luma(pixels[i].r, pixels[i].g, pixels[i].b));
    }
  }
  fgLumas.sort((a, b) => a - b);
  const lo = fgLumas[Math.floor(fgLumas.length * 0.04)] ?? 15;
  const hi = fgLumas[Math.floor(fgLumas.length * 0.96)] ?? 235;
  const span = Math.max(20, hi - lo);

  const grid = [];
  for (let y = 0; y < GRID; y++) {
    const row = [];
    for (let x = 0; x < GRID; x++) {
      const idx = y * GRID + x;
      if (isBg[idx]) {
        row.push(-1);
      } else {
        const L = luma(pixels[idx].r, pixels[idx].g, pixels[idx].b);
        let norm = Math.max(0, Math.min(1, (L - lo) / span));
        // Mild S-curve for clearer eyes, brows, nose, lips
        norm = Math.pow(norm, 0.92);
        const shade = Math.min(6, Math.floor(norm * 7));
        row.push(shade);
      }
    }
    grid.push(row);
  }

  return grid;
}
