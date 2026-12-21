import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWave } from './check-wave.mjs';

function validate(task, ids) {
  if (Object.keys(task).some(key => !['id', 'writes', 'dependsOn'].includes(key))) {
    throw new Error(task.id + ' accepts only id, writes and dependsOn');
  }
  const { id, dependsOn = [] } = task;
  if (!Array.isArray(dependsOn) || dependsOn.some(dep => !ids.has(dep) || dep === id)) {
    throw new Error(id + ' needs an array of other task IDs in this plan');
  }
}

export function planWave(tasks, limit) {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('Expected a positive integer limit');
  const { conflicts } = checkWave(tasks);
  const pending = new Set(tasks.map(task => task.id));
  for (const task of tasks) validate(task, pending);
  const blocked = new Map(tasks.map(task => [task.id, new Set()]));
  for (const { tasks: [a, b] } of conflicts) {
    blocked.get(a).add(b);
    blocked.get(b).add(a);
  }

  const batches = [];
  while (pending.size) {
    const batch = [];
    for (const { id, dependsOn = [] } of tasks) {
      if (!pending.has(id) || dependsOn.some(dep => pending.has(dep))) continue;
      if (batch.some(other => blocked.get(id).has(other))) continue;
      batch.push(id);
      if (batch.length === limit) break;
    }
    if (!batch.length) throw new Error('Dependency cycle blocks ' + [...pending].join(', '));
    batches.push(batch);
    for (const id of batch) pending.delete(id);
  }
  return { batches };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [, , path, limit] = process.argv;
    if (process.argv.length !== 4 || !/^[1-9][0-9]*$/.test(limit)) {
      throw new Error('Usage: node scripts/plan-wave.mjs <plan.json> <positive integer limit>');
    }
    console.log(JSON.stringify(planWave(JSON.parse(readFileSync(path, 'utf8')), Number(limit))));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
