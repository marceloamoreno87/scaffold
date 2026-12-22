import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ciRepair } from '../repair-ci.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'ci-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  git('init', '-q');
  git('config', 'user.email', 'test@example.org');
  git('config', 'user.name', 'Test');
  const file = 'parser.js';
  writeFileSync(join(root, file), 'bad');
  git('add', file);
  git('commit', '-qm', 'broken');
  const commit = git('rev-parse', 'HEAD');
  git('update-ref', 'refs/heads/repair-target', commit);
  const event = { commit, name: 'unit', conclusion: 'failure' };
  const attempts = new Set();
  const options = {
    root, file, check: 'unit', fixer: 'fixer', reviewer: 'reviewer',
    currentBase: () => git('rev-parse', 'refs/heads/repair-target'),
    reserve: ({ id }) => !attempts.has(id) && !!attempts.add(id),
    reproduce: () => 'failed',
    propose: ({ source }) => source.replace('bad', 'good'),
    validate: ({ cwd }) => readFileSync(join(cwd, file), 'utf8') === 'good',
    review: ({ cwd, ...candidate }) => ({ principal: 'reviewer',
      report: { ...candidate, verdict: 'approve', evidence: 'review/1', blockers: [] } }),
    publish: candidate => {
      git('update-ref', 'refs/heads/repair-target', candidate.commit, candidate.parent);
      return true;
    },
  };
  return { options, event, git };
}

test('repairs only the target ref and leaves local edits and index untouched', async t => {
  const { options, event, git } = fixture(t);
  writeFileSync(join(options.root, options.file), 'mine');
  assert.equal(await ciRepair(options)(event), true);
  assert.equal(git('show', 'repair-target:parser.js'), 'good');
  assert.equal(git('show', ':parser.js'), 'bad');
  assert.equal(readFileSync(join(options.root, options.file), 'utf8'), 'mine');
});

test('ignores unrelated events and never retries failed validation', async t => {
  const { options, event } = fixture(t);
  let count = 0;
  const repair = ciRepair({ ...options, propose: () => { count++; return 'still broken'; },
    review: () => assert.fail('review before green') });
  for (const patch of [{ name: 'other' }, { conclusion: 'success' }, { commit: '0'.repeat(40) }]) {
    assert.equal(await repair({ ...event, ...patch }), false);
  }
  assert.equal(count, 0);
  assert.equal(await repair(event), false);
  assert.equal(await repair(event), false);
  assert.equal(count, 1);
  assert.equal(options.currentBase(), event.commit);
});

test('rejects unsafe policy and unverified or oversized changes', async t => {
  const { options, event } = fixture(t);
  for (const file of ['.github/workflows/test.yml', 'auth.js', 'a.spec.ts', 'handler_test.go', 'tests/parser.js', '../x']) {
    assert.throws(() => ciRepair({ ...options, file }));
  }
  assert.throws(() => ciRepair({ ...options, fixer: options.reviewer }));
  for (const patch of [{ reproduce: () => 'passed', propose: () => assert.fail() },
    { propose: () => 'x\n'.repeat(201), validate: () => assert.fail() },
    { propose: () => 'bad' }, { propose: () => 'binary\0' }, { review: () => null }]) {
    assert.equal(await ciRepair({ ...options, reserve: () => true, ...patch })(event), false);
    assert.equal(options.currentBase(), event.commit);
  }
});

test('stops when the failed revision moves during proposal', async t => {
  const { options, event, git } = fixture(t);
  const moved = git('commit-tree', 'HEAD^{tree}', '-p', event.commit, '-m', 'new');
  const repair = ciRepair({ ...options, propose() {
    git('update-ref', 'refs/heads/repair-target', moved, event.commit);
    return 'good';
  }, validate: () => assert.fail('stale repair') });
  assert.equal(await repair(event), false);
  assert.equal(options.currentBase(), moved);
});
