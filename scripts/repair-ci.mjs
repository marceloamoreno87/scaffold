import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { classifyPath } from './classify-change.mjs';
import { checkWave } from './check-wave.mjs';
import { reviewedQueue } from './reviewed-queue.mjs';

// One trusted project-selected source file and one attempt per failing revision.
export function ciRepair({ root = process.cwd(), file, check, reserve, reproduce, propose,
  currentBase, fixer, ...policy }) {
  checkWave([{ id: 'repair', writes: [file] }]);
  if (classifyPath(file)[1] !== 'application or unknown path' || /(^|\/)\./.test(file)
      || /(^|[./_-])(spec|tests?|__tests__)([./_-]|$)/i.test(file)
      || typeof check !== 'string' || !check.trim() || typeof fixer !== 'string'
      || !/^[a-z0-9][a-z0-9._@/-]{0,127}$/.test(fixer) || fixer === policy.reviewer
      || ![reserve, reproduce, propose, currentBase, policy.validate].every(fn => typeof fn === 'function')) {
    throw new Error('Invalid repair policy');
  }
  const git = (args, input, env = process.env) => execFileSync('git', args,
    { cwd: root, input, env, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
  return async function repair(event) {
    const { commit, name, conclusion } = event;
    if (name !== check || conclusion !== 'failure' || typeof commit !== 'string'
        || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit) || await currentBase() !== commit) return false;
    const id = 'repair-' + commit;
    const request = Object.freeze({ id, commit, check, file });
    const integrate = reviewedQueue({ ...policy, root, currentBase, authorFor: () => fixer,
      validate: candidate => candidate.parent === commit && policy.validate(candidate),
    });
    if (await reserve(request) !== true || await reproduce(request) !== 'failed') return false;
    const entry = git(['--literal-pathspecs', 'ls-tree', '-z', commit, '--', file]);
    if (!entry.startsWith('100644 blob ') || !entry.endsWith('\t' + file + '\0')) return false;
    const source = git(['show', commit + ':' + file]);
    if (source.includes('\0') || source.includes('\uFFFD')) return false;
    const content = await propose({ ...request, source });
    if (typeof content !== 'string' || !content.trim() || content === source || content.includes('\0')
        || Buffer.byteLength(content) > 1024 * 1024 || await currentBase() !== commit) return false;

    const dir = mkdtempSync(join(tmpdir(), 'repair-'));
    let tree;
    try {
      const env = { ...process.env, GIT_INDEX_FILE: join(dir, 'index') };
      const blob = git(['hash-object', '-w', '--stdin'], content).trim();
      git(['read-tree', commit], undefined, env);
      git(['update-index', '--cacheinfo', '100644', blob, file], undefined, env);
      tree = git(['write-tree'], undefined, env).trim();
      const stat = git(['diff', '--no-ext-diff', '--no-textconv', '--numstat', '-z', commit, tree, '--']);
      const [added, removed, path] = stat.split('\t');
      if (path !== file + '\0' || !(Number(added) + Number(removed) <= 200)) return false;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    return integrate([{ task: { id, writes: [file] }, base: commit, snapshot: { tree } }]);
  };
}
