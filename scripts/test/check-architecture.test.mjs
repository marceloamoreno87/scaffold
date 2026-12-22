import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const rule = { id: 'no-db', scope: 'src/domain', suffix: '.go', forbid: ['database/sql'] };

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'architecture-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd });
  git('init', '-q');
  for (const path of ['src/domain', 'src/domain-old', 'scripts/lib', 'scripts/templates']) {
    mkdirSync(join(cwd, path), { recursive: true });
  }
  for (const path of ['project.mjs', 'lib/project-config.mjs', 'lib/project-environment.mjs',
    'templates/architecture.json', 'check-architecture.mjs']) {
    copyFileSync(new URL('../' + path, import.meta.url), join(cwd, 'scripts', path));
  }
  const write = (path, text) => writeFileSync(join(cwd, path), text);
  const node = (...args) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });
  const check = (rules = [rule]) => {
    write('policy.json', JSON.stringify(rules));
    return node('scripts/check-architecture.mjs', 'policy.json');
  };
  return { cwd, git, write, node, check };
}

test('checks tracked and new files without leaking source lines or crossing sibling scopes', t => {
  const { git, write, check } = fixture(t);
  write('src/domain/model.go', 'package domain');
  write('src/domain-old/db.go', 'import "database/sql"');
  write('src/domain/notes.md', 'database/sql');
  git('add', 'src');
  assert.equal(check().status, 0);
  write('src/domain/new file.go', 'package domain\nimport "database/sql" // private-value');
  const failed = check();
  assert.equal(failed.status, 1);
  assert.doesNotMatch(failed.stdout, /private-value/);
  assert.deepEqual(JSON.parse(failed.stdout).violations, [{ id: 'no-db', path: 'src/domain/new file.go', line: 2 }]);
  write('src/domain/new file.go', 'package domain');
  assert.equal(check().status, 0);
});

test('empty coverage, invalid rules and symlinks cannot pass', t => {
  const { cwd, check } = fixture(t);
  assert.deepEqual(JSON.parse(check().stdout).unmatched, ['no-db']);
  for (const rules of [[], [rule, rule], [{ ...rule, scope: '../src' }], [{ ...rule, forbid: [''] }]]) {
    assert.equal(check(rules).status, 2);
  }
  symlinkSync('../../policy.json', join(cwd, 'src/domain/link.go'));
  assert.equal(check().status, 2);
});

test('the real configuration module stays independent of runtime and process execution', t => {
  const { cwd, write, node } = fixture(t);
  const gate = { name: 'Architecture', run: 'node scripts/check-architecture.mjs scripts/templates/architecture.json' };
  const tests = { all: null, unit: null, integration: null, e2e: null, file: null, name: null, changed: null };
  write('scaffold.config.json', JSON.stringify({ version: 1, stack: 'Node',
    packages: { app: { path: '.', gates: [gate], tests } } }));
  const run = () => node('scripts/project.mjs', 'gates');
  const clean = run();
  assert.equal(clean.status, 0, clean.stderr);
  const file = 'scripts/lib/project-config.mjs';
  const injected = "import 'node:child_process';";
  appendFileSync(join(cwd, file), injected);
  assert.equal(run().status, 1);
  const result = node('scripts/check-architecture.mjs', 'scripts/templates/architecture.json');
  assert.equal(result.status, 1);
  assert.match(result.stdout, /config-no-runtime/);
  copyFileSync(new URL('../../' + file, import.meta.url), join(cwd, file));
  assert.equal(run().status, 0);
});
