import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, createReadStream, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { agentAdapter, codexAdapter } from './codex-adapter.mjs';

async function snapshot({ task, base, dir, cwd, branch }) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' });
  const head = git('rev-parse', 'HEAD').trim();
  if (git('symbolic-ref', 'HEAD').trim() !== 'refs/heads/' + branch) throw new Error('Unexpected branch');
  git('merge-base', '--is-ancestor', base, head);
  const index = git('write-tree').trim();
  const temp = mkdtempSync(join(dir, 'snapshot-'));
  let tree;
  try {
    const path = join(temp, 'index');
    copyFileSync(git('rev-parse', '--path-format=absolute', '--git-path', 'index').trimEnd(), path);
    const env = { ...process.env, GIT_INDEX_FILE: path };
    execFileSync('git', ['add', '-A'], { cwd, env });
    tree = execFileSync('git', ['write-tree'], { cwd, env, encoding: 'utf8' }).trim();
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
  const changed = revision => git('diff', '--no-renames', '--ignore-submodules=none', '--name-only', '-z', base, revision, '--')
    .split('\0').filter(Boolean);
  const paths = changed(tree);
  const all = [...paths, ...changed(index), ...changed(head)];
  const outside = all.find(p => !task.writes.some(root => p === root || p.startsWith(root + '/')));
  if (outside || !paths.length) throw new Error(outside ? 'Outside declared scope: ' + outside : 'Empty change');

  const record = JSON.parse(readFileSync(join(dir, 'result.json'), 'utf8'));
  const result = { code: 0, signal: null, timedOut: false };
  if (!isDeepStrictEqual(record, { task, base, dir, cwd, branch, result })) throw new Error('Invalid worker record');
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(join(dir, 'worker.log'))) hash.update(chunk);
  return { head, index, tree, paths, logSha256: hash.digest('hex') };
}

export function verifiedCodexAdapter(options) {
  return verified(options, codexAdapter);
}

export function verifiedAgentAdapter(options) {
  return verified(options, agentAdapter);
}

function verified(options, factory) {
  const { verify, integrateBatch } = options;
  if (typeof verify !== 'function' || typeof integrateBatch !== 'function') throw new Error('Missing project policy');
  const approved = new Map();
  return factory({
    ...options,
    async verify(context) {
      const before = await snapshot(context);
      const input = structuredClone({ ...context, snapshot: before });
      if (await verify(input) !== true || !isDeepStrictEqual(before, await snapshot(context))) return false;
      approved.set(context.dir, before);
      return true;
    },
    async integrateBatch(contexts) {
      const checked = [];
      for (const context of contexts) {
        const expected = approved.get(context.dir);
        approved.delete(context.dir);
        if (!isDeepStrictEqual(expected, await snapshot(context))) return false;
        checked.push({ ...context, snapshot: expected });
      }
      return integrateBatch(checked);
    },
  });
}
