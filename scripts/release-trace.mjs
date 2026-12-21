import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sha = s => typeof s === 'string' && /^[a-f0-9]{40}$/.test(s);
const id = s => typeof s === 'string' && /^[\w.-]+$/.test(s);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function inspect(commit, cwd) {
  const result = execFileSync('git', ['--no-replace-objects', 'show', '-s', '--format=%T %P', commit],
    { cwd, encoding: 'utf8' });
  return result.trim();
}

function testedIdentity(h, cwd) {
  if (h.tested_commit_b64 === undefined) return inspect(h.tested_merge_sha, cwd);
  const raw = Buffer.from(h.tested_commit_b64, 'base64');
  const actual = execFileSync('git', ['hash-object', '-t', 'commit', '--stdin'],
    { cwd, input: raw, encoding: 'utf8' }).trim();
  if (actual !== h.tested_merge_sha || raw.toString('base64') !== h.tested_commit_b64) {
    throw new Error('Archived commit mismatch');
  }
  const lines = raw.toString('utf8').split('\n\n', 1)[0].split('\n');
  const parents = lines.filter(line => line.startsWith('parent ')).map(line => line.slice(7));
  if (!/^tree [a-f0-9]{40}$/.test(lines[0])) throw new Error('Missing archived tree');
  return [lines[0].slice(5), ...parents].join(' ');
}

export function trace(manifest, harnessBytes, gateBytes, cwd = process.cwd()) {
  const { requirement, repository, pr, base, head, merge, deployment, service, environment,
    origin, deployedAtMs, stable, harnessDigest, gateDigest } = manifest;
  if (![requirement, deployment, service, environment].every(id) || ![base, head, merge, stable].every(sha)
      || !Number.isSafeInteger(pr) || pr < 1 || !/^[\w.-]+\/[\w.-]+$/.test(repository)
      || !Number.isSafeInteger(deployedAtMs) || deployedAtMs <= 0 || merge === stable
      || new URL(origin).origin !== origin || !origin.startsWith('https://')) throw new Error('Invalid manifest');
  if (digest(harnessBytes) !== harnessDigest || digest(gateBytes) !== gateDigest) throw new Error('Digest mismatch');
  const h = JSON.parse(harnessBytes);
  const gate = JSON.parse(gateBytes);
  const prefix = 'https://github.com/' + repository + '/actions/runs/';
  if (h.schema_version !== 1 || h.scope !== 'harness' || h.production_verified !== false
      || h.repository !== repository || h.pr !== pr || h.base_sha !== base || h.head_sha !== head
      || h.result !== 'success' || !sha(h.tested_merge_sha) || !sha(h.workflow_sha)
      || !h.run?.startsWith(prefix) || !/^\d+\/attempts\/\d+$/.test(h.run.slice(prefix.length))) {
    throw new Error('Harness mismatch');
  }
  const tested = testedIdentity(h, cwd);
  const tree = tested.split(' ')[0];
  if (tested !== [tree, base, head].join(' ') || inspect(merge, cwd) !== tested) {
    throw new Error('Merge mismatch');
  }
  const { canary, serviceBudget, smoke, evaluatedAtMs } = gate;
  if (gate.decision !== 'PASS' || gate.candidate !== merge || gate.stable !== stable
      || canary?.candidateSha !== merge || canary.stableSha !== stable
      || ![canary, serviceBudget].every(r => r?.decision === 'PASS' && r.service === service
        && r.environment === environment && r.reasons?.length === 0)) throw new Error('Decision mismatch');
  const at = Date.parse(smoke?.at);
  if (!Number.isSafeInteger(evaluatedAtMs) || !Number.isFinite(at) || at < deployedAtMs || at > evaluatedAtMs
      || smoke.origin !== origin || smoke.sha !== merge || smoke.passed !== true
      || !Array.isArray(smoke.checks) || !smoke.checks.length || smoke.checks.length !== smoke.planned
      || !smoke.checks.every(c => id(c.id) && c.result === 'pass')) throw new Error('Smoke mismatch');
  return { requirement, repository, pr, base, head, merge, tree, deployment, service, environment,
    deployedAtMs, stable, origin, harnessDigest, gateDigest, run: h.run, testedMerge: h.tested_merge_sha,
    workflow: h.workflow_sha, evaluatedAtMs, decision: gate.decision, smokeChecks: smoke.checks.map(c => c.id) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [, , manifest, harness, gate] = process.argv;
    if (process.argv.length !== 5) throw new Error('Expected three inputs');
    console.log(JSON.stringify(trace(JSON.parse(readFileSync(manifest)), readFileSync(harness), readFileSync(gate))));
  } catch {
    console.error('Release trace rejected. Check the manifest, evidence and local merge history.');
    process.exitCode = 2;
  }
}
