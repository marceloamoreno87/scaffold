import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collect } from '../collect-delivery.mjs';

const date = '2026-12-01T00:00:00Z';
const pull = number => ({ number, created_at: date, updated_at: date, merged_at: date });
const run = id => ({ id, event: 'pull_request', pull_requests: [{ number: id }],
  head_sha: 'a'.repeat(40), conclusion: 'success' });
const report = fetch => collect('org/repo', 'main', '2026-12', fetch);

test('reads both second pages and separates missing coverage from failed runs', () => {
  const result = report(url => {
    const second = url.endsWith('&page=2');
    const ids = Array.from({ length: 100 }, (_, i) => i + 1);
    if (url.includes('/pulls?')) return second ? [pull(101), pull(102)] : ids.map(pull);
    return { workflow_runs: second ? [
      { ...run(101), conclusion: 'failure' },
      { ...run(102), pull_requests: [] },
      { ...run(103), pull_requests: [{ number: 1 }], head_sha: 'b'.repeat(40) },
      { ...run(104), pull_requests: [{ number: 2 }], conclusion: 'cancelled' },
    ] : ids.map(run) };
  });
  assert.equal(result.merged, 102);
  assert.deepEqual(result.harnessRuns, { successes: 101, failures: 1, excluded: 1,
    unlinkedAllMonths: 1, covered: 101, missing: 1, revised: 1,
    revisionRate: 1 / 101, failureRate: 1 / 102 });
});

test('missing runs leave rates unknown and exclude closed unmerged PRs', () => {
  const result = report(url => url.includes('/pulls?') ?
    [pull(1), { ...pull(2), merged_at: null }] : { workflow_runs: [] });
  assert.equal(result.merged, 1);
  assert.equal(result.harnessRuns.failureRate, null);
  assert.equal(result.harnessRuns.revisionRate, null);
});

test('fails on API errors, repeated runs and malformed pages', () => {
  assert.throws(() => report(() => { throw new Error('denied'); }), /denied/);
  assert.throws(() => report(() => ({})), /page/);
  assert.throws(() => report(url => url.includes('/pulls?') ? [pull(1)] :
    { workflow_runs: [run(1), run(1)] }), /repeated/);
});

const before = '2026-11-30T23:59:59Z';
const final = { ...pull(1), created_at: '2026-11-01T00:00:00Z', head: { sha: 'a'.repeat(40) } };
const check = (id, overrides = {}) => ({
  ...run(id), pull_requests: [{ number: 1 }], updated_at: before, status: 'completed', ...overrides,
});
const summary = runs => report(url => url.includes('/pulls?') ? [final] : { workflow_runs: runs }).finalHead;

test('only confirms a successful completed run on the final head before merge', () => {
  assert.deepEqual(summary([check(1)]), { confirmed: 1, unconfirmed: [], rate: 1 });
  for (const overrides of [
    { head_sha: 'b'.repeat(40) }, { status: 'in_progress' }, { updated_at: date },
    { updated_at: '2026-12-02T00:00:00Z' }, { updated_at: '2026-10-01T00:00:00Z' }, { updated_at: undefined }, { conclusion: 'cancelled' },
  ]) {
    assert.deepEqual(summary([check(1, overrides)]), { confirmed: 0, unconfirmed: [1], rate: 0 });
  }
});

test('uses the latest pre-merge result independently of page order and fails closed on ties', () => {
  const fail = check(2, { conclusion: 'failure' });
  const earlier = check(1, { updated_at: '2026-11-30T23:59:58Z' });
  for (const rows of [[earlier, fail], [fail, earlier], [check(1), fail], [fail, check(1)]]) {
    assert.equal(summary(rows).confirmed, 0);
  }
  assert.equal(summary([earlier, check(2, { conclusion: 'failure', updated_at: date })]).confirmed, 1);
});

test('reports no rate for an empty cohort', () => {
  assert.equal(report(url => url.includes('/pulls?') ? [] : { workflow_runs: [] }).finalHead.rate, null);
});

test('matches an unlinked run only by unique head during PR lifetime', () => {
  const unlinked = check(1, { pull_requests: [], created_at: before });
  const result = report(url => url.includes('/pulls?') ? [final] : { workflow_runs: [unlinked] });
  assert.equal(result.associations.inferred, 1);
  assert.equal(result.harnessRuns.covered, 1);
  assert.equal(result.finalHead.confirmed, 1);
  for (const change of [
    { created_at: '2026-10-31T00:00:00Z' }, { created_at: '2027-01-01T00:00:00Z' },
    { pull_requests: [{ number: 2 }] }, { pull_requests: [{ number: 1 }, { number: 2 }] },
    { head_sha: 'b'.repeat(40) },
  ]) assert.equal(summary([{ ...unlinked, ...change }]).confirmed, 0);
  const ambiguous = report(url => url.includes('/pulls?') ?
    [final, { ...final, number: 2 }] : { workflow_runs: [unlinked] });
  assert.equal(ambiguous.harnessRuns.covered, 0);
});
