import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repository = fileURLToPath(new URL('../../', import.meta.url));
const SERVER = "require('node:http').createServer((_, res) => res.end(process.env.GREETING)).listen(process.env.PORT, '127.0.0.1')";

function fixture(t, overrides = {}) {
  const root = mkdtempSync(join(tmpdir(), 'scaffold-project-'));
  t.after(() => {
    if (existsSync(join(root, 'scaffold.config.json'))) project(root, ['stop']);
    rmSync(root, { recursive: true, force: true });
  });
  cpSync(join(repository, 'scripts'), join(root, 'scripts'), { recursive: true });
  write(root, 'services/api/api_test.txt', '');
  write(root, 'services/api/server.cjs', SERVER);
  spawnSync('git', ['init', '--quiet', '--initial-branch=main', root]);
  save(root, { ...configuration(), ...overrides });
  return root;
}

function write(root, path, content) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}

const save = (root, config) => write(root, 'scaffold.config.json', JSON.stringify(config));

function configuration() {
  return {
    version: 1,
    stack: 'Example',
    ports: { api: 42000 },
    env: { GREETING: 'hello-${SCAFFOLD_BRANCH}' },
    services: [{ name: 'api', run: 'node server.cjs', cwd: 'services/api', port: 'api', ready: { url: 'http://127.0.0.1:${PORT}/', timeout_seconds: 15 } }],
    clean: [{ name: 'Mark', run: 'echo cleaned > cleaned.txt' }],
    tasks: { echo: { run: 'printf "<%s>"' } },
    packages: { root: pack('.', 'root'), api: pack('services/api', 'api') },
  };
}

function pack(path, label) {
  return {
    path,
    tests: {
      all: { run: `echo ${label}-all` }, unit: { run: `echo ${label}-unit` },
      integration: { run: `echo ${label}-integration`, needs_environment: true },
      e2e: null, changed: null,
      file: { run: `echo ${label}-file {file}` },
      name: { run: `echo ran {name} | grep -v no-such-test` },
    },
    gates: [{ name: 'Lint', run: `echo ${label}-lint` }],
  };
}

function project(root, args, options = {}) {
  return spawnSync(process.execPath, [join(root, 'scripts/project.mjs'), ...args], { cwd: root, encoding: 'utf8', timeout: 30_000, ...options });
}

function expectStatus(result, status) {
  assert.equal(result.status, status, result.stdout + result.stderr);
  return result.stdout + result.stderr;
}

test('commands report a missing configuration as a prerequisite', (t) => {
  const root = fixture(t);
  rmSync(join(root, 'scaffold.config.json'));
  assert.match(expectStatus(project(root, ['init']), 0), /stack-setup/);
  for (const command of ['test', 'gates', 'verify']) expectStatus(project(root, [command]), 64);
});

test('check lists every configuration problem', (t) => {
  const root = fixture(t);
  const config = configuration();
  config.typo = true;
  config.services[0].port = 'missing';
  config.packages.api.path = '../outside';
  config.packages.root.tests.file.run = 'echo';
  delete config.packages.root.tests.e2e;
  save(root, config);
  const output = expectStatus(project(root, ['check']), 2);
  for (const expected of [/"typo"/, /"missing"/, /outside/, /must contain \{file\}/, /tests\.e2e/]) assert.match(output, expected);
});

test('the environment starts, isolates branches, and stops', async (t) => {
  const root = fixture(t);
  const request = async () => (await fetch(`http://127.0.0.1:${JSON.parse(readFileSync(join(root, '.pids/ports.json'))).api}/`)).text();
  assert.match(expectStatus(project(root, ['test', 'integration']), 64), /init\.sh/);
  expectStatus(project(root, ['init']), 0);
  assert.equal(await request(), 'hello-main');
  expectStatus(project(root, ['test', 'integration']), 0);
  assert.match(expectStatus(project(root, ['init']), 0), /already running/);

  spawnSync('git', ['-C', root, 'symbolic-ref', 'HEAD', 'refs/heads/feat/New']);
  expectStatus(project(root, ['test', 'integration']), 64);
  expectStatus(project(root, ['init']), 0);
  assert.equal(await request(), 'hello-feat_new');

  expectStatus(project(root, ['stop']), 0);
  await assert.rejects(request());
  assert.equal(existsSync(join(root, 'cleaned.txt')), false);
  expectStatus(project(root, ['stop', '--clean']), 0);
  assert.ok(existsSync(join(root, 'cleaned.txt')));
});

test('a service that exits during startup fails with its log', (t) => {
  const root = fixture(t);
  const config = configuration();
  config.services[0].run = 'echo boom-details >&2; exit 3';
  save(root, config);
  assert.match(expectStatus(project(root, ['init']), 1), /exited during startup[\s\S]*boom-details/);
});

test('tests select packages, quote values, and resolve files from the repository root', (t) => {
  const root = fixture(t);
  assert.match(expectStatus(project(root, ['test']), 0), /root-all[\s\S]*api-all/);
  assert.doesNotMatch(expectStatus(project(root, ['test', 'unit', '--package', 'api']), 0), /root-unit/);
  assert.match(expectStatus(project(root, ['test', 'file', 'services/api/api_test.txt']), 0), /api-file api_test\.txt/);
  expectStatus(project(root, ['test', 'file', 'services/api/missing.txt']), 2);
  expectStatus(project(root, ['test', 'name', 'ambiguous']), 2);
  const injected = expectStatus(project(root, ['test', 'name', "it's; touch injected", '--package', 'api']), 0);
  assert.match(injected, /ran it's; touch injected/);
  assert.equal(existsSync(join(root, 'services/api/injected')), false);
  expectStatus(project(root, ['test', 'e2e']), 64);
});

test('verify rejects a runner that passes without running tests', (t) => {
  const root = fixture(t);
  expectStatus(project(root, ['init']), 0);
  expectStatus(project(root, ['verify']), 0);
  const config = configuration();
  config.packages.api.tests.name = { run: 'echo ran 0 tests for {name}' };
  save(root, config);
  assert.match(expectStatus(project(root, ['verify']), 1), /api: an unmatched test name passes/);
  config.packages.api.tests.name.ran_pattern = '^ran [1-9]';
  save(root, config);
  expectStatus(project(root, ['verify']), 0);
});

test('gates run every gate and report each failure', (t) => {
  const root = fixture(t);
  const config = configuration();
  config.packages.root.gates.unshift({ name: 'Types', run: 'exit 7' });
  save(root, config);
  const result = spawnSync(process.execPath, [join(root, 'scripts/run-gates.mjs')], { encoding: 'utf8' });
  assert.match(expectStatus(result, 1), /FAILED with exit 7[\s\S]*api-lint[\s\S]*Failed gates: root \/ Types/);
});

test('tasks receive quoted arguments', (t) => {
  const root = fixture(t);
  assert.match(expectStatus(project(root, ['run', 'echo', '--', 'add $HOME users']), 0), /<add \$HOME users>/);
  expectStatus(project(root, ['run', 'unknown']), 2);
});

test('stack detection reports evidence without environment values', (t) => {
  const root = fixture(t);
  write(root, 'services/api/go.mod', 'module example');
  write(root, 'web/package.json', '{"scripts":{"test":"vitest run"},"devDependencies":{"vitest":"3"}}');
  write(root, '.env.example', 'API_KEY=do-not-print\n');
  write(root, 'Makefile', 'VAR := 1\ntest:\n\tgo test\n');
  const result = spawnSync(process.execPath, [join(repository, '.agents/skills/stack-setup/scripts/detect-stack.mjs'), root], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /do-not-print/);
  const report = JSON.parse(result.stdout);
  assert.deepEqual(report.ecosystems, ['Go', 'JavaScript/TypeScript']);
  assert.deepEqual(report.environment_examples[0].variables, ['API_KEY']);
  assert.deepEqual(report.task_runners[0].targets, ['test']);
});
