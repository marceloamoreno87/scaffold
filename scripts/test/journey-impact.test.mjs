import { test } from 'node:test';
import assert from 'node:assert/strict';
import { impact } from '../journey-impact.mjs';

const entries = [
  { id: 'A', paths: ['src/orders', 'shared', 'src/auth'], testFile: 'tests/a.ts' },
  { id: 'B', paths: ['src/orders-v2', 'shared'], testFile: 'tests/b.ts' },
  { id: 'C', paths: ['src/other', 'verification', '.github'], testFile: 'tests/c.ts' },
];

test('matches directory boundaries and avoids duplicate selections', () => {
  assert.deepEqual(impact(entries, ['src/orders-v2/a', 'tests/b.ts']).ids, ['B']);
  assert.deepEqual(impact(entries, ['tests/a.ts']).ids, ['A']);
});

test('includes every declared consumer of a shared file', () => {
  assert.deepEqual(impact(entries, ['shared/x']).ids, ['A', 'B']);
});

test('includes old and new owners of a move', () => {
  assert.deepEqual(impact(entries, ['src/orders/a', 'src/other/a']).ids, ['A', 'C']);
});

for (const path of ['unknown', 'src/auth/check.ts', '.github/a', 'verification/journeys.json']) {
  test('runs all mapped journeys for ' + path, () => {
    const plan = impact(entries, ['tests/b.ts', path]);
    assert.equal(plan.scope, 'all');
    assert.equal(plan.reasons[0].path, path);
    assert.deepEqual(plan.ids, ['A', 'B', 'C']);
  });
}

test('rejects empty diffs', () => assert.throws(() => impact(entries, []), /No changed/));
