#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateProgress } from './lib/progress-schema.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const progressPath = join(root, 'docs/prd_progress.json');
const lockPath = join(root, '.pids/progress.lock');
const args = process.argv.slice(2);

function option(name) {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

function acquireLock() {
  mkdirSync(dirname(lockPath), { recursive: true });
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      writeFileSync(lockPath, JSON.stringify({ pid: process.pid, started_at: new Date().toISOString() }), { flag: 'wx' });
      return;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      try {
        const owner = JSON.parse(readFileSync(lockPath, 'utf8'));
        process.kill(owner.pid, 0);
      } catch (ownerError) {
        if (ownerError.code === 'ESRCH') rmSync(lockPath, { force: true });
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
  }
  throw new Error('Timed out waiting for the progress lock.');
}

function numberOption(name) {
  const value = option(name);
  if (value === undefined) return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) throw new Error(`${name} requires an integer.`);
  return parsed;
}

function update() {
  const id = args[1];
  if (!/^F\d{2,}$/.test(id || '')) throw new Error('A valid feature ID is required.');
  const progress = JSON.parse(readFileSync(progressPath, 'utf8'));
  const previous = progress.features[id];
  const now = new Date().toISOString();
  const status = option('--status') ?? previous?.status ?? 'pending';
  const dependencies = option('--dependencies')?.split(',').filter(Boolean) ?? previous?.dependencies ?? [];
  const feature = {
    name: option('--name') ?? previous?.name,
    priority: numberOption('--priority') ?? previous?.priority,
    wave: numberOption('--wave') ?? previous?.wave,
    dependencies,
    status,
    cycles: numberOption('--cycles') ?? previous?.cycles ?? 0,
    failure_reason: option('--reason') ?? (['fail', 'pr-blocked'].includes(status) ? previous?.failure_reason : null),
    report_path: option('--report') ?? previous?.report_path ?? null,
    started_at: previous?.started_at ?? null,
    updated_at: now,
    completed_at: status === 'done' ? previous?.completed_at ?? now : null,
  };
  if (status !== 'pending' && !feature.started_at) feature.started_at = now;
  if (previous?.status === 'done' && status !== 'done') feature.report_path = null;
  if (status === 'done') feature.failure_reason = null;

  const allowed = {
    pending: new Set(['pending', 'implementing', 'removed']),
    implementing: new Set(['implementing', 'implemented', 'fail']),
    implemented: new Set(['implemented', 'implementing', 'done', 'fail']),
    done: new Set(['done', 'implementing', 'fail']),
    fail: new Set(['fail', 'implementing', 'done', 'removed']),
    'pr-blocked': new Set(['pr-blocked', 'implementing', 'removed']),
    removed: new Set(['removed', 'pending']),
  };
  if (previous && !allowed[previous.status]?.has(status)) {
    throw new Error(`${id}: invalid transition ${previous.status} -> ${status}.`);
  }
  if (['implementing', 'done'].includes(status)) {
    for (const dependency of dependencies) {
      if (progress.features[dependency]?.status !== 'done') throw new Error(`${id}: dependency ${dependency} is not done.`);
    }
  }
  progress.features[id] = feature;
  validateProgress(progress, root);
  const temporary = `${progressPath}.tmp.${process.pid}`;
  writeFileSync(temporary, `${JSON.stringify(progress, null, 2)}\n`);
  renameSync(temporary, progressPath);
  console.log(`[progress] ${id}: ${status}`);
}

try {
  if (args[0] !== 'update') throw new Error('Usage: node scripts/progress.mjs update <feature-id> [--status STATUS] [--name NAME] [--priority N] [--wave N] [--dependencies F01,F02] [--cycles N] [--reason TEXT] [--report PATH].');
  acquireLock();
  try {
    update();
  } finally {
    rmSync(lockPath, { force: true });
  }
} catch (error) {
  console.error(`[progress] FAILED: ${error.message}`);
  process.exitCode = 1;
}
