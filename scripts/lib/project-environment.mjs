import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const STATE_DIR = '.pids';
const log = (message) => console.log(`[project] ${message}`);

export function branchSlug(root) {
  const git = (...args) => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' });
  const branch = [git('symbolic-ref', '--quiet', '--short', 'HEAD'), git('rev-parse', '--short', 'HEAD')]
    .find((result) => result.status === 0)?.stdout.trim() ?? 'default';
  return branch.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 40);
}

function branchOffset(slug) {
  if (slug === 'main' || slug === 'default') return 0;
  return (createHash('sha256').update(slug).digest().readUInt32BE() % 99) + 1;
}

const statePath = (root, name) => join(root, STATE_DIR, `${name}.json`);

function readState(root, name) {
  try {
    return JSON.parse(readFileSync(statePath(root, name), 'utf8'));
  } catch {
    return null;
  }
}

function writeState(root, name, value) {
  mkdirSync(join(root, STATE_DIR), { recursive: true });
  writeFileSync(statePath(root, name), `${JSON.stringify(value)}\n`);
}

// Commands use these variables directly. Config values reference them as ${NAME}.
export function projectEnvironment(config, root, ports = readState(root, 'ports') ?? {}) {
  const slug = branchSlug(root);
  const context = { ...process.env, SCAFFOLD_BRANCH: slug };
  for (const [name, base] of Object.entries(config.ports ?? {})) {
    context[`SCAFFOLD_PORT_${name.toUpperCase().replaceAll('-', '_')}`] = String(ports[name] ?? base + branchOffset(slug));
  }
  for (const [key, value] of Object.entries(config.env ?? {})) context[key] = interpolate(value, context, `env.${key}`);
  return context;
}

function interpolate(value, context, at) {
  return value.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, name) => {
    if (context[name] === undefined) throw new Error(`${at} references \${${name}}, which is not set in the environment.`);
    return context[name];
  });
}

function serviceEnvironment(service, environment) {
  const result = { ...environment };
  if (service.port) {
    result[service.port_env ?? 'PORT'] = environment[`SCAFFOLD_PORT_${service.port.toUpperCase().replaceAll('-', '_')}`];
  }
  for (const [key, value] of Object.entries(service.env ?? {})) result[key] = interpolate(value, result, `${service.name}.env.${key}`);
  return result;
}

function canListen(options) {
  return new Promise((done) => {
    const server = createServer();
    server.once('error', () => done(false));
    server.listen(options, () => server.close(() => done(true)));
  });
}

// Some systems allow a wildcard listener beside a loopback one, so probe both.
const portIsFree = async (port) => await canListen({ port }) && await canListen({ port, host: '127.0.0.1' });

async function allocatePorts(config, root) {
  const stored = readState(root, 'ports') ?? {};
  const offset = branchOffset(branchSlug(root));
  const reserved = new Set(Object.values(stored));
  const ports = {};
  for (const [name, base] of Object.entries(config.ports ?? {})) {
    const services = (config.services ?? []).filter((service) => service.port === name);
    // A port without a managed service belongs to a setup command, such as a container that may still be running.
    const owned = !services.length || services.some((service) => livePid(root, service.name));
    if (stored[name] && (owned || await portIsFree(stored[name]))) ports[name] = stored[name];
    else ports[name] = await nextPort(name, base + offset, reserved);
    reserved.add(ports[name]);
  }
  writeState(root, 'ports', ports);
  return ports;
}

async function nextPort(name, start, reserved) {
  for (let port = start; port < start + 1000; port += 1) {
    if (!reserved.has(port) && await portIsFree(port)) return port;
  }
  throw new Error(`No free port for "${name}" between ${start} and ${start + 999}.`);
}

// The start time distinguishes our process from an unrelated one that later received the same PID.
function processStart(pid) {
  const result = spawnSync('ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } });
  return result.status === 0 ? result.stdout.trim() : '';
}

function livePid(root, name) {
  const state = readState(root, `service-${name}`);
  if (!state || !Number.isInteger(state.pid) || !state.started) return null;
  return processStart(state.pid) === state.started ? state.pid : null;
}

export function runSteps(steps, root, environment, label) {
  for (const step of steps ?? []) {
    log(`${label}: ${step.name}`);
    const result = spawnSync(step.run, { cwd: resolve(root, step.cwd ?? '.'), env: environment, stdio: 'inherit', shell: true });
    if (result.status !== 0) throw new Error(`${label} step "${step.name}" failed with exit ${result.status ?? result.signal}: ${step.run}`);
  }
}

function startService(service, root, environment) {
  const logPath = join(root, STATE_DIR, `${service.name}.log`);
  const output = openSync(logPath, 'w');
  const child = spawn(service.run, {
    cwd: resolve(root, service.cwd ?? '.'), env: environment, shell: true, detached: true, stdio: ['ignore', output, output],
  });
  closeSync(output);
  child.on('error', () => {});
  if (!child.pid) throw new Error(`Service "${service.name}" could not start: ${service.run}`);
  writeState(root, `service-${service.name}`, { pid: child.pid, started: processStart(child.pid), branch: branchSlug(root) });
  child.unref();
}

async function isReady(service, root, environment) {
  if (service.ready?.command) {
    return spawnSync(service.ready.command, { cwd: resolve(root, service.cwd ?? '.'), env: environment, shell: true, stdio: 'ignore', timeout: 10_000 }).status === 0;
  }
  if (service.ready?.url) {
    try {
      return (await fetch(interpolate(service.ready.url, environment, `${service.name}.ready.url`), { signal: AbortSignal.timeout(5000) })).ok;
    } catch (error) {
      if (/references/.test(error.message)) throw error;
      return false;
    }
  }
  if (service.port) return !(await portIsFree(Number(environment[service.port_env ?? 'PORT'])));
  return true;
}

async function waitForService(service, root, environment) {
  const seconds = service.ready?.timeout_seconds ?? 60;
  const deadline = Date.now() + seconds * 1000;
  while (Date.now() < deadline) {
    await sleep(500);
    if (!livePid(root, service.name)) throw serviceError(service, root, 'exited during startup');
    if (await isReady(service, root, environment)) return;
  }
  throw serviceError(service, root, `was not ready after ${seconds}s. It is still running for inspection; use ./scripts/stop.sh to stop it`);
}

function serviceError(service, root, reason) {
  const tail = readFileSync(join(root, STATE_DIR, `${service.name}.log`), 'utf8').trimEnd().split('\n').slice(-20).join('\n');
  return new Error(`Service "${service.name}" ${reason}. Last log lines:\n${tail}`);
}

export async function startEnvironment(config, root) {
  mkdirSync(join(root, STATE_DIR), { recursive: true });
  for (const { name } of config.services ?? []) {
    // A service started on another branch still uses that branch's environment.
    const started = readState(root, `service-${name}`);
    if (started && started.branch !== branchSlug(root)) await stopService(name, root);
  }
  const ports = await allocatePorts(config, root);
  const environment = projectEnvironment(config, root, ports);
  runSteps(config.setup, root, environment, 'Setup');
  for (const service of config.services ?? []) {
    const own = serviceEnvironment(service, environment);
    if (livePid(root, service.name)) log(`Service ${service.name} is already running.`);
    else startService(service, root, own);
    await waitForService(service, root, own);
    log(`Service ${service.name} is ready${service.port ? ` on http://localhost:${own[service.port_env ?? 'PORT']}` : ''}. Log: ${STATE_DIR}/${service.name}.log`);
  }
  writeState(root, 'ready', { branch: branchSlug(root) });
  log('Ready.');
}

export function environmentIsReady(config, root) {
  if (readState(root, 'ready')?.branch !== branchSlug(root)) return false;
  return (config.services ?? []).every((service) => livePid(root, service.name));
}

async function stopService(name, root) {
  const pid = livePid(root, name);
  if (pid) {
    signalGroup(pid, 'SIGTERM');
    for (let attempt = 0; attempt < 50 && groupIsAlive(pid); attempt += 1) await sleep(100);
    signalGroup(pid, 'SIGKILL');
    log(`Service ${name} stopped.`);
  }
  rmSync(statePath(root, `service-${name}`), { force: true });
}

function signalGroup(pid, signal) {
  try {
    process.kill(-pid, signal);
    return true;
  } catch {
    return false;
  }
}

const groupIsAlive = (pid) => signalGroup(pid, 0);

export async function stopEnvironment(config, root, clean) {
  for (const service of [...(config.services ?? [])].reverse()) await stopService(service.name, root);
  rmSync(statePath(root, 'ready'), { force: true });
  const environment = projectEnvironment(config, root);
  runSteps(config.teardown, root, environment, 'Teardown');
  if (clean) {
    runSteps(config.clean, root, environment, 'Clean');
    rmSync(statePath(root, 'ports'), { force: true });
  }
  log(clean ? 'Stopped and cleaned.' : 'Stopped.');
}
