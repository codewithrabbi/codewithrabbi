import * as simpleIcons from 'simple-icons';

// Build a lowercase slug -> icon map once for fast lookups
const SLUG_MAP = new Map();
for (const icon of Object.values(simpleIcons)) {
  if (icon && typeof icon === 'object' && icon.slug && icon.path) {
    SLUG_MAP.set(icon.slug.toLowerCase(), icon);
  }
}

const SLUG_ALIASES = {
  css3: 'css',
  js: 'javascript',
  ts: 'typescript',
  node: 'nodedotjs',
  nodejs: 'nodedotjs',
  tailwind: 'tailwindcss',
  cpp: 'cplusplus',
  nextjs: 'nextdotjs',
  postgres: 'postgresql',
};

const LINE_ICONS = {
  linkedin: `<rect x="3" y="3" width="18" height="18" rx="3.2"/><line x1="7.8" y1="10.5" x2="7.8" y2="16.5"/><circle cx="7.8" cy="7.4" r="0.9" fill="currentColor" stroke="none"/><path d="M11.6 16.5V10.5M11.6 12.6C11.6 11.1 12.8 10.3 14.1 10.3C15.5 10.3 16.4 11.2 16.4 12.9V16.5"/>`,
  email: `<rect x="2.8" y="5" width="18.4" height="14" rx="2.4"/><path d="M3.6 6.2L12 12.6L20.4 6.2"/>`,
  mail: `<rect x="2.8" y="5" width="18.4" height="14" rx="2.4"/><path d="M3.6 6.2L12 12.6L20.4 6.2"/>`,
  website: `<circle cx="12" cy="12" r="9"/><path d="M3.5 12H20.5M12 3C14.5 5.6 15.8 8.7 15.8 12C15.8 15.3 14.5 18.4 12 21C9.5 18.4 8.2 15.3 8.2 12C8.2 8.7 9.5 5.6 12 3Z"/>`,
  fallback: `<rect x="3" y="4" width="18" height="16" rx="2.6"/><path d="M7.5 9.5L10.5 12L7.5 14.5M12.5 14.5H16.5"/>`,
};

export function resolveIcon(rawSlug) {
  const normalized = String(rawSlug ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const slug = SLUG_ALIASES[normalized] ?? normalized;

  const si = SLUG_MAP.get(slug);
  if (si) {
    return {
      kind: 'fill',
      markup: `<path d="${si.path}"/>`,
    };
  }

  return {
    kind: 'stroke',
    markup: LINE_ICONS[slug] ?? LINE_ICONS.fallback,
  };
}

export function renderIconGroup(slug, { x, y, size, color }) {
  const icon = resolveIcon(slug);
  const scale = (size / 24).toFixed(4);
  if (icon.kind === 'fill') {
    return `<g transform="translate(${x},${y}) scale(${scale})" fill="${color}">${icon.markup}</g>`;
  }
  return `<g transform="translate(${x},${y}) scale(${scale})" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" color="${color}">${icon.markup}</g>`;
}
