import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function validate(origin, sha, plan) {
  const url = new URL(origin);
  if (url.origin !== origin || url.protocol !== 'https:' || !/^[a-f0-9]{40}$/.test(sha)) {
    throw new Error('Expected an HTTPS origin and full lowercase commit SHA');
  }
  const { timeoutMs, checks } = plan;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60000
      || !Array.isArray(checks) || !checks.length || checks.length > 20) {
    throw new Error('Expected timeoutMs of 1 to 60000 and 1 to 20 checks');
  }
  const ids = new Set();
  for (const { id, path, field, expected } of checks) {
    if (typeof id !== 'string' || !/^[\w.-]+$/.test(id) || ids.has(id)
        || typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')
        || new URL(path, origin).origin !== origin || new URL(path, origin).pathname !== path
        || typeof field !== 'string' || !field || !['string', 'boolean', 'number'].includes(typeof expected)) {
      throw new Error('Invalid or duplicate smoke check');
    }
    ids.add(id);
  }
}

async function probe(origin, sha, check, timeoutMs, request) {
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    const response = await request(new URL(check.path, origin), {
      redirect: 'error', signal, cache: 'no-store', headers: { accept: 'application/json' },
    });
    if (response.status !== 200 || response.headers.get('x-release-sha') !== sha) {
      await response.body?.cancel();
      return response.status === 200 ? 'wrong-revision' : 'http-' + response.status;
    }
    const body = await response.json();
    if (!body || typeof body !== 'object' || !Object.hasOwn(body, check.field)
        || body[check.field] !== check.expected) return 'assertion';
    return 'pass';
  } catch {
    return signal.aborted ? 'timeout' : 'request-or-json-error';
  }
}

export async function postDeploy(origin, sha, plan, request = fetch) {
  validate(origin, sha, plan);
  const checks = [];
  for (const check of plan.checks) {
    const started = performance.now();
    const result = await probe(origin, sha, check, plan.timeoutMs, request);
    checks.push({ id: check.id, result, elapsedMs: Math.round(performance.now() - started) });
    if (result !== 'pass') break;
  }
  const passed = checks.length === plan.checks.length && checks.every(c => c.result === 'pass');
  return { origin, sha, at: new Date().toISOString(), passed, planned: plan.checks.length, checks };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [, , origin, sha, file] = process.argv;
    if (process.argv.length !== 5) throw new Error('Expected origin, commit SHA and plan path');
    const report = await postDeploy(origin, sha, JSON.parse(readFileSync(file, 'utf8')));
    console.log(JSON.stringify(report));
    if (!report.passed) process.exitCode = 1;
  } catch {
    console.error('Invalid post-deploy configuration. Check the origin, commit and plan.');
    process.exitCode = 2;
  }
}
