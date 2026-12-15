import { buildSubsetFontCss } from './fonts.mjs';
import { renderIconGroup } from './icons.mjs';
import { rasterizePixelText } from './pixelfont.mjs';
import { buildPortraitPalette } from './portrait.mjs';
import {
  allocateHundredSquares,
  computeStreaks,
  escapeXml,
  formatDateRange,
  formatNumber,
  hashString,
  mixHex,
  mulberry32,
  shortHash,
  wrapText,
} from './utils.mjs';

const FONT_STACK = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

const LANGUAGE_DOT_COLORS = {
  JavaScript: '#E5B80B',
  TypeScript: '#3178C6',
  PHP: '#6E79B8',
  HTML: '#E34C26',
  CSS: '#7E57C2',
  Python: '#3B78A8',
  'C++': '#D84374',
  C: '#6B7280',
  Rust: '#CE5A37',
  Go: '#00ADD8',
  Shell: '#4EAA25',
};

function renderHeaderBadge(x, y, theme) {
  const sq = theme.squares;
  return [
    `<rect x="${x}" y="${y}" width="6" height="6" rx="1.4" fill="${sq[2]}"/>`,
    `<rect x="${x + 8}" y="${y}" width="6" height="6" rx="1.4" fill="${sq[4]}"/>`,
    `<rect x="${x}" y="${y + 8}" width="6" height="6" rx="1.4" fill="${sq[3]}"/>`,
    `<rect x="${x + 8}" y="${y + 8}" width="6" height="6" rx="1.4" fill="${sq[1]}"/>`,
  ].join('');
}

function renderSamplePill(rightX, y, theme) {
  const label = 'Sample data';
  const w = 104;
  const x = rightX - w;
  return {
    text: label,
    svg: [
      `<g>`,
      `<rect x="${x}" y="${y - 17}" width="${w}" height="24" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1.2"/>`,
      `<rect x="${x + 9}" y="${y - 8}" width="6" height="6" rx="1.5" fill="${theme.squares[3]}"/>`,
      `<text x="${x + 21}" y="${y - 1}" class="txt-reg" font-size="11" fill="${theme.secondary}">${escapeXml(label)}</text>`,
      `</g>`,
    ].join(''),
  };
}

async function wrapSvg({ width, height, title, regularText, boldText, css, body, theme }) {
  const fontCss = await buildSubsetFontCss({
    regular: regularText,
    bold: boldText,
  });

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" role="img" aria-label="${escapeXml(title)}">`,
    `<title>${escapeXml(title)}</title>`,
    `<style>`,
    fontCss,
    `.txt-reg{font-family:${FONT_STACK};font-weight:400;}`,
    `.txt-bold{font-family:${FONT_STACK};font-weight:700;}`,
    css,
    `@media (prefers-reduced-motion: reduce){*{animation:none !important;transition:none !important;}}`,
    `</style>`,
    `<rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="16" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5"/>`,
    body,
    `</svg>`,
  ].join('\n');
}

/**
 * 1. HEADER CARD (1280x420)
 * Left: 40x40 face portrait in 7 accent shades (polarity flipped light vs dark), background as empty squares.
 * Right: 5x7 pixel-font name on a contribution-style grid (random graph -> name lights up L->R -> soft light sweep), role & location below.
 */
export async function renderHeaderCard(config, portraitGrid, theme, mode) {
  const W = 1280;
  const H = 420;
  const sq = theme.squares;
  const palette7 = buildPortraitPalette(theme, mode);

  // Left 40x40 portrait
  const pX = 44;
  const pY = 40;
  const pSize = 7;
  const pGap = 1.5;
  const pPitch = pSize + pGap; // 8.5 -> 40*8.5 - 1.5 = 338.5
  const portraitRects = [];

  for (let r = 0; r < 40; r++) {
    for (let c = 0; c < 40; c++) {
      const shade = portraitGrid[r][c];
      const fill = shade < 0 ? sq[0] : palette7[shade];
      const x = (pX + c * pPitch).toFixed(1);
      const y = (pY + r * pPitch).toFixed(1);
      const bucket = Math.min(23, Math.floor(((c + r) / 78) * 24));
      portraitRects.push(
        `<rect class="pt b${bucket}" x="${x}" y="${y}" width="${pSize}" height="${pSize}" rx="1.7" fill="${fill}"/>`
      );
    }
  }

  // Right 5x7 pixel name on contribution grid
  const bitmap = rasterizePixelText(config.name);
  const padCols = 3;
  const padRows = 2;
  const gridCols = Math.max(46, bitmap.width + padCols * 2);
  const gridRows = bitmap.height + padRows * 2; // 11 rows

  const rightX = 432;
  const availW = W - rightX - 44; // 804
  const nGap = 3;
  const nSize = Math.min(13.5, (availW - (gridCols - 1) * nGap) / gridCols);
  const nPitch = nSize + nGap;
  const gridW = gridCols * nPitch - nGap;
  const gridX = rightX + (availW - gridW) / 2;
  const gridY = 82;

  const startCol = Math.floor((gridCols - bitmap.width) / 2);
  const startRow = padRows;

  const rng = mulberry32(hashString(`header:${config.username}:${config.name}`));
  const nameLit = mode === 'light' ? sq[4] : sq[4];
  const nameSheen = mode === 'light' ? sq[3] : mixHex(sq[4], '#FFFFFF', 0.55);

  const gridRects = [];
  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const bx = c - startCol;
      const by = r - startRow;
      const isName =
        by >= 0 &&
        by < bitmap.height &&
        bx >= 0 &&
        bx < bitmap.width &&
        bitmap.rows[by][bx];

      const roll = rng();
      const randLvl = roll < 0.36 ? 0 : roll < 0.64 ? 1 : roll < 0.85 ? 2 : 3;
      const x = (gridX + c * nPitch).toFixed(1);
      const y = (gridY + r * nPitch).toFixed(1);

      if (isName) {
        const colBucket = Math.min(23, Math.floor((c / Math.max(1, gridCols - 1)) * 24));
        gridRects.push(
          `<rect class="nm r${randLvl} c${colBucket}" x="${x}" y="${y}" width="${nSize.toFixed(1)}" height="${nSize.toFixed(1)}" rx="2.4" fill="${nameLit}"/>`
        );
      } else {
        const bgBucket = Math.min(11, Math.floor((c / Math.max(1, gridCols - 1)) * 12));
        gridRects.push(
          `<rect class="bg r${randLvl} g${bgBucket}" x="${x}" y="${y}" width="${nSize.toFixed(1)}" height="${nSize.toFixed(1)}" rx="2.4" fill="${sq[0]}"/>`
        );
      }
    }
  }

  const eyebrow = `@${config.username}`;
  const roleLines = wrapText(config.role, 54, 2);
  const locationText = config.location;
  const gridBottom = gridY + gridRows * nPitch - nGap;

  const roleY = Math.round(gridBottom + 44);
  const locY = roleLines.length > 1 ? roleY + 60 : roleY + 42;

  // Delay classes for portrait (24 buckets) & name columns (24 buckets) & bg (12 buckets)
  const delayCss = [];
  for (let i = 0; i < 24; i++) {
    delayCss.push(`.b${i}{animation-delay:${(i * 0.06).toFixed(2)}s;}`);
    delayCss.push(`.c${i}{animation-delay:${(i * 0.045).toFixed(2)}s;}`);
  }
  for (let i = 0; i < 12; i++) {
    delayCss.push(`.g${i}{animation-delay:${(i * 0.05).toFixed(2)}s;}`);
  }

  const css = [
    `.r0{--rnd:${sq[0]};}.r1{--rnd:${sq[1]};}.r2{--rnd:${sq[2]};}.r3{--rnd:${sq[3]};}`,
    `.pt{transform-box:fill-box;transform-origin:center;animation:ptLoop 13s cubic-bezier(.22,1,.36,1) infinite both;}`,
    `@keyframes ptLoop{`,
    `0%{opacity:0;transform:scale(.35);}`,
    `5%{opacity:1;transform:scale(1.06);}`,
    `8%,80%{opacity:1;transform:scale(1);}`,
    `86%,100%{opacity:0;transform:scale(.45);}`,
    `}`,
    `.bg{animation:bgLoop 13s ease-in-out infinite both;}`,
    `@keyframes bgLoop{`,
    `0%,7%{fill:var(--rnd);}`,
    `15%,84%{fill:${sq[0]};}`,
    `92%,100%{fill:var(--rnd);}`,
    `}`,
    `.nm{transform-box:fill-box;transform-origin:center;animation:nmLoop 13s ease-in-out infinite both;}`,
    `@keyframes nmLoop{`,
    `0%,6%{fill:var(--rnd);transform:scale(1);}`,
    `12%{fill:${nameLit};transform:scale(1.16);}`,
    `16%,34%{fill:${nameLit};transform:scale(1);}`,
    `39%{fill:${nameSheen};transform:scale(1.12);}`,
    `44%,62%{fill:${nameLit};transform:scale(1);}`,
    `67%{fill:${nameSheen};transform:scale(1.12);}`,
    `72%,84%{fill:${nameLit};transform:scale(1);}`,
    `92%,100%{fill:var(--rnd);transform:scale(1);}`,
    `}`,
    `.meta{animation:metaLoop 13s ease-out infinite both;}`,
    `@keyframes metaLoop{`,
    `0%,10%{opacity:0;transform:translateY(6px);}`,
    `17%,83%{opacity:1;transform:translateY(0);}`,
    `90%,100%{opacity:0;transform:translateY(4px);}`,
    `}`,
    ...delayCss,
  ].join('\n');

  // Mini 5-square legend in top right
  const swatchLegend = sq
    .map(
      (col, idx) =>
        `<rect x="${W - 44 - (5 - idx) * 14 + 4}" y="47" width="10" height="10" rx="2" fill="${col}"/>`
    )
    .join('');

  // Geometric pixel pin icon for location
  const pinSvg = [
    `<g transform="translate(${rightX}, ${locY - 13})" fill="${sq[3]}">`,
    `<rect x="3" y="0" width="6" height="3" rx="0.8"/>`,
    `<rect x="0" y="3" width="3" height="5" rx="0.8"/>`,
    `<rect x="9" y="3" width="3" height="5" rx="0.8"/>`,
    `<rect x="4.5" y="4" width="3" height="3" rx="0.8" fill="${sq[1]}"/>`,
    `<rect x="3" y="8" width="6" height="3" rx="0.8"/>`,
    `<rect x="4.5" y="11" width="3" height="3" rx="0.8"/>`,
    `</g>`,
  ].join('');

  const roleSvg = roleLines
    .map(
      (line, idx) =>
        `<text x="${rightX}" y="${roleY + idx * 27}" class="txt-bold" font-size="18.5" fill="${theme.text}">${escapeXml(line)}</text>`
    )
    .join('');

  const body = [
    // Subtle frame around portrait
    `<rect x="${pX - 8}" y="${pY - 8}" width="355" height="355" rx="12" fill="none" stroke="${theme.border}" stroke-width="1.2"/>`,
    `<g>${portraitRects.join('')}</g>`,
    // Eyebrow & palette swatch
    `<g>`,
    renderHeaderBadge(rightX, 45, theme),
    `<text x="${rightX + 24}" y="57" class="txt-bold" font-size="13.5" letter-spacing="0.06em" fill="${theme.secondary}">${escapeXml(eyebrow)}</text>`,
    swatchLegend,
    `</g>`,
    // Name grid
    `<g>${gridRects.join('')}</g>`,
    // Role & location
    `<g class="meta">`,
    roleSvg,
    pinSvg,
    `<text x="${rightX + 20}" y="${locY}" class="txt-reg" font-size="14.5" fill="${theme.secondary}">${escapeXml(locationText)}</text>`,
    `</g>`,
  ].join('\n');

  return wrapSvg({
    width: W,
    height: H,
    title: `${config.name} — ${config.role} (${config.location})`,
    regularText: locationText,
    boldText: `${eyebrow} ${roleLines.join(' ')}`,
    css,
    body,
    theme,
  });
}

/**
 * 2. ABOUT CARD (1280x286)
 * git log --graph panel with short deterministic hash, (HEAD -> main) on newest, branch line drawing down.
 */
export async function renderAboutCard(config, theme, mode) {
  const W = 1280;
  const commits = (config.about ?? []).slice(0, 6);
  const rowPitch = 46;
  const firstY = 104;
  const H = Math.max(240, firstY + (commits.length - 1) * rowPitch + 54);
  const sq = theme.squares;

  const lineX = 56;
  const lineY1 = firstY;
  const lineY2 = firstY + Math.max(0, commits.length - 1) * rowPitch;
  const lineLen = Math.max(1, lineY2 - lineY1);

  const headBadgeText = '(HEAD -> main)';
  const heading = 'ABOUT';
  const cmd = 'git log --graph --oneline';

  let regularChars = cmd;
  let boldChars = `${heading} ${headBadgeText}`;

  const rowsSvg = [];
  const delayCss = [];

  commits.forEach((entry, i) => {
    const y = firstY + i * rowPitch;
    const hash = shortHash(`${entry.message}|${entry.date}`);
    const isHead = i === 0;
    const msgX = isHead ? 308 : 162;
    const maxChars = isHead ? 68 : 84;
    const msg =
      entry.message.length > maxChars
        ? `${entry.message.slice(0, maxChars - 1).trimEnd()}…`
        : entry.message;
    const date = String(entry.date ?? '');

    boldChars += ` ${hash}`;
    regularChars += ` ${msg} ${date}`;

    delayCss.push(`.row${i}{animation-delay:${(0.18 + i * 0.34).toFixed(2)}s;}`);

    const nodeFill = isHead ? sq[3] : sq[2];
    const nodeStroke = isHead ? sq[4] : sq[3];

    const headPill = isHead
      ? [
          `<rect x="158" y="${y - 14}" width="136" height="24" rx="6" fill="${sq[0]}" stroke="${sq[3]}" stroke-width="1.2"/>`,
          `<text x="226" y="${y + 2}" text-anchor="middle" class="txt-bold" font-size="12" fill="${mode === 'light' ? sq[4] : sq[4]}">${escapeXml(headBadgeText)}</text>`,
        ].join('')
      : '';

    rowsSvg.push(
      [
        `<g class="row row${i}">`,
        `<rect x="${lineX - 7}" y="${y - 7}" width="14" height="14" rx="3.2" fill="${nodeFill}" stroke="${nodeStroke}" stroke-width="1.5"/>`,
        isHead
          ? `<rect x="${lineX - 3}" y="${y - 3}" width="6" height="6" rx="1.2" fill="${theme.card}"/>`
          : '',
        `<text x="84" y="${y + 5}" class="txt-bold" font-size="14" fill="${sq[3]}">${escapeXml(hash)}</text>`,
        headPill,
        `<text x="${msgX}" y="${y + 5}" class="txt-reg" font-size="14.5" fill="${theme.text}">${escapeXml(msg)}</text>`,
        `<text x="${W - 40}" y="${y + 5}" text-anchor="end" class="txt-reg" font-size="13" fill="${theme.secondary}">${escapeXml(date)}</text>`,
        `</g>`,
      ].join('')
    );
  });

  const css = [
    `.branch{stroke-dasharray:${lineLen};stroke-dashoffset:0;animation:drawBranch 12s cubic-bezier(.22,1,.36,1) infinite both;}`,
    `@keyframes drawBranch{`,
    `0%,2%{stroke-dashoffset:${lineLen};opacity:0.2;}`,
    `22%,84%{stroke-dashoffset:0;opacity:1;}`,
    `91%,100%{stroke-dashoffset:${lineLen};opacity:0.2;}`,
    `}`,
    `.row{animation:rowPop 12s cubic-bezier(.22,1,.36,1) infinite both;}`,
    `@keyframes rowPop{`,
    `0%{opacity:0;transform:translateX(-10px);}`,
    `6%,80%{opacity:1;transform:translateX(0);}`,
    `87%,100%{opacity:0;transform:translateX(-6px);}`,
    `}`,
    ...delayCss,
  ].join('\n');

  const body = [
    renderHeaderBadge(40, 34, theme),
    `<text x="64" y="46" class="txt-bold" font-size="14" letter-spacing="0.1em" fill="${theme.text}">${heading}</text>`,
    `<text x="${W - 40}" y="46" text-anchor="end" class="txt-reg" font-size="12.5" fill="${theme.secondary}">${escapeXml(cmd)}</text>`,
    `<line x1="40" y1="64" x2="${W - 40}" y2="64" stroke="${theme.border}" stroke-width="1"/>`,
    commits.length > 1
      ? `<line class="branch" x1="${lineX}" y1="${lineY1}" x2="${lineX}" y2="${lineY2}" stroke="${sq[3]}" stroke-width="2.6" stroke-linecap="square"/>`
      : '',
    rowsSvg.join('\n'),
  ].join('\n');

  return wrapSvg({
    width: W,
    height: H,
    title: `About ${config.name} — git log`,
    regularText: regularChars,
    boldText: boldChars,
    css,
    body,
    theme,
  });
}

/**
 * 3. STACK CARD (1280x344)
 * 8 square tiles per row, logo + name, flipping in one by one.
 */
export async function renderStackCard(config, theme) {
  const W = 1280;
  const tools = (config.stack ?? []).slice(0, 16);
  const cols = 8;
  const rows = Math.max(1, Math.ceil(tools.length / cols));
  const padX = 40;
  const gap = 16;
  const tileW = (W - padX * 2 - gap * (cols - 1)) / cols; // 136
  const tileH = 104;
  const startY = 84;
  const H = startY + rows * tileH + (rows - 1) * gap + 34;
  const sq = theme.squares;

  const heading = 'STACK';
  const countLabel = `${tools.length} tools`;
  let regularChars = countLabel;
  let boldChars = heading;

  const tilesSvg = [];
  const delayCss = [];

  tools.forEach((tool, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = padX + col * (tileW + gap);
    const y = startY + row * (tileH + gap);
    const iconSize = 32;
    const iconX = (x + (tileW - iconSize) / 2).toFixed(1);
    const iconY = (y + 20).toFixed(1);

    const name = tool.name ?? '';
    regularChars += ` ${name}`;
    const dotColor = sq[1 + (idx % 4)];

    delayCss.push(`.t${idx}{animation-delay:${(idx * 0.085).toFixed(3)}s;}`);

    tilesSvg.push(
      [
        `<g class="tile t${idx}">`,
        `<rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="12" fill="${sq[0]}" stroke="${theme.border}" stroke-width="1.2"/>`,
        `<rect x="${x + tileW - 14}" y="${y + 10}" width="5" height="5" rx="1.2" fill="${dotColor}"/>`,
        renderIconGroup(tool.icon ?? name, {
          x: iconX,
          y: iconY,
          size: iconSize,
          color: theme.text,
        }),
        `<text x="${x + tileW / 2}" y="${y + 82}" text-anchor="middle" class="txt-reg" font-size="12.5" fill="${theme.text}">${escapeXml(name)}</text>`,
        `</g>`,
      ].join('')
    );
  });

  const css = [
    `.tile{transform-box:fill-box;transform-origin:center;animation:flipTile 12s cubic-bezier(.22,1,.36,1) infinite both;}`,
    `@keyframes flipTile{`,
    `0%{opacity:0;transform:scaleX(0.05) scaleY(0.92);}`,
    `5%{opacity:1;transform:scaleX(1.04) scaleY(1);}`,
    `8%,80%{opacity:1;transform:scaleX(1) scaleY(1);}`,
    `86%,100%{opacity:0;transform:scaleX(0.05) scaleY(0.92);}`,
    `}`,
    ...delayCss,
  ].join('\n');

  const body = [
    renderHeaderBadge(40, 34, theme),
    `<text x="64" y="46" class="txt-bold" font-size="14" letter-spacing="0.1em" fill="${theme.text}">${heading}</text>`,
    `<text x="${W - 40}" y="46" text-anchor="end" class="txt-reg" font-size="12.5" fill="${theme.secondary}">${escapeXml(countLabel)}</text>`,
    `<line x1="40" y1="64" x2="${W - 40}" y2="64" stroke="${theme.border}" stroke-width="1"/>`,
    tilesSvg.join('\n'),
  ].join('\n');

  return wrapSvg({
    width: W,
    height: H,
    title: `Tech Stack (${tools.map((t) => t.name).join(', ')})`,
    regularText: regularChars,
    boldText: boldChars,
    css,
    body,
    theme,
  });
}

/**
 * 4. STATS CARD (630x356, half width)
 * Commits, PRs, Issues, Stars, Repos as log-scale towers of stacked blocks that drop in, with number on top.
 */
export async function renderStatsCard(githubData, theme) {
  const W = 630;
  const H = 356;
  const sq = theme.squares;
  const stats = githubData.stats ?? {};

  const metrics = [
    { label: 'Commits', value: stats.commits ?? 0 },
    { label: 'PRs', value: stats.prs ?? 0 },
    { label: 'Issues', value: stats.issues ?? 0 },
    { label: 'Stars', value: stats.stars ?? 0 },
    { label: 'Repos', value: stats.repos ?? 0 },
  ];

  const heading = 'STATS';
  const followersText = `${formatNumber(stats.followers ?? 0)} followers`;
  const samplePill = githubData.isSample ? renderSamplePill(W - 36, 46, theme) : null;

  let regularChars = `· ${followersText} ${samplePill?.text ?? ''}`;
  let boldChars = heading;

  const maxBlocks = 10;
  const blockW = 58;
  const blockH = 13;
  const blockGap = 4;
  const pitch = blockH + blockGap; // 17
  const baseY = 294;
  const colCenters = [95, 205, 315, 425, 535];

  const towersSvg = [];
  const delayCss = [];
  let delayId = 0;

  metrics.forEach((m, colIdx) => {
    const cx = colCenters[colIdx];
    const x = cx - blockW / 2;
    const val = Math.max(0, Number(m.value) || 0);
    const valStr = formatNumber(val);
    regularChars += ` ${m.label}`;
    boldChars += ` ${valStr}`;

    // Log scale so small numbers (1, 2, 5) still visibly stack blocks
    const blocks =
      val <= 0 ? 0 : Math.max(1, Math.min(maxBlocks, Math.round(Math.log10(val + 1) * 3.4)));

    // Faint ghost slot grid behind each tower so it reads as a square column
    for (let b = 0; b < maxBlocks; b++) {
      const by = baseY - (b + 1) * pitch + blockGap;
      towersSvg.push(
        `<rect x="${x}" y="${by}" width="${blockW}" height="${blockH}" rx="3" fill="${sq[0]}" opacity="0.55"/>`
      );
    }

    for (let b = 0; b < blocks; b++) {
      const by = baseY - (b + 1) * pitch + blockGap;
      const ratio = blocks === 1 ? 1 : b / (blocks - 1);
      const shadeIdx = Math.min(4, 1 + Math.floor(ratio * 3.99));
      const d = (colIdx * 0.22 + b * 0.065).toFixed(3);
      const cls = `bk${delayId++}`;
      delayCss.push(`.${cls}{animation-delay:${d}s;}`);

      towersSvg.push(
        `<rect class="blk ${cls}" x="${x}" y="${by}" width="${blockW}" height="${blockH}" rx="3" fill="${sq[shadeIdx]}"/>`
      );
    }

    const numY = baseY - Math.max(1, blocks) * pitch - 10;
    const numDelay = (colIdx * 0.22 + blocks * 0.065 + 0.08).toFixed(3);
    const numCls = `nm${colIdx}`;
    delayCss.push(`.${numCls}{animation-delay:${numDelay}s;}`);

    towersSvg.push(
      `<text class="num ${numCls} txt-bold" x="${cx}" y="${numY}" text-anchor="middle" font-size="16" fill="${theme.text}">${escapeXml(valStr)}</text>`,
      `<text x="${cx}" y="324" text-anchor="middle" class="txt-reg" font-size="12.5" fill="${theme.secondary}">${escapeXml(m.label)}</text>`
    );
  });

  const css = [
    `.blk{animation:dropBlock 11.5s cubic-bezier(.22,1,.36,1) infinite both;}`,
    `@keyframes dropBlock{`,
    `0%{opacity:0;transform:translateY(-22px);}`,
    `5%{opacity:1;transform:translateY(1px);}`,
    `7%,80%{opacity:1;transform:translateY(0);}`,
    `87%,100%{opacity:0;transform:translateY(8px);}`,
    `}`,
    `.num{animation:numPop 11.5s ease-out infinite both;}`,
    `@keyframes numPop{`,
    `0%{opacity:0;transform:translateY(-8px);}`,
    `5%,80%{opacity:1;transform:translateY(0);}`,
    `86%,100%{opacity:0;transform:translateY(-4px);}`,
    `}`,
    ...delayCss,
  ].join('\n');

  const body = [
    renderHeaderBadge(36, 34, theme),
    `<text x="60" y="46" class="txt-bold" font-size="14" letter-spacing="0.1em" fill="${theme.text}">${heading}</text>`,
    `<text x="128" y="46" class="txt-reg" font-size="12" fill="${theme.secondary}">${escapeXml(`· ${followersText}`)}</text>`,
    samplePill ? samplePill.svg : '',
    `<line x1="36" y1="64" x2="${W - 36}" y2="64" stroke="${theme.border}" stroke-width="1"/>`,
    `<line x1="36" y1="${baseY + 4}" x2="${W - 36}" y2="${baseY + 4}" stroke="${theme.border}" stroke-width="1.2"/>`,
    towersSvg.join('\n'),
  ].join('\n');

  return wrapSvg({
    width: W,
    height: H,
    title: `GitHub Stats — ${metrics.map((m) => `${m.label}: ${m.value}`).join(', ')}`,
    regularText: regularChars,
    boldText: boldChars,
    css,
    body,
    theme,
  });
}

/**
 * 5. LANGUAGES CARD (630x356, half width — matches Stats height!)
 * 10x10 grid where each square is 1%, filling in square by square, with a legend.
 */
export async function renderLanguagesCard(githubData, theme, mode) {
  const W = 630;
  const H = 356;
  const sq = theme.squares;
  const slices = allocateHundredSquares(githubData.languages ?? [], 5);

  const heading = 'LANGUAGES';
  const subLabel = '1 square = 1%';
  const samplePill = githubData.isSample ? renderSamplePill(W - 36, 46, theme) : null;

  // Harmonious distinct 6-swatch palette rooted in the red theme
  const sliceColors =
    mode === 'light'
      ? [sq[4], sq[3], sq[2], '#C86D3B', '#7B5B6B', '#B89B95']
      : [sq[4], sq[3], '#F28F6B', '#C95A7A', '#8E6274', '#5A3A3D'];

  let regularChars = `${subLabel} ${samplePill?.text ?? ''}`;
  let boldChars = heading;

  // Map 100 cells to slice index
  const cells = [];
  slices.forEach((slice, sIdx) => {
    for (let k = 0; k < slice.squares; k++) {
      cells.push(sIdx);
    }
  });
  while (cells.length < 100) cells.push(-1);

  const gridX = 38;
  const gridY = 88;
  const cellSize = 19;
  const cellGap = 4;
  const pitch = cellSize + cellGap; // 23 -> 226x226

  const gridRects = [];
  const delayCss = [];
  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const x = gridX + c * pitch;
    const y = gridY + r * pitch;
    const sIdx = cells[i];
    const fill = sIdx >= 0 ? sliceColors[sIdx % sliceColors.length] : sq[0];
    const bucket = Math.floor(i / 2); // 50 buckets
    gridRects.push(
      `<rect class="sq u${bucket}" x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="3.5" fill="${fill}"/>`
    );
  }
  for (let b = 0; b < 50; b++) {
    delayCss.push(`.u${b}{animation-delay:${(b * 0.036).toFixed(3)}s;}`);
  }

  // Right-side legend
  const legX = 302;
  const legStartY = 104;
  const legPitch = 36;
  const legendSvg = [];

  slices.forEach((slice, idx) => {
    const y = legStartY + idx * legPitch;
    const color = sliceColors[idx % sliceColors.length];
    const pctStr = `${slice.percent.toFixed(1)}%`;
    boldChars += ` ${slice.name}`;
    regularChars += ` ${pctStr}`;

    const d = (0.25 + idx * 0.16).toFixed(2);
    delayCss.push(`.l${idx}{animation-delay:${d}s;}`);

    legendSvg.push(
      [
        `<g class="leg l${idx}">`,
        `<rect x="${legX}" y="${y - 12}" width="14" height="14" rx="3.5" fill="${color}"/>`,
        `<text x="${legX + 24}" y="${y}" class="txt-bold" font-size="14" fill="${theme.text}">${escapeXml(slice.name)}</text>`,
        `<text x="${W - 38}" y="${y}" text-anchor="end" class="txt-reg" font-size="13.5" fill="${theme.secondary}">${escapeXml(pctStr)}</text>`,
        `</g>`,
      ].join('')
    );
  });

  const css = [
    `.sq{transform-box:fill-box;transform-origin:center;animation:sqPop 11.5s cubic-bezier(.22,1,.36,1) infinite both;}`,
    `@keyframes sqPop{`,
    `0%{opacity:0;transform:scale(.25);}`,
    `4%{opacity:1;transform:scale(1.08);}`,
    `7%,79%{opacity:1;transform:scale(1);}`,
    `86%,100%{opacity:0;transform:scale(.3);}`,
    `}`,
    `.leg{animation:legIn 11.5s ease-out infinite both;}`,
    `@keyframes legIn{`,
    `0%{opacity:0;transform:translateX(8px);}`,
    `6%,80%{opacity:1;transform:translateX(0);}`,
    `87%,100%{opacity:0;transform:translateX(4px);}`,
    `}`,
    ...delayCss,
  ].join('\n');

  const body = [
    renderHeaderBadge(36, 34, theme),
    `<text x="60" y="46" class="txt-bold" font-size="14" letter-spacing="0.1em" fill="${theme.text}">${heading}</text>`,
    samplePill
      ? samplePill.svg
      : `<text x="${W - 36}" y="46" text-anchor="end" class="txt-reg" font-size="12" fill="${theme.secondary}">${escapeXml(subLabel)}</text>`,
    `<line x1="36" y1="64" x2="${W - 36}" y2="64" stroke="${theme.border}" stroke-width="1"/>`,
    `<g>${gridRects.join('')}</g>`,
    legendSvg.join('\n'),
    `<text x="${gridX}" y="336" class="txt-reg" font-size="11.5" fill="${theme.secondary}">${escapeXml(subLabel)}</text>`,
  ].join('\n');

  return wrapSvg({
    width: W,
    height: H,
    title: `Top Languages — ${slices.map((s) => `${s.name} ${s.percent}%`).join(', ')}`,
    regularText: regularChars,
    boldText: boldChars,
    css,
    body,
    theme,
  });
}

/**
 * 6. STREAK CARD (1280x336)
 * Full year graph -> longest streak lights up one day at a time.
 * Beside it: total contributions, current streak, longest streak with dates.
 */
export async function renderStreakCard(githubData, theme, mode) {
  const W = 1280;
  const H = 336;
  const sq = theme.squares;
  const weeks = (githubData.calendar?.weeks ?? []).slice(-53);
  const streaks = computeStreaks(weeks);
  const longestIndexMap = new Map();
  streaks.longest.dates.forEach((d, idx) => longestIndexMap.set(d, idx));

  const heading = 'STREAK';
  const samplePill = githubData.isSample ? renderSamplePill(W - 40, 46, theme) : null;

  const gridX = 72;
  const gridY = 114;
  const cell = 11.4;
  const gap = 2.8;
  const pitch = cell + gap; // 14.2 -> 53*14.2 = 752.6 (ends at 824.6)

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthLabels = [];
  let lastMonth = -1;
  let lastLabelCol = -4;

  const dayRects = [];
  const streakRects = [];
  const delayCss = [];
  const weekBuckets = 26;

  for (let b = 0; b < weekBuckets; b++) {
    delayCss.push(`.w${b}{animation-delay:${(b * 0.048).toFixed(3)}s;}`);
  }

  const longestLen = Math.max(1, streaks.longest.dates.length);
  const streakStep = Math.min(0.11, 1.9 / longestLen);
  const hiFill = mode === 'light' ? sq[3] : sq[4];
  const hiStroke = mode === 'light' ? sq[4] : '#FFF1EE';

  let regularChars = `Mon Wed Fri Less More ${samplePill?.text ?? ''}`;
  let boldChars = heading;

  weeks.forEach((week, wIdx) => {
    const firstDay = week[0];
    if (firstDay?.date) {
      const m = Number(firstDay.date.slice(5, 7)) - 1;
      if (m !== lastMonth && wIdx - lastLabelCol >= 3) {
        const label = monthNames[m] ?? '';
        regularChars += label;
        monthLabels.push(
          `<text x="${(gridX + wIdx * pitch).toFixed(1)}" y="${gridY - 12}" class="txt-reg" font-size="11" fill="${theme.secondary}">${label}</text>`
        );
        lastMonth = m;
        lastLabelCol = wIdx;
      }
    }

    const bucket = Math.min(weekBuckets - 1, Math.floor((wIdx / Math.max(1, weeks.length - 1)) * weekBuckets));

    week.forEach((day) => {
      const wd = day.weekday ?? 0;
      const x = (gridX + wIdx * pitch).toFixed(1);
      const y = (gridY + wd * pitch).toFixed(1);
      const lvl = Math.max(0, Math.min(4, day.level ?? 0));

      dayRects.push(
        `<rect class="dy w${bucket}" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.4" fill="${sq[lvl]}"/>`
      );

      if (longestIndexMap.has(day.date)) {
        const sIdx = longestIndexMap.get(day.date);
        const cls = `sh${sIdx}`;
        const delay = (1.65 + sIdx * streakStep).toFixed(3);
        delayCss.push(`.${cls}{animation-delay:${delay}s;}`);
        streakRects.push(
          `<rect class="shi ${cls}" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.4" fill="${hiFill}" stroke="${hiStroke}" stroke-width="1.5"/>`
        );
      }
    });
  });

  // Stat cards on the right panel
  const totalVal = formatNumber(githubData.calendar?.totalContributions ?? streaks.total);
  const totalRange = formatDateRange(streaks.firstDate, streaks.lastDate, true);
  const curVal = `${streaks.current.length} ${streaks.current.length === 1 ? 'day' : 'days'}`;
  const curRange =
    streaks.current.length > 0
      ? formatDateRange(streaks.current.start, streaks.current.end, false)
      : 'No active streak';
  const longVal = `${streaks.longest.length} ${streaks.longest.length === 1 ? 'day' : 'days'}`;
  const longRange =
    streaks.longest.length > 0
      ? formatDateRange(streaks.longest.start, streaks.longest.end, false)
      : 'No streak yet';

  const statItems = [
    { label: 'TOTAL CONTRIBUTIONS', value: totalVal, range: totalRange, accent: false },
    { label: 'CURRENT STREAK', value: curVal, range: curRange, accent: false },
    { label: 'LONGEST STREAK', value: longVal, range: longRange, accent: true },
  ];

  const captionText =
    streaks.longest.length > 0
      ? `Longest streak highlighted (${longRange})`
      : 'Contribution calendar';
  regularChars += ` ${captionText}`;

  const panelX = 876;
  const panelW = W - panelX - 40; // 364
  const statBoxH = 68;
  const statGap = 12;
  const statStartY = 82;

  const statBlocksSvg = statItems
    .map((item, idx) => {
      const y = statStartY + idx * (statBoxH + statGap);
      boldChars += ` ${item.label} ${item.value}`;
      regularChars += ` ${item.range}`;
      delayCss.push(`.st${idx}{animation-delay:${(0.45 + idx * 0.25).toFixed(2)}s;}`);

      return [
        `<g class="st st${idx}">`,
        `<rect x="${panelX}" y="${y}" width="${panelW}" height="${statBoxH}" rx="10" fill="${sq[0]}" stroke="${item.accent ? sq[3] : theme.border}" stroke-width="${item.accent ? 1.5 : 1.1}"/>`,
        `<text x="${panelX + 16}" y="${y + 25}" class="txt-bold" font-size="11" letter-spacing="0.08em" fill="${theme.secondary}">${escapeXml(item.label)}</text>`,
        `<text x="${panelX + 16}" y="${y + 49}" class="txt-reg" font-size="12" fill="${theme.secondary}">${escapeXml(item.range)}</text>`,
        `<text x="${panelX + panelW - 16}" y="${y + 42}" text-anchor="end" class="txt-bold" font-size="22" fill="${item.accent ? (mode === 'light' ? sq[4] : sq[4]) : theme.text}">${escapeXml(item.value)}</text>`,
        `</g>`,
      ].join('');
    })
    .join('\n');

  const legendSquares = sq
    .map(
      (col, idx) =>
        `<rect x="${112 + idx * 16}" y="252" width="11" height="11" rx="2.4" fill="${col}"/>`
    )
    .join('');

  const css = [
    `.dy{transform-box:fill-box;transform-origin:center;animation:dayPop 13.5s cubic-bezier(.22,1,.36,1) infinite both;}`,
    `@keyframes dayPop{`,
    `0%{opacity:0;transform:scale(.3);}`,
    `4%,83%{opacity:1;transform:scale(1);}`,
    `89%,100%{opacity:0;transform:scale(.35);}`,
    `}`,
    `.shi{transform-box:fill-box;transform-origin:center;animation:streakLit 13.5s cubic-bezier(.22,1,.36,1) infinite both;}`,
    `@keyframes streakLit{`,
    `0%{opacity:0;transform:scale(.4);}`,
    `3%{opacity:1;transform:scale(1.3);}`,
    `6%,74%{opacity:1;transform:scale(1.06);}`,
    `82%,100%{opacity:0;transform:scale(.5);}`,
    `}`,
    `.st{animation:stPop 13.5s ease-out infinite both;}`,
    `@keyframes stPop{`,
    `0%{opacity:0;transform:translateX(10px);}`,
    `6%,82%{opacity:1;transform:translateX(0);}`,
    `89%,100%{opacity:0;transform:translateX(6px);}`,
    `}`,
    ...delayCss,
  ].join('\n');

  const body = [
    renderHeaderBadge(40, 34, theme),
    `<text x="64" y="46" class="txt-bold" font-size="14" letter-spacing="0.1em" fill="${theme.text}">${heading}</text>`,
    samplePill ? samplePill.svg : '',
    `<line x1="40" y1="64" x2="${W - 40}" y2="64" stroke="${theme.border}" stroke-width="1"/>`,
    // Weekday labels
    `<text x="40" y="${(gridY + 1 * pitch + 9).toFixed(1)}" class="txt-reg" font-size="10.5" fill="${theme.secondary}">Mon</text>`,
    `<text x="40" y="${(gridY + 3 * pitch + 9).toFixed(1)}" class="txt-reg" font-size="10.5" fill="${theme.secondary}">Wed</text>`,
    `<text x="40" y="${(gridY + 5 * pitch + 9).toFixed(1)}" class="txt-reg" font-size="10.5" fill="${theme.secondary}">Fri</text>`,
    // Month labels & calendar squares
    monthLabels.join(''),
    `<g>${dayRects.join('')}</g>`,
    `<g>${streakRects.join('')}</g>`,
    // Legend + longest streak caption under graph
    `<text x="72" y="262" class="txt-reg" font-size="11.5" fill="${theme.secondary}">Less</text>`,
    legendSquares,
    `<text x="198" y="262" class="txt-reg" font-size="11.5" fill="${theme.secondary}">More</text>`,
    `<rect x="72" y="286" width="11" height="11" rx="2.4" fill="${hiFill}" stroke="${hiStroke}" stroke-width="1.4"/>`,
    `<text x="92" y="296" class="txt-reg" font-size="12" fill="${theme.secondary}">${escapeXml(captionText)}</text>`,
    // Divider + right stat blocks
    `<line x1="850" y1="82" x2="850" y2="306" stroke="${theme.border}" stroke-width="1.2"/>`,
    statBlocksSvg,
  ].join('\n');

  return wrapSvg({
    width: W,
    height: H,
    title: `Contribution Streak — Total: ${totalVal}, Current: ${curVal}, Longest: ${longVal}`,
    regularText: regularChars,
    boldText: boldChars,
    css,
    body,
    theme,
  });
}

/**
 * 7a. PROJECTS HEADING CARD (1280x78)
 */
export async function renderProjectsHeadingCard(config, theme) {
  const W = 1280;
  const H = 78;
  const sq = theme.squares;
  const heading = 'PROJECTS';
  const count = (config.projects ?? []).length;
  const sub = `${count} featured repositories`;

  const barSquares = [];
  const delayCss = [];
  for (let i = 0; i < 12; i++) {
    const fill = sq[1 + (i % 4)];
    const x = W - 40 - (12 - i) * 14 + 4;
    delayCss.push(`.hb${i}{animation-delay:${(i * 0.06).toFixed(2)}s;}`);
    barSquares.push(
      `<rect class="hb hb${i}" x="${x}" y="34" width="10" height="10" rx="2.2" fill="${fill}"/>`
    );
  }

  const css = [
    `.hb{transform-box:fill-box;transform-origin:center;animation:hbPop 12s cubic-bezier(.22,1,.36,1) infinite both;}`,
    `@keyframes hbPop{`,
    `0%{opacity:0;transform:scale(.3);}`,
    `5%,82%{opacity:1;transform:scale(1);}`,
    `89%,100%{opacity:0;transform:scale(.3);}`,
    `}`,
    ...delayCss,
  ].join('\n');

  const body = [
    renderHeaderBadge(40, 32, theme),
    `<text x="64" y="44" class="txt-bold" font-size="14.5" letter-spacing="0.1em" fill="${theme.text}">${heading}</text>`,
    `<text x="176" y="44" class="txt-reg" font-size="12.5" fill="${theme.secondary}">${escapeXml(sub)}</text>`,
    barSquares.join(''),
  ].join('\n');

  return wrapSvg({
    width: W,
    height: H,
    title: `Projects — ${sub}`,
    regularText: sub,
    boldText: heading,
    css,
    body,
    theme,
  });
}

/**
 * 7b. PROJECT CARD (630x226, half width, clickable via <a href> in README)
 */
export async function renderProjectCard(project, index, theme) {
  const W = 630;
  const H = 226;
  const sq = theme.squares;

  const name = project.name ?? 'repository';
  const lang = project.language ?? 'Code';
  const tags = (project.tags ?? []).slice(0, 3);
  const descLines = wrapText(project.description ?? '', 56, 3);
  const langColor = LANGUAGE_DOT_COLORS[lang] ?? sq[3];

  let regularChars = `${descLines.join(' ')} ${tags.join(' ')}`;
  let boldChars = `${name} ${lang}`;

  // Top-right 3x2 decorative square matrix
  const cornerSquares = [];
  const delayCss = [];
  for (let i = 0; i < 6; i++) {
    const c = i % 3;
    const r = Math.floor(i / 3);
    const x = W - 76 + c * 14;
    const y = 28 + r * 14;
    const fill = sq[(index + i) % 4 + 1];
    delayCss.push(`.cs${i}{animation-delay:${(0.15 + i * 0.09).toFixed(2)}s;}`);
    cornerSquares.push(
      `<rect class="cs cs${i}" x="${x}" y="${y}" width="10" height="10" rx="2.2" fill="${fill}"/>`
    );
  }

  // Right-aligned tags along bottom row
  let tagCursor = W - 36;
  const tagsSvg = [];
  [...tags].reverse().forEach((tag, revIdx) => {
    const tagW = Math.max(46, Math.round(tag.length * 7.4 + 20));
    tagCursor -= tagW;
    const x = tagCursor;
    tagCursor -= 8;
    const tagIdx = tags.length - 1 - revIdx;
    delayCss.push(`.tg${tagIdx}{animation-delay:${(0.45 + tagIdx * 0.14).toFixed(2)}s;}`);
    tagsSvg.push(
      `<g class="tg tg${tagIdx}">` +
        `<rect x="${x}" y="170" width="${tagW}" height="24" rx="6" fill="${sq[0]}" stroke="${theme.border}" stroke-width="1.1"/>` +
        `<text x="${x + tagW / 2}" y="186" text-anchor="middle" class="txt-reg" font-size="11.5" fill="${theme.secondary}">${escapeXml(tag)}</text>` +
        `</g>`
    );
  });

  const descSvg = descLines
    .map(
      (line, i) =>
        `<text x="36" y="${96 + i * 22}" class="txt-reg" font-size="13.8" fill="${theme.secondary}">${escapeXml(line)}</text>`
    )
    .join('');

  // Staggered phase offset slightly per card (0..0.45s) while keeping 12s loop crisp
  const css = [
    `.cs{transform-box:fill-box;transform-origin:center;animation:csPop 12s cubic-bezier(.22,1,.36,1) infinite both;}`,
    `@keyframes csPop{`,
    `0%{opacity:0;transform:scale(.25);}`,
    `5%,81%{opacity:1;transform:scale(1);}`,
    `88%,100%{opacity:0;transform:scale(.3);}`,
    `}`,
    `.content{animation:cntIn 12s ease-out infinite both;}`,
    `@keyframes cntIn{`,
    `0%{opacity:0;transform:translateY(6px);}`,
    `7%,82%{opacity:1;transform:translateY(0);}`,
    `89%,100%{opacity:0;transform:translateY(4px);}`,
    `}`,
    `.tg{transform-box:fill-box;transform-origin:center;animation:tgPop 12s cubic-bezier(.22,1,.36,1) infinite both;}`,
    `@keyframes tgPop{`,
    `0%{opacity:0;transform:scale(.82);}`,
    `6%,80%{opacity:1;transform:scale(1);}`,
    `88%,100%{opacity:0;transform:scale(.85);}`,
    `}`,
    ...delayCss,
  ].join('\n');

  const body = [
    // Repo square icon + name
    `<rect x="36" y="34" width="16" height="16" rx="4" fill="${sq[3]}"/>`,
    `<rect x="41" y="39" width="6" height="6" rx="1.4" fill="${theme.card}"/>`,
    `<text x="64" y="48" class="txt-bold" font-size="19" fill="${theme.text}">${escapeXml(name)}</text>`,
    cornerSquares.join(''),
    `<line x1="36" y1="68" x2="${W - 36}" y2="68" stroke="${theme.border}" stroke-width="1"/>`,
    `<g class="content">`,
    descSvg,
    `</g>`,
    // Bottom bar: language square dot + tags
    `<rect x="36" y="177" width="11" height="11" rx="2.6" fill="${langColor}"/>`,
    `<text x="55" y="187" class="txt-bold" font-size="13" fill="${theme.text}">${escapeXml(lang)}</text>`,
    tagsSvg.join(''),
  ].join('\n');

  return wrapSvg({
    width: W,
    height: H,
    title: `${name} (${lang}) — ${project.description ?? ''}`,
    regularText: regularChars,
    boldText: boldChars,
    css,
    body,
    theme,
  });
}

/**
 * 8. LINK BUTTON CARD (305x98, 4 across at 23% each, clickable via <a href> in README)
 */
export async function renderLinkCard(link, index, theme) {
  const W = 305;
  const H = 98;
  const sq = theme.squares;

  const label = link.label ?? 'Link';
  const rawHandle = link.handle ?? '';
  const handle = rawHandle.length > 26 ? `${rawHandle.slice(0, 25)}…` : rawHandle;
  const handleFontSize = handle.length > 18 ? 10.5 : 12;

  const dots = [0, 1, 2].map((d) => {
    const y = 30 + d * 14;
    return `<rect class="ld d${d}" x="${W - 28}" y="${y}" width="8" height="8" rx="2" fill="${sq[1 + ((index + d) % 4)]}"/>`;
  });

  const css = [
    `.ico{transform-box:fill-box;transform-origin:center;animation:icoPop 11s cubic-bezier(.22,1,.36,1) infinite both;}`,
    `@keyframes icoPop{`,
    `0%{opacity:0;transform:scale(.5);}`,
    `7%,82%{opacity:1;transform:scale(1);}`,
    `89%,100%{opacity:0;transform:scale(.5);}`,
    `}`,
    `.ld{transform-box:fill-box;transform-origin:center;animation:ldPop 11s ease-out infinite both;}`,
    `.d0{animation-delay:0.15s;}.d1{animation-delay:0.30s;}.d2{animation-delay:0.45s;}`,
    `@keyframes ldPop{`,
    `0%{opacity:0;transform:scale(.3);}`,
    `7%,81%{opacity:1;transform:scale(1);}`,
    `89%,100%{opacity:0;transform:scale(.3);}`,
    `}`,
  ].join('\n');

  const body = [
    `<g class="ico">`,
    `<rect x="20" y="22" width="54" height="54" rx="12" fill="${sq[0]}" stroke="${theme.border}" stroke-width="1.2"/>`,
    renderIconGroup(link.icon ?? label, {
      x: 34,
      y: 36,
      size: 26,
      color: theme.text,
    }),
    `</g>`,
    `<text x="88" y="46" class="txt-bold" font-size="16.5" fill="${theme.text}">${escapeXml(label)}</text>`,
    `<text x="88" y="68" class="txt-reg" font-size="${handleFontSize}" fill="${theme.secondary}">${escapeXml(handle)}</text>`,
    dots.join(''),
  ].join('\n');

  return wrapSvg({
    width: W,
    height: H,
    title: `${label} — ${handle}`,
    regularText: handle,
    boldText: label,
    css,
    body,
    theme,
  });
}

/**
 * 9. FOOTER CARD (1280x104)
 * "git push origin main", a bar of squares filling up, then "Everything up-to-date".
 */
export async function renderFooterCard(theme) {
  const W = 1280;
  const H = 104;
  const sq = theme.squares;

  const promptChar = '$';
  const cmd = 'git push origin main';
  const doneText = 'Everything up-to-date';

  const count = 32;
  const startX = 324;
  const sqSize = 14;
  const gap = 5.5;
  const barY = 45;

  const baseRects = [];
  const fillRects = [];
  const delayCss = [];

  for (let i = 0; i < count; i++) {
    const x = (startX + i * (sqSize + gap)).toFixed(1);
    const shadeIdx = Math.min(4, 1 + Math.floor((i / (count - 1)) * 3.99));
    const d = (0.25 + i * 0.068).toFixed(3);
    delayCss.push(`.fb${i}{animation-delay:${d}s;}`);

    baseRects.push(
      `<rect x="${x}" y="${barY}" width="${sqSize}" height="${sqSize}" rx="3" fill="${sq[0]}"/>`
    );
    fillRects.push(
      `<rect class="fb fb${i}" x="${x}" y="${barY}" width="${sqSize}" height="${sqSize}" rx="3" fill="${sq[shadeIdx]}"/>`
    );
  }

  const doneDelay = (0.25 + count * 0.068 + 0.1).toFixed(3);

  const css = [
    `.fb{transform-box:fill-box;transform-origin:center;animation:fillSq 11s cubic-bezier(.22,1,.36,1) infinite both;}`,
    `@keyframes fillSq{`,
    `0%{opacity:0;transform:scale(.25);}`,
    `4%{opacity:1;transform:scale(1.12);}`,
    `7%,79%{opacity:1;transform:scale(1);}`,
    `86%,100%{opacity:0;transform:scale(.25);}`,
    `}`,
    `.done{animation:donePop 11s ease-out infinite both;animation-delay:${doneDelay}s;}`,
    `@keyframes donePop{`,
    `0%{opacity:0;transform:translateX(-8px);}`,
    `5%,76%{opacity:1;transform:translateX(0);}`,
    `84%,100%{opacity:0;transform:translateX(-4px);}`,
    `}`,
    ...delayCss,
  ].join('\n');

  const body = [
    `<text x="40" y="57" class="txt-bold" font-size="16" fill="${sq[3]}">${promptChar}</text>`,
    `<text x="58" y="57" class="txt-reg" font-size="15.5" fill="${theme.text}">${escapeXml(cmd)}</text>`,
    `<g>${baseRects.join('')}</g>`,
    `<g>${fillRects.join('')}</g>`,
    `<text class="done txt-bold" x="${W - 40}" y="57" text-anchor="end" font-size="15" fill="${sq[3]}">${escapeXml(doneText)}</text>`,
  ].join('\n');

  return wrapSvg({
    width: W,
    height: H,
    title: `${cmd} — ${doneText}`,
    regularText: cmd,
    boldText: `${promptChar} ${doneText}`,
    css,
    body,
    theme,
  });
}
