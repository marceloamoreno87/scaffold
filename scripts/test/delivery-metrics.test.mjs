import assert from 'node:assert/strict';
import { test } from 'node:test';
import { metrics } from '../delivery-metrics.mjs';

const repo = 'org/repo';
const pull = { number: 1, created_at: '2026-11-30T23:59:00Z', merged_at: '2026-12-01T00:00:00Z' };
const sha = 'a'.repeat(40);
const attempt = n => ({
  repository: repo, schema_version: 1, scope: 'harness', production_verified: false,
  pr: 1, head_sha: sha, base_sha: sha, tested_merge_sha: sha, workflow_sha: sha,
  run: 'https://github.com/org/repo/actions/runs/99/attempts/' + n, result: 'success',
});
const report = (rows, pulls = [pull]) => metrics(repo, '2026-12', pulls, rows);

test('groups by UTC merge month and returns nearest-rank seconds', () => {
  const result = report([], [pull, { ...pull, number: 2, merged_at: '2026-12-01T00:01:00Z' },
    { ...pull, number: 3, merged_at: null }, { ...pull, number: 4, merged_at: '2027-01-01T00:00:00Z' }]);
  assert.equal(result.merged, 2);
  assert.deepEqual(result.integrationSeconds, { p50: 60, p95: 120 });
  assert.equal(result.harness.missing, 2);
  assert.equal(result.harness.failureRate, null);
  assert.equal(result.harness.revisionRate, null);
  assert.equal(result.productionVerified, false);
});

test('counts retries once per attempt and distinct revisions once per PR', () => {
  const rows = [attempt(1), attempt(1), { ...attempt(2), result: 'failure' },
    { ...attempt(3), result: 'cancelled' }, { ...attempt(4), result: 'skipped' }];
  assert.deepEqual(report(rows).harness, { covered: 1, missing: 0, successes: 1,
    failures: 1, excluded: 2, failureRate: 0.5, revised: 0, revisionRate: 0 });
  rows.push({ ...attempt(5), head_sha: 'b'.repeat(40) });
  assert.equal(report(rows).harness.revisionRate, 1);
});

test('ignores evidence outside the cohort and handles empty periods', () => {
  const result = report([attempt(1)], []);
  assert.equal(result.integrationSeconds.p95, null);
  assert.equal(result.harness.successes, 0);
  assert.equal(result.harness.excluded, 0);
});

test('rejects duplicate PRs, bad timestamps and conflicting or foreign records', () => {
  assert.throws(() => report([], [pull, pull]), /duplicate/);
  assert.throws(() => report([], [{ ...pull, merged_at: '2026-02-30T00:00:00Z' }]), /timestamp/);
  assert.throws(() => report([], [{ ...pull, created_at: '2026-12-02T00:00:00Z' }]), /before/);
  assert.throws(() => report([attempt(1), { ...attempt(1), result: 'failure' }]), /Conflicting/);
  assert.throws(() => report([{ ...attempt(1), repository: 'org/other' }]), /Invalid/);
});
