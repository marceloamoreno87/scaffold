import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runWave } from '../run-wave.mjs';

const tasks = [
  { id: 'A', writes: ['a'] }, { id: 'B', writes: ['b'] },
  { id: 'C', writes: ['c'], dependsOn: ['A', 'B'] },
];

function fixture() {
  const done = new Set();
  const calls = [];
  return {
    done, calls,
    isIntegrated: task => done.has(task.id),
    runTask(task) { calls.push(task.id); return true; },
    integrateBatch(batch) {
      calls.push('integrate');
      for (const task of batch) done.add(task.id);
      return true;
    },
  };
}

test('runs peers concurrently, verifies integration and skips completed work on restart', async () => {
  const adapter = fixture();
  const start = adapter.runTask;
  adapter.runTask = async task => {
    start(task);
    await new Promise(resolve => setImmediate(resolve));
    return task.id === 'C' ? adapter.done.size === 2 : adapter.calls.length === 2;
  };
  assert.equal((await runWave(tasks, 2, adapter)).stage, 'complete');
  assert.deepEqual((await runWave(tasks, 1, adapter)).pending, []);
  assert.deepEqual(adapter.calls, ['A', 'B', 'integrate', 'C', 'integrate']);
});

test('waits for peers on exception and never integrates a failed batch', async () => {
  const adapter = fixture();
  adapter.runTask = async task => {
    if (task.id === 'A') throw new Error('worker failed');
    await new Promise(resolve => setImmediate(resolve));
    adapter.calls.push(task.id);
    return true;
  };
  assert.deepEqual((await runWave(tasks, 2, adapter)).failed, ['A']);
  assert.deepEqual(adapter.calls, ['B']);
});

test('rejects ambiguous worker and integration results', async () => {
  for (const [method, stage] of [['runTask', 'worker'], ['integrateBatch', 'integration']]) {
    const adapter = fixture();
    adapter[method] = () => 'ok';
    assert.equal((await runWave(tasks, 2, adapter)).stage, stage);
    assert.equal(adapter.done.size, 0);
  }
});

test('stops on partial integration and replans from verified evidence', async () => {
  const adapter = fixture();
  const integrate = adapter.integrateBatch;
  adapter.integrateBatch = () => { adapter.done.add('A'); return true; };
  const result = await runWave(tasks, 2, adapter);
  assert.equal(result.stage, 'verification');
  assert.deepEqual(result.pending, ['B', 'C']);
  adapter.integrateBatch = integrate;
  assert.equal((await runWave(tasks, 2, adapter)).stage, 'complete');
  assert.deepEqual(adapter.calls, ['A', 'B', 'B', 'integrate', 'C', 'integrate']);
});

test('rejects inconsistent or ambiguous evidence before dispatch', async () => {
  const adapter = fixture();
  adapter.done.add('C');
  await assert.rejects(runWave(tasks, 2, adapter), /prerequisite/);
  adapter.isIntegrated = () => undefined;
  await assert.rejects(runWave(tasks, 2, adapter), /boolean/);
  assert.deepEqual(adapter.calls, []);
});
