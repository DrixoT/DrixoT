// Run: node --test scripts/refresh-profile.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildProfile, splice } from './refresh-profile.mjs';
import { quietStretch, renderCard, renderHero, summarize } from './profile-card.mjs';

const now = new Date('2026-12-01T12:00:00Z');
const push = (repo, created_at = '2026-11-30T06:29:45Z') => ({ type: 'PushEvent', public: true, repo: { name: repo }, created_at });
const publicRepo = (full_name) => ({ private: false, visibility: 'public', full_name });
const day = (date, contributionCount) => ({ date, contributionCount });
const calendar = [
  [day('2026-11-15', 0), day('2026-11-16', 2), day('2026-11-17', 5), day('2026-11-18', 0), day('2026-11-19', 1), day('2026-11-20', 4), day('2026-11-21', 3)],
  [day('2026-11-22', 9), day('2026-11-23', 0), day('2026-11-24', 0), day('2026-11-25', 6), day('2026-11-26', 7), day('2026-11-27', 8), day('2026-11-28', 0)],
  [day('2026-11-29', 2), day('2026-11-30', 3), day('2026-12-01', 0)],
];
const gql = { data: { user: {
  repositories: { totalCount: 12 },
  contributionsCollection: { restrictedContributionsCount: 3809, contributionCalendar: { totalContributions: 3896, weeks: calendar.map((contributionDays) => ({ contributionDays })) } },
} } };

// repos: name -> REST body, or a status number. events: array, or a status number.
const fake = ({ events = [], moreEvents, repos = {}, graphql = gql } = {}) => async (url) => {
  const { pathname: path, searchParams } = new URL(url);
  const reply = (v, headers = {}) => (typeof v === 'number'
    ? { ok: false, status: v }
    : { ok: true, status: 200, headers: new Headers(headers), json: async () => v });
  if (path === '/graphql') return reply(graphql);
  if (path.startsWith('/users/')) {
    return searchParams.get('page') === '2' ? reply(moreEvents)
      : reply(events, moreEvents ? { link: '<https://api.github.com/users/DrixoT/events/public?page=2>; rel="next"' } : {});
  }
  return reply(repos[path.slice('/repos/'.length)] ?? 404);
};
const run = async (opts) => (await buildProfile({ login: 'DrixoT', token: 't', now, fetchFn: fake(opts) })).section;

test('spotlights the newest verified public repo and skips the profile repo', async () => {
  const out = await run({
    events: [push('DrixoT/DrixoT'), push('DrixoT/RescueMate')],
    repos: { 'DrixoT/RescueMate': publicRepo('DrixoT/RescueMate') },
  });
  assert.match(out, /^<picture>\n  <source media="\(max-width: 600px\)" srcset="\.\/assets\/profile-narrow\.svg">\n/);
  assert.match(out, /<img src="\.\/assets\/profile\.svg" width="100%" alt="DrixoT\. 3,896 contributions in the last year, 3,809 of them in private repositories\. /);
  assert.match(out, /\*\*12\*\* public repositories/);
  assert.match(out, /\[RescueMate\]\(https:\/\/github.com\/DrixoT\/RescueMate\) \(Nov 30, 2026\)/);
});

test('rejects private events and repos that are now internal or gone, then falls through', async () => {
  const out = await run({
    events: [{ ...push('DrixoT/hidden'), public: false }, push('DrixoT/internal'), push('DrixoT/deleted'), push('DrixoT/open')],
    repos: {
      'DrixoT/hidden': publicRepo('DrixoT/hidden'),
      'DrixoT/internal': { ...publicRepo('DrixoT/internal'), visibility: 'internal' },
      'DrixoT/open': publicRepo('DrixoT/open'),
    },
  });
  assert.doesNotMatch(out, /hidden|internal|deleted/);
  assert.match(out, /DrixoT\/open/);
});

test('continues to the next page of public events when needed', async () => {
  const out = await run({
    events: [push('DrixoT/DrixoT')],
    moreEvents: [push('DrixoT/RescueMate')],
    repos: { 'DrixoT/RescueMate': publicRepo('DrixoT/RescueMate') },
  });
  assert.match(out, /\[RescueMate\]/);
});

test('stale, empty and private-only feeds give the plain empty state', async () => {
  const empty = /no public pushes or pull requests in the past 30 days/;
  assert.match(await run({ events: [] }), empty);
  assert.match(await run({ events: [push('DrixoT/old', '2026-09-01T00:00:00Z')] }), empty);
  const hidden = await run({ events: [push('DrixoT/hidden')], repos: { 'DrixoT/hidden': { private: true, full_name: 'DrixoT/hidden' } } });
  assert.match(hidden, empty);
  assert.doesNotMatch(hidden, /hidden/);
});

test('API failures throw without leaking repo names', async () => {
  await assert.rejects(run({ events: 503 }), /events request failed \(503\)/);
  await assert.rejects(run({ events: [push('DrixoT/secret')], repos: { 'DrixoT/secret': 500 } }), (e) => !/secret/.test(e.message));
  await assert.rejects(run({ graphql: { errors: [{}] } }), /no user data/);
  const badDay = structuredClone(gql);
  badDay.data.user.contributionsCollection.contributionCalendar.weeks[0].contributionDays[0].date = '<script>';
  await assert.rejects(run({ graphql: badDay }), /unexpected calendar/);
});

test('splice replaces only the marked block', () => {
  const md = 'a\n<!-- profile:start -->\nold\n<!-- profile:end -->\nz';
  assert.equal(splice(md, 'new'), 'a\n<!-- profile:start -->\nnew\n<!-- profile:end -->\nz');
  assert.throws(() => splice('no markers', 'x'), /markers missing/);
});

test('streaks skip an unfinished today and find the longest run', () => {
  const weeks = calendar.map((w) => w.map((d) => ({ date: d.date, count: d.contributionCount })));
  const s = summarize(weeks);
  assert.equal(s.current, 2);
  assert.equal(s.longest, 4);
  assert.deepEqual(s.best, { date: '2026-11-22', count: 9 });
  assert.equal(summarize([[{ date: '2026-12-01', count: 0 }]]).current, 0);
});

test('quiet stretch counts whole months under a tenth of the busiest', () => {
  const days = [];
  for (let m = 0; m < 12; m += 1) {
    for (let d = 1; d <= 28; d += 1) days.push({ date: `2026-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`, count: m >= 2 && m <= 6 ? 0 : 5 });
  }
  assert.equal(quietStretch(days).length, 5);
  assert.equal(quietStretch(days.map((d) => ({ ...d, count: 5 }))), null);
  assert.equal(quietStretch(days.map((d) => ({ ...d, count: 0 }))), null);
});

test('images keep finished states without animation and handle a quiet year', async () => {
  const { wide, narrow } = await buildProfile({ login: 'DrixoT', token: 't', now, fetchFn: fake() });
  for (const svg of [wide, narrow]) {
    assert.match(svg, /prefers-reduced-motion: reduce/);
    assert.match(svg, /went into private repos\./);
    assert.match(svg, /CONTENTS REDACTED/);
  }
  assert.ok(/LAST 11 DAYS/.test(wide) && /LAST 8 DAYS/.test(narrow));
  const quiet = renderCard({ total: 0, privateCount: 0, weeks: [[{ date: '2026-12-01', count: 0 }]] });
  assert.match(quiet, /every one of them in public/);
  assert.match(quiet, /not yet/);
  assert.doesNotMatch(quiet, /Longest streak|in one day|NaN|undefined/);
});

test('hero rests on its denoised frame', () => {
  for (const svg of [renderHero(), renderHero('narrow')]) {
    assert.match(svg, /prefers-reduced-motion: reduce/);
    assert.match(svg, /Building Meaningful Apps</);
    assert.match(svg, /T=<\/text>.*>0000<\/text>/s);
    assert.match(svg, /\.out\{opacity:0;/);
  }
});
