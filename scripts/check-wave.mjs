import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function validPath(path) {
  return typeof path === 'string' && !/[\\:*?\[\]{}\x00-\x1f]/.test(path)
    && path.split('/').every(part => part && part.trim() === part && part !== '.' && part !== '..');
}

function overlaps(a, b) {
  return a === b || a.startsWith(b + '/') || b.startsWith(a + '/');
}

export function checkWave(tasks) {
  if (!Array.isArray(tasks) || !tasks.length) throw new Error('Expected a nonempty task array');
  const seen = new Set();
  const claims = [];
  for (const task of tasks) {
    const { id, writes } = task ?? {};
    if (typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(id) || seen.has(id)) {
      throw new Error('Expected unique task IDs using letters, digits, dots, underscores or hyphens');
    }
    seen.add(id);
    if (!Array.isArray(writes) || !writes.length || !writes.every(validPath)) {
      throw new Error(id + ' needs literal repository-relative write paths');
    }
    for (const path of new Set(writes)) {
      claims.push({ id, path, key: path.normalize('NFC').toLowerCase() });
    }
  }
  const conflicts = [];
  for (const [i, left] of claims.entries()) {
    for (let j = i + 1; j < claims.length; j++) {
      const right = claims[j];
      if (left.id === right.id || !overlaps(left.key, right.key)) continue;
      conflicts.push({ tasks: [left.id, right.id], paths: [left.path, right.path] });
    }
  }
  return { conflicts };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 3) throw new Error('Usage: node scripts/check-wave.mjs <plan.json>');
    const report = checkWave(JSON.parse(readFileSync(process.argv[2], 'utf8')));
    console.log(JSON.stringify(report));
    if (report.conflicts.length) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
