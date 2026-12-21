import assert from 'node:assert/strict';
import { test } from 'node:test';
import { releaseGate } from '../release-gate.mjs';

const a = 'a'.repeat(40);
const b = 'b'.repeat(40);
const target = { service: 'api', environment: 'prod' };
const policy = {
  origin: 'https://canary.example',
  smoke: { timeoutMs: 500, checks: [{ id: 'ready', path: '/ready', field: 'ok', expected: true }] },
  budget: { ...target, indicator: 'availability', sloPpm: 999000, windowMs: 600000,
    recentMs: 60000, minRecentRequests: 1000, maxBurn: 5, maxAgeMs: 1000 },
  canary: { ...target, minRequests: 1000, windowMs: 300000, maxAgeMs: 2000,
    maxErrorBps: 100, maxIncreaseBps: 50, maxP95Ms: 300, maxP95IncreasePct: 20 },
};
const data = {
  budget: { ...target, indicator: 'availability', endMs: 600000,
    total: { startMs: 0, complete: true, requests: 100000, errors: 50 },
    recent: { startMs: 540000, complete: true, requests: 1000, errors: 5 } },
  canary: { ...target, startMs: 300000, endMs: 600000,
    candidate: { sha: a, requests: 1000, errors: 10, p95Ms: 300 },
    stable: { sha: b, requests: 4000, errors: 20, p95Ms: 250 } },
};
const ok = () => new Response('{"ok":true}', { headers: { 'x-release-sha': a } });
const run = (p = policy, d = data, request = ok, clock = () => 600500) => releaseGate(a, b, p, d, request, clock);

test('only passes with all three checks on the correct revision', async () => {
  const report = await run();
  assert.equal(report.decision, 'PASS');
  assert.equal(report.smoke.sha, a);
  assert.equal(report.smoke.passed, true);
  assert.equal(report.canary.decision, 'PASS');
  assert.equal(report.serviceBudget.decision, 'PASS');
});

test('never sends probes on invalid telemetry or mixed targets', async () => {
  let calls = 0;
  const request = () => { calls++; return ok(); };
  for (const key of ['service', 'environment']) {
    const mixed = { ...policy, budget: { ...policy.budget, [key]: 'other' } };
    assert.equal((await run(mixed, data, request)).decision, 'HOLD');
  }
  assert.equal((await run(policy, {}, request)).decision, 'HOLD');
  assert.equal(calls, 0);
});

test('keeps both blocking reasons when a regression coincides with exhaustion', async () => {
  const d = structuredClone(data);
  d.budget.total.errors = 100;
  assert.equal((await run(policy, d)).decision, 'FREEZE');
  d.canary.candidate.p95Ms++;
  const report = await run(policy, d);
  assert.equal(report.decision, 'ROLLBACK_RECOMMENDED');
  assert.equal(report.serviceBudget.decision, 'FREEZE');
  assert.equal(report.smoke, null);
});

test('a wrong revision or invalid smoke plan blocks promotion', async () => {
  const wrong = () => new Response('{}', { headers: { 'x-release-sha': b } });
  const result = await run(policy, data, wrong);
  assert.equal(result.decision, 'HOLD');
  assert.equal(result.smoke.checks[0].result, 'wrong-revision');
  assert.equal((await run({ ...policy, smoke: {} })).decision, 'HOLD');
});

test('rechecks freshness after a slow but successful probe', async () => {
  const times = [600500, 601001];
  const report = await run(policy, data, ok, () => times.shift());
  assert.equal(report.smoke.passed, true);
  assert.equal(report.decision, 'HOLD');
  assert.deepEqual(report.serviceBudget.reasons, ['invalid-window']);
});
