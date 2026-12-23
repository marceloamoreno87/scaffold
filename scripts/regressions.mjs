import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const folder = 'verification/scaffold-regressions';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd();
const valid = id => typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(id);

function inspect(file) {
  if (typeof file !== 'string' || /^[-/]/.test(file) || /[\\:\x00-\x1f]/.test(file)) throw Error('Invalid test path');
  let path = '.';
  for (const part of file.split('/')) {
    if (!part.trim() || part === '.' || part === '..' || part.toLowerCase() === '.git') throw Error('Invalid path');
    path = join(path, part);
    if (lstatSync(path).isSymbolicLink()) throw Error('Symlink in test or record');
  }
  if (!lstatSync(file).isFile()) throw Error('Expected a regular file');
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

function exercise({ id, file, digest }, expected) {
  if (!valid(id) || inspect(file) !== digest) throw Error('Invalid ID or changed regression test');
  const result = spawnSync(process.execPath, ['scripts/project.mjs', 'test', 'file', file],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 4 * 1024 * 1024 });
  const markers = (result.stdout ?? '').split(/\r?\n/).filter(line => line.startsWith('REGRESSION '));
  return !result.error && result.status === (expected === 'FAIL' ? 1 : 0)
    && markers.length === 1 && markers[0] === 'REGRESSION ' + id + ' ' + expected && inspect(file) === digest;
}

function capture(id, file) {
  if (!valid(id)) throw Error('Expected a stable defect ID');
  const revision = git('rev-parse', 'HEAD');
  const record = { id, file, digest: inspect(file), revision };
  git('--literal-pathspecs', 'ls-files', '--error-unmatch', '--', file);
  if (git('status', '--porcelain') || !exercise(record, 'FAIL')
      || git('status', '--porcelain') || git('rev-parse', 'HEAD') !== revision) {
    throw Error('Expected a clean committed reproduction with the exact failure marker');
  }
  for (const dir of ['verification', folder]) {
    if (!lstatSync(dir, { throwIfNoEntry: false })) mkdirSync(dir);
    if (!lstatSync(dir).isDirectory()) throw Error('Unsafe record directory');
  }
  writeFileSync(join(folder, id + '.json'), JSON.stringify(record, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ id, revision, stage: 'reproduced' }));
}

function check() {
  if (!lstatSync('verification').isDirectory() || !lstatSync(folder).isDirectory()) throw Error('Unsafe directory');
  const files = readdirSync(folder).filter(name => name.endsWith('.json')).sort();
  if (!files.length) throw Error('No regression records');
  const records = files.map(name => {
    const path = join(folder, name);
    inspect(path);
    let record;
    try { record = JSON.parse(readFileSync(path, 'utf8')); } catch { throw Error('Malformed regression record'); }
    if (!valid(record?.id) || name !== record.id + '.json' || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(record.revision)
        || inspect(record.file) !== record.digest) throw Error('Invalid regression record or test drift: ' + name);
    return record;
  });
  const results = records.map(record => ({ id: record.id, passed: exercise(record, 'PASS') }));
  console.log(JSON.stringify(results));
  if (results.some(r => !r.passed)) process.exitCode = 1;
}

try {
  const [, , action, id, file] = process.argv;
  if (git('rev-parse', '--show-prefix')) throw Error('Run at the Git root');
  if (action === 'capture' && process.argv.length === 5) capture(id, file);
  else if (action === 'check' && process.argv.length === 3) check();
  else throw Error('Expected capture <id> <test-file> or check');
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
