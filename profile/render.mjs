import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  renderAboutCard,
  renderFooterCard,
  renderHeaderCard,
  renderLanguagesCard,
  renderLinkCard,
  renderProjectCard,
  renderProjectsHeadingCard,
  renderStackCard,
  renderStatsCard,
  renderStreakCard,
} from './lib/cards.mjs';
import { buildPortraitGrid } from './lib/portrait.mjs';
import { buildSampleData } from './lib/sample-data.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_PATH = path.join(__dirname, 'data', 'github.json');
const CARDS_DIR = path.join(__dirname, 'cards');
const README_PATH = path.join(ROOT_DIR, 'README.md');

async function loadGithubData(username) {
  try {
    const raw = await fs.readFile(DATA_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...parsed, isSample: false };
  } catch {
    return buildSampleData(username);
  }
}

function escapeAttr(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function pictureTag(name, alt, width) {
  return [
    `<picture>`,
    `<source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg">`,
    `<source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg">`,
    `<img alt="${escapeAttr(alt)}" src="profile/cards/${name}-light.svg" width="${width}">`,
    `</picture>`,
  ].join('');
}

function buildReadme(config, githubData) {
  const projects = (config.projects ?? []).slice(0, 4);
  const links = (config.links ?? []).slice(0, 4);
  const sampleNote = githubData.isSample ? ' (Sample data)' : '';

  const lines = [
    `<p align="center">`,
    `  ${pictureTag('header', `${config.name} — ${config.role} in ${config.location}`, '100%')}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('about', `About ${config.name} presented as git log commits`, '100%')}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('stack', `Tech stack: ${(config.stack ?? []).map((t) => t.name).join(', ')}`, '100%')}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('stats', `GitHub stats for @${config.username}${sampleNote}`, '49%')}`,
    `  ${pictureTag('languages', `Top programming languages for @${config.username}${sampleNote}`, '49%')}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('streak', `Contribution graph and streak stats for @${config.username}${sampleNote}`, '100%')}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('projects-heading', `Featured projects by ${config.name}`, '100%')}`,
    `</p>`,
    ``,
  ];

  // Projects in pairs at 49%
  for (let i = 0; i < projects.length; i += 2) {
    const pair = projects.slice(i, i + 2);
    lines.push(`<p align="center">`);
    pair.forEach((proj, offset) => {
      const idx = i + offset + 1;
      const alt = `${proj.name} (${proj.language}) — ${proj.description}`;
      lines.push(
        `  <a href="${escapeAttr(proj.url)}">${pictureTag(`project-${idx}`, alt, '49%')}</a>`
      );
    });
    lines.push(`</p>`, ``);
  }

  // Links row at 23%
  if (links.length > 0) {
    lines.push(`<p align="center">`);
    links.forEach((link, idx) => {
      const alt = `${link.label}: ${link.handle}`;
      lines.push(
        `  <a href="${escapeAttr(link.url)}">${pictureTag(`link-${idx + 1}`, alt, '23%')}</a>`
      );
    });
    lines.push(`</p>`, ``);
  }

  lines.push(
    `<p align="center">`,
    `  ${pictureTag('footer', `git push origin main — Everything up-to-date`, '100%')}`,
    `</p>`,
    ``
  );

  return lines.join('\n');
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const githubData = await loadGithubData(config.username);
  const portraitGrid = await buildPortraitGrid(config.photo, ROOT_DIR);

  await fs.mkdir(CARDS_DIR, { recursive: true });

  const projects = (config.projects ?? []).slice(0, 4);
  const links = (config.links ?? []).slice(0, 4);

  const modes = ['light', 'dark'];
  let writtenCount = 0;

  for (const mode of modes) {
    const theme = config.colors[mode];
    const jobs = [
      ['header', () => renderHeaderCard(config, portraitGrid, theme, mode)],
      ['about', () => renderAboutCard(config, theme, mode)],
      ['stack', () => renderStackCard(config, theme)],
      ['stats', () => renderStatsCard(githubData, theme)],
      ['languages', () => renderLanguagesCard(githubData, theme, mode)],
      ['streak', () => renderStreakCard(githubData, theme, mode)],
      ['projects-heading', () => renderProjectsHeadingCard(config, theme)],
      ...projects.map((proj, idx) => [
        `project-${idx + 1}`,
        () => renderProjectCard(proj, idx, theme),
      ]),
      ...links.map((link, idx) => [`link-${idx + 1}`, () => renderLinkCard(link, idx, theme)]),
      ['footer', () => renderFooterCard(theme)],
    ];

    const results = await Promise.all(
      jobs.map(async ([name, fn]) => [name, await fn()])
    );

    for (const [name, svg] of results) {
      const outFile = path.join(CARDS_DIR, `${name}-${mode}.svg`);
      await fs.writeFile(outFile, `${svg}\n`, 'utf8');
      writtenCount += 1;
    }
  }

  const readme = buildReadme(config, githubData);
  await fs.writeFile(README_PATH, readme, 'utf8');

  console.log(
    `Rendered ${writtenCount} SVG cards into profile/cards/ and updated README.md (${githubData.isSample ? 'sample data' : 'live GitHub data'}).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
