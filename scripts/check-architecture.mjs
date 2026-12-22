import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function read(path) {
  let file = '.';
  for (const part of path.split('/')) {
    file = join(file, part);
    if (lstatSync(file).isSymbolicLink()) throw Error('Symlink in scoped path');
  }
  if (!lstatSync(file).isFile()) throw Error('Expected a regular file');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file));
  if (text.includes('\0')) throw Error('Expected UTF-8 source');
  return text;
}

function relative(path) {
  return typeof path === 'string' && !/[\\:\x00-\x1f]/.test(path)
    && path.split('/').every(part => part && part !== '.' && part !== '..' && part !== '.git');
}

function loadRules(path) {
  if (!relative(path)) throw Error('Expected a repository-relative policy');
  const rules = JSON.parse(read(path));
  if (!Array.isArray(rules) || !rules.length) throw Error('Expected architecture rules');
  const ids = new Set();
  for (const rule of rules) {
    const { id, scope, suffix, forbid } = rule;
    if (typeof id !== 'string' || !/^[\w.-]+$/.test(id) || ids.has(id) || Object.keys(rule).length !== 4
        || !relative(scope) || typeof suffix !== 'string' || !/^\.[\w.-]+$/.test(suffix)
        || !Array.isArray(forbid) || !forbid.length
        || !forbid.every(value => typeof value === 'string' && value.trim() && !/[\r\n\0]/.test(value))) {
      throw Error('Invalid or duplicate architecture rule');
    }
    ids.add(id);
  }
  return rules;
}

function check(rules) {
  const git = (...args) => execFileSync('git', args, { maxBuffer: 32 * 1024 * 1024 });
  if (git('rev-parse', '--show-prefix').length > 1) throw Error('Run at repository root');
  const files = git('ls-files', '--cached', '--others', '--exclude-standard', '-z');
  const paths = new TextDecoder('utf-8', { fatal: true }).decode(files).split('\0').filter(Boolean);
  const counts = new Map(rules.map(rule => [rule.id, 0]));
  const violations = [];
  for (const path of new Set(paths)) {
    const matching = rules.filter(r => path.endsWith(r.suffix) && (path === r.scope || path.startsWith(r.scope + '/')));
    if (!matching.length) continue;
    if (!relative(path)) throw Error('Unsafe source path');
    const lines = read(path).split(/\r?\n/);
    for (const { id, forbid } of matching) {
      counts.set(id, counts.get(id) + 1);
      lines.forEach((line, index) => {
        if (forbid.some(value => line.includes(value))) violations.push({ id, path, line: index + 1 });
      });
    }
  }
  const unmatched = [...counts].filter(([, n]) => !n).map(([id]) => id);
  const passed = !unmatched.length && !violations.length;
  return { passed, scanned: Object.fromEntries(counts), unmatched, violations };
}

try {
  if (process.argv.length !== 3) throw Error('Expected one policy file');
  const report = check(loadRules(process.argv[2]));
  console.log(JSON.stringify(report));
  if (!report.passed) process.exitCode = 1;
} catch {
  console.error('Check repository root, architecture policy and regular UTF-8 source files.');
  process.exitCode = 2;
}
