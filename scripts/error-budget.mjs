import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const count = n => Number.isSafeInteger(n) && n >= 0;
const positive = n => count(n) && n > 0;
const label = s => typeof s === 'string' && /^[\w.-]+$/.test(s);
const sample = s => count(s?.requests) && count(s.errors) && s.errors <= s.requests;

function validPolicy(p) {
  return label(p?.service) && label(p.environment) && label(p.indicator)
    && [p.sloPpm, p.windowMs, p.recentMs, p.maxAgeMs, p.minRecentRequests, p.maxBurn].every(positive)
    && p.sloPpm < 1000000 && p.recentMs < p.windowMs;
}

export function budget(policy, data, now = Date.now()) {
  const hold = reason => ({ decision: 'HOLD', reasons: [reason] });
  if (!validPolicy(policy)) return hold('invalid-policy');
  const { service, environment, indicator, endMs, total, recent } = data ?? {};
  if (service !== policy.service || environment !== policy.environment || indicator !== policy.indicator) {
    return hold('target-mismatch');
  }
  if (!count(now) || !count(endMs) || endMs > now || now - endMs > policy.maxAgeMs
      || !count(total?.startMs) || !count(recent?.startMs)
      || endMs - total.startMs !== policy.windowMs || endMs - recent.startMs !== policy.recentMs) {
    return hold('invalid-window');
  }
  if (total.complete !== true || recent.complete !== true) return hold('incomplete-window');
  if (!sample(total) || !sample(recent) || recent.errors > total.errors
      || recent.requests - recent.errors > total.requests - total.errors) return hold('invalid-counts');
  if (recent.requests < policy.minRecentRequests) return hold('insufficient-traffic');

  const allowance = BigInt(1000000 - policy.sloPpm);
  const available = BigInt(total.requests) * allowance;
  const spent = BigInt(total.errors) * 1000000n;
  const recentAllowance = BigInt(recent.requests) * allowance;
  const recentSpent = BigInt(recent.errors) * 1000000n;
  const reasons = [];
  if (spent >= available) reasons.push('budget-exhausted');
  if (recentSpent > recentAllowance * BigInt(policy.maxBurn)) reasons.push('fast-burn');
  return {
    decision: reasons.length ? 'FREEZE' : 'PASS', reasons,
    service, environment, indicator, endMs, sloPpm: policy.sloPpm,
    remainingFraction: Number(available - spent) / Number(available),
    recentBurn: Number(recentSpent) / Number(recentAllowance),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [, , policy, telemetry] = process.argv;
    if (process.argv.length !== 4) throw new Error('Expected policy and telemetry paths');
    const read = file => JSON.parse(readFileSync(file, 'utf8'));
    const result = budget(read(policy), read(telemetry));
    console.log(JSON.stringify(result));
    process.exitCode = { PASS: 0, FREEZE: 1, HOLD: 2 }[result.decision];
  } catch {
    console.log(JSON.stringify({ decision: 'HOLD', reasons: ['invalid-input'] }));
    process.exitCode = 2;
  }
}
