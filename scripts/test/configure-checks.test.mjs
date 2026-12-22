import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { CONFIG_FILE, loadConfig } from '../lib/project-config.mjs';

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'checks-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const write = (name, text = '') => writeFileSync(join(cwd, name), text);
  const env = { ...process.env, npm_config_offline: 'true' };
  delete env.NODE_TEST_CONTEXT;
  const run = (...args) => spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8' });
  const configure = (...args) => run(fileURLToPath(new URL('../configure-checks.mjs', import.meta.url)), ...args);
  return { cwd, write, run, configure, config: join(cwd, CONFIG_FILE) };
}

for (const [file, text, command, pass, empty] of [
  ['go.mod', 'module demo', 'go test -count=1 -v ./...', '--- PASS: TestAdd (0.00s)', 'ok demo [no tests to run]'],
  ['Cargo.toml', '[package]', 'cargo test', 'test result: ok. 1 passed', 'test result: ok. 0 passed'],
  ['pyproject.toml', '[tool.pytest.ini_options]', 'python -m pytest', '12 passed', '0 passed'],
  ['package.json', JSON.stringify({ packageManager: 'pnpm@9', scripts: {
    test: 'vitest run', lint: 'touch unexpected' } }), 'pnpm run test', 'Tests  2 passed', 'Tests  0 passed'],
]) {
  test('previews and applies checks for ' + file + ' without running commands', t => {
    const { cwd, write, configure, config } = fixture(t);
    write(file, text);
    const preview = configure();
    assert.equal(preview.status, 0, preview.stderr);
    assert.ok(!existsSync(config));
    assert.equal(configure('--apply').status, 0);
    const actual = loadConfig(cwd);
    assert.deepEqual(actual, JSON.parse(preview.stdout));
    const all = actual.packages.root.tests.all;
    assert.equal(all.run, command);
    assert.match(pass, new RegExp(all.ran_pattern, 'm'));
    assert.doesNotMatch(empty, new RegExp(all.ran_pattern, 'm'));
    assert.ok(!existsSync(join(cwd, 'unexpected')));
    assert.equal(configure('--apply').status, 1);
    assert.equal(readFileSync(config, 'utf8'), preview.stdout);
  });
}

test('requires manual configuration for unsafe or ambiguous inputs', t => {
  for (const files of [{}, { 'go.mod': '', 'package.json': '{}' }, { 'Cargo.toml': '[workspace]' },
    { 'package.json': '{' }, { 'requirements.txt': 'pytest-cov' }, { 'pyproject.toml': '' },
    { 'package.json': '{"scripts":{"test":"node --test","lint":"eslint"}}' }]) {
    const { write, configure, config } = fixture(t);
    for (const [k, v] of Object.entries(files)) write(k, v);
    assert.equal(configure('--apply').status, 1);
    assert.ok(!existsSync(config));
  }
  const { cwd, config, configure } = fixture(t);
  symlinkSync('missing', join(cwd, 'package.json'));
  assert.equal(configure('--apply').status, 1);
  assert.ok(!existsSync(config));
});

test('project verify accepts real Node tests and rejects zero executed tests', t => {
  const { cwd, write, run, configure } = fixture(t);
  mkdirSync(join(cwd, 'scripts/lib'), { recursive: true });
  for (const path of ['project.mjs', 'lib/project-config.mjs', 'lib/project-environment.mjs']) {
    copyFileSync(new URL('../' + path, import.meta.url), join(cwd, 'scripts', path));
  }
  mkdirSync(join(cwd, 'tests'));
  write('package.json', JSON.stringify({ scripts: {
    test: 'node --test tests/add.test.mjs', lint: 'node --check tests/add.test.mjs' } }));
  write('tests/add.test.mjs', "import {test} from 'node:test'; import assert from 'node:assert/strict'; test('add', () => assert.equal(2 + 3, 5));");
  assert.equal(configure('--apply').status, 0);
  const verify = () => run('scripts/project.mjs', 'verify');
  const green = verify();
  assert.equal(green.status, 0, green.stdout + green.stderr);
  write('tests/add.test.mjs', "import {test} from 'node:test'; test('add', () => { throw Error('regression'); });");
  assert.equal(verify().status, 1);
  write('tests/add.test.mjs', "import {test} from 'node:test'; test.skip('add', () => {});");
  const skipped = verify();
  assert.equal(skipped.status, 1);
  assert.match(skipped.stderr, /without running any test/);
});
