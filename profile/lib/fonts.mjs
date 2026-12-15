import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FONTS_DIR = path.resolve(__dirname, '..', 'fonts');

let fontBuffersPromise = null;

function loadFontBuffers() {
  if (!fontBuffersPromise) {
    fontBuffersPromise = Promise.all([
      fs.readFile(path.join(FONTS_DIR, 'JetBrainsMono-Regular.ttf')),
      fs.readFile(path.join(FONTS_DIR, 'JetBrainsMono-Bold.ttf')),
    ]).then(([regular, bold]) => ({ regular, bold }));
  }
  return fontBuffersPromise;
}

function uniqueSortedChars(text) {
  const chars = new Set(String(text ?? ''));
  chars.add(' ');
  return [...chars].sort().join('');
}

export async function buildSubsetFontCss({ regular = '', bold = '' }) {
  const { regular: regBuf, bold: boldBuf } = await loadFontBuffers();
  const rules = [];

  const regChars = uniqueSortedChars(regular);
  if (regChars.trim().length > 0) {
    const subset = await subsetFont(regBuf, regChars, { targetFormat: 'woff2' });
    rules.push(
      `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:400;src:url(data:font/woff2;base64,${subset.toString('base64')}) format('woff2');}`
    );
  }

  const boldChars = uniqueSortedChars(bold);
  if (boldChars.trim().length > 0) {
    const subset = await subsetFont(boldBuf, boldChars, { targetFormat: 'woff2' });
    rules.push(
      `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:700;src:url(data:font/woff2;base64,${subset.toString('base64')}) format('woff2');}`
    );
  }

  return rules.join('\n');
}
