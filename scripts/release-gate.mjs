import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { budget } from './error-budget.mjs';
import { decide } from './rollout-decision.mjs';
import { postDeploy } from './post-deploy.mjs';

function evaluate(candidate, stable, policy, telemetry, now) {
  const serviceBudget = budget(policy.budget, telemetry?.budget, now);
  const canary = decide(candidate, stable, policy.canary, telemetry?.canary, now);
  const decision = canary.decision === 'ROLLBACK_RECOMMENDED' ? canary.decision
    : serviceBudget.decision !== 'PASS' ? serviceBudget.decision : canary.decision;
  return { decision, serviceBudget, canary, evaluatedAtMs: now };
}

export async function releaseGate(candidate, stable, policy, telemetry, request = fetch, clock = Date.now) {
  const report = { candidate, stable, smoke: null };
  if (!policy?.budget || !policy.canary || policy.canary.service !== policy.budget.service
      || policy.canary.environment !== policy.budget.environment) {
    return { decision: 'HOLD', reason: 'inconsistent-target', smoke: null };
  }
  const before = evaluate(candidate, stable, policy, telemetry, clock());
  if (before.decision !== 'PASS') return { ...report, ...before };
  try {
    report.smoke = await postDeploy(policy.origin, candidate, policy.smoke, request);
  } catch {
    return { ...report, ...before, decision: 'HOLD', reason: 'invalid-smoke-plan' };
  }
  // A slow probe can outlive either telemetry window.
  const after = evaluate(candidate, stable, policy, telemetry, clock());
  if (!report.smoke.passed) return { ...report, ...after, decision: 'HOLD', reason: 'smoke-failed' };
  return { ...report, ...after };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [, , candidate, stable, policy, telemetry] = process.argv;
    if (process.argv.length !== 6 || ![candidate, stable].every(s => /^[a-f0-9]{40}$/.test(s))) {
      throw new Error('Invalid release arguments');
    }
    const read = file => JSON.parse(readFileSync(file, 'utf8'));
    const result = await releaseGate(candidate, stable, read(policy), read(telemetry));
    console.log(JSON.stringify(result));
    process.exitCode = result.decision === 'PASS' ? 0 : result.decision === 'HOLD' ? 2 : 1;
  } catch {
    console.log(JSON.stringify({ decision: 'HOLD', reason: 'invalid-input', smoke: null }));
    process.exitCode = 2;
  }
}
