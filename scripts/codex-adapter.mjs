import { execFileSync, spawn } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, isAbsolute, join } from 'node:path';
import { checkWave } from './check-wave.mjs';

function execute(binary, args, cwd, dir, timeoutMs) {
  const log = openSync(join(dir, 'worker.log'), 'wx', 0o600);
  try {
    const child = spawn(binary, args, { cwd, detached: true, stdio: ['ignore', log, log] });
    return new Promise(resolve => {
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        try { if (child.pid) process.kill(-child.pid, 'SIGKILL'); }
        catch (error) { if (error.code !== 'ESRCH') console.error(error.code); }
      }, timeoutMs);
      child.once('error', error => {
        clearTimeout(timer);
        resolve({ error: error.code, timedOut });
      });
      child.once('close', (code, signal) => {
        clearTimeout(timer);
        resolve({ code, signal, timedOut });
      });
    });
  } finally {
    closeSync(log);
  }
}

export function codexAdapter(options) {
  return worker({ ...options, binary: options.binary ?? 'codex' },
    ['exec', '--sandbox', 'workspace-write'], '$implement-and-evaluate ');
}

export function agentAdapter(options) {
  const { binary, args } = options;
  if (typeof binary !== 'string' || !isAbsolute(binary) || binary.includes('\0')
      || !Array.isArray(args) || !args.every(arg => typeof arg === 'string' && !arg.includes('\0'))) {
    throw new Error('Provide an absolute agent binary path and an array of argument strings');
  }
  return worker(options, [...args], 'Read AGENTS.md and follow ' +
    '.agents/skills/implement-and-evaluate/SKILL.md for task ');
}

function worker({ isIntegrated, verify, integrateBatch, timeoutMs, binary }, args, instruction) {
  if (process.platform === 'win32') throw new Error('POSIX process groups required');
  if (![isIntegrated, verify, integrateBatch].every(fn => typeof fn === 'function')) {
    throw new Error('Provide isIntegrated, verify and integrateBatch functions');
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2147483647) {
    throw new Error('Set timeoutMs between 1 and 2147483647');
  }
  const root = process.cwd();
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const accepted = new Map();
  return {
    isIntegrated,
    async runTask(task) {
      checkWave([task]);
      accepted.delete(task.id);
      if (git('status', '--porcelain')) throw new Error('Clean the coordinator checkout first');
      const base = git('rev-parse', 'HEAD');
      const dir = mkdtempSync(join(tmpdir(), 'scaffold-'));
      const cwd = join(dir, 'worktree');
      const branch = 'wave/' + basename(dir);
      const context = { task, base, dir, cwd, branch };
      console.error('Wave evidence', task.id, dir);
      git('worktree', 'add', '-q', '-b', branch, cwd, base);
      const prompt = instruction + task.id + ' Limit changes to ' +
        JSON.stringify(task.writes) + '. Do not push or merge.';
      const result = await execute(binary, [...args, prompt], cwd, dir, timeoutMs);
      writeFileSync(join(dir, 'result.json'), JSON.stringify({ ...context, result }), { mode: 0o600 });
      if (result.code !== 0 || result.timedOut || await verify(structuredClone(context)) !== true) return false;
      accepted.set(task.id, context);
      return true;
    },
    async integrateBatch(tasks) {
      const contexts = tasks.map(task => accepted.get(task.id));
      const head = git('rev-parse', 'HEAD');
      if (!tasks.length || contexts.some(ctx => ctx?.base !== head) || git('status', '--porcelain')) return false;
      for (const task of tasks) accepted.delete(task.id);
      return integrateBatch(contexts);
    },
  };
}
