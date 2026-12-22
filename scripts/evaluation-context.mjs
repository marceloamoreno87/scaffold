#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const excludedDirectories = new Set(['.git', 'docs', 'node_modules', '.pids', '.playwright-cli', '.next', 'dist', 'coverage']);

function implementationFiles(root) {
  const git = existsSync(join(root, '.git'))
    ? spawnSync('git', ['-C', root, 'ls-files', '--cached', '--others', '--exclude-standard', '-z'], { encoding: 'utf8' })
    : { status: 1, stdout: '' };
  if (git.status === 0) {
    return git.stdout.split('\0')
      .filter((path) => path && !path.startsWith('docs/') && !path.startsWith('.env'))
      .filter((path) => {
        try {
          lstatSync(join(root, path));
          return true;
        } catch {
          return false;
        }
      })
      .sort();
  }
  const files = [];
  function walk(directory) {
    for (const name of readdirSync(directory)) {
      if (excludedDirectories.has(name) || name.startsWith('.env')) continue;
      const path = join(directory, name);
      const stat = lstatSync(path);
      if (stat.isDirectory()) walk(path);
      else files.push(relative(root, path).split(sep).join('/'));
    }
  }
  walk(root);
  return files.sort();
}

// Only the reserved v1 record shape is metadata. Hash unrelated files,
// malformed records, symlinks and executable files as implementation inputs.
function isHandoff(path, absolute, stat) {
  const match = /^handoffs\/(F\d{2,})\.json$/.exec(path);
  if (!match || !stat.isFile() || (stat.mode & 0o111) || stat.size > 256 * 1024) return false;
  const line = value => typeof value === 'string' && value.trim().length > 0
    && value.length <= 500 && !/[\x00-\x1f]/.test(value);
  try {
    const record = JSON.parse(readFileSync(absolute, 'utf8'));
    const { version, id, revision, name, status, notes } = record;
    return Object.keys(record).length === 6 && version === 1 && id === match[1]
      && typeof revision === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(revision)
      && line(name) && line(status) && Object.keys(notes).length === 5
      && line(notes.summary) && line(notes.next)
      && [notes.decisions, notes.blockers, notes.evidence].every(list =>
        Array.isArray(list) && list.length <= 20 && list.every(line));
  } catch {
    return false;
  }
}

function hashImplementation(root) {
  const hash = createHash('sha256');
  for (const path of implementationFiles(root)) {
    const absolute = join(root, path);
    const stat = lstatSync(absolute);
    if (isHandoff(path, absolute, stat)) continue;
    hash.update(path);
    hash.update('\0');
    hash.update(stat.isSymbolicLink() ? `symlink:${readlinkSync(absolute)}` : `mode:${stat.mode}`);
    if (!stat.isSymbolicLink()) hash.update(readFileSync(absolute));
    hash.update('\0');
  }
  return hash.digest('hex');
}

function featureDirectory(root, id) {
  const matches = readdirSync(join(root, 'docs')).filter((name) => name.startsWith(`${id}-`));
  if (matches.length !== 1) throw new Error(`${id}: expected one feature directory, found ${matches.length}.`);
  return join(root, 'docs', matches[0]);
}

function fileHash(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

export function evaluationContext(id, root = defaultRoot) {
  if (!/^F\d{2,}$/.test(id)) throw new Error(`Invalid feature ID: ${id}.`);
  const feature = featureDirectory(root, id);
  const head = existsSync(join(root, '.git'))
    ? spawnSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' })
    : { status: 1, stdout: '' };
  return {
    commit: head.status === 0 ? head.stdout.trim() : 'unavailable',
    implementation_sha256: hashImplementation(root),
    contract_sha256: fileHash(join(feature, 'contract.md')),
    prd_sha256: fileHash(join(root, 'docs/PRD.md')),
  };
}

function main() {
  const id = process.argv[2];
  if (!id) throw new Error('Usage: node scripts/evaluation-context.mjs <feature-id> [--json].');
  const context = evaluationContext(id);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(context));
    return;
  }
  console.log([
    `**Commit:** \`${context.commit}\``,
    `**Implementation SHA-256:** \`${context.implementation_sha256}\``,
    `**Contract SHA-256:** \`${context.contract_sha256}\``,
    `**PRD SHA-256:** \`${context.prd_sha256}\``,
  ].join('\n'));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(`[evaluation-context] FAILED: ${error.message}`);
    process.exitCode = 1;
  }
}
