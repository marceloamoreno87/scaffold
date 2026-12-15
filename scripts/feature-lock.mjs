#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const action = args[0];
const id = args[1];

function option(name, fallback) {
  const index = args.indexOf(name);
  return index === -1 ? fallback : args[index + 1];
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

function lockPath() {
  if (!/^F\d{2,}$/.test(id || '')) throw new Error('A valid feature ID is required.');
  return join(root, '.pids', `feature-${id}.lock`);
}

function readLock(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`Cannot inspect lock ${path}: ${error.message}`);
  }
}

function acquire(path) {
  const ownerPid = Number(option('--owner-pid', process.ppid));
  if (!Number.isInteger(ownerPid) || ownerPid < 1) throw new Error('Invalid owner PID.');
  mkdirSync(dirname(path), { recursive: true });
  const branch = existsSync(join(root, '.git'))
    ? spawnSync('git', ['-C', root, 'branch', '--show-current'], { encoding: 'utf8' })
    : { status: 1, stdout: '' };
  const record = {
    feature_id: id,
    token: randomUUID(),
    pid: ownerPid,
    host: hostname(),
    branch: branch.status === 0 ? branch.stdout.trim() : '',
    started_at: new Date().toISOString(),
  };
  try {
    writeFileSync(path, JSON.stringify(record), { flag: 'wx' });
    console.log(JSON.stringify(record));
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const current = readLock(path);
    const active = current.host !== hostname() || alive(Number(current.pid));
    if (active) throw new Error(`${id} is locked by PID ${current.pid} on ${current.host}.`);
    rmSync(path);
    writeFileSync(path, JSON.stringify(record), { flag: 'wx' });
    console.log(JSON.stringify(record));
  }
}

function release(path) {
  if (!existsSync(path)) return;
  const current = readLock(path);
  const token = option('--token');
  if (!token || token !== current.token) throw new Error(`${id}: lock token does not match.`);
  rmSync(path);
}

try {
  const path = lockPath();
  if (action === 'acquire') acquire(path);
  else if (action === 'release') release(path);
  else throw new Error('Usage: node scripts/feature-lock.mjs acquire|release <feature-id> [--owner-pid PID] [--token TOKEN].');
} catch (error) {
  console.error(`[feature-lock] FAILED: ${error.message}`);
  process.exitCode = 1;
}
