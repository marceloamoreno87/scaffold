import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { impact } from './journey-impact.mjs';
import { parseMap } from './run-journeys.mjs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });

function measure(base, head) {
  const rows = git('diff', '--no-ext-diff', '--no-textconv', '--no-renames', '--numstat',
    '-z', base, head, '--').split('\0').filter(Boolean);
  let lines = 0;
  const paths = rows.map(row => {
    const [added, removed, ...path] = row.split('\t');
    if (added === '-' || removed === '-') throw Error('Review binary change separately at ' + head);
    lines += Number(added) + Number(removed);
    return path.join('\t');
  });
  if (!paths.length || paths.length > 8 || lines > 200) return null;
  const entries = parseMap(git('show', head + ':verification/journeys.json'));
  const { ids, scope, risk } = impact(entries, paths);
  return { base, head, lines, paths, ids, scope, risk };
}

function plan(target) {
  if (!target || git('rev-parse', '--show-prefix').trim() || git('status', '--porcelain')) {
    throw Error('Provide --base and use a clean repository root');
  }
  const base = git('rev-parse', '--verify', '--end-of-options', target + '^{commit}').trim();
  const head = git('rev-parse', 'HEAD').trim();
  if (git('merge-base', base, head).trim() !== base || base === head) {
    throw Error('Expected a nonempty topic branch based on the supplied target');
  }
  const stack = [];
  let parent = base;
  for (const row of git('rev-list', '--reverse', '--parents', base + '..' + head).trim().split('\n')) {
    const [sha, prior, merge] = row.split(' ');
    if (merge || prior !== parent) throw Error('Expected linear commits at ' + sha);
    const item = measure(parent, sha);
    if (!item) throw Error('Split oversized or remove empty commit before planning: ' + sha);
    const last = stack.at(-1);
    // Never combine full-suite fallbacks just because their selected IDs match.
    if (last?.scope === 'mapped' && item.scope === 'mapped'
        && JSON.stringify(last.ids) === JSON.stringify(item.ids)) {
      const combined = measure(last.base, sha);
      if (combined) stack[stack.length - 1] = combined;
      else stack.push(item);
    } else stack.push(item);
    parent = sha;
  }
  return stack.map(({ ids, ...pr }, index) => {
    const entries = parseMap(git('show', pr.head + ':verification/journeys.json'));
    const checks = entries.filter(e => ids.includes(e.id)).map(({ id, expected, testFile }) => {
      const entry = git('--literal-pathspecs', 'ls-tree', '-z', pr.head, '--', testFile);
      if (!/^100(644|755) blob /.test(entry)) throw Error('Missing regular test for ' + id + ' at ' + pr.head);
      return { id, expected, testFile };
    });
    return { number: index + 1, dependsOn: index || null, ...pr, checks,
      verify: ['node', 'scripts/journey-impact.mjs', '--base', pr.base, '--run'] };
  });
}

try {
  const { values } = parseArgs({ options: { base: { type: 'string' } } });
  console.log(JSON.stringify(plan(values.base), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
