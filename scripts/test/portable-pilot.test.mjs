import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { releaseGate } from '../release-gate.mjs';
import { trace } from '../release-trace.mjs';

const hash = text => createHash('sha256').update(text).digest('hex');
const feature = 'F01';
const native = `import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
const run = (...args) => execFileSync(process.execPath, ['sum.mjs', ...args], { encoding: 'utf8' }).trim();
assert.equal(run('2', '3'), '5');
assert.equal(run('4', '7'), '11');
`;

for (const existing of [false, true]) {
  test('portable pilot from ' + (existing ? 'existing CLI' : 'empty repository'), async t => {
    const cwd = mkdtempSync(join(tmpdir(), 'pilot-'));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    const write = (path, text) => writeFileSync(join(cwd, path), text);
    const exec = (bin, ...args) => execFileSync(bin, args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
    const node = (...args) => exec(process.execPath, ...args);
    const git = (...args) => exec('git', ...args);
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'Pilot');
    git('config', 'user.email', 'pilot@example.org');
    const files = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', 'README.md'];
    if (existing) {
      for (const name of files) write(name, 'Keep ' + name);
      write('sum.mjs', 'console.log(Number(process.argv[2]) + Number(process.argv[3]));');
      write('native.mjs', native);
      node('native.mjs');
      git('add', '.');
      git('commit', '-qm', 'existing project baseline');
    }
    for (const path of ['project.mjs', 'lib/project-config.mjs', 'lib/project-environment.mjs',
      'classify-change.mjs', 'run-journeys.mjs', 'journey-impact.mjs']) {
      cpSync(new URL('../' + path, import.meta.url), join(cwd, 'scripts', path), { errorOnExist: true, force: false });
    }
    write('scaffold.config.json', JSON.stringify({
      version: 1, stack: 'Node CLI', packages: { root: { path: '.',
        tests: { all: { run: 'node acceptance.mjs' }, file: { run: 'node {file}' },
          changed: null, integration: null, e2e: null, unit: null, name: null },
        gates: [{ name: 'Syntax', run: 'node --check sum.mjs' }] } },
    }));
    mkdirSync(join(cwd, 'verification'));
    write('verification/journeys.json', JSON.stringify([{ id: feature, paths: ['sum.mjs'],
      testFile: 'acceptance.mjs', expected: 'Print 5 as JSON while retaining plain output' }]));
    node('scripts/project.mjs', 'check');
    git('add', '.');
    git('commit', '-qm', 'adopt shared commands');
    const base = git('rev-parse', 'HEAD');
    git('switch', '-qc', 'feature');
    write('acceptance.mjs', native + "assert.deepEqual(JSON.parse(run('2','3','--json')), { total: 5 });");
    write('sum.mjs', 'console.log(Number(process.argv[2]) + Number(process.argv[3]));');
    assert.throws(() => node('scripts/run-journeys.mjs', feature), error =>
      error.status === 1 && JSON.parse(error.stdout)[0].result === 'FAIL');
    write('sum.mjs', `const total = Number(process.argv[2]) + Number(process.argv[3]);
console.log(process.argv.includes('--json') ? JSON.stringify({ total }) : total);`);
    if (existing) {
      node('native.mjs');
      for (const name of files) assert.equal(readFileSync(join(cwd, name), 'utf8'), 'Keep ' + name);
    }
    git('add', '.');
    git('commit', '-qm', feature);
    const plan = JSON.parse(node('scripts/journey-impact.mjs', '--base', 'main', '--run'));
    assert.deepEqual(plan.results.map(r => [r.id, r.result]), [[feature, 'PASS']]);
    assert.equal(plan.base, base);
    git('switch', '-q', 'main');
    git('merge', '--no-ff', '-qm', 'integrate', 'feature');
    node('scripts/project.mjs', 'test');
    node('scripts/project.mjs', 'gates');
    const merge = git('rev-parse', 'HEAD');
    await verifyRelease(cwd, base, plan.head, merge, node);
  });
}

async function verifyRelease(cwd, base, head, merge, node) {
  const target = { service: 'sum', environment: 'pilot' };
  const origin = 'https://pilot.example';
  const policy = {
    origin, smoke: { timeoutMs: 2000, checks: [{ id: 'sum', path: '/sum', field: 'total', expected: 5 }] },
    budget: { ...target, indicator: 'availability', sloPpm: 999000, windowMs: 600000,
      recentMs: 60000, minRecentRequests: 1000, maxBurn: 5, maxAgeMs: 60000 },
    canary: { ...target, minRequests: 1000, windowMs: 300000, maxAgeMs: 60000,
      maxErrorBps: 100, maxIncreaseBps: 50, maxP95Ms: 300, maxP95IncreasePct: 20 },
  };
  const endMs = Date.now();
  const telemetry = {
    budget: { ...target, indicator: 'availability', endMs,
      total: { startMs: endMs - 600000, complete: true, requests: 100000, errors: 50 },
      recent: { startMs: endMs - 60000, complete: true, requests: 1000, errors: 0 } },
    canary: { ...target, startMs: endMs - 300000, endMs,
      candidate: { sha: merge, requests: 1000, errors: 0, p95Ms: 100 },
      stable: { sha: base, requests: 4000, errors: 0, p95Ms: 100 } },
  };
  // Run the actual CLI behind a simulated transport. No network or external deployment.
  const probe = () => new Response(node('sum.mjs', '2', '3', '--json'), {
    headers: { 'x-release-sha': execFileSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8' }).trim() },
  });
  const gate = JSON.stringify(await releaseGate(merge, base, policy, telemetry, probe));
  const repository = 'example/pilot';
  const harness = JSON.stringify({
    schema_version: 1, scope: 'harness', production_verified: false, repository, pr: 1,
    base_sha: base, head_sha: head, tested_merge_sha: merge, workflow_sha: merge,
    run: 'https://github.com/example/pilot/actions/runs/1/attempts/1', result: 'success',
  });
  const report = trace({
    ...target, requirement: feature, repository, pr: 1, base, head, merge, origin,
    stable: base, deployment: 'local-pilot', deployedAtMs: endMs,
    harnessDigest: hash(harness), gateDigest: hash(gate),
  }, harness, gate, cwd);
  assert.equal(report.requirement, feature);
  assert.equal(report.merge, merge);
  assert.equal(report.decision, 'PASS');
  assert.deepEqual(report.smokeChecks, ['sum']);
}
