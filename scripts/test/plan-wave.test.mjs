import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planWave } from '../plan-wave.mjs';

const task = (id, path = id, dependsOn = []) => ({ id, writes: [path], dependsOn });

test('limits concurrency in input order without requiring dependencies', () => {
  const tasks = [{ id: 'A', writes: ['a'] }, task('B'), task('C')];
  assert.deepEqual(planWave(tasks, 2).batches, [['A', 'B'], ['C']]);
  assert.deepEqual(planWave(tasks, 1).batches, [['A'], ['B'], ['C']]);
});

test('waits for all prerequisites even when declared later', () => {
  const tasks = [task('D', 'd', ['B', 'C']), task('B', 'b', ['A']), task('C'), task('A')];
  assert.deepEqual(planWave(tasks, 4).batches, [['C', 'A'], ['B'], ['D']]);
});

test('fills spare capacity while deferring overlapping writes', () => {
  const tasks = [task('A', 'SRC'), task('B', 'src/x'), task('C'), task('D', 'd', ['B'])];
  assert.deepEqual(planWave(tasks, 2).batches, [['A', 'C'], ['B'], ['D']]);
});

test('rejects cycles even after an independent task is ready', () => {
  assert.throws(() => planWave([task('C'), task('A', 'a', ['B']), task('B', 'b', ['A'])], 2), /cycle/);
});

test('rejects malformed dependencies, unknown fields and invalid claims', () => {
  for (const bad of [null, 'B', ['A'], ['missing']]) {
    assert.throws(() => planWave([task('A', 'a', bad), task('B')], 2), /other task/);
  }
  assert.throws(() => planWave([{ ...task('A'), dependencies: ['B'] }], 2), /only/);
  assert.throws(() => planWave([task('A'), task('A')], 2), /unique/);
  assert.throws(() => planWave([task('A', '../a')], 2), /literal/);
});

test('requires an explicit positive integer limit', () => {
  for (const limit of [undefined, 0, -1, 1.5, Infinity, 2 ** 53]) {
    assert.throws(() => planWave([task('A')], limit), /limit/);
  }
});
