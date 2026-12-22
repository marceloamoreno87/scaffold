import assert from 'node:assert/strict';
import { test } from 'node:test';
import { waveBudget } from '../wave-budget.mjs';
import { runWave } from '../run-wave.mjs';

const tasks = ['a', 'b', 'c'].map(id => ({ id, writes: [id] }));
const cap = { tokens: 10, micros: 20 };
const limit = { tokens: 20, micros: 40 };
const half = { tokens: 5, micros: 10 };
function fixture(options = {}) {
  const done = new Set();
  const calls = [];
  const budget = waveBudget({ limit, ceiling: () => cap, usage: () => half, ...options });
  return {
    calls, done, budget,
    isIntegrated: task => done.has(task.id),
    runTask(task) { calls.push(task.id); return true; },
    integrateBatch(batch) { batch.forEach(t => done.add(t.id)); return true; },
  };
}

test('reserves whole batches, refunds unused capacity and skips completed work', async () => {
  const adapter = fixture();
  const result = await runWave(tasks, 2, adapter);
  assert.equal(result.stage, 'complete');
  assert.deepEqual(result.budget.available, half);
  assert.deepEqual((await runWave(tasks, 2, adapter)).budget, result.budget);
  assert.deepEqual(adapter.calls, ['a', 'b', 'c']);
});

test('neither dimension may be oversubscribed, even by peers', async () => {
  for (const reduced of [{ tokens: 19 }, { micros: 39 }]) {
    const adapter = fixture({ limit: { ...limit, ...reduced } });
    const result = await runWave(tasks, 2, adapter);
    assert.equal(result.stage, 'budget');
    assert.deepEqual(result.budget.available, { ...limit, ...reduced });
    assert.deepEqual(adapter.calls, []);
  }
  const adapter = fixture({ usage: () => cap });
  const result = await runWave(tasks, 2, adapter);
  assert.equal(result.stage, 'budget');
  assert.deepEqual(result.integrated, ['a', 'b']);
  assert.deepEqual(result.pending, ['c']);
});

test('missing, invalid or excessive usage blocks integration and ledger reuse', async () => {
  for (const usage of [() => null, () => ({ tokens: -1, micros: 0 }),
    () => ({ ...cap, micros: 21 }), () => ({ ...cap, tokens: 11 }), () => { throw Error(); }]) {
    const adapter = fixture({ usage });
    const result = await runWave(tasks, 2, adapter);
    assert.equal(result.stage, 'metering');
    assert.equal(result.budget.blocked, true);
    assert.equal(adapter.done.size, 0);
    assert.equal((await runWave(tasks, 2, adapter)).stage, 'budget');
  }
});

test('charges failed workers and prevents duplicate refunds', async () => {
  const adapter = fixture();
  adapter.runTask = () => { throw Error(); };
  const result = await runWave(tasks, 2, adapter);
  assert.equal(result.stage, 'worker');
  assert.deepEqual(result.budget.available, cap);
  const settle = adapter.budget.reserve([tasks[0]]);
  assert.equal(adapter.budget.reserve([tasks[1]]), null);
  assert.equal(await settle(), true);
  await assert.rejects(settle(), /already/);
  assert.deepEqual(adapter.budget.status().available, half);
});

test('malformed caps fail before dispatch', async () => {
  for (const tokens of [0, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    const adapter = fixture({ ceiling: () => ({ ...cap, tokens }) });
    await assert.rejects(runWave(tasks, 2, adapter), /integer/);
    assert.deepEqual(adapter.calls, []);
  }
});
