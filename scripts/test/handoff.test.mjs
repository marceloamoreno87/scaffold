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
  write('docs/prd_progress.json', JSON.stringify({ features: { F01: { name: 'CLI', status: 'implementing' } } }));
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
