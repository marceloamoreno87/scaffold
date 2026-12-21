import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const count = n => Number.isSafeInteger(n) && n >= 0;
const positive = n => count(n) && n > 0;
const sha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const label = value => typeof value === 'string' && /^[\w.-]+$/.test(value);

function validPolicy(p) {
  return label(p?.service) && label(p.environment)
    && [p.minRequests, p.windowMs, p.maxAgeMs, p.maxP95Ms].every(positive)
    && [p.maxErrorBps, p.maxIncreaseBps].every(n => count(n) && n <= 10000)
    && count(p.maxP95IncreasePct);
}

function validSample(sample) {
  return positive(sample?.requests) && count(sample.errors) && sample.errors <= sample.requests
    && positive(sample.p95Ms);
}

export function decide(candidateSha, stableSha, policy, data, now = Date.now()) {
  const hold = reason => ({ decision: 'HOLD', reasons: [reason] });
  if (!validPolicy(policy) || !sha(candidateSha) || !sha(stableSha) || candidateSha === stableSha) {
    return hold('invalid-policy-or-revisions');
  }
  const { candidate: c, stable: s, startMs, endMs, service, environment } = data ?? {};
  if (service !== policy.service || environment !== policy.environment
      || c?.sha !== candidateSha || s?.sha !== stableSha) return hold('target-mismatch');
  if (!count(startMs) || !count(endMs) || !count(now) || endMs - startMs !== policy.windowMs
      || endMs > now || now - endMs > policy.maxAgeMs) return hold('invalid-window');
  if (!validSample(c) || !validSample(s)) return hold('invalid-sample');
  if (Math.min(c.requests, s.requests) < policy.minRequests) return hold('insufficient-traffic');

  // Cross-multiply integer counts so exact threshold equality remains admissible.
  const [ce, cr, se, sr] = [c.errors, c.requests, s.errors, s.requests].map(BigInt);
  const reasons = [];
  if (ce * 10000n > BigInt(policy.maxErrorBps) * cr) reasons.push('error-rate');
  if ((ce * sr - se * cr) * 10000n > BigInt(policy.maxIncreaseBps) * cr * sr) reasons.push('error-increase');
  if (c.p95Ms > policy.maxP95Ms) reasons.push('latency');
  if (BigInt(c.p95Ms) * 100n > BigInt(s.p95Ms) * (100n + BigInt(policy.maxP95IncreasePct))) {
    reasons.push('latency-increase');
  }
  return {
    decision: reasons.length ? 'ROLLBACK_RECOMMENDED' : 'PASS', reasons,
    service, environment, candidateSha, stableSha, startMs, endMs,
    candidateErrorRate: c.errors / c.requests, stableErrorRate: s.errors / s.requests,
    candidateP95Ms: c.p95Ms, stableP95Ms: s.p95Ms,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [, , candidate, stable, policy, telemetry] = process.argv;
    if (process.argv.length !== 6) throw new Error('Expected four arguments');
    const read = file => JSON.parse(readFileSync(file, 'utf8'));
    const report = decide(candidate, stable, read(policy), read(telemetry));
    console.log(JSON.stringify(report));
    process.exitCode = { PASS: 0, ROLLBACK_RECOMMENDED: 1, HOLD: 2 }[report.decision];
  } catch {
    console.log(JSON.stringify({ decision: 'HOLD', reasons: ['invalid-input'] }));
    process.exitCode = 2;
  }
}
