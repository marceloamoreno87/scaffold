import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkWave } from './check-wave.mjs';

function oid(value) {
  if (typeof value !== 'string' || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value)) {
    throw new Error('Expected a full Git object ID');
  }
  return value;
}

export function integrationQueue({ currentBase, validate, publish, root = process.cwd() }) {
  if (![currentBase, validate, publish].every(fn => typeof fn === 'function')) {
    throw new Error('Provide currentBase, validate and publish callbacks');
  }
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trimEnd();

  async function testCandidate(candidate) {
    const dir = mkdtempSync(join(tmpdir(), 'candidate-'));
    const cwd = join(dir, 'checkout');
    git('worktree', 'add', '-q', '--detach', cwd, candidate.commit);
    try {
      if (await validate({ ...candidate, cwd }) !== true) return false;
      return git('-C', cwd, 'rev-parse', 'HEAD') === candidate.commit
        && !git('-C', cwd, 'status', '--porcelain', '--untracked-files=all');
    } finally {
      // Leave dirty checkouts available for inspection.
      if (git('-C', cwd, 'status', '--porcelain', '--untracked-files=all')) {
        console.error('Retained modified validation worktree', cwd);
      } else {
        git('worktree', 'remove', cwd);
        rmdirSync(dir);
      }
    }
  }

  return async function integrateBatch(contexts) {
    if (checkWave(contexts.map(c => c.task)).conflicts.length) return false;
    for (const { task, base, snapshot } of contexts) {
      const parent = oid(await currentBase());
      git('merge-base', '--is-ancestor', oid(base), parent);
      const source = git('commit-tree', oid(snapshot.tree), '-p', base, '-m', task.id);
      const tree = oid(git('merge-tree', '--write-tree', parent, source).split('\n')[0]);
      const paths = git('diff', '--no-renames', '--ignore-submodules=none', '--name-only',
        '-z', parent, tree, '--').split('\0').filter(Boolean);
      if (!paths.length || paths.some(p => !task.writes.some(w => p === w || p.startsWith(w + '/')))) {
        return false;
      }
      const commit = git('commit-tree', tree, '-p', parent, '-m', task.id);
      const candidate = { id: task.id, parent, commit, tree };
      if (!await testCandidate(candidate) || await currentBase() !== parent) return false;
      if (await publish({ ...candidate }) !== true) return false;
      const landed = oid(await currentBase());
      git('merge-base', '--is-ancestor', parent, landed);
      if (git('rev-parse', landed + '^{tree}') !== tree) return false;
    }
    return true;
  };
}
