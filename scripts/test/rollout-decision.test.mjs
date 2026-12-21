import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decide } from '../rollout-decision.mjs';

const a = 'a'.repeat(40);
const b = 'b'.repeat(40);
const policy = { service: 'api', environment: 'canary', minRequests: 1000, windowMs: 300000,
  maxAgeMs: 60000, maxErrorBps: 100, maxIncreaseBps: 50, maxP95Ms: 300, maxP95IncreasePct: 20 };
const data = { service: 'api', environment: 'canary', startMs: 100000, endMs: 400000,
  candidate: { sha: a, requests: 1000, errors: 10, p95Ms: 300 },
  stable: { sha: b, requests: 4000, errors: 20, p95Ms: 250 } };
const run = (changes = {}, limits = {}) => decide(a, b, { ...policy, ...limits }, { ...data, ...changes }, 460000);

test('accepts exact thresholds with unequal traffic and at maximum age', () => {
  assert.equal(run().decision, 'PASS');
  assert.equal(run().candidateErrorRate, 0.01);
});

test('identifies absolute and comparative regressions independently', () => {
  for (const [key, reason] of Object.entries({ maxErrorBps: 'error-rate', maxIncreaseBps: 'error-increase',
    maxP95Ms: 'latency', maxP95IncreasePct: 'latency-increase' })) {
    const result = run({}, { [key]: policy[key] - 1 });
    assert.equal(result.decision, 'ROLLBACK_RECOMMENDED');
    assert.deepEqual(result.reasons, [reason]);
  }
});

test('reports simultaneous breaches even with zero baseline errors', () => {
  const result = run({ candidate: { ...data.candidate, errors: 11, p95Ms: 301 },
    stable: { ...data.stable, errors: 0 } });
  assert.deepEqual(result.reasons, ['error-rate', 'error-increase', 'latency', 'latency-increase']);
});

test('blocks stale, future, mismatched or incomplete telemetry', () => {
  for (const change of [
    { startMs: 99999, endMs: 399999 }, { startMs: 160001, endMs: 460001 }, { startMs: 99999 },
    { service: 'other' }, { environment: 'dev' }, { stable: null }, { candidate: { ...data.candidate, sha: b } },
    { stable: { ...data.stable, requests: 999 } }, { candidate: { ...data.candidate, requests: 0 } },
    { candidate: { ...data.candidate, errors: 1001 } }, { stable: { ...data.stable, p95Ms: NaN } },
  ]) assert.equal(run(change).decision, 'HOLD');
});

test('blocks invalid limits and identical revisions', () => {
  for (const change of [{ maxErrorBps: 10001 }, { minRequests: 0 }, { maxAgeMs: '60' },
    { maxP95IncreasePct: -1 }, { maxIncreaseBps: undefined }]) assert.equal(run({}, change).decision, 'HOLD');
  assert.equal(decide(a, a, policy, data, 460000).decision, 'HOLD');
});
