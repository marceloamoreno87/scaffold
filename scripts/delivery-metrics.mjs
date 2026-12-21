import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function timestamp(value) {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms) || new Date(ms).toISOString().replace('.000Z', 'Z') !== value) {
    throw new Error('Expected a UTC GitHub timestamp');
  }
  return ms;
}

const ratio = (count, total) => total ? count / total : null;

export function metrics(repository, month, pulls, evidence = []) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new Error('Expected owner/repo and YYYY-MM');
  }
  if (!Array.isArray(pulls) || !Array.isArray(evidence)) throw new Error('Expected arrays');
  const seen = new Set();
  const cohort = new Set();
  const seconds = [];
  for (const { number, created_at, merged_at } of pulls) {
    if (!Number.isSafeInteger(number) || number < 1 || seen.has(number)) throw new Error('Invalid or duplicate PR');
    seen.add(number);
    if (merged_at === null) continue;
    const duration = timestamp(merged_at) - timestamp(created_at);
    if (duration < 0) throw new Error('Merge before creation');
    if (!merged_at.startsWith(month + '-')) continue;
    cohort.add(number);
    seconds.push(duration / 1000);
  }
  seconds.sort((a, b) => a - b);
  const percentile = p => seconds[Math.ceil(seconds.length * p) - 1] ?? null;
  const heads = new Map();
  const attempts = new Map();
  let failures = 0;
  let successes = 0;
  let excluded = 0;
  for (const row of evidence) {
    const { pr, head_sha, run, result } = row;
    const prefix = 'https://github.com/' + repository + '/actions/runs/';
    const hashes = [head_sha, row.base_sha, row.tested_merge_sha, row.workflow_sha];
    if (row.scope !== 'harness' || row.production_verified !== false
        || !hashes.every(sha => typeof sha === 'string' && /^[a-f0-9]{40}$/.test(sha))
        || row.repository !== repository || row.schema_version !== 1 || !Number.isSafeInteger(pr) || pr < 1
        || typeof run !== 'string' || !run.startsWith(prefix) || !/^\d+\/attempts\/\d+$/.test(run.slice(prefix.length))
        || !['success', 'failure', 'cancelled', 'skipped'].includes(result)) {
      throw new Error('Invalid harness evidence');
    }
    const key = JSON.stringify([pr, result, ...hashes]);
    if (attempts.has(run) && attempts.get(run) !== key) throw new Error('Conflicting attempt');
    if (attempts.has(run)) continue;
    attempts.set(run, key);
    if (!cohort.has(pr)) continue;
    if (result === 'cancelled' || result === 'skipped') {
      excluded++;
      continue;
    }
    if (!heads.has(pr)) heads.set(pr, new Set());
    heads.get(pr).add(head_sha);
    if (result === 'failure') failures++;
    else successes++;
  }
  const revised = [...heads.values()].filter(set => set.size > 1).length;
  return {
    repository, month, merged: cohort.size,
    integrationSeconds: { p50: percentile(0.5), p95: percentile(0.95) },
    harness: {
      covered: heads.size, missing: cohort.size - heads.size, successes, failures,
      excluded, failureRate: ratio(failures, failures + successes),
      revised, revisionRate: ratio(revised, heads.size),
    },
    productionVerified: false,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [, , repo, month, file, records] = process.argv;
    if (!file || process.argv.length > 6) throw new Error('Expected owner/repo YYYY-MM pulls.json [evidence.json]');
    const read = path => JSON.parse(readFileSync(path, 'utf8'));
    console.log(JSON.stringify(metrics(repo, month, read(file), records ? read(records) : []), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
