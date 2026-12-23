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
  for (const file of ['regressions', 'verify-profile', 'check-pr-size', 'classify-change', 'project', 'run-journeys',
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
  return { write, commit, run, git, cwd };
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

function regression(t) {
  const project = fixture(t);
  const { cwd, write, commit } = project;
  const record = 'verification/scaffold-regressions/BUG-7.json';
  const invoke = (...args) => spawnSync(process.execPath, ['scripts/regressions.mjs', ...args], { cwd, encoding: 'utf8' });
  const capture = () => invoke('capture', 'BUG-7', 'total.mjs');
  const check = () => invoke('check');
  write('add.mjs', 'export const add = (a,b) => a-b;');
  write('total.mjs', `
    import { add } from './add.mjs';
    const correct = add(2, 3) === 5;
    console.log('REGRESSION BUG-7 ' + (correct ? 'PASS' : 'FAIL'));
    if (!correct) process.exitCode = 1;
  `);
  commit();
  return { ...project, capture, check, record };
}

test('records a reproduction, proves the fix and catches recurrence even on Lite', t => {
  const { capture, check, write, commit, git, run, record } = regression(t);
  const red = capture();
  assert.equal(red.status, 0, red.stderr);
  assert.equal(check().status, 1);
  write('add.mjs', 'export const add = (a,b) => a+b;');
  assert.equal(check().status, 0);
  commit();
  const added = run('--run');
  assert.equal(added.status, 0, added.stderr);
  git('branch', '-f', 'main', 'HEAD');
  write('README.md'); commit();
  const result = run('--run');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).profile, 'lite');
  write('add.mjs', 'export const add = (a,b) => a-b;'); commit();
  const failed = run('--run');
  assert.equal(failed.status, 1);
  assert.deepEqual(JSON.parse(failed.stdout).results[0].args, ['scripts/regressions.mjs', 'check']);
  assert.equal(capture().status, 2);
  git('rm', record); commit();
  assert.match(run('--run').stderr, /records must be preserved/);
});

test('unrelated failures, false greens and test edits cannot earn a pass', t => {
  const { capture, check, write, commit, git } = regression(t);
  for (const body of ["throw Error('setup')", "console.log('REGRESSION BUG-7 FAIL')",
    "console.log('REGRESSION BUG-8 FAIL');process.exitCode=1"]) {
    write('total.mjs', body); commit();
    assert.equal(capture().status, 2);
    assert.equal(git('status', '--porcelain').length, 0);
  }
  git('restore', '--source=HEAD~3', '--', 'total.mjs'); commit();
  assert.equal(capture().status, 0);
  write('total.mjs', "console.log('REGRESSION BUG-7 PASS')");
  assert.equal(check().status, 2);
});
