import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function relativePath(value) {
  return typeof value === 'string' && !/^[-/]/.test(value)
    && !/[\\:\x00-\x1f]/.test(value)
    && value.split('/').every(part => part.trim() && part !== '.' && part !== '..');
}

export function readMap(file = 'verification/journeys.json') {
  return parseMap(readFileSync(file, 'utf8'));
}

export function parseMap(text) {
  const entries = JSON.parse(text);
  if (!Array.isArray(entries) || !entries.length) throw new Error('Expected a nonempty journey array');
  const seen = new Set();
  for (const entry of entries) {
    if (typeof entry?.id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(entry.id)
        || seen.has(entry.id)) throw new Error('Invalid or duplicate journey ID');
    seen.add(entry.id);
    if (!Array.isArray(entry.paths) || !entry.paths.length || !entry.paths.every(relativePath)
        || !relativePath(entry.testFile) || typeof entry.expected !== 'string' || !entry.expected.trim()) {
      throw new Error('Invalid journey: ' + entry.id);
    }
  }
  return entries;
}

export function runJourneys(entries, ids, execute = runTest) {
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  const selected = ids.length ? [...new Set(ids)].map(id => {
    if (!byId.has(id)) throw new Error('Unknown journey: ' + id);
    return byId.get(id);
  }) : entries;
  return selected.map(({ id, expected, testFile }) => {
    const args = ['scripts/project.mjs', 'test', 'file', testFile];
    const status = execute(args);
    const result = status === 0 ? 'PASS' : status === 64 || status === null ? 'BLOCKED' : 'FAIL';
    return { id, expected, args, status, result };
  });
}

function runTest(args) {
  return spawnSync(process.execPath, args, { stdio: ['ignore', 2, 2] }).status;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const results = runJourneys(readMap(), process.argv.slice(2));
    console.log(JSON.stringify(results));
    if (results.some(r => r.result !== 'PASS')) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
