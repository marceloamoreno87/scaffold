import { evaluationContext } from '../evaluation-context.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const notes = { summary: 'Implemented parser', decisions: ['Retain plain output'],
  blockers: [], next: 'Check JSON errors', evidence: ['docs/report.md'] };

function setup(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'handoff-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  const write = (path, content) => writeFileSync(join(cwd, path), content);
  git('init', '-q');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.org');
  mkdirSync(join(cwd, 'docs'));
  write('docs/prd_progress.json', JSON.stringify({ features: { F01: { name: 'CLI', status: 'implementing', dependencies: [] } } }));
  write('docs/report.md', 'Parser tests passed');
  git('add', '.');
  git('commit', '-qm', 'initial');
  const run = (script = 'handoff', id = 'F01', input = notes) => spawnSync(process.execPath,
    [fileURLToPath(new URL('../' + script + '.mjs', import.meta.url)), id],
    { cwd, encoding: 'utf8', input: JSON.stringify(input) });
  return { cwd, git, write, run, file: join(cwd, 'handoffs/F01.json') };
}

test('records only explicit notes and leaves progress unchanged', t => {
  const { run, git, file } = setup(t);
  assert.equal(run().status, 0);
  const record = JSON.parse(readFileSync(file));
  assert.equal(record.revision, git('rev-parse', 'HEAD'));
  assert.deepEqual(record.notes, notes);
  assert.equal(git('diff', '--name-only'), '');
  assert.equal(run().status, 2);
});

test('rejects invalid IDs, missing evidence and unknown fields without writing', t => {
  const { run, file } = setup(t);
  for (const id of ['F02', '../F01']) assert.equal(run('handoff', id).status, 2);
  for (const change of [{ evidence: ['missing'] }, { next: '' }, { token: 'private' }]) {
    assert.equal(run('handoff', 'F01', { ...notes, ...change }).status, 2);
  }
  assert.ok(!existsSync(file));
});

test('never follows a symlinked handoff directory', t => {
  const { cwd, run, git } = setup(t);
  symlinkSync('docs', join(cwd, 'handoffs'));
  git('add', 'handoffs');
  git('commit', '-qm', 'link');
  assert.equal(run().status, 2);
  assert.ok(!existsSync(join(cwd, 'docs/F01.json')));
});

function commit(git) {
  git('add', '.');
  git('commit', '-qm', 'checkpoint');
}

test('a second clone reads committed context without executing notes or taking a lock', t => {
  const { git, run, cwd } = setup(t);
  const data = { ...notes, next: 'touch unexpected' };
  assert.equal(run('handoff', 'F01', data).status, 0);
  commit(git);
  git('clone', '-q', '.', 'second');
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('../resume.mjs', import.meta.url)), 'F01'],
    { cwd: join(cwd, 'second'), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).result, 'READY');
  assert.deepEqual(JSON.parse(result.stdout).notes, data);
  assert.equal(git('-C', 'second', 'status', '--porcelain'), '');
  assert.ok(!existsSync(join(cwd, 'second/.pids')));
});

test('missing, dirty or invalid snapshots never return context', t => {
  const { git, run, file, write } = setup(t);
  assert.equal(run('resume').status, 2);
  assert.equal(run().status, 0);
  assert.equal(run('resume').status, 2);
  const record = JSON.parse(readFileSync(file));
  for (const patch of [{ revision: '0'.repeat(40) }, { status: 'pending' }, { id: 'F02' },
    { notes: { ...notes, evidence: ['missing'] } }]) {
    write('handoffs/F01.json', JSON.stringify({ ...record, ...patch }));
    commit(git);
    const result = run('resume');
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
  }
});

test('changed evidence requires review and suppresses old instructions', t => {
  const { git, run, write } = setup(t);
  assert.equal(run().status, 0);
  commit(git);
  write('docs/report.md', 'Failed');
  commit(git);
  const result = run('resume');
  assert.equal(result.status, 1);
  const report = JSON.parse(result.stdout);
  assert.equal(report.result, 'REVIEW');
  assert.deepEqual(report.changed, ['docs/report.md']);
  assert.ok(!('notes' in report));
});

test('blockers, unresolved dependencies and inactive states require review', t => {
  const { git, run, write } = setup(t);
  write('docs/prd_progress.json', JSON.stringify({ features: {
    F01: { name: 'CLI', status: 'pr-blocked', dependencies: ['F02'] },
    F02: { name: 'Library', status: 'pending', dependencies: [] }
  } }));
  commit(git);
  assert.equal(run('handoff', 'F01', { ...notes, blockers: ['Waiting'] }).status, 0);
  commit(git);
  const result = run('resume');
  assert.equal(result.status, 1);
  const report = JSON.parse(result.stdout);
  assert.deepEqual(report.pending, ['F02']);
  assert.deepEqual(report.reasons, ['dependencies', 'blockers', 'feature-status']);
});

test('rejects an existing snapshot from a divergent branch', t => {
  const { git, run, write } = setup(t);
  const base = git('rev-parse', 'HEAD');
  git('checkout', '-qb', 'other-client');
  write('other.txt', 'other change');
  commit(git);
  assert.equal(run().status, 0);
  commit(git);
  git('checkout', '-q', '--detach', base);
  git('checkout', 'other-client', '--', 'handoffs/F01.json');
  commit(git);
  assert.equal(run('resume').status, 2);
});

test('handoff saves preserve the implementation digest, source edits invalidate it', t => {
  const { cwd, git, write, run } = setup(t);
  mkdirSync(join(cwd, 'docs/F01-parser'));
  write('docs/F01-parser/contract.md', 'Parser');
  write('docs/PRD.md', 'Read input');
  write('parser.js', 'export const version = 1;');
  commit(git);
  const digest = () => evaluationContext('F01', cwd).implementation_sha256;
  const initial = digest();
  for (const summary of ['First', 'Second']) {
    assert.equal(run('handoff', 'F01', { ...notes, summary }).status, 0);
    commit(git);
    assert.equal(digest(), initial);
    const result = run('resume');
    assert.equal(result.status, 0);
    assert.equal(JSON.parse(result.stdout).notes.summary, summary);
  }
  write('parser.js', 'export const version = 2;');
  assert.notEqual(digest(), initial);
});

test('the handoff directory cannot hide unrelated implementation files', t => {
  const { cwd, git, write, run, file } = setup(t);
  mkdirSync(join(cwd, 'docs/F01-parser'));
  write('docs/F01-parser/contract.md', 'Parser');
  write('docs/PRD.md', 'Read input');
  commit(git);
  assert.equal(run().status, 0);
  const digest = () => evaluationContext('F01', cwd).implementation_sha256;
  const initial = digest();
  const record = JSON.parse(readFileSync(file));
  for (const value of ['{', '{}', JSON.stringify({ ...record, extra: true }),
    JSON.stringify({ ...record, id: 'F02' }), JSON.stringify({ ...record, notes: {} })]) {
    write('handoffs/F01.json', value);
    assert.notEqual(digest(), initial);
  }
  write('handoffs/F01.json', JSON.stringify(record));
  assert.equal(digest(), initial);
  write('handoffs/parser.js', 'export const version = 1;');
  assert.notEqual(digest(), initial);
});
