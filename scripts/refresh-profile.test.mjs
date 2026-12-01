// Run: node --test scripts/refresh-profile.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSection, splice } from './refresh-profile.mjs';

const now = new Date('2026-12-01T12:00:00Z');
const push = (repo, created_at = '2026-11-30T06:29:45Z') => ({ type: 'PushEvent', repo: { name: repo }, created_at, payload: {} });
const gql = { data: { user: { repositories: { totalCount: 12 }, contributionsCollection: { restrictedContributionsCount: 3809, contributionCalendar: { totalContributions: 3896 } } } } };

// repos: name -> REST body, or a status number. events: array, or a status number.
const fake = ({ events = [], repos = {}, graphql = gql } = {}) => async (url) => {
  const path = new URL(url).pathname;
  const reply = (v) => (typeof v === 'number' ? { ok: false, status: v } : { ok: true, status: 200, json: async () => v });
  if (path === '/graphql') return reply(graphql);
  if (path.startsWith('/users/')) return reply(events);
  return reply(repos[path.slice('/repos/'.length)] ?? 404);
};
const run = (opts) => buildSection({ login: 'DrixoT', token: 't', now, fetchFn: fake(opts) });

test('spotlights the newest verified public repo and skips the profile repo', async () => {
  const out = await run({
    events: [push('DrixoT/DrixoT'), push('DrixoT/RescueMate')],
    repos: { 'DrixoT/RescueMate': { private: false, full_name: 'DrixoT/RescueMate' } },
  });
  assert.match(out, /\*\*3,896\*\* contributions in the last year, \*\*3,809\*\* of them anonymous private contributions/);
  assert.match(out, /\*\*12\*\* public repositories/);
  assert.match(out, /\[DrixoT\/RescueMate\]\(https:\/\/github.com\/DrixoT\/RescueMate\) on Nov 30, 2026/);
});

test('rejects repos that are now private or gone, then falls through', async () => {
  const out = await run({
    events: [push('DrixoT/hidden'), push('DrixoT/deleted'), push('DrixoT/open')],
    repos: {
      'DrixoT/hidden': { private: true, full_name: 'DrixoT/hidden' },
      'DrixoT/open': { private: false, full_name: 'DrixoT/open' },
    },
  });
  assert.doesNotMatch(out, /hidden|deleted/);
  assert.match(out, /DrixoT\/open/);
});

test('stale, empty and private-only feeds give the plain empty state', async () => {
  const empty = /No public activity in the last 30 days/;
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
});

test('splice replaces only the marked block', () => {
  const md = 'a\n<!-- profile:start -->\nold\n<!-- profile:end -->\nz';
  assert.equal(splice(md, 'new'), 'a\n<!-- profile:start -->\nnew\n<!-- profile:end -->\nz');
  assert.throws(() => splice('no markers', 'x'), /markers missing/);
});
