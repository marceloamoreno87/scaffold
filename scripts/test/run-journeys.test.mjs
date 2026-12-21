import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { readMap, runJourneys } from '../run-journeys.mjs';

const entry = { id: 'A', paths: ['src/a'], expected: 'one row', testFile: 'tests/a file.ts' };

function load(t, data) {
  const dir = mkdtempSync(join(tmpdir(), 'journeys-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'map.json');
  writeFileSync(file, JSON.stringify(data));
  return readMap(file);
}

test('rejects empty maps, duplicate IDs, traversal and missing expectations', t => {
  for (const invalid of [[], [entry, entry], [{ ...entry, testFile: '../outside' }],
    [{ ...entry, paths: ['/tmp'] }], [{ ...entry, expected: ' ' }]]) {
    assert.throws(() => load(t, invalid));
  }
});

test('validates all IDs before starting work', () => {
  let calls = 0;
  assert.throws(() => runJourneys([entry], ['A', 'missing'], () => calls++), /Unknown/);
  assert.equal(calls, 0);
});

test('selects one journey without shell interpolation', t => {
  const entries = load(t, [entry, { ...entry, id: 'B' }]);
  const results = runJourneys(entries, ['B', 'B'], () => 0);
  assert.equal(results.length, 1);
  assert.deepEqual(results[0].args, ['scripts/project.mjs', 'test', 'file', 'tests/a file.ts']);
  assert.equal(results[0].result, 'PASS');
});

test('full pass distinguishes missing prerequisites, interruptions and failure', () => {
  const statuses = [64, null, 1, 0];
  const entries = statuses.map((_, i) => ({ ...entry, id: String(i) }));
  assert.deepEqual(runJourneys(entries, [], () => statuses.shift()).map(r => r.result),
    ['BLOCKED', 'BLOCKED', 'FAIL', 'PASS']);
});
