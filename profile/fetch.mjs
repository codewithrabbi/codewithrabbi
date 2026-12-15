import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_DIR = path.join(__dirname, 'data');
const OUT_PATH = path.join(DATA_DIR, 'github.json');

const PROFILE_QUERY = `
query ProfileOverview($login: String!) {
  user(login: $login) {
    login
    followers {
      totalCount
    }
    repositories(
      ownerAffiliations: OWNER
      privacy: PUBLIC
      isFork: false
      first: 100
      orderBy: { field: UPDATED_AT, direction: DESC }
    ) {
      totalCount
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        name
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
    pullRequests {
      totalCount
    }
    issues {
      totalCount
    }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
            weekday
          }
        }
      }
    }
  }
}
`;

const REPOS_PAGE_QUERY = `
query ProfileReposPage($login: String!, $cursor: String!) {
  user(login: $login) {
    repositories(
      ownerAffiliations: OWNER
      privacy: PUBLIC
      isFork: false
      first: 100
      after: $cursor
      orderBy: { field: UPDATED_AT, direction: DESC }
    ) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        name
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
  }
}
`;

const LEVEL_MAP = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

async function graphql(token, username, query, variables) {
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': `${username}-profile-cards`,
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`GitHub GraphQL HTTP ${response.status}: ${body.slice(0, 300)}`);
  }

  const json = await response.json();
  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL errors: ${json.errors.map((e) => e.message).join('; ')}`);
  }

  return json.data;
}

async function main() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.log(
      'No GITHUB_TOKEN found in environment. Skipping GitHub GraphQL fetch (renderer will use sample data).'
    );
    return;
  }

  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const username = config.username;
  if (!username) {
    throw new Error('Missing "username" in profile/config.json');
  }

  console.log(`Fetching GitHub GraphQL data for @${username}...`);
  const data = await graphql(token, username, PROFILE_QUERY, { login: username });
  const user = data?.user;
  if (!user) {
    throw new Error(`GitHub user "${username}" not found.`);
  }

  const allRepos = [...(user.repositories?.nodes ?? [])];
  let pageInfo = user.repositories?.pageInfo;
  while (pageInfo?.hasNextPage && pageInfo.endCursor) {
    const nextData = await graphql(token, username, REPOS_PAGE_QUERY, {
      login: username,
      cursor: pageInfo.endCursor,
    });
    const page = nextData?.user?.repositories;
    allRepos.push(...(page?.nodes ?? []));
    pageInfo = page?.pageInfo;
  }

  let stars = 0;
  const languageTotals = new Map();

  for (const repo of allRepos) {
    stars += repo.stargazerCount ?? 0;
    for (const edge of repo.languages?.edges ?? []) {
      const name = edge.node?.name;
      if (!name || !edge.size) continue;
      const prev = languageTotals.get(name) ?? {
        name,
        bytes: 0,
        color: edge.node?.color ?? null,
      };
      prev.bytes += edge.size;
      if (!prev.color && edge.node?.color) prev.color = edge.node.color;
      languageTotals.set(name, prev);
    }
  }

  const totalBytes = [...languageTotals.values()].reduce((sum, item) => sum + item.bytes, 0);
  const languages = [...languageTotals.values()]
    .sort((a, b) => b.bytes - a.bytes)
    .map((item) => ({
      name: item.name,
      bytes: item.bytes,
      percent: totalBytes > 0 ? Number(((item.bytes / totalBytes) * 100).toFixed(2)) : 0,
      color: item.color,
    }));

  const contrib = user.contributionsCollection;
  const calendarWeeks = (contrib.contributionCalendar?.weeks ?? []).map((week) =>
    (week.contributionDays ?? []).map((day) => ({
      date: day.date,
      count: day.contributionCount,
      level: LEVEL_MAP[day.contributionLevel] ?? 0,
      weekday: day.weekday,
    }))
  );

  const payload = {
    fetchedAt: new Date().toISOString(),
    username: user.login,
    stats: {
      commits:
        (contrib.totalCommitContributions ?? 0) + (contrib.restrictedContributionsCount ?? 0),
      prs: Math.max(user.pullRequests?.totalCount ?? 0, contrib.totalPullRequestContributions ?? 0),
      issues: Math.max(user.issues?.totalCount ?? 0, contrib.totalIssueContributions ?? 0),
      stars,
      repos: user.repositories?.totalCount ?? allRepos.length,
      followers: user.followers?.totalCount ?? 0,
    },
    languages,
    calendar: {
      totalContributions: contrib.contributionCalendar?.totalContributions ?? 0,
      weeks: calendarWeeks,
    },
  };

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(OUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(
    `Saved GitHub data to ${path.relative(process.cwd(), OUT_PATH)} (${payload.calendar.totalContributions} contributions, ${payload.stats.repos} repos, ${languages.length} languages).`
  );
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
