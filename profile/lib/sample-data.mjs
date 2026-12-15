import { hashString, mulberry32 } from './utils.mjs';

/**
 * Deterministic sample data used ONLY when profile/data/github.json is absent.
 * Cards rendered from this data display a clear "Sample data" label.
 */
export function buildSampleData(username = 'codewithrabbi') {
  const rng = mulberry32(hashString(`sample:${username}:2026`));

  // Build 53 full weeks ending on 2026-12-15 (deterministic)
  const endDate = new Date('2026-12-15T00:00:00Z');
  const startDate = new Date(endDate);
  startDate.setUTCDate(endDate.getUTCDate() - 370);
  // Align start to Sunday
  startDate.setUTCDate(startDate.getUTCDate() - startDate.getUTCDay());

  const weeks = [];
  let cursor = new Date(startDate);
  let dayIdx = 0;
  let totalContributions = 0;

  while (cursor <= endDate) {
    const week = [];
    for (let wd = 0; wd < 7 && cursor <= endDate; wd++) {
      const iso = cursor.toISOString().slice(0, 10);
      // Craft an authentic 19-day longest streak in mid-year and a 6-day current streak at the end
      let count = 0;
      const daysFromEnd = Math.round((endDate - cursor) / 86400000);

      if (dayIdx >= 178 && dayIdx <= 196) {
        // 19-day longest streak
        count = 2 + Math.floor(rng() * 8);
      } else if (daysFromEnd >= 0 && daysFromEnd <= 5) {
        // 6-day current streak
        count = 1 + Math.floor(rng() * 6);
      } else if (dayIdx === 177 || dayIdx === 197 || daysFromEnd === 6) {
        count = 0;
      } else {
        const p = rng();
        if (p < 0.44) count = 0;
        else if (p < 0.72) count = 1 + Math.floor(rng() * 2);
        else if (p < 0.88) count = 3 + Math.floor(rng() * 3);
        else if (p < 0.96) count = 6 + Math.floor(rng() * 4);
        else count = 10 + Math.floor(rng() * 6);
      }

      const level =
        count === 0 ? 0 : count <= 2 ? 1 : count <= 5 ? 2 : count <= 9 ? 3 : 4;
      totalContributions += count;
      week.push({ date: iso, count, level, weekday: wd });

      cursor.setUTCDate(cursor.getUTCDate() + 1);
      dayIdx += 1;
    }
    weeks.push(week);
  }

  return {
    isSample: true,
    username,
    stats: {
      commits: 418,
      prs: 29,
      issues: 14,
      stars: 19,
      repos: 12,
      followers: 24,
    },
    languages: [
      { name: 'JavaScript', bytes: 382000, percent: 38.2, color: '#f1e05a' },
      { name: 'TypeScript', bytes: 241000, percent: 24.1, color: '#3178c6' },
      { name: 'PHP', bytes: 144000, percent: 14.4, color: '#4F5D95' },
      { name: 'CSS', bytes: 118000, percent: 11.8, color: '#663399' },
      { name: 'HTML', bytes: 71000, percent: 7.1, color: '#e34c26' },
      { name: 'Python', bytes: 44000, percent: 4.4, color: '#3572A5' },
    ],
    calendar: {
      totalContributions,
      weeks,
    },
  };
}
