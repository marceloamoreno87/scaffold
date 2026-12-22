import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { codexAdapter } from '../codex-adapter.mjs';
import { verifiedAgentAdapter, verifiedCodexAdapter } from '../agent-adapter.mjs';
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


test('pins the verified tree including new files without staging them', async t => {
  const options = setup(t, 'mkdir a; echo content > a/file');
  let verified;
  options.verify = ({ snapshot }) => { verified = snapshot; return true; };
  options.integrateBatch = ([{ snapshot, cwd }]) => {
    assert.deepEqual(snapshot, verified);
    assert.deepEqual(snapshot.paths, ['a/file']);
    assert.equal(git('-C', cwd, 'show', snapshot.tree + ':a/file').toString(), 'content\n');
    assert.equal(git('-C', cwd, 'diff', '--cached', '--name-only').length, 0);
    return true;
  };
  const adapter = verifiedCodexAdapter(options);
  assert.equal(await adapter.runTask(tasks[0]), true);
  assert.equal(await adapter.integrateBatch([tasks[0]]), true);
});

for (const script of [
  'touch a ab',
  'touch a b; git add b; rm b',
  'touch a b; git add b; git commit -qm hidden; rm b',
]) {
  test('rejects out-of-scope changes from ' + script, async t => {
    const adapter = verifiedCodexAdapter(setup(t, script));
    await assert.rejects(adapter.runTask(tasks[0]), /Outside declared scope/);
  });
}

test('detects mutation during project checks', async t => {
  const options = setup(t, 'touch a');
  options.verify = ({ cwd }) => { writeFileSync(join(cwd, 'a'), 'changed'); return true; };
  assert.equal(await verifiedCodexAdapter(options).runTask(tasks[0]), false);
});

for (const file of ['worktree/a', 'worker.log', 'result.json']) {
  test('blocks stale evidence before integration for ' + file, async t => {
    const options = setup(t, 'touch a');
    let dir;
    options.verify = context => { dir = context.dir; return true; };
    const adapter = verifiedCodexAdapter(options);
    assert.equal(await adapter.runTask(tasks[0]), true);
    writeFileSync(join(dir, file), '{}');
    const result = adapter.integrateBatch([tasks[0]]);
    if (file === 'result.json') await assert.rejects(result, /Invalid worker record/);
    else assert.equal(await result, false);
  });
}

test('rejects moves from an undeclared source even when the destination is allowed', async t => {
  const options = setup(t, 'git mv old a');
  writeFileSync('old', 'tracked');
  git('add', 'old');
  git('commit', '-qm', 'source');
  await assert.rejects(verifiedCodexAdapter(options).runTask(tasks[0]), /Outside declared scope: old/);
});

test('portable adapter passes one literal prompt and preserves verified scope', async t => {
  const options = setup(t, 'test "$#" = 3 && test "$1" = "--mode" && test "$2" = "review work" || exit 1\nprintf "%s" "$3"\ntouch a');
  options.args = ['--mode', 'review work'];
  const task = { id: 'F01', writes: ['a', 'x; touch injected'] };
  const adapter = verifiedAgentAdapter({
    ...options,
    integrateBatch([context]) {
      const log = readFileSync(join(context.dir, 'worker.log'), 'utf8');
      assert.match(log, /AGENTS\.md/);
      assert.match(log, /implement-and-evaluate\/SKILL\.md for task F01/);
      assert.ok(log.includes(JSON.stringify(task.writes)));
      assert.deepEqual(context.snapshot.paths, ['a']);
      return true;
    },
  });
  options.args.push('late mutation');
  assert.equal(await adapter.runTask(task), true);
  assert.equal(await adapter.integrateBatch([task]), true);
});

test('portable worker rejects undeclared writes', async t => {
  const options = setup(t, 'touch unexpected');
  const adapter = verifiedAgentAdapter({ ...options, args: [] });
  await assert.rejects(adapter.runTask(tasks[0]), /Outside declared scope/);
});

test('portable adapter never selects a default provider or parses shell strings', () => {
  const policy = { verify() {}, integrateBatch() {}, isIntegrated() {}, timeoutMs: 500 };
  for (const config of [{}, { binary: 'relative', args: [] }, { binary: '/bin/tool', args: '--mode' }]) {
    assert.throws(() => verifiedAgentAdapter({ ...policy, ...config }), /absolute agent binary/);
  }
});
