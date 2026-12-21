import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkWave } from '../check-wave.mjs';

const task = (id, ...writes) => ({ id, writes });

test('allows siblings, similar prefixes and nested writes by the same owner', () => {
  assert.deepEqual(checkWave([task('A', 'orders', 'orders/a'), task('B', 'orders-v2')]),
    { conflicts: [] });
});

test('reports both owners and the original paths in either order', () => {
  const a = task('A', 'Src/orders');
  const b = task('B', 'src/orders/x', 'src/orders/x');
  for (const [left, right] of [[a, b], [b, a]]) {
    assert.deepEqual(checkWave([left, right]).conflicts, [
      { tasks: [left.id, right.id], paths: [left.writes[0], right.writes[0]] },
    ]);
  }
});

test('reports every pair sharing a file, including Unicode equivalents', () => {
  const tasks = ['A', 'B', 'C'].map(id => task(id, id === 'A' ? 'café' : 'café'.normalize('NFD')));
  assert.equal(checkWave(tasks).conflicts.length, 3);
});

test('rejects missing declarations and duplicate owners', () => {
  for (const plan of [null, [], [null], [task('')], [task('A')], [task('A', 'x'), task('A', 'y')]]) {
    assert.throws(() => checkWave(plan));
  }
});

test('rejects ambiguous paths', () => {
  for (const path of [null, '', '/x', 'a/../b', 'a//b', './a', 'a/', 'a/*', 'C:/x', 'a\\b', ' x']) {
    assert.throws(() => checkWave([task('A', path)]), /literal/);
  }
});
