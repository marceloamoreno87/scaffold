import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { classify } from './classify-change.mjs';
import { readMap, runJourneys } from './run-journeys.mjs';

export function impact(entries, paths) {
  const { files, risk } = classify(paths);
  const selected = new Set();
  const reasons = [];
  for (const { path, risk: level } of files) {
    const matches = entries.filter(entry => entry.testFile === path
      || entry.paths.some(root => path === root || path.startsWith(root + '/')));
    for (const entry of matches) selected.add(entry.id);
    if (level === 'R3' || level === 'R4') reasons.push({ path, reason: level });
    else if (path === 'verification/journeys.json') reasons.push({ path, reason: 'map changed' });
    else if (!matches.length) reasons.push({ path, reason: 'unmapped' });
  }
  const scope = reasons.length ? 'all' : 'mapped';
  const ids = entries.filter(entry => scope === 'all' || selected.has(entry.id)).map(entry => entry.id);
  return { risk, scope, reasons, ids };
}

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' });
}

function main() {
  const { values } = parseArgs({ options: { base: { type: 'string' }, run: { type: 'boolean' } } });
  if (!values.base) throw new Error('Provide --base <target branch or commit>');
  if (git('rev-parse', '--show-prefix').trim()) throw new Error('Run from the repository root');
  if (git('status', '--porcelain', '--untracked-files=normal')) throw new Error('Use a clean checkout');
  const target = git('rev-parse', '--verify', '--end-of-options', values.base + '^{commit}').trim();
  const head = git('rev-parse', 'HEAD').trim();
  const base = git('merge-base', target, head).trim();
  const paths = git('diff', '--no-ext-diff', '--no-renames', '--name-only',
    '-z', base, head, '--').split('\0').filter(Boolean);
  const entries = readMap();
  const plan = impact(entries, paths);
  const results = values.run ? runJourneys(entries, plan.ids) : undefined;
  console.log(JSON.stringify({ base, head, ...plan, results }));
  if (results?.some(row => row.result !== 'PASS')) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
