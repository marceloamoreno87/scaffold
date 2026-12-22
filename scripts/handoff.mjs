import { execFileSync } from 'node:child_process';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trimEnd();
}

export function checkpoint(id) {
  if (!/^F\d{2,}$/.test(id) || git('rev-parse', '--show-prefix')) throw new Error('Expected FXX at repository root');
  if (git('status', '--porcelain', '--untracked-files=normal')) throw new Error('Use a clean checkout');
  const revision = git('rev-parse', 'HEAD');
  const progress = JSON.parse(git('show', revision + ':docs/prd_progress.json'));
  const feature = progress.features?.[id];
  if (!feature || typeof feature.name !== 'string' || typeof feature.status !== 'string') {
    throw new Error('Unknown feature or invalid progress');
  }
  return { id, revision, name: feature.name, status: feature.status };
}

function validateText(text) {
  if (typeof text !== 'string' || !text.trim() || text.length > 500 || /[\x00-\x1f]/.test(text)) {
    throw new Error('Expected nonempty single-line notes up to 500 characters');
  }
}

export function validateNotes(notes, revision) {
  const fields = ['summary', 'decisions', 'blockers', 'next', 'evidence'];
  if (!notes || Object.keys(notes).some(key => !fields.includes(key))) throw new Error('Unexpected notes field');
  validateText(notes.summary);
  validateText(notes.next);
  for (const key of ['decisions', 'blockers', 'evidence']) {
    if (!Array.isArray(notes[key]) || notes[key].length > 20) throw new Error('Expected up to 20 entries per list');
    notes[key].forEach(validateText);
  }
  for (const path of notes.evidence) {
    if (/[\\:]/.test(path) || path.split('/').some(p => !p || p === '.' || p === '..')
        || git('cat-file', '-t', revision + ':' + path) !== 'blob') throw new Error('Expected tracked evidence files');
  }
}

function save(id, notes) {
  const point = checkpoint(id);
  validateNotes(notes, point.revision);
  const folder = 'docs/handoffs';
  const path = join(folder, id + '.json');
  const stat = name => lstatSync(name, { throwIfNoEntry: false });
  if (!stat('docs')?.isDirectory()) throw new Error('Unsafe docs directory');
  if (!stat(folder)) mkdirSync(folder);
  if (!stat(folder).isDirectory()) throw new Error('Unsafe handoff directory');
  if (stat(path)) {
    if (!stat(path).isFile()) throw new Error('Unsafe handoff file');
    const previous = git('show', point.revision + ':docs/handoffs/' + id + '.json');
    const old = JSON.parse(previous);
    if (old.version !== 1 || old.id !== id || !old.notes) throw new Error("Unrelated file");
    if (previous !== readFileSync(path, 'utf8').trimEnd()) throw new Error('Local handoff differs');
  }
  const dir = mkdtempSync(join(folder, '.saving-'));
  try {
    const pending = join(dir, 'record');
    const record = { version: 1, ...point, notes };
    writeFileSync(pending, JSON.stringify(record, null, 2) + '\n', { mode: 0o600 });
    renameSync(pending, path);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  console.log(path);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 3) throw new Error('Expected feature ID');
    save(process.argv[2], JSON.parse(readFileSync(0, 'utf8')));
  } catch {
    console.error('Handoff rejected. Check clean root, tracked progress, evidence paths and notes.');
    process.exitCode = 2;
  }
}
