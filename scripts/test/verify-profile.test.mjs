import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

function fixture(t, options = {}) {
  const cwd = mkdtempSync(join(tmpdir(), 'profile-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd });
  const write = (path, text = 'change') => writeFileSync(join(cwd, path), text);
  const commit = () => { git('add', '.'); git('commit', '-qm', 'fixture'); };
  const run = (...args) => spawnSync(process.execPath, ['scripts/verify-profile.mjs', '--base', 'main', ...args],
    { cwd, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.org');
  mkdirSync(join(cwd, 'scripts/lib'), { recursive: true });
  for (const file of ['verify-profile', 'check-pr-size', 'classify-change', 'project', 'run-journeys',
    'lib/project-environment', 'lib/project-config']) {
    copyFileSync(new URL('../' + file + '.mjs', import.meta.url), join(cwd, 'scripts', file + '.mjs'));
  }
  mkdirSync(join(cwd, 'verification'));
  write('verification/journeys.json', JSON.stringify([
    { id: 'total', paths: ['app.mjs'], testFile: 'test.mjs', expected: 'Total is five' },
  ]));
  write('test.mjs', "import assert from 'node:assert/strict'; assert.equal(2 + 3, 5);");
  const step = { run: 'node test.mjs' };
  const tests = { all: step, file: { run: 'node {file}' }, unit: null, integration: null,
    changed: null, name: null, e2e: null };
  write('scaffold.config.json', JSON.stringify({ version: 1, stack: 'Node',
    packages: { app: { path: '.', tests, gates: [{ name: 'syntax', run: 'node --check test.mjs' }] } },
    tasks: { security: step, recovery: step, invariants: step, ...options } }));
  commit();
  git('switch', '-qc', 'feature');
  return { write, commit, run };
}

test('risk and explicit floors select cumulative local checks', t => {
  const { write, commit, run } = fixture(t);
  write('README.md'); commit();
  const preview = JSON.parse(run().stdout);
  assert.equal(preview.profile, 'lite');
  assert.equal(preview.stage, 'planned');
  assert.equal(JSON.parse(run('--run').stdout).stage, 'local-pass');
  assert.equal(JSON.parse(run('--minimum', 'standard').stdout).profile, 'standard');
  write('app.mjs'); commit();
  const standard = JSON.parse(run('--run').stdout);
  assert.equal(standard.profile, 'standard');
  assert.equal(standard.stage, 'local-pass');
  write('more.txt', 'x\n'.repeat(100)); commit();
  assert.equal(JSON.parse(run().stdout).profile, 'production');
  write('payments.js'); commit();
  const result = run('--minimum', 'lite', '--run');
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.profile, 'critical');
  assert.equal(report.stage, 'local-pass');
  assert.deepEqual(report.results.map(r => r.status), [0, 0, 0, 0, 0]);
  assert.ok(report.external.includes('owner-approval'));
});

test('invalid floors, dirty worktrees, missing controls and oversized changes stop execution', t => {
  const { write, commit, run } = fixture(t, { security: undefined });
  write('auth.js');
  assert.equal(run('--run').status, 2);
  commit();
  assert.equal(run('--minimum', 'unknown').status, 2);
  assert.match(run('--run').stderr, /Missing project task: security/);
  write('large', 'x\n'.repeat(201)); commit();
  assert.equal(run().status, 2);
});

test('a failed security task stops the local run before recovery', t => {
  const { write, commit, run } = fixture(t, { security: { run: 'node -e "process.exit(1)"' } });
  for (let i = 0; i < 5; i++) write('file' + i);
  commit();
  const result = run('--run');
  assert.equal(result.status, 1, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.profile, 'production');
  assert.equal(report.stage, 'failed');
  assert.equal(report.results.length, 3);
});
