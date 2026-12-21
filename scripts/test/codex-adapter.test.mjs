import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { codexAdapter } from '../codex-adapter.mjs';
import { runWave } from '../run-wave.mjs';

const tasks = [{ id: 'A', writes: ['a'] }, { id: 'B', writes: ['b'] }];
const git = (...args) => execFileSync('git', args);
function setup(t, script) {
  const old = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), 'adapter-'));
  const temp = process.env.TMPDIR;
  process.env.TMPDIR = dir;
  t.after(() => {
    process.chdir(old);
    if (temp === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = temp;
    rmSync(dir, { recursive: true, force: true });
  });
  git('init', '-q', join(dir, 'repo'));
  process.chdir(join(dir, 'repo'));
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.org');
  git('commit', '-qm', 'base', '--allow-empty');
  const binary = join(dir, 'fake');
  writeFileSync(binary, '#!/bin/sh\n' + script, { mode: 0o700 });
  return { binary, timeoutMs: 5000, isIntegrated: () => false, verify: () => true,
    integrateBatch: () => { throw new Error('unexpected integration'); } };
}

test('isolates concurrent workers and provides logs and base to integration', async t => {
  const options = setup(t, 'echo "$@"; touch local');
  const done = new Set();
  options.isIntegrated = task => done.has(task.id);
  options.integrateBatch = contexts => {
    assert.equal(new Set(contexts.map(c => c.cwd)).size, 2);
    assert.equal(new Set(contexts.map(c => c.branch)).size, 2);
    for (const { dir, cwd, task, base } of contexts) {
      assert.ok(existsSync(join(cwd, 'local')));
      assert.match(readFileSync(join(dir, 'worker.log'), 'utf8'), /exec --sandbox workspace-write/);
      assert.equal(JSON.parse(readFileSync(join(dir, 'result.json'))).base, base);
      done.add(task.id);
    }
    return true;
  };
  assert.equal((await runWave(tasks, 2, codexAdapter(options))).stage, 'complete');
  assert.ok(!existsSync('local'));
});

for (const [name, command] of [['exit', 'exit 9'], ['timeout', 'sleep 20'], ['missing', '']]) {
  test('blocks on ' + name, async t => {
    const options = setup(t, command);
    if (!command) options.binary += '-missing';
    if (name === 'timeout') options.timeoutMs = 100;
    assert.equal(await codexAdapter(options).runTask(tasks[0]), false);
    const dir = readdirSync(tmpdir()).find(entry => entry.startsWith('scaffold-'));
    const { result } = JSON.parse(readFileSync(join(tmpdir(), dir, 'result.json')));
    assert.equal(result.timedOut, name === 'timeout');
    if (name === 'timeout') assert.equal(result.signal, 'SIGKILL');
    if (name === 'missing') assert.equal(result.error, 'ENOENT');
    if (name === 'exit') assert.equal(result.code, 9);
  });
}

test('blocks rejected evidence and a changed coordinator base', async t => {
  const options = setup(t, 'exit 0');
  assert.equal(await codexAdapter({ ...options, verify: () => false }).runTask(tasks[0]), false);
  const adapter = codexAdapter(options);
  assert.equal(await adapter.runTask(tasks[0]), true);
  git('commit', '-qm', 'moved', '--allow-empty');
  assert.equal(await adapter.integrateBatch([tasks[0]]), false);
});
