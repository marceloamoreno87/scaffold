import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../check-pr-size.mjs', import.meta.url));

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'pr-size-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (key.startsWith('GIT_')) delete env[key];
  const git = (...args) => execFileSync('git', args, { cwd, env });
  function save(name, data) {
    writeFileSync(join(cwd, name), data);
    git('add', '.');
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.org',
      'commit', '--no-gpg-sign', '-qm', 'fixture');
  }
  git('init', '-q', '-b', 'main');
  save('file', 'before\n');
  git('checkout', '-qb', 'topic');
  const check = (...args) => spawnSync(process.execPath,
    [script, '--base', 'main', ...args], { cwd, env, encoding: 'utf8' });
  return { save, check, git };
}

test('counts additions and removals, including the limit', t => {
  const { save, check } = fixture(t);
  save('file', 'after\n');
  assert.equal(check('--max-lines', '2').status, 0);
  assert.equal(check('--max-lines', '1').status, 1);
});

test('uses merge base and handles unusual paths', t => {
  const { save, check, git } = fixture(t);
  save('a\nb\tc', 'ok');
  git('checkout', '-q', 'main');
  save('unrelated', 'ignore');
  const result = check('--head', 'topic', '--max-files', '1');
  assert.equal(result.status, 0);
  assert.equal(JSON.parse(result.stdout).files, 1);
});

test('blocks too many files', t => {
  const { save, check } = fixture(t);
  save('one', 'a');
  save('two', 'b');
  assert.equal(check('--max-files', '1').status, 1);
});

test('binary changes require review', t => {
  const { save, check } = fixture(t);
  save('binary', Buffer.from([0, 42]));
  const result = check();
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stdout).binaries, 1);
});

test('invalid limits and missing commits fail closed', t => {
  const { check } = fixture(t);
  assert.notEqual(check('--max-lines', 'NaN').status, 0);
  assert.notEqual(check('--head', 'missing').status, 0);
});
