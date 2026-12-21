import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { metrics } from './delivery-metrics.mjs';

function page(endpoint) {
  return JSON.parse(execFileSync('gh', ['api', endpoint], { encoding: 'utf8', maxBuffer: 32 * 1024 ** 2 }));
}

function* pages(fetch, endpoint, select) {
  for (let i = 1; ; i++) {
    const rows = select(fetch(endpoint + 'per_page=100&page=' + i));
    if (!Array.isArray(rows)) throw new Error('Invalid GitHub page');
    yield* rows;
    if (rows.length < 100) break;
  }
}

export function collect(repo, branch, month, fetch = page) {
  metrics(repo, month, []);
  const root = 'repos/' + repo;
  const pulls = [];
  const cohort = new Set();
  const query = root + '/pulls?state=closed&base=' + encodeURIComponent(branch) + '&sort=updated&direction=desc&';
  for (const row of pages(fetch, query, data => data)) {
    if (row.updated_at < month + '-01T00:00:00Z') break;
    const { number, created_at, merged_at } = row;
    pulls.push({ number, created_at, merged_at });
    if (merged_at?.startsWith(month + '-')) cohort.add(number);
  }
  const { merged, integrationSeconds } = metrics(repo, month, pulls);
  const heads = new Map();
  const seen = new Set();
  let failures = 0;
  let successes = 0;
  let excluded = 0;
  let unlinked = 0;
  const runs = root + '/actions/workflows/harness.yml/runs?';
  for (const run of pages(fetch, runs, data => data.workflow_runs)) {
    if (run.event !== 'pull_request') continue;
    if (!Number.isSafeInteger(run.id) || seen.has(run.id)) throw new Error('Invalid or repeated run');
    seen.add(run.id);
    if (run.pull_requests?.length !== 1) {
      unlinked++;
      continue;
    }
    const pr = run.pull_requests[0].number;
    if (!cohort.has(pr)) continue;
    if (run.conclusion === 'success') successes++;
    else if (run.conclusion === 'failure') failures++;
    else {
      excluded++;
      continue;
    }
    if (!/^[a-f0-9]{40}$/.test(run.head_sha)) throw new Error('Invalid head SHA');
    if (!heads.has(pr)) heads.set(pr, new Set());
    heads.get(pr).add(run.head_sha);
  }
  const revised = [...heads.values()].filter(set => set.size > 1).length;
  return { repo, branch, month, merged, integrationSeconds, productionVerified: false,
    harnessRuns: { successes, failures, excluded, unlinkedAllMonths: unlinked,
      covered: heads.size, missing: merged - heads.size, revised,
      revisionRate: heads.size ? revised / heads.size : null,
      failureRate: successes + failures ? failures / (successes + failures) : null } };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { GITHUB_REPOSITORY, TARGET_BRANCH, MONTH } = process.env;
  if (!TARGET_BRANCH) throw new Error('Missing target branch');
  const report = collect(GITHUB_REPOSITORY, TARGET_BRANCH, MONTH);
  console.log(JSON.stringify({ ...report, collectedAt: new Date().toISOString() }, null, 2));
}
