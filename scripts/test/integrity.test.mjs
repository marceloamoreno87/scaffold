import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';

const repository = fileURLToPath(new URL('../../', import.meta.url));

function fixture(t, full = false) {
  const root = mkdtempSync(join(tmpdir(), 'scaffold-integrity-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const paths = full
    ? ['scripts', '.agents', '.codex', '.playwright', 'docs', 'AGENTS.md', 'README.md', 'plugins.md']
    : ['scripts', 'docs'];
  for (const path of paths) {
    cpSync(join(repository, path), join(root, path), { recursive: true });
  }
  return root;
}

function run(root, script, args = [], options = {}) {
  return spawnSync(process.execPath, [join(root, 'scripts', script), ...args], {
    cwd: root,
    encoding: 'utf8',
    ...options,
  });
}

function saveJson(root, relative, value) {
  writeFileSync(join(root, relative), JSON.stringify(value));
}

function outputJson(result) {
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return JSON.parse(result.stdout.trim().split('\n').at(-1));
}

test('a clean completion cannot contain zero contract items', (t) => {
  const root = fixture(t, true);
  const directory = 'docs/F01-export';
  mkdirSync(join(root, directory), { recursive: true });
  writeFileSync(join(root, directory, 'contract.md'), [
    '# Contract: Export', '', '## Coverage Manifest', '',
    '| PRD Acceptance Criterion | Covered by |', '|---|---|',
    '| The export completes | CLI-EXPORT-01 |', '',
    '## CLI', '', '#### `CLI-EXPORT-01` — export', '',
    '- given: a valid input', '- when: export it', '- then:', '  - the output exists', '',
  ].join('\n'));
  writeFileSync(join(root, directory, 'eval-report-empty.md'), [
    '# Eval Report — F01 Export', '', '**Status:** `clean`',
    '**Items:** `0` PASS · `0` FAIL · `0` BLOCKED · `0` MANUAL · `0` SKIPPED (out of `0`)',
    '**ACs:** `0` ✓ verified · `0` ✗ failed · `0` ⊘ undetermined (out of `0`)', '',
  ].join('\n'));
  saveJson(root, 'docs/prd_progress.json', {
    schema_version: 1,
    prd_path: 'docs/PRD.md',
    generated_at: '2026-11-26T00:00:00Z',
    features: {
      F01: {
        name: 'Export', priority: 1, wave: 1, status: 'done', cycles: 0, dependencies: [],
        started_at: '2026-11-26T00:00:00Z', updated_at: '2026-11-26T00:00:00Z',
        completed_at: '2026-11-26T00:00:00Z', failure_reason: null, report_path: `${directory}/eval-report-empty.md`,
      },
    },
  });
  const result = run(root, 'check-harness.mjs');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Items|contract/i);
});

test('a completion cannot hide a failed contract item behind a passing summary', (t) => {
  const root = fixture(t, true);
  const directory = 'docs/F01-export';
  mkdirSync(join(root, directory), { recursive: true });
  writeFileSync(join(root, directory, 'contract.md'), [
    '# Contract: Export', '', '## Coverage Manifest', '',
    '| PRD Acceptance Criterion | Covered by |', '|---|---|',
    '| The export completes | CLI-EXPORT-01 |', '',
    '## CLI', '', '#### `CLI-EXPORT-01` — export', '',
    '- given: a valid input', '- when: export it', '- then:', '  - the output exists', '',
  ].join('\n'));
  writeFileSync(join(root, directory, 'eval-report-divergent.md'), [
    '# Eval Report — F01 Export', '', '**Status:** `clean`',
    '**Items:** `1` PASS · `0` FAIL · `0` BLOCKED · `0` MANUAL · `0` SKIPPED (out of `1`)',
    '**ACs:** `1` ✓ verified · `0` ✗ failed · `0` ⊘ undetermined (out of `1`)', '',
    '## Coverage Manifest', '', '| AC | Mark | Items |', '|---|---|---|',
    '| The export completes | ✓ verified | CLI-EXPORT-01 |', '',
    '## Items', '', '### CLI', '', '#### `CLI-EXPORT-01` — export', '',
    '**Verdict:** FAIL', '', '**Evidence**', '', '<details>', 'exit code 1', '</details>', '',
  ].join('\n'));
  saveJson(root, 'docs/prd_progress.json', {
    schema_version: 1,
    prd_path: 'docs/PRD.md',
    generated_at: '2026-11-26T00:00:00Z',
    features: {
      F01: {
        name: 'Export', priority: 1, wave: 1, status: 'done', cycles: 0, dependencies: [],
        started_at: '2026-11-26T00:00:00Z', updated_at: '2026-11-26T00:00:00Z',
        completed_at: '2026-11-26T00:00:00Z', failure_reason: null, report_path: `${directory}/eval-report-divergent.md`,
      },
    },
  });
  const result = run(root, 'check-harness.mjs');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /CLI-EXPORT-01|Items/i);
});

test('progress updates are atomic, preserve other features and reject invalid state', (t) => {
  const root = fixture(t);
  let result = run(root, 'progress.mjs', ['update', 'F01', '--name', 'Export', '--priority', '1', '--wave', '1']);
  assert.equal(result.status, 0, result.stderr);
  result = run(root, 'progress.mjs', ['update', 'F02', '--name', 'Import', '--priority', '1', '--wave', '2', '--dependencies', 'F01']);
  assert.equal(result.status, 0, result.stderr);
  result = run(root, 'progress.mjs', ['update', 'F01', '--status', 'fail']);
  assert.notEqual(result.status, 0);
  result = run(root, 'progress.mjs', ['update', 'F01', '--dependencies', 'F02']);
  assert.notEqual(result.status, 0);
  result = run(root, 'progress.mjs', ['update', 'F01', '--status', 'implementing']);
  assert.equal(result.status, 0, result.stderr);
  result = run(root, 'progress.mjs', ['update', 'F01', '--status', 'implemented']);
  assert.equal(result.status, 0, result.stderr);
  const progress = JSON.parse(readFileSync(join(root, 'docs/prd_progress.json'), 'utf8'));
  assert.equal(progress.features.F01.status, 'implemented');
  assert.equal(progress.features.F02.name, 'Import');
  assert.ok(progress.features.F01.started_at);
  assert.ok(progress.features.F01.updated_at);
});

test('feature locks reject a live concurrent owner and recover a stale lock', (t) => {
  const root = fixture(t);
  const acquired = outputJson(run(root, 'feature-lock.mjs', ['acquire', 'F01', '--owner-pid', String(process.pid)]));
  const concurrent = run(root, 'feature-lock.mjs', ['acquire', 'F01', '--owner-pid', String(process.pid)]);
  assert.notEqual(concurrent.status, 0);
  assert.equal(run(root, 'feature-lock.mjs', ['release', 'F01', '--token', acquired.token]).status, 0);
  const stale = outputJson(run(root, 'feature-lock.mjs', ['acquire', 'F01', '--owner-pid', '99999999']));
  assert.ok(stale.token);
  assert.equal(run(root, 'feature-lock.mjs', ['release', 'F01', '--token', stale.token]).status, 0);
});

test('evaluation context detects source and contract changes but ignores reports', (t) => {
  const root = fixture(t);
  mkdirSync(join(root, 'docs/F01-export'), { recursive: true });
  writeFileSync(join(root, 'docs/F01-export/contract.md'), '# Contract\n');
  const before = outputJson(run(root, 'evaluation-context.mjs', ['F01', '--json']));
  writeFileSync(join(root, 'docs/F01-export/eval-report-test.md'), '# Report\n');
  const afterReport = outputJson(run(root, 'evaluation-context.mjs', ['F01', '--json']));
  assert.equal(afterReport.implementation_sha256, before.implementation_sha256);
  writeFileSync(join(root, 'scripts/source-change.mjs'), 'export const value = 1;\n');
  const afterSource = outputJson(run(root, 'evaluation-context.mjs', ['F01', '--json']));
  assert.notEqual(afterSource.implementation_sha256, before.implementation_sha256);
  writeFileSync(join(root, 'docs/F01-export/contract.md'), '# Changed contract\n');
  const afterContract = outputJson(run(root, 'evaluation-context.mjs', ['F01', '--json']));
  assert.notEqual(afterContract.contract_sha256, before.contract_sha256);
  assert.ok(before.prd_sha256);
});

test('evidence redaction removes credentials and preserves ordinary configuration', (t) => {
  const root = fixture(t);
  const input = [
    'DATABASE_URL=postgres://alice:secret@localhost:5432/app',
    'Authorization: Bearer abc.def.ghi',
    '{"apiKey":"sk-test-secret","port":4000}',
    'PORT=4000',
  ].join('\n');
  const result = run(root, 'redact.mjs', [], { input });
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /secret|abc\.def\.ghi|sk-test-secret/);
  assert.match(result.stdout, /PORT=4000/);
  assert.match(result.stdout, /"port":4000/);
});

test('TypeScript preset gates include the package test command without downloading tools', (t) => {
  const root = fixture(t, true);
  mkdirSync(join(root, 'app/src'), { recursive: true });
  mkdirSync(join(root, 'bin'));
  writeFileSync(join(root, 'app/tsconfig.json'), '{}');
  const log = join(root, 'gates.log');
  const fakeTool = '#!/bin/bash\nname="${0##*/}"\nprintf "%s %s\\n" "$name" "$*" >> "$GATE_LOG"\nif [[ "$*" == *madge* ]]; then printf "[]"; fi\n';
  writeFileSync(join(root, 'bin/npx'), fakeTool, { mode: 0o755 });
  writeFileSync(join(root, 'bin/npm'), fakeTool, { mode: 0o755 });
  const result = spawnSync(process.execPath, [join(root, '.agents/skills/clean-arch/scripts/run-gates.mjs')], {
    cwd: join(root, 'app'), encoding: 'utf8',
    env: { ...process.env, PATH: `${join(root, 'bin')}:${dirname(process.execPath)}:/usr/bin:/bin`, GATE_LOG: log },
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const commands = readFileSync(log, 'utf8');
  assert.match(commands, /^npm test --if-present$/m);
  assert.doesNotMatch(commands, /^npx (?!--no-install)/m);
});

test('concurrent progress writers preserve every feature', async (t) => {
  const root = fixture(t);
  const writes = Array.from({ length: 8 }, (_, index) => new Promise((resolve) => {
    const id = `F${String(index + 10).padStart(2, '0')}`;
    const child = spawn(process.execPath, [join(root, 'scripts/progress.mjs'), 'update', id, '--name', `Feature ${id}`, '--priority', '1', '--wave', '1'], { stdio: 'ignore' });
    child.once('exit', resolve);
  }));
  assert.deepEqual(await Promise.all(writes), Array(8).fill(0));
  const progress = JSON.parse(readFileSync(join(root, 'docs/prd_progress.json'), 'utf8'));
  assert.equal(Object.keys(progress.features).length, 8);
});

test('evaluation context supports deleted tracked files', (t) => {
  const root = fixture(t);
  mkdirSync(join(root, 'docs/F01-export'), { recursive: true });
  writeFileSync(join(root, 'docs/F01-export/contract.md'), '# Contract\n');
  assert.equal(spawnSync('git', ['init', '--quiet', root]).status, 0);
  writeFileSync(join(root, 'tracked.txt'), 'before\n');
  assert.equal(spawnSync('git', ['-C', root, 'add', 'tracked.txt']).status, 0);
  const before = outputJson(run(root, 'evaluation-context.mjs', ['F01', '--json']));
  rmSync(join(root, 'tracked.txt'));
  const after = outputJson(run(root, 'evaluation-context.mjs', ['F01', '--json']));
  assert.notEqual(after.implementation_sha256, before.implementation_sha256);
});
