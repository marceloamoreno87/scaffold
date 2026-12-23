import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { trace } from '../release-trace.mjs';
import { observe } from '../observe-release.mjs';

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'trace-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git('init', '-q');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.org');
  git('commit', '-qm', 'base', '--allow-empty');
  const base = git('rev-parse', 'HEAD');
  const empty = git('write-tree');
  writeFileSync(join(cwd, 'change'), 'added');
  git('add', 'change');
  const tree = git('write-tree');
  const head = git('commit-tree', tree, '-p', base, '-m', 'feature');
  const commit = (content, message) => git('commit-tree', content, '-p', base, '-p', head, '-m', message);
  const merge = commit(tree, 'merged');
  const target = { service: 'api', environment: 'prod', decision: 'PASS', reasons: [] };
  const origin = 'https://api.example';
  const h = { schema_version: 1, scope: 'harness', production_verified: false, repository: 'org/repo',
    pr: 1, base_sha: base, head_sha: head, tested_merge_sha: commit(tree, 'tested'), workflow_sha: head,
    run: 'https://github.com/org/repo/actions/runs/1/attempts/1', result: 'success' };
  const gate = { decision: 'PASS', candidate: merge, stable: base, serviceBudget: target,
    canary: { ...target, candidateSha: merge, stableSha: base }, evaluatedAtMs: 3000,
    smoke: { sha: merge, origin, passed: true, at: new Date(2000).toISOString(),
      planned: 1, checks: [{ id: 'ready', result: 'pass' }] } };
  const manifest = { requirement: 'F01', deployment: 'd1', repository: h.repository, pr: 1,
    base, head, merge, stable: base, service: 'api', environment: 'prod', origin, deployedAtMs: 1000 };
  const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
  const run = (patch = {}) => trace({ ...manifest, harnessDigest: hash(h), gateDigest: hash(gate), ...patch },
    JSON.stringify(h), JSON.stringify(gate), cwd);
  return { h, gate, run, tree, cwd, manifest, other: commit(empty, 'different') };
}

test('matches equivalent merge trees and records the tested revision', t => {
  const { run, tree } = fixture(t);
  const report = run();
  assert.equal(report.tree, tree);
  assert.notEqual(report.testedMerge, report.merge);
  assert.deepEqual(report.smokeChecks, ['ready']);
});

test('rejects substituted evidence, unrelated PRs and altered merges', t => {
  const { run, other } = fixture(t);
  assert.throws(() => run({ gateDigest: 'bad' }), /Digest/);
  assert.throws(() => run({ pr: 2 }), /Harness/);
  assert.throws(() => run({ merge: other }), /Merge/);
});

test('rejects stale smoke checks and inconsistent release decisions', t => {
  const { run, gate } = fixture(t);
  assert.throws(() => run({ deployedAtMs: 2500 }), /Smoke/);
  assert.throws(() => run({ environment: 'qa' }), /Decision/);
  gate.serviceBudget.decision = 'HOLD';
  assert.throws(() => run(), /Decision/);
});

test('verifies archived evidence without the temporary merge in the object store', t => {
  const { cwd, h, run, tree } = fixture(t);
  const git = (...args) => execFileSync('git', args, { cwd });
  const raw = Buffer.concat([git('cat-file', 'commit', h.tested_merge_sha), Buffer.from('new message')]);
  h.tested_commit_b64 = raw.toString('base64');
  h.tested_merge_sha = execFileSync('git', ['hash-object', '-t', 'commit', '--stdin'],
    { cwd, input: raw, encoding: 'utf8' }).trim();
  assert.equal(run().tree, tree);
  h.tested_commit_b64 = Buffer.concat([raw, Buffer.from('changed')]).toString('base64');
  assert.throws(run, /Archived commit mismatch/);
});

function observation(t) {
  const { cwd, manifest, h, gate, run } = fixture(t);
  const { merge, stable, service, environment, deployment, harnessDigest, gateDigest } = run();
  const policy = { service, environment, minWindows: 2, windowMs: 1000, maxAgeMs: 100,
    minRequests: 100, maxP95Ms: 120, maxP95IncreasePct: 20, maxErrorBps: 100, maxIncreaseBps: 100 };
  const windows = [3000, 4000].map(startMs => ({
    deployment, service, environment, complete: true, startMs, endMs: startMs + 1000,
    candidate: { sha: merge, requests: 100, errors: 1, p95Ms: 120 },
    stable: { sha: stable, requests: 100, errors: 0, p95Ms: 100 },
  }));
  const check = (now = 5100) => observe({ ...manifest, harnessDigest, gateDigest },
    ...[h, gate, policy, windows].map(v => JSON.stringify(v)), cwd, now);
  return { check, windows, policy, gate };
}

test('requires continuous fresh coverage from the verified gate with inclusive limits', t => {
  const { check, policy, windows, gate } = observation(t);
  const result = check();
  assert.equal(result.decision, 'PASS');
  assert.equal(result.release.pr, 1);
  assert.equal(result.windows.length, 2);
  assert.equal(check(5101).decision, 'HOLD');
  assert.equal(check(4999).decision, 'HOLD');
  policy.minWindows = 3;
  assert.equal(check().decision, 'HOLD');
  policy.minWindows = 2;
  windows.reverse();
  assert.equal(check().decision, 'HOLD');
  gate.candidate = gate.stable;
  assert.throws(() => check(), /Digest/);
});

test('rejects missing coverage, replayed windows and unrelated deployments', t => {
  const { check, windows } = observation(t);
  const first = windows[0];
  for (const patch of [{ deployment: 'd2' }, { complete: false }, { environment: 'test' },
    { startMs: 2999, endMs: 3999 }, { startMs: 3001, endMs: 4001 }, windows[1],
    { candidate: { ...first.candidate, requests: 99 } }, { candidate: first.stable }]) {
    windows[0] = { ...first, ...patch };
    assert.equal(check().decision, 'HOLD');
  }
});

test('preserves an early regression even after recovery or an incomplete later sample', t => {
  const { check, windows } = observation(t);
  windows[0].candidate.errors++;
  windows[0].candidate.p95Ms++;
  assert.equal(check().decision, 'ROLLBACK_RECOMMENDED');
  windows[1].complete = false;
  const result = check();
  assert.equal(result.decision, 'ROLLBACK_RECOMMENDED');
  assert.deepEqual(result.reasons, ['error-rate', 'error-increase', 'latency', 'latency-increase', 'invalid-observation', 'stale-series']);
});
