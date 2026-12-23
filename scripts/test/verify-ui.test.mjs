import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { validate, verify } from '../verify-ui.mjs';

const plan = { service: 'web', path: '/', button: 'Confirm', heading: 'Done', maxMs: 10000 };

test('rejects unsafe paths, empty expectations, invalid budgets and malformed baselines', () => {
  validate(plan);
  for (const patch of [{ path: '//example.org' }, { path: '/a/../b' }, { path: '/\\evil' },
    { button: '' }, { heading: ' ' }, { maxMs: 0 }, { maxMs: 30001 }, { baseline: { mobile: true } }]) {
    assert.throws(() => validate({ ...plan, ...patch }), /Invalid UI plan/);
  }
});

test('Chrome proves state change, time budget and visual match at both widths', {
  skip: process.env.SCAFFOLD_UI_TEST !== '1',
}, async t => {
  const server = createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html');
    res.end(`<!doctype html><style>body { color: ${req.url === '/change' ? 'red' : 'black'} }
      @media(max-width:500px){body {width:${req.url === '/wide' ? '900px' : 'auto'}}}</style>
      <h1>${req.url === '/stale' ? 'Done' : 'Review'}</h1>
      <button onclick="document.querySelector('h1').textContent='Done'">Confirm</button>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const browser = await createRequire(import.meta.url)('playwright-core').chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const run = async patch => {
    const report = await verify(browser, server.address().port, { ...plan, ...patch });
    t.after(() => rmSync(report.dir, { recursive: true, force: true }));
    return report;
  };
  const first = await run({});
  assert.equal(first.passed, false);
  assert.deepEqual(first.checks.map(c => c.name), ['mobile', 'desktop']);
  assert.ok(first.checks.every(c => c.failures.includes('missing-baseline')));
  const baseline = Object.fromEntries(first.checks.map(c => [c.name, c.sha256]));
  assert.equal((await run({ baseline })).passed, true);
  for (const [path, reason] of [['/change', 'visual-change'], ['/stale', 'already-visible'], ['/', 'slow']]) {
    const report = await run({ baseline, path, maxMs: 1 });
    assert.ok(report.checks.every(c => c.failures.includes(reason)));
  }
  const wide = await run({ baseline, path: '/wide' });
  assert.ok(wide.checks[0].failures.includes('overflow'));
  assert.deepEqual(wide.checks[1].failures, []);
});
