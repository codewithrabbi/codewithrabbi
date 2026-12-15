import crypto from 'node:crypto';

export function escapeXml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shortHash(text) {
  return crypto.createHash('sha1').update(String(text)).digest('hex').slice(0, 7);
}

export function hexToRgb(hex) {
  const clean = hex.replace('#', '').trim();
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex({ r, g, b }) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function mixHex(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  });
}

export function wrapText(text, maxChars, maxLines = 3) {
  const words = String(text ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return [''];

  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) {
        // Pack remaining words onto the final line with ellipsis if needed
        const rest = [current, ...words.slice(words.indexOf(word) + 1)].join(' ');
        if (rest.length > maxChars) {
          lines.push(`${rest.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`);
        } else {
          lines.push(rest);
        }
        return lines;
      }
    }
  }

  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

export function formatNumber(n) {
  return new Intl.NumberFormat('en-US').format(Math.round(Number(n) || 0));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDateShort(isoDate, includeYear = false) {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const mon = MONTHS[m - 1] ?? '';
  const day = String(d).padStart(2, '0');
  return includeYear ? `${mon} ${day}, ${y}` : `${mon} ${day}`;
}

export function formatDateRange(startIso, endIso, includeYear = false) {
  if (!startIso || !endIso) return 'No active days';
  if (startIso === endIso) return formatDateShort(startIso, includeYear);
  const startYear = startIso.slice(0, 4);
  const endYear = endIso.slice(0, 4);
  if (includeYear || startYear !== endYear) {
    return `${formatDateShort(startIso, true)} - ${formatDateShort(endIso, true)}`;
  }
  return `${formatDateShort(startIso, false)} - ${formatDateShort(endIso, false)}`;
}

export function computeStreaks(weeks) {
  const days = weeks
    .flat()
    .filter((d) => d && d.date)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (!days.length) {
    return {
      total: 0,
      firstDate: null,
      lastDate: null,
      longest: { length: 0, start: null, end: null, dates: [] },
      current: { length: 0, start: null, end: null },
    };
  }

  let total = 0;
  let longest = { length: 0, start: null, end: null, dates: [] };
  let runDates = [];

  for (const day of days) {
    total += day.count ?? 0;
    if ((day.count ?? 0) > 0) {
      runDates.push(day.date);
      if (runDates.length >= longest.length) {
        longest = {
          length: runDates.length,
          start: runDates[0],
          end: runDates[runDates.length - 1],
          dates: [...runDates],
        };
      }
    } else {
      runDates = [];
    }
  }

  // Current streak: allow today (last day) to be 0 if yesterday was active
  let idx = days.length - 1;
  if (idx >= 0 && (days[idx].count ?? 0) === 0 && idx > 0 && (days[idx - 1].count ?? 0) > 0) {
    idx -= 1;
  }

  let curStart = null;
  let curEnd = null;
  let curLen = 0;
  while (idx >= 0 && (days[idx].count ?? 0) > 0) {
    if (!curEnd) curEnd = days[idx].date;
    curStart = days[idx].date;
    curLen += 1;
    idx -= 1;
  }

  return {
    total,
    firstDate: days[0].date,
    lastDate: days[days.length - 1].date,
    longest,
    current: { length: curLen, start: curStart, end: curEnd },
  };
}

export function allocateHundredSquares(languages, maxSlices = 5) {
  if (!languages?.length) return [];
  const filtered = languages.filter((l) => (l.bytes ?? l.percent ?? 0) > 0);
  if (!filtered.length) return [];

  const total = filtered.reduce((s, l) => s + (l.bytes ?? l.percent), 0);
  const top = filtered.slice(0, maxSlices);
  const rest = filtered.slice(maxSlices);
  const slices = top.map((l) => ({
    name: l.name,
    raw: ((l.bytes ?? l.percent) / total) * 100,
  }));

  if (rest.length > 0) {
    const otherSum = rest.reduce((s, l) => s + (l.bytes ?? l.percent), 0);
    slices.push({
      name: 'Other',
      raw: (otherSum / total) * 100,
    });
  }

  // Largest remainder method so squares always sum to exactly 100
  const floors = slices.map((s) => Math.floor(s.raw));
  let remainder = 100 - floors.reduce((a, b) => a + b, 0);
  const order = slices
    .map((s, idx) => ({ idx, frac: s.raw - floors[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < remainder; i++) {
    floors[order[i % order.length].idx] += 1;
  }

  return slices
    .map((s, idx) => ({
      name: s.name,
      percent: Number(s.raw.toFixed(1)),
      squares: floors[idx],
    }))
    .filter((s) => s.squares > 0);
}
