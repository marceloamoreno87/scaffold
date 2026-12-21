import assert from 'node:assert/strict';
import { test } from 'node:test';
import { budget } from '../error-budget.mjs';

const target = { service: 'api', environment: 'prod', indicator: 'availability' };
const policy = { ...target, sloPpm: 999000, windowMs: 600000, recentMs: 60000,
  maxAgeMs: 1000, minRecentRequests: 1000, maxBurn: 5 };
const total = { startMs: 0, complete: true, requests: 100000, errors: 50 };
const recent = { startMs: 540000, complete: true, requests: 1000, errors: 5 };
const data = { ...target, endMs: 600000, total, recent };
const check = (patch = {}, limits = {}) => budget({ ...policy, ...limits }, { ...data, ...patch }, 601000);

test('allows the exact burn limit with half the budget left', () => {
  const report = check();
  assert.equal(report.decision, 'PASS');
  assert.equal(report.remainingFraction, 0.5);
  assert.equal(report.recentBurn, 5);
});

test('freezes at exhaustion or earlier for a recent spike', () => {
  const exhausted = check({ total: { ...total, errors: 100 } });
  assert.equal(exhausted.decision, 'FREEZE');
  assert.deepEqual(exhausted.reasons, ['budget-exhausted']);
  assert.equal(exhausted.remainingFraction, 0);
  const spike = { ...recent, errors: 6 };
  assert.deepEqual(check({ recent: spike }).reasons, ['fast-burn']);
  const both = check({ recent: spike, total: { ...total, errors: 101 } });
  assert.deepEqual(both.reasons, ['budget-exhausted', 'fast-burn']);
  assert.equal(both.remainingFraction, -0.01);
});

test('does not round away a fractional allowance at large traffic volumes', () => {
  const huge = { ...total, requests: 9000000000000001, errors: 9000000000000 };
  assert.equal(check({ total: huge }).decision, 'PASS');
  assert.equal(check({ total: { ...huge, requests: huge.requests - 1 } }).decision, 'FREEZE');
});

test('holds on partial or inconsistent windows, counts and targets', () => {
  for (const patch of [
    { total: null }, { indicator: 'other' }, { service: 'other' }, { environment: 'dev' },
    { total: { ...total, complete: false } }, { recent: { ...recent, startMs: 540001 } },
    { recent: { ...recent, requests: 999 } }, { recent: { ...recent, errors: 51 } },
    { recent: { ...recent, requests: 100000 } }, { total: { ...total, errors: -1 } },
  ]) assert.equal(check(patch).decision, 'HOLD');
  for (const now of [599999, 601001]) assert.equal(budget(policy, data, now).decision, 'HOLD');
});

test('rejects invalid objectives, limits and window lengths', () => {
  for (const limits of [{ sloPpm: 1000000 }, { sloPpm: 0 }, { maxBurn: '5' },
    { recentMs: 600000 }, { minRecentRequests: 0 }]) assert.equal(check({}, limits).decision, 'HOLD');
});
