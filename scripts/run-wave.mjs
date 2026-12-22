import { adaptiveBatches } from './adaptive-batches.mjs';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { planWave } from './plan-wave.mjs';

async function verifiedTasks(tasks, adapter, prior = new Set()) {
  const done = new Set();
  for (const task of tasks) {
    const verified = await adapter.isIntegrated(structuredClone(task));
    if (typeof verified !== 'boolean') throw new Error('Expected boolean verification for ' + task.id);
    if (verified) done.add(task.id);
  }
  for (const { id, dependsOn = [] } of tasks) {
    if (done.has(id) && dependsOn.some(dep => !done.has(dep) && !prior.has(dep))) {
      throw new Error('Missing integrated prerequisite for ' + id);
    }
  }
  return done;
}

export async function runWave(tasks, limit, adapter) {
  const { budget } = adapter;
  const initial = planWave(tasks, limit);
  for (const name of ['isIntegrated', 'runTask', 'integrateBatch']) {
    if (typeof adapter[name] !== 'function') throw new Error('Missing adapter method ' + name);
  }
  const done = await verifiedTasks(tasks, adapter);
  const remaining = tasks.filter(task => !done.has(task.id)).map(task => ({
    ...task, dependsOn: (task.dependsOn ?? []).filter(dep => !done.has(dep)),
  }));
  const batches = !done.size ? initial.batches : remaining.length ? planWave(remaining, limit).batches : [];
  const byId = new Map(tasks.map(task => [task.id, task]));
  const report = (stage, failed = []) => ({
    ...(budget === undefined ? {} : { budget: budget.status() }),
    stage, failed, integrated: [...done], pending: tasks.map(t => t.id).filter(id => !done.has(id)),
  });

  for await (const ids of adaptiveBatches(batches, limit, adapter.adaptive)) {
    if (ids === null) return report('capacity');
    const batch = ids.map(id => byId.get(id));
    const settle = budget === undefined ? undefined : budget.reserve(structuredClone(batch));
    if (budget !== undefined && typeof settle !== 'function') return report('budget', ids);
    const outcomes = await Promise.allSettled(batch.map(async task => adapter.runTask(structuredClone(task))));
    if (settle && await settle() !== true) return report('metering', ids);
    const failed = ids.filter((_, i) => outcomes[i].status !== 'fulfilled' || outcomes[i].value !== true);
    if (failed.length) return report('worker', failed);
    if (await adapter.integrateBatch(structuredClone(batch)) !== true) return report('integration', ids);
    const verified = await verifiedTasks(batch, adapter, done);
    for (const id of verified) done.add(id);
    if (verified.size !== ids.length) return report('verification', ids.filter(id => !verified.has(id)));
  }
  return report('complete');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [, , path, limit, modulePath] = process.argv;
    if (process.argv.length !== 5 || !/^[1-9][0-9]*$/.test(limit)) {
      throw new Error('Usage: node scripts/run-wave.mjs <plan.json> <limit> <trusted-adapter.mjs>');
    }
    const tasks = JSON.parse(readFileSync(path, 'utf8'));
    const adapter = await import(pathToFileURL(resolve(modulePath)).href);
    const result = await runWave(tasks, Number(limit), adapter);
    console.log(JSON.stringify(result));
    if (result.stage !== 'complete') process.exitCode = 1;
  } catch (error) {
    console.error(error?.message ?? 'Wave aborted');
    process.exitCode = 2;
  }
}
