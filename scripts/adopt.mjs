import { execFileSync } from 'node:child_process';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, renameSync, rmSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const source = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const paths = ['.agents', '.playwright', 'docs', 'scripts', '.gitignore', 'AGENTS.md',
  'CLAUDE.md', 'GEMINI.md', 'README.md', 'plugins.md', '.codex/agents',
  '.codex/config.toml', '.codex/harness-sources.json'];
const git = (args, input) => execFileSync('git', args, { cwd: source, input, maxBuffer: 128 * 1024 ** 2 });
const stat = path => lstatSync(path, { throwIfNoEntry: false });

function distribution(ref) {
  const list = git(['ls-tree', '-rz', ref, '--', ...paths]).toString().split('\0').filter(Boolean);
  const files = list.map(line => {
    const match = /^(100644|100755) blob ([a-f0-9]+)\t([^\\:\r\n\t]+)$/.exec(line);
    if (!match || match[3].split('/').some(p => ['.', '..', '.git'].includes(p.toLowerCase()))) {
      throw new Error('Unsafe or unsupported distribution entry');
    }
    return { path: match[3], oid: match[2], mode: match[1] === '100755' ? 0o755 : 0o644 };
  });
  if (!files.some(f => f.path === 'scripts/check-harness.mjs')) throw new Error('Missing scaffold validator');
  const blobs = git(['cat-file', '--batch'], files.map(f => f.oid + '\n').join(''));
  let offset = 0;
  for (const file of files) {
    const end = blobs.indexOf(10, offset);
    const [oid, type, size] = blobs.toString('ascii', offset, end).split(' ');
    if (oid !== file.oid || type !== 'blob') throw new Error('Missing source object');
    file.bytes = blobs.subarray(end + 1, end + 1 + Number(size));
    offset = end + 2 + Number(size);
  }
  return files;
}

function classify(target, file, previous) {
  let parent = target;
  for (const part of file.path.split('/').slice(0, -1)) {
    parent = join(parent, part);
    const entry = stat(parent);
    if (entry && !entry.isDirectory()) return 'blocked';
  }
  const path = join(target, file.path);
  const entry = stat(path);
  if (!entry) return previous ? 'deleted-locally' : 'add';
  if (!entry.isFile()) return 'blocked';
  const bytes = readFileSync(path);
  if (bytes.equals(file.bytes)) return 'same';
  if (!previous) return 'conflict';
  if (bytes.equals(previous.bytes)) return 'update';
  return previous.oid === file.oid ? 'customized' : 'conflict';
}

function replace(target, file, previous) {
  const path = join(target, file.path);
  const dir = mkdtempSync(join(dirname(path), '.scaffold-update-'));
  try {
    const pending = join(dir, 'pending');
    const mode = stat(path).mode & 0o777;
    writeFileSync(pending, file.bytes, { flag: 'wx', mode });
    if (classify(target, file, previous) !== 'update') throw new Error('Destination changed during update');
    renameSync(pending, path);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function ciPlan(target, files) {
  const template = files.find(f => f.path === 'scripts/templates/scaffold-pr.yml');
  if (!template) throw new Error('Missing CI template');
  const workflow = { ...template, path: '.github/workflows/scaffold-pr.yml' };
  const policies = ['scripts/classify-change.mjs', 'scripts/check-pr-size.mjs'];
  const check = (...args) => execFileSync('git', args, { cwd: target, encoding: 'utf8', stdio: 'pipe' });
  const blocked = [];
  for (const path of policies) {
    const file = files.find(f => f.path === path);
    if (!file) throw new Error('Missing CI policy ' + path);
    try {
      const entry = check('ls-tree', 'HEAD', '--', path);
      const staged = check('ls-files', '--stage', '--', path);
      if (!check('rev-parse', '--show-prefix').trim() && classify(target, file) === 'same'
          && staged.includes(' ' + file.oid + ' 0\t' + path + '\n')
          && ['100644', '100755'].some(mode => entry === mode + ' blob ' + file.oid + '\t' + path + '\n')) continue;
    } catch {
      // An uninitialized repository has no committed base policies.
    }
    blocked.push({ path, action: 'blocked' });
  }
  return { workflow, blocked };
}

function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true,
    options: { 'ci-only': { type: 'boolean' }, apply: { type: 'boolean' }, from: { type: 'string' } } });
  if (positionals.length !== 1) throw new Error('Usage: node scripts/adopt.mjs <existing-directory> [--from <full-commit> | --ci-only] [--apply]');
  if (values['ci-only'] && values.from !== undefined) throw new Error('CI installation does not update files');
  const target = realpathSync(positionals[0]);
  const outside = (a, b) => relative(a, b).split(sep)[0] === '..';
  if (!stat(target).isDirectory() || !outside(source, target) || !outside(target, source)) {
    throw new Error('Use separate source and destination directories');
  }
  const revision = git(['rev-parse', 'HEAD']).toString().trim();
  const prior = new Map();
  if (values.from !== undefined) {
    if (!/^[a-f0-9]{40}$/.test(values.from)) throw new Error('Expected the full installed commit SHA');
    git(['merge-base', '--is-ancestor', values.from, revision]);
    for (const file of distribution(values.from)) prior.set(file.path, file);
  }
  const distributionFiles = distribution(revision);
  const ci = values['ci-only'] ? ciPlan(target, distributionFiles) : null;
  const files = ci ? [ci.workflow] : distributionFiles;
  const plan = files.map(file => ({ path: file.path, action: classify(target, file, prior.get(file.path)) }));
  if (ci) plan.push(...ci.blocked);
  const current = new Set(files.map(f => f.path));
  for (const path of prior.keys()) {
    if (!current.has(path)) plan.push({ path, action: 'retired' });
  }
  const blocked = plan.some(row => row.action === 'blocked');
  if (values.apply && !blocked) {
    for (const [i, file] of files.entries()) {
      if (plan[i].action === 'update') replace(target, file, prior.get(file.path));
      if (plan[i].action !== 'add') continue;
      if (classify(target, file) !== 'add') throw new Error('Destination changed during adoption');
      const path = join(target, file.path);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, file.bytes, { flag: 'wx', mode: file.mode });
    }
  }
  console.log(JSON.stringify({ revision, from: values.from, target, applied: Boolean(values.apply && !blocked), plan }));
  if (blocked || plan.some(row => ['conflict', 'retired', 'deleted-locally'].includes(row.action))) process.exitCode = 1;
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
