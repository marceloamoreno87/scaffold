import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  base: { type: 'string' },
  head: { type: 'string', default: 'HEAD' },
  'max-lines': { type: 'string', default: '200' },
  'max-files': { type: 'string', default: '8' },
}});

function limit(name) {
  const raw = values[name];
  if (!/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(Number(raw))) {
    throw new Error('Expected a positive integer for --' + name);
  }
  return Number(raw);
}

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' });
}

function commit(ref) {
  if (!ref) throw new Error('Provide --base <target branch or commit>');
  return git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}').trim();
}

const maxLines = limit('max-lines');
const maxFiles = limit('max-files');
const head = commit(values.head);
const base = git('merge-base', commit(values.base), head).trim();
const diff = git('diff', '--no-ext-diff', '--no-textconv', '--no-renames',
  '--numstat', '-z', base, head, '--');
const rows = diff.split('\0').filter(Boolean);
let lines = 0;
let binaries = 0;
for (const row of rows) {
  const [added, removed] = row.split('\t', 2);
  if (added === '-' && removed === '-') binaries++;
  else lines += Number(added) + Number(removed);
}

console.log(JSON.stringify({ base, head, files: rows.length, lines, binaries, maxFiles, maxLines }));
if (rows.length > maxFiles || lines > maxLines || binaries) {
  console.error('Split by independently verifiable behavior. Binary changes need separate review.');
  process.exitCode = 1;
}
