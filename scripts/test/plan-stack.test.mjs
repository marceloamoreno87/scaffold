import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function setup(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'stack-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  const write = (path, value) => writeFileSync(join(cwd, path), value);
  const commit = () => { git('add', '.'); git('commit', '-qm', 'slice'); return git('rev-parse', 'HEAD'); };
  const plan = () => spawnSync(process.execPath, ['scripts/plan-stack.mjs', '--base', 'main'], { cwd, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.org');
  mkdirSync(join(cwd, 'scripts/lib'), { recursive: true });
  for (const file of ['plan-stack', 'classify-change', 'journey-impact', 'run-journeys', 'project',
    'lib/project-config', 'lib/project-environment']) {
    copyFileSync(new URL('../' + file + '.mjs', import.meta.url), join(cwd, 'scripts', file + '.mjs'));
  }
  write('scaffold.config.json', JSON.stringify({ version: 1, stack: 'Node', packages: { app: {
    path: '.', gates: [{ name: 'Syntax', run: 'node --check a.mjs' }],
    tests: { all: null, file: { run: 'node {file}' }, name: null, unit: null, changed: null, integration: null, e2e: null },
  } } }));
  mkdirSync(join(cwd, 'verification'));
  const entries = ['a', 'b'].map(id => {
    mkdirSync(join(cwd, id));
    write(id + '.mjs', "import { readFileSync } from 'node:fs'; if (!readFileSync('" + id + "/one').length) throw Error();");
    return { id, paths: [id], expected: 'Find ' + id, testFile: id + '.mjs' };
  });
  write('verification/journeys.json', JSON.stringify(entries));
  const base = commit();
  git('switch', '-qc', 'topic');
  return { cwd, git, write, commit, base, plan };
}

test('packs by journey and actual diff, then verifies each tip against its own base', t => {
  const { cwd, git, write, commit, base, plan } = setup(t);
  write('a/one', 'x\n'.repeat(120)); commit();
  write('a/two', 'x\n'.repeat(80)); const first = commit();
  write('a/three', 'x'); const second = commit();
  write('b/one', 'x'); const last = commit();
  const result = plan();
  assert.equal(result.status, 0, result.stderr);
  const stack = JSON.parse(result.stdout);
  assert.deepEqual(stack.map(p => [p.dependsOn, p.base, p.head, p.lines, p.checks[0].id]),
    [[null, base, first, 200, 'a'], [1, first, second, 1, 'a'], [2, second, last, 1, 'b']]);
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(git('rev-parse', 'HEAD'), last);
  for (const { head, verify } of stack) {
    const dir = join(cwd, 'tip');
    git('worktree', 'add', '--detach', '-q', dir, head);
    const output = execFileSync(process.execPath, verify.slice(1), { cwd: dir, encoding: 'utf8' });
    assert.equal(JSON.parse(output).results[0].result, 'PASS');
    git('worktree', 'remove', dir);
  }
});

test('splits at eight files and isolates unmapped changes', t => {
  const { write, commit, plan } = setup(t);
  for (let i = 0; i < 8; i++) write('a/' + i, 'x');
  commit();
  for (const file of ['a/ninth', 'unknown', 'other']) { write(file, 'x'); commit(); }
  assert.deepEqual(JSON.parse(plan().stdout).map(p => [p.paths.length, p.checks.length]),
    [[8, 1], [1, 1], [1, 2], [1, 2]]);
});

test('rejects dirty, oversized, binary and missing-test inputs without partial plans', t => {
  for (const content of ['x\n'.repeat(201), 'binary\0']) {
    const { write, plan, commit } = setup(t);
    write('a/new', content);
    assert.equal(plan().status, 2);
    commit();
    assert.equal(plan().status, 2);
    assert.equal(plan().stdout, '');
  }
  const { git, plan, commit } = setup(t);
  git('rm', 'a.mjs'); commit();
  assert.equal(plan().status, 2);
});
