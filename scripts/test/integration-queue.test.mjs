import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { integrationQueue } from '../integration-queue.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'queue-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.org');
  git('commit', '-qm', 'base', '--allow-empty');
  const base = git('rev-parse', 'HEAD');
  git('switch', '-q', '--detach');
  const contexts = ['a', 'b', 'c'].map(id => {
    writeFileSync(join(root, id), id);
    git('add', id);
    const tree = git('write-tree');
    git('reset', '-q', 'HEAD', '--', id);
    return { task: { id, writes: [id] }, base, snapshot: { tree } };
  });
  const calls = [];
  const options = {
    root, currentBase: () => git('rev-parse', 'refs/heads/main'),
    validate: ({ id }) => { calls.push(id); return true; },
    publish({ parent, commit }) {
      git('update-ref', 'refs/heads/main', commit, parent);
      return true;
    },
  };
  return { git, contexts, options, calls, base };
}

test('rebuilds each candidate with earlier changes and leaves the coordinator alone', async t => {
  const { options, contexts, git, base } = fixture(t);
  const seen = [];
  options.validate = ({ id, cwd }) => {
    seen.push(id);
    assert.deepEqual(['a', 'b', 'c'].filter(x => existsSync(join(cwd, x))), seen);
    return true;
  };
  assert.equal(await integrationQueue(options)(contexts), true);
  assert.deepEqual(seen, ['a', 'b', 'c']);
  assert.equal(git('rev-parse', 'HEAD'), base);
  assert.equal(git('worktree', 'list', '--porcelain').split('worktree ').length, 2);
});

test('stops on regression without undoing the earlier accepted item', async t => {
  const { options, contexts, git, calls } = fixture(t);
  options.validate = ({ id }) => { calls.push(id); return id !== 'b'; };
  assert.equal(await integrationQueue(options)(contexts), false);
  assert.deepEqual(calls, ['a', 'b']);
  assert.equal(git('ls-tree', '--name-only', 'main'), 'a');
});

test('does not publish when the base moves during validation', async t => {
  const { options, contexts, git, base } = fixture(t);
  options.validate = () => {
    const moved = git('commit-tree', contexts[2].snapshot.tree, '-p', base, '-m', 'other');
    git('update-ref', 'refs/heads/main', moved, base);
    return true;
  };
  options.publish = () => assert.fail('stale candidate');
  assert.equal(await integrationQueue(options)(contexts), false);
});

test('checks the landed tree even when publication reports success', async t => {
  const { options, contexts, calls } = fixture(t);
  options.publish = () => true;
  assert.equal(await integrationQueue(options)(contexts), false);
  assert.deepEqual(calls, ['a']);
});

test('rejects undeclared paths before running validation', async t => {
  const { options, contexts, calls } = fixture(t);
  contexts[0].task.writes = ['other'];
  assert.equal(await integrationQueue(options)(contexts), false);
  assert.deepEqual(calls, []);
});

test('a real Git conflict prevents validation and publication', async t => {
  const { options, contexts, calls, git, base } = fixture(t);
  writeFileSync(join(options.root, 'a'), 'concurrent');
  git('add', 'a');
  const moved = git('commit-tree', git('write-tree'), '-p', base, '-m', 'other');
  git('update-ref', 'refs/heads/main', moved, base);
  await assert.rejects(integrationQueue(options)(contexts), /merge-tree/);
  assert.deepEqual(calls, []);
  assert.equal(options.currentBase(), moved);
});
