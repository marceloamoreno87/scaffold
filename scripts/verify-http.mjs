import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { loadConfig } from './lib/project-config.mjs';
import { environmentIsReady } from './lib/project-environment.mjs';

function parse(text) {
  return JSON.parse(text, (_, value) => {
    if (typeof value === 'number' && !Number.isFinite(value)) throw Error();
    return value;
  });
}

function validate(plan) {
  const { service, timeoutMs, checks } = plan;
  if (typeof service !== 'string' || !/^[a-z][a-z0-9-]*$/.test(service)
      || Object.keys(plan).length !== 3 || !Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000
      || !Array.isArray(checks) || !checks.length || checks.length > 20) throw Error();
  const seen = new Set();
  for (const check of checks) {
    const { id, path, status } = check;
    if (typeof id !== 'string' || !/^[\w.-]{1,80}$/.test(id) || seen.has(id)
        || typeof path !== 'string' || !/^\/(?!\/)/.test(path) || /[\\#\s\x00-\x1f]/.test(path)
        || !Number.isInteger(status) || status < 200 || status > 599 || (status >= 300 && status < 400)
        || !Object.hasOwn(check, 'json') || Object.keys(check).length !== 4) throw Error();
    const url = new URL(path, 'http://127.0.0.1');
    if (url.origin !== 'http://127.0.0.1' || url.pathname + url.search !== path) throw Error();
    seen.add(id);
  }
}

async function probe(port, { id, path, status, json }, timeoutMs) {
  const start = performance.now();
  const signal = AbortSignal.timeout(timeoutMs);
  let observed = null;
  const record = result => ({ id, status, observed, result, elapsedMs: Math.round(performance.now() - start) });
  try {
    const response = await fetch('http://127.0.0.1:' + port + path, {
      signal, redirect: 'manual', headers: { accept: 'application/json' }, cache: 'no-store',
    });
    observed = response.status;
    if (observed !== status) {
      await response.body?.cancel();
      return record('status-mismatch');
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 1048576) return record('too-large');
      chunks.push(chunk);
    }
    const actual = parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
    return record(isDeepStrictEqual(actual, json) ? 'pass' : 'json-mismatch');
  } catch {
    return record(signal.aborted ? 'timeout' : 'request-or-json-error');
  }
}

try {
  if (process.argv.length !== 3) throw Error();
  const root = process.cwd();
  const bytes = readFileSync(process.argv[2]);
  const plan = parse(bytes);
  validate(plan);
  const config = loadConfig(root);
  const service = config?.services?.find(s => s.name === plan.service);
  if (!service?.port || !environmentIsReady(config, root)) throw Error();
  const port = JSON.parse(readFileSync(join(root, '.pids/ports.json')))[service.port];
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error();
  const checks = [];
  for (const check of plan.checks) checks.push(await probe(port, check, plan.timeoutMs));
  const passed = checks.every(c => c.result === 'pass') && environmentIsReady(config, root);
  console.log(JSON.stringify({ service: plan.service, at: new Date().toISOString(),
    planSha256: createHash('sha256').update(bytes).digest('hex'), checks, passed }));
  if (!passed) process.exitCode = 1;
} catch {
  console.error('Check the HTTP plan, project root and managed service. Run node scripts/project.mjs init first.');
  process.exitCode = 2;
}
