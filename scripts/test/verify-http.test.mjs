import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('managed HTTP application proves behavior and rejects false greens', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'http-pilot-'));
  const write = (file, data) => writeFileSync(join(cwd, file), data);
  const node = (...args) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8', timeout: 20000 });
  const project = command => node('scripts/project.mjs', command);
  t.after(() => {
    const stop = project('stop');
    rmSync(cwd, { force: true, recursive: true });
    assert.equal(stop.status, 0, stop.stderr);
  });
  mkdirSync(join(cwd, 'scripts/lib'), { recursive: true });
  for (const path of ['project.mjs', 'verify-http.mjs', 'lib/project-config.mjs', 'lib/project-environment.mjs']) {
    copyFileSync(new URL('../' + path, import.meta.url), join(cwd, 'scripts', path));
  }
  write('scaffold.config.json', JSON.stringify({
    version: 1, stack: 'HTTP pilot', ports: { api: 28500 },
    services: [{ name: 'api', run: 'exec node api.mjs', port: 'api' }],
    packages: { app: { path: '.', gates: [{ name: 'Syntax', run: 'node --check api.mjs' }],
      tests: { all: null, name: null, file: null, changed: null, e2e: null, unit: null, integration: null } } },
  }));
  write('api.mjs', `
    import { createServer } from 'node:http';
    import { appendFileSync, readFileSync } from 'node:fs';
    createServer((req, res) => {
      appendFileSync('requests', req.url + '\\n');
      if (req.url === '/redirect') return res.writeHead(302, { location: '/private' }).end();
      if (req.url === '/slow') return;
      if (req.url === '/large') return res.end('x'.repeat(1048577));
      if (req.url === '/invalid') return res.end('not-json');
      const n = Number(new URL(req.url, 'http://localhost').searchParams.get('n'));
      res.writeHead(n ? 200 : 400, { 'content-type': 'application/json' });
      res.end(JSON.stringify(n ? { total: n * Number(readFileSync('factor', 'utf8')) } : { error: 'missing input' }));
    }).listen(Number(process.env.PORT), '127.0.0.1');`);
  const run = (checks, timeoutMs = 3000) => {
    write('plan.json', JSON.stringify({ service: 'api', timeoutMs, checks }));
    return node('scripts/verify-http.mjs', 'plan.json');
  };
  const good = { id: 'double', path: '/double?n=3', status: 200, json: { total: 6 } };
  assert.equal(run([good]).status, 2);
  const init = project('init');
  assert.equal(init.status, 0, init.stderr);
  write('factor', '3');
  const regression = run([good]);
  assert.equal(regression.status, 1);
  assert.equal(JSON.parse(regression.stdout).checks[0].result, 'json-mismatch');
  write('factor', '2');
  const fixed = run([good]);
  assert.equal(fixed.status, 0);
  assert.equal(JSON.parse(fixed.stdout).planSha256, JSON.parse(regression.stdout).planSha256);
  const ok = run([good, { id: 'missing', path: '/double', status: 400, json: { error: 'missing input' } }]);
  assert.equal(ok.status, 0, ok.stderr);
  const report = JSON.parse(ok.stdout);
  assert.equal(report.passed, true);
  assert.equal(report.planSha256, createHash('sha256').update(readFileSync(join(cwd, 'plan.json'))).digest('hex'));
  assert.doesNotMatch(ok.stdout, /missing input|total|n=3/);
  const requests = () => readFileSync(join(cwd, 'requests'), 'utf8');
  const before = requests();
  for (const bad of [good, { ...good, id: 'other', path: '//invalid' }, { ...good, id: 'other', method: 'POST' }]) {
    assert.equal(run([good, bad]).status, 2);
  }
  assert.equal(requests(), before);
  const failed = run([good, { ...good, id: 'wrong', json: { total: 7 } },
    ...['redirect', 'invalid', 'large'].map(id => ({ ...good, id, path: '/' + id }))]);
  assert.equal(failed.status, 1);
  assert.deepEqual(JSON.parse(failed.stdout).checks.map(c => c.result),
    ['pass', 'json-mismatch', 'status-mismatch', 'request-or-json-error', 'too-large']);
  assert.doesNotMatch(requests(), /private/);
  assert.equal(JSON.parse(run([{ ...good, path: '/slow' }], 250).stdout).checks[0].result, 'timeout');
});
