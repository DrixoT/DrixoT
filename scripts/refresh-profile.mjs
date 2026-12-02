// Rebuilds the profile images (assets/profile.svg, assets/profile-narrow.svg) and the block between the
// profile markers in README.md from live GitHub data. Every API failure throws before any file is touched,
// so the last good snapshot stays. Output is the public contribution calendar, aggregate counts and one public repo.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cardAlt, esc, renderCard, renderHero } from './profile-card.mjs';

const STALE_DAYS = 30;
const MARKERS = ['<!-- profile:start -->', '<!-- profile:end -->'];
const REPO_NAME = /^[\w.-]+\/[\w.-]+$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const QUERY = `query($login: String!) { user(login: $login) {
  repositories(privacy: PUBLIC, ownerAffiliations: [OWNER]) { totalCount }
  contributionsCollection { restrictedContributionsCount contributionCalendar {
    totalContributions weeks { contributionDays { date contributionCount } }
  } }
} }`;

// Error text never carries a URL or repo name: CI logs are public.
async function call({ fetchFn, token }, label, path, { body, allow = [] } = {}) {
  const res = await fetchFn(`https://api.github.com${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'content-type': 'application/json',
      'user-agent': 'profile-refresh',
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok && !allow.includes(res.status)) throw new Error(`GitHub ${label} request failed (${res.status})`);
  return { status: res.status, headers: res.headers, json: res.ok ? await res.json() : null };
}

// Newest public push or meaningful PR event outside the profile repo, re-checked as public.
async function latestPublic(ctx, login, now) {
  const own = `${login}/${login}`.toLowerCase();
  const cutoff = now.getTime() - STALE_DAYS * 864e5;
  const rejected = new Set();
  for (let page = 1; ; page += 1) {
    const { json: events, headers } = await call(ctx, 'events', `/users/${login}/events/public?per_page=100&page=${page}`);
    for (const e of events) {
      const p = e.payload ?? {};
      const meaningful =
        e.type === 'PushEvent' ||
        (e.type === 'PullRequestEvent' &&
          (['opened', 'reopened'].includes(p.action) || (p.action === 'closed' && p.pull_request?.merged)));
      const name = e.repo?.name ?? '';
      const when = Date.parse(e.created_at);
      if (when < cutoff) return null; // events come newest first, so nothing later can qualify
      if (e.public !== true || !meaningful || !REPO_NAME.test(name) || name.toLowerCase() === own) continue;
      if (!(when >= cutoff) || rejected.has(name)) continue;
      const { status, json: repo } = await call(ctx, 'repository', `/repos/${name}`, { allow: [404] });
      if (status === 404 || repo.visibility !== 'public' || repo.private !== false || !REPO_NAME.test(repo.full_name ?? '')) {
        rejected.add(name);
        continue;
      }
      return { name: repo.full_name, date: new Date(when) };
    }
    if (!headers.get('link')?.includes('rel="next"')) return null;
  }
}

export async function buildProfile({ login, token, fetchFn = fetch, now = new Date() }) {
  if (!token) throw new Error('GITHUB_TOKEN is not set');
  const ctx = { fetchFn, token };
  const { json } = await call(ctx, 'graphql', '/graphql', { body: { query: QUERY, variables: { login } } });
  const user = json.data?.user;
  if (json.errors || !user) throw new Error('GitHub graphql returned no user data');
  const total = user.contributionsCollection.contributionCalendar.totalContributions;
  const anon = user.contributionsCollection.restrictedContributionsCount;
  const repos = user.repositories.totalCount;
  if (![total, anon, repos].every(Number.isInteger)) throw new Error('GitHub graphql returned unexpected counts');
  const weeks = (user.contributionsCollection.contributionCalendar.weeks ?? []).map((w) =>
    (w.contributionDays ?? []).map((d) => ({ date: d.date, count: d.contributionCount })),
  );
  const days = weeks.flat();
  if (!days.length || !days.every((d) => DAY.test(d.date) && Number.isInteger(d.count) && d.count >= 0)) {
    throw new Error('GitHub graphql returned an unexpected calendar');
  }
  const latest = await latestPublic(ctx, login, now);
  const n = (x) => x.toLocaleString('en-US');
  const date = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const latestName = latest?.name.toLowerCase().startsWith(`${login.toLowerCase()}/`)
    ? latest.name.split('/')[1]
    : latest?.name;
  const data = { login, total, privateCount: anon, weeks };
  const section = [
    '<picture>',
    '  <source media="(max-width: 600px)" srcset="./assets/profile-narrow.svg">',
    `  <img src="./assets/profile.svg" width="100%" alt="${esc(cardAlt(data))}">`,
    '</picture>',
    '',
    `**${n(repos)}** public ${repos === 1 ? 'repository' : 'repositories'} · ` +
      (latest
        ? `latest public work in [${latestName}](https://github.com/${latest.name}) (${date(latest.date)})`
        : `no public pushes or pull requests in the past ${STALE_DAYS} days`),
  ].join('\n');
  return { section, wide: renderCard(data), narrow: renderCard({ ...data, layout: 'narrow' }) };
}

export function splice(readme, section) {
  const [open, close] = MARKERS;
  const i = readme.indexOf(open);
  const j = readme.indexOf(close);
  if (i < 0 || j < i) throw new Error('profile markers missing from README.md');
  return `${readme.slice(0, i + open.length)}\n${section}\n${readme.slice(j)}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const file = new URL('../README.md', import.meta.url);
    const login = process.env.GITHUB_REPOSITORY_OWNER || 'DrixoT';
    const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
    const before = readFileSync(file, 'utf8');
    const { section, wide, narrow } = await buildProfile({ login, token });
    const after = splice(before, section);
    // Everything is rendered before the first write, and the README goes last.
    const outputs = { 'hero.svg': renderHero(), 'hero-narrow.svg': renderHero('narrow'), 'profile.svg': wide, 'profile-narrow.svg': narrow };
    for (const [name, svg] of Object.entries(outputs)) writeFileSync(new URL(`../assets/${name}`, import.meta.url), svg);
    if (after !== before) writeFileSync(file, after);
    console.log('Profile refreshed');
  } catch (err) {
    console.error(`Refresh failed: ${err.message}`);
    process.exit(1);
  }
}
