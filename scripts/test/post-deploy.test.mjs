import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { postDeploy } from '../post-deploy.mjs';

const origin = 'https://service.example';
const sha = 'a'.repeat(40);
const ready = { id: 'ready', path: '/ready', field: 'ok', expected: true };
const plan = { timeoutMs: 2000, checks: [ready, { ...ready, id: 'read', path: '/read' }] };
const response = (body, revision = sha, status = 200) =>
  new Response(body, { status, headers: { 'x-release-sha': revision } });

test('requires all probes and never records response payloads', async () => {
  const paths = [];
  const result = await postDeploy(origin, sha, plan, (url, options) => {
    paths.push(url.pathname);
    assert.equal(options.redirect, 'error');
    assert.equal(options.cache, 'no-store');
    return response('{"ok":true,"detail":"private"}');
  });
  assert.deepEqual(paths, ['/ready', '/read']);
  assert.equal(result.passed, true);
  assert.equal(JSON.stringify(result).includes('private'), false);
});

test('stops at the first error even when HTTP status is successful', async () => {
  for (const [reason, reply] of [
    ['wrong-revision', response('{"ok":true}', 'b'.repeat(40))],
    ['wrong-revision', new Response('{"ok":true}')],
    ['http-503', response('{}', sha, 503)],
    ['request-or-json-error', response('invalid')],
    ['assertion', response('{"ok":"true"}')],
  ]) {
    let calls = 0;
    const result = await postDeploy(origin, sha, plan, () => { calls++; return reply; });
    assert.equal(result.passed, false);
    assert.equal(result.checks[0].result, reason);
    assert.equal(calls, 1);
  }
});

test('rejects unsafe destinations and invalid plans before sending requests', async () => {
  let calls = 0;
  for (const path of ['//other.example', '/a/../b', '/x?token=secret', '/x#fragment', '/\\other']) {
    const checks = [ready, { ...ready, id: 'second', path }];
    await assert.rejects(postDeploy(origin, sha, { ...plan, checks }, () => calls++));
  }
  await assert.rejects(postDeploy('http://service.example', sha, plan));
  await assert.rejects(postDeploy(origin, 'abc', plan));
  await assert.rejects(postDeploy(origin, sha, { ...plan, checks: [] }));
  assert.equal(calls, 0);
});

test('real fetch rejects redirects and aborts a stalled response body', async t => {
  const server = createServer((req, res) => {
    if (req.url === '/redirect') return res.writeHead(302, { location: '/other' }).end();
    res.writeHead(200, { 'x-release-sha': sha }).write('{');
  });
  server.listen(0, '127.0.0.1');
  t.after(() => { server.close(); server.closeAllConnections(); });
  await once(server, 'listening');
  for (const [path, reason] of [['/redirect', 'request-or-json-error'], ['/stall', 'timeout']]) {
    const result = await postDeploy(origin, sha, { ...plan, timeoutMs: path === '/stall' ? 500 : 5000 },
      (_, options) => fetch('http://127.0.0.1:' + server.address().port + path, options));
    assert.equal(result.checks[0].result, reason);
  }
});
