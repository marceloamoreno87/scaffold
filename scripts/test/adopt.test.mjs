import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync,
  statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'adopt-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, 'source');
  const target = join(dir, 'target');
  mkdirSync(join(root, 'scripts'), { recursive: true });
  mkdirSync(target);
  copyFileSync(new URL('../adopt.mjs', import.meta.url), join(root, 'scripts/adopt.mjs'));
  writeFileSync(join(root, 'scripts/check-harness.mjs'), 'validator', { mode: 0o755 });
  writeFileSync(join(root, 'README.md'), 'original');
  writeFileSync(join(root, 'app.js'), 'unrelated');
  const git = (...args) => execFileSync('git', args, { cwd: root }).toString().trim();
  git('init', '-q');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.org');
  git('add', '.');
  git('commit', '-qm', 'initial');
  writeFileSync(join(root, 'README.md'), 'uncommitted');
  const run = (...args) => spawnSync(process.execPath, [join(root, 'scripts/adopt.mjs'), target, ...args],
    { cwd: target, encoding: 'utf8' });
  return { root, target, run, git };
}

test('previews without writes, then installs tracked files once', t => {
  const { target, run } = setup(t);
  const readme = join(target, 'README.md');
  assert.equal(JSON.parse(run().stdout).applied, false);
  assert.ok(!existsSync(readme));
  assert.equal(run('--apply').status, 0);
  assert.equal(readFileSync(readme, 'utf8'), 'original');
  assert.ok(!existsSync(join(target, 'app.js')));
  assert.ok(statSync(join(target, 'scripts/check-harness.mjs')).mode & 0o100);
  assert.ok(JSON.parse(run('--apply').stdout).plan.every(row => row.action === 'same'));
});

test('preserves project files on conflict', t => {
  const { target, run } = setup(t);
  writeFileSync(join(target, 'README.md'), 'local');
  const result = run('--apply');
  assert.equal(result.status, 1);
  assert.equal(readFileSync(join(target, 'README.md'), 'utf8'), 'local');
  assert.ok(existsSync(join(target, 'scripts/adopt.mjs')));
});

test('blocks symlink traversal before writing anything', t => {
  const { root, target, run } = setup(t);
  symlinkSync(root, join(target, 'scripts'));
  assert.equal(run('--apply').status, 1);
  assert.ok(!existsSync(join(target, 'README.md')));
});

test('updates only unmodified files and preserves both kinds of local edits', t => {
  const { root, target, run, git } = setup(t);
  const base = git('rev-parse', 'HEAD');
  assert.equal(run('--apply').status, 0);
  writeFileSync(join(target, 'README.md'), 'local');
  writeFileSync(join(target, 'scripts/adopt.mjs'), 'customized');
  writeFileSync(join(root, 'scripts/check-harness.mjs'), 'v2');
  git('commit', '-qam', 'upgrade');
  const preview = JSON.parse(run('--from', base).stdout);
  assert.equal(readFileSync(join(target, 'scripts/check-harness.mjs'), 'utf8'), 'validator');
  assert.deepEqual(preview.plan.map(row => row.action).sort(), ['conflict', 'customized', 'update']);
  assert.equal(run('--apply', '--from', base).status, 1);
  assert.equal(readFileSync(join(target, 'README.md'), 'utf8'), 'local');
  assert.equal(readFileSync(join(target, 'scripts/adopt.mjs'), 'utf8'), 'customized');
  assert.equal(readFileSync(join(target, 'scripts/check-harness.mjs'), 'utf8'), 'v2');
});

test('keeps local deletions and never deletes retired files', t => {
  const { target, run, git } = setup(t);
  const base = git('rev-parse', 'HEAD');
  run('--apply');
  rmSync(join(target, 'scripts/adopt.mjs'));
  git('rm', '-qf', 'README.md');
  git('commit', '-qm', 'retire file');
  const result = run('--apply', '--from', base);
  assert.equal(result.status, 1);
  assert.ok(!existsSync(join(target, 'scripts/adopt.mjs')));
  assert.equal(readFileSync(join(target, 'README.md'), 'utf8'), 'original');
  assert.equal(run('--apply', '--from', 'HEAD').status, 2);
});

function quickstart(t) {
  const { root, target, git } = setup(t);
  mkdirSync(join(root, 'scripts/lib'));
  for (const name of ['start.mjs', 'doctor.mjs', 'lib/project-config.mjs']) {
    copyFileSync(new URL('../' + name, import.meta.url), join(root, 'scripts', name));
  }
  git('add', 'scripts');
  git('commit', '-qm', 'quick start');
  const start = (...args) => spawnSync(process.execPath, [join(root, 'scripts/start.mjs'), target, ...args],
    { cwd: target, encoding: 'utf8' });
  return { start, target, git, root };
}

test('previews without writing and guides a new project through first setup', t => {
  const { start, target, git } = quickstart(t);
  const preview = start('--json');
  assert.equal(preview.status, 0, preview.stderr);
  const report = JSON.parse(preview.stdout);
  assert.equal(report.mode, 'new');
  assert.equal(report.revision, git('rev-parse', 'HEAD'));
  assert.ok(!existsSync(join(target, 'scripts')));
  const apply = start('--apply', '--json');
  assert.equal(apply.status, 0, apply.stderr);
  const result = JSON.parse(apply.stdout);
  assert.equal(result.applied, true);
  assert.deepEqual(result.additions, report.additions);
  assert.match(result.next.join(' '), /stack-setup.*milestone/);
  assert.deepEqual(JSON.parse(start('--apply', '--json').stdout).additions, []);
});

test('shows existing stack, preserves custom files and never runs project code', t => {
  const { start, target } = quickstart(t);
  writeFileSync(join(target, 'README.md'), 'local');
  writeFileSync(join(target, 'go.mod'), 'module example');
  writeFileSync(join(target, 'CLAUDE.md'), 'keep');
  writeFileSync(join(target, 'scaffold.config.json'), 'private-value');
  const result = start('--apply');
  assert.equal(result.status, 1);
  assert.match(result.stdout, /existing project.*\(applied\)/);
  assert.match(result.stdout, /go.mod/);
  assert.match(result.stdout, /CLAUDE.md/);
  assert.match(result.stdout, /Preserved conflict "README.md"/);
  assert.doesNotMatch(result.stdout, /private-value/);
  assert.equal(readFileSync(join(target, 'README.md'), 'utf8'), 'local');
  assert.ok(existsSync(join(target, 'scripts/start.mjs')));
});

test('doctor-only blockers stop installation and malformed options fail safely', t => {
  const { start, target } = quickstart(t);
  symlinkSync('missing', join(target, 'scaffold.config.json'));
  const result = start('--apply', '--json');
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stdout).applied, false);
  assert.equal(start('--apply', '--unknown').status, 2);
  assert.ok(!existsSync(join(target, 'README.md')));
});

test('configured projects get verification commands without running them', t => {
  const { start, target } = quickstart(t);
  const { missing } = JSON.parse(start('--json').stdout).state;
  for (const path of missing.filter(name => !['scripts/check-harness.mjs', 'scripts/lib/project-config.mjs'].includes(name))) {
    const file = join(target, path);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, '');
  }
  const pkg = { path: '.', tests: { all: { run: 'touch unexpected' }, unit: null,
    integration: null, e2e: null, changed: null, file: null, name: null },
    gates: [{ name: 'check', run: 'touch unexpected' }] };
  writeFileSync(join(target, 'scaffold.config.json'), JSON.stringify({
    version: 1, stack: 'example', packages: { app: pkg },
  }));
  const result = start('--apply', '--json');
  const report = JSON.parse(result.stdout);
  assert.equal(report.state.readyToVerify, true);
  assert.equal(result.status, 0);
  assert.match(report.next.join(' '), /node scripts\/project.mjs test/);
  assert.ok(!existsSync(join(target, 'unexpected')));
});

function ciFixture(t) {
  const { start, target, git, root } = quickstart(t);
  const template = 'templates/scaffold-pr.yml';
  mkdirSync(join(root, 'scripts/templates'));
  copyFileSync(new URL('../' + template, import.meta.url), join(root, 'scripts', template));
  for (const name of ['classify-change', 'check-pr-size']) {
    writeFileSync(join(root, 'scripts', name + '.mjs'), 'console.log("trusted")');
  }
  git('add', 'scripts');
  git('commit', '-qm', 'CI template');
  const run = (...args) => start('--ci-only', '--json', ...args);
  const workflow = join(target, '.github/workflows/scaffold-pr.yml');
  const local = (...args) => execFileSync('git', args, { cwd: target });
  local('init', '-q');
  assert.equal(start('--apply').status, 0);
  assert.ok(!existsSync(workflow));
  assert.equal(run('--apply').status, 1);
  assert.ok(!existsSync(workflow));
  local('add', '.');
  local('-c', 'user.name=Test', '-c', 'user.email=test@example.org', 'commit', '-qm', 'policies');
  return { run, target, workflow, local };
}

test('CI is opt-in, scoped, repeatable and preserves existing workflows', t => {
  const { run, target, workflow } = ciFixture(t);
  const native = join(target, '.github/workflows/native.yml');
  mkdirSync(join(target, '.github/workflows'), { recursive: true });
  writeFileSync(native, 'native');
  writeFileSync(join(target, 'README.md'), 'local');
  const preview = JSON.parse(run().stdout);
  assert.deepEqual(preview.additions, ['.github/workflows/scaffold-pr.yml']);
  assert.ok(!existsSync(workflow));
  assert.equal(run('--apply').status, 0);
  const body = readFileSync(workflow, 'utf8');
  assert.match(body, /contents: read/);
  assert.match(body, /persist-credentials: false/);
  assert.match(body, /git show "\$BASE:scripts/);
  assert.doesNotMatch(body, /pull_request_target|secrets\./);
  assert.deepEqual(JSON.parse(run('--apply').stdout).additions, []);
  writeFileSync(workflow, 'custom');
  assert.equal(run('--apply').status, 1);
  assert.equal(readFileSync(workflow, 'utf8'), 'custom');
  assert.equal(readFileSync(native, 'utf8'), 'native');
  assert.equal(readFileSync(join(target, 'README.md'), 'utf8'), 'local');
});

test('CI rejects unsafe destinations and drift in either working or committed policy', t => {
  const { run, target, workflow, local } = ciFixture(t);
  const policy = join(target, 'scripts/check-pr-size.mjs');
  const original = readFileSync(policy);
  writeFileSync(policy, 'changed');
  assert.equal(run('--apply').status, 1);
  assert.ok(!existsSync(workflow));
  local('add', 'scripts/check-pr-size.mjs');
  writeFileSync(policy, original);
  assert.equal(run('--apply').status, 1);
  assert.ok(!existsSync(workflow));
  local('-c', 'user.name=Test', '-c', 'user.email=test@example.org', 'commit', '-qm', 'change policy');
  writeFileSync(policy, original);
  assert.equal(run('--apply').status, 1);
  assert.ok(!existsSync(workflow));
  symlinkSync(target, join(target, '.github'));
  assert.ok(JSON.parse(run('--apply').stdout).blocked.includes('.github/workflows/scaffold-pr.yml'));
  assert.ok(!existsSync(join(target, 'workflows')));
});
