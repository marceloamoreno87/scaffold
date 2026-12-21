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
