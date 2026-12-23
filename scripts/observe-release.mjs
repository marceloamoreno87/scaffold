import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { trace } from './release-trace.mjs';
import { decide } from './rollout-decision.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');

export function observe(manifest, harness, gate, policyBytes, samplesBytes, cwd = process.cwd(), now = Date.now()) {
  const release = trace(manifest, harness, gate, cwd);
  const policy = JSON.parse(policyBytes);
  const samples = JSON.parse(samplesBytes);
  const { service, environment, deployment, merge, stable, evaluatedAtMs } = release;
  const report = { release, observedAtMs: now, policyDigest: digest(policyBytes),
    samplesDigest: digest(samplesBytes), windows: [], decision: 'HOLD' };
  if (!Number.isSafeInteger(now) || now < evaluatedAtMs || policy?.service !== service
      || policy.environment !== environment || !Number.isSafeInteger(policy.minWindows)
      || policy.minWindows < 1 || !Array.isArray(samples) || !samples.length) {
    return { ...report, reasons: ['invalid-observation'] };
  }

  const gaps = new Set();
  const breaches = new Set();
  let expected = evaluatedAtMs;
  for (const [index, sample] of samples.entries()) {
    if (sample?.deployment !== deployment || sample.complete !== true
        || !Number.isSafeInteger(sample.startMs) || sample.startMs < evaluatedAtMs
        || !Number.isSafeInteger(sample.endMs) || sample.endMs > now) {
      gaps.add('invalid-observation');
      report.windows.push({ index, decision: 'HOLD', reasons: ['invalid-observation'] });
      continue;
    }
    if (sample.startMs !== expected) gaps.add('discontinuous-windows');
    expected = sample.endMs;
    // Replay historical windows at close. Only the end of the series must be fresh.
    const result = decide(merge, stable, policy, sample, sample.endMs);
    report.windows.push({ index, ...result });
    if (result.decision === 'HOLD') result.reasons.forEach(reason => gaps.add(reason));
    if (result.decision === 'ROLLBACK_RECOMMENDED') result.reasons.forEach(reason => breaches.add(reason));
  }
  if (now - expected > policy.maxAgeMs) gaps.add('stale-series');
  if (samples.length < policy.minWindows) gaps.add('short-series');
  report.reasons = [...breaches, ...gaps];
  report.decision = breaches.size ? 'ROLLBACK_RECOMMENDED' : gaps.size ? 'HOLD' : 'PASS';
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 7) throw Error();
    const [manifest, ...files] = process.argv.slice(2).map(path => readFileSync(path));
    const report = observe(JSON.parse(manifest), ...files);
    console.log(JSON.stringify(report));
    process.exitCode = { PASS: 0, ROLLBACK_RECOMMENDED: 1, HOLD: 2 }[report.decision];
  } catch {
    console.log(JSON.stringify({ decision: 'HOLD', reasons: ['invalid-input-or-evidence'] }));
    process.exitCode = 2;
  }
}
