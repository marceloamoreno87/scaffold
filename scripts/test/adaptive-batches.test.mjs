import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adaptiveBatches } from '../adaptive-batches.mjs';
import { runWave } from '../run-wave.mjs';
import { waveBudget } from '../wave-budget.mjs';

const tasks = Array.from('abcdef', id => ({ id, writes: [id] }));
function setup(pressure) {
  const done = new Set();
  const batches = [];
  const started = [];
  return {
    batches, started,
    adaptive: { targetMs: 60000, pressure },
    isIntegrated: t => done.has(t.id),
    runTask(t) { started.push(t.id); return true; },
    integrateBatch(batch) {
      batches.push(batch.map(t => t.id).join(''));
      batch.forEach(t => done.add(t.id));
      return true;
    },
  };
}

test('grows only after full verified batches and never crosses a planning barrier', async () => {
  const adapter = setup(() => 'healthy');
  const plan = [...tasks, { id: 'g', writes: ['a'] }, { id: 'h', writes: ['h'], dependsOn: ['g'] }];
  assert.equal((await runWave(plan, 6, adapter)).stage, 'complete');
  assert.deepEqual(adapter.batches, ['a', 'bc', 'def', 'g', 'h']);
});

test('halves on slow verification or pressure, bounded by one and the hard limit', async () => {
  let now = 0;
  const signals = ['healthy', 'healthy', 'busy', 'busy', 'healthy', 'healthy'];
  const policy = { initial: 4, targetMs: 10, pressure: () => signals.shift() };
  const sizes = [];
  for await (const ids of adaptiveBatches([tasks.slice(0, 4), tasks.slice(0, 4), tasks.slice(0, 4)],
    4, policy, () => now)) {
    sizes.push(ids.length);
    now += sizes.length === 1 ? 11 : 1;
  }
  assert.deepEqual(sizes, [4, 2, 1, 1, 2, 2]);
});

test('pauses before spending and resumes from verified progress', async () => {
  const adapter = setup(({ previous }) => previous ? 'pause' : 'healthy');
  const unit = { tokens: 1, micros: 1 };
  adapter.budget = waveBudget({ limit: { tokens: 6, micros: 6 }, ceiling: () => unit, usage: () => unit });
  const result = await runWave(tasks, 6, adapter);
  assert.equal(result.stage, 'capacity');
  assert.deepEqual(result.integrated, ['a']);
  assert.deepEqual(result.budget.available, { tokens: 5, micros: 5 });
  adapter.adaptive.pressure = () => 'healthy';
  assert.equal((await runWave(tasks, 6, adapter)).stage, 'complete');
  assert.deepEqual(adapter.started, Array.from('abcdef'));
});

test('invalid feedback and policies fail before dispatch', async () => {
  for (const patch of [{ initial: 0 }, { initial: 3 }, { targetMs: Infinity },
    { pressure: () => true }, { pressure: () => { throw Error(); } }]) {
    const adapter = setup(() => 'healthy');
    Object.assign(adapter.adaptive, patch);
    await assert.rejects(runWave(tasks, 2, adapter));
    assert.deepEqual(adapter.started, []);
  }
});

test('stops on failed workers without polling or starting later slices', async () => {
  let calls = 0;
  const adapter = setup(() => { calls++; return 'healthy'; });
  adapter.runTask = () => false;
  assert.equal((await runWave(tasks, 6, adapter)).stage, 'worker');
  assert.equal(calls, 1);
  assert.deepEqual(adapter.batches, []);
});

test('5000 synthetic tasks respect concurrency and accounting across a pause', async () => {
  const plan = Array.from({ length: 5000 }, (_, i) => ({ id: 'T' + i, writes: ['file' + i] }));
  let samples = 0, active = 0, peak = 0;
  const adapter = setup(() => {
    samples++;
    if (samples === 50) return 'pause';
    return samples % 15 === 0 ? 'busy' : 'healthy';
  });
  adapter.budget = waveBudget({
    limit: { tokens: 500100, micros: 250050 },
    ceiling: () => ({ tokens: 110, micros: 55 }),
    usage: () => ({ tokens: 100, micros: 50 }),
  });
  const start = adapter.runTask;
  adapter.runTask = async task => {
    start(task);
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setImmediate(resolve));
    active--;
    return true;
  };
  assert.equal((await runWave(plan, 8, adapter)).stage, 'capacity');
  const result = await runWave(plan, 8, adapter);
  assert.equal(result.stage, 'complete');
  assert.equal(peak, 8);
  assert.deepEqual(adapter.started, plan.map(t => t.id));
  assert.deepEqual(result.budget.available, { tokens: 100, micros: 50 });
});
