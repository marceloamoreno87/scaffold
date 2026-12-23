# Check a deployed revision before promotion

Use this optional gate in a trusted release job after deploying a candidate.
Use a fixed HTTPS origin for the intended environment, without a trailing slash.
Supply the expected full lowercase Git SHA from the release manifest independently
of the running service. Route checks to the candidate during a canary.

Store the following example as a reviewed smoke.json outside untrusted changes.

```json
{
  "timeoutMs": 3000,
  "checks": [
    {"id": "ready", "path": "/ready", "field": "ready", "expected": true},
    {"id": "catalog", "path": "/smoke/catalog", "field": "sampleFound", "expected": true}
  ]
}
```

Choose 1 to 20 inexpensive, read-only GET endpoints returning small JSON objects.
Each must return HTTP 200 and X-Release-Sha from the deployed build. A trusted
endpoint must compute the top-level field from actual service behavior. Expected
values are strings, booleans or numbers with strict equality. Do not use secrets,
queries, redirects, externally supplied destinations or customer data.

```sh
set -eu
node scripts/post-deploy.mjs "$CANDIDATE_ORIGIN" "$RELEASE_SHA" smoke.json > smoke-result.json
```

Require exit 0 before promotion. Exit 1 stops at the first unsuccessful probe.
Exit 2 indicates invalid configuration. Block promotion on any error or missing
report. Archive the JSON even after failures, with environment and deployment ID.
The timeout is per request including reading the response (1–60000 ms). Set a
separate job deadline. Investigate failed checks before retrying or rolling back.

This command performs no deployment or rollback. Passing probes only describe
the sampled endpoints at that time. Monitor service and business metrics separately.

## Compare canary and stable traffic

After smoke checks pass, run this optional decision step in a trusted release job.
Obtain both SHA values from the deployment controller independently of telemetry.

```sh
node scripts/rollout-decision.mjs "$RELEASE_SHA" "$STABLE_SHA" policy.json telemetry.json > decision.json
```

Use a reviewed policy per service and environment. The following numbers are examples.
Calibrate against service objectives, traffic and normal variation before use.

```json
{
  "service": "api", "environment": "canary",
  "minRequests": 1000, "windowMs": 300000, "maxAgeMs": 60000,
  "maxErrorBps": 100, "maxIncreaseBps": 50,
  "maxP95Ms": 300, "maxP95IncreasePct": 20
}
```

Supply telemetry.json from a trusted metrics exporter. Replace the example timestamps
with a fresh complete window in Unix milliseconds. Both groups must have comparable
traffic and use the same interval, error definition and latency measurement. Use
whole positive milliseconds for P95. Do not average percentiles across instances.

```json
{
  "service": "api", "environment": "canary",
  "startMs": 1767225600000, "endMs": 1767225900000,
  "candidate": {"sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "requests": 1000, "errors": 10, "p95Ms": 300},
  "stable": {"sha": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", "requests": 4000, "errors": 20, "p95Ms": 250}
}
```

- PASS (0) permits the next check. All four thresholds are inclusive.
- ROLLBACK_RECOMMENDED (1) stops promotion on any breach. Error limits use basis
  points (100 = 1%). The increase compares candidate minus stable error rates,
  so 50 means 0.5 percentage points. P95 increase is relative to stable P95.
- HOLD (2) stops promotion for missing or invalid inputs, wrong targets, stale
  or future windows, or insufficient requests in either group. Collect fresh data.

Block promotion on any other error or absent report. Archive the decision, policy,
telemetry and deployment ID. Check rollback compatibility and follow the project's
authorized recovery procedure. The CLI does not change traffic or deploy a revision.

## Block routine releases on error budget exhaustion

Before starting a routine release and again before promotion, check service-wide
reliability for the target environment. Require exit 0 in the trusted release job.
Run the smoke and canary checks independently. No deployment permissions are needed.

```sh
node scripts/error-budget.mjs budget-policy.json budget-telemetry.json > budget-result.json
```

Example reviewed policy for a 99.9% success objective over 28 rolling days and a
five-minute burn limit of 5 times the allowed error rate. Calibrate per indicator.
Use positive integers. sloPpm is successful events per million, from 1 to 999999.

```json
{
  "service": "api", "environment": "prod", "indicator": "availability",
  "sloPpm": 999000, "windowMs": 2419200000, "recentMs": 300000,
  "maxAgeMs": 60000, "minRecentRequests": 1000, "maxBurn": 5
}
```

Example telemetry shape. Replace the timestamps with fresh Unix milliseconds.
The exporter must attest to complete coverage for both windows. Count the same
eligible requests and failures in both, with recent a subset of total ending at
the same instant. Do not combine overlapping counters or assume missing data is zero.

```json
{
  "service": "api", "environment": "prod", "indicator": "availability",
  "endMs": 1767225600000,
  "total": {"startMs": 1764806400000, "complete": true, "requests": 100000, "errors": 50},
  "recent": {"startMs": 1767225300000, "complete": true, "requests": 1000, "errors": 5}
}
```

- PASS (0) requires positive remaining budget and recent burn at or below the limit.
- FREEZE (1) means the total error rate reached the allowance or recent burn exceeded
  the limit. The allowance is one minus the success objective. remainingFraction
  is one minus total error rate divided by allowance. Negative values show overspend.
- HOLD (2) means unreliable inputs or insufficient traffic. Refresh before retrying.

Stop on any nonzero exit or missing report. Archive inputs and results with the release.
The command does not change repository settings, initiate rollback or block repairs.
Use your incident response process for emergency recovery.

## Make one promotion decision

Use this optional command after the candidate receives representative traffic.
Keep the separate budget check before starting a routine release. Use trusted,
reviewed configuration and independent deployment identifiers. Pin the HTTPS
origin to the candidate endpoint for the service and environment under review.

Use the formats above. Both policies and both telemetry samples must identify the
same service and environment. For a production canary, use prod in all four files
and route the smoke origin to the canary. The earlier standalone examples use
different environment names and need adjustment to describe the same deployment.

```sh
set -eu
jq -n --arg origin "$CANDIDATE_ORIGIN" \
  --slurpfile smoke smoke.json --slurpfile budget budget-policy.json \
  --slurpfile canary policy.json \
  '{origin:$origin, smoke:$smoke[0], budget:$budget[0], canary:$canary[0]}' > release.json
jq -n --slurpfile budget budget-telemetry.json --slurpfile canary telemetry.json \
  '{budget:$budget[0], canary:$canary[0]}' > observations.json
node scripts/release-gate.mjs "$RELEASE_SHA" "$STABLE_SHA" release.json observations.json > release-result.json
```

The gate checks both telemetry inputs first. A regression takes precedence over
a freeze, which takes precedence over missing data. Inspect both nested results.
Only two passes trigger smoke requests. The gate rechecks telemetry freshness
after the probes using the same samples. A null smoke result means no completed
smoke report. Never reuse a previous decision after a release or telemetry change.

- PASS (0) permits the next authorized step after all checks succeed.
- FREEZE or ROLLBACK_RECOMMENDED (1) blocks promotion for a measured breach.
- HOLD (2) blocks promotion for invalid inputs, expired observations or smoke failure.

Require exit zero and a current report. Archive the inputs and result even on
failure. This command neither deploys nor rolls back a release.

## Observe the release after the gate passes

Run this optional check from a trusted job with the merge available in Git.
Use the same manifest, harness evidence and release result as release-trace.mjs.
This reruns the trace and links observations to the PR, merge and deployment.
Use a protected copy of the canary policy above with a positive integer
`minWindows` added. For example, three five-minute windows require 15 minutes
of coverage. Set maxAgeMs to allow for exporter lag and your polling cadence.

Have your metrics exporter write a JSON array of canary telemetry objects
in chronological order. Add `"complete": true` and the manifest's `deployment`
ID to each complete window. Start exactly at release-result.json's evaluatedAtMs.
Use adjacent intervals of windowMs with both revisions serving comparable traffic.
Do not substitute historical stable traffic after the old revision stops serving.
Rerun at each window close with the entire series for this deployment.

```sh
node scripts/observe-release.mjs manifest.json harness-evidence.json release-result.json observation-policy.json windows.json > observation.json
```

- PASS (0) requires sufficient uninterrupted coverage, a fresh last window
  and no threshold breaches. It only covers the reported interval.
- ROLLBACK_RECOMMENDED (1) preserves any measured breach even after recovery
  or missing data. Check the current deployment and follow the incident runbook.
- HOLD (2) blocks progress on missing, stale, inconsistent or invalid evidence
  without a confirmed breach. Treat missing output as a failure.

Archive the five inputs and the report together. Review the top-level decision
rather than the nested release decision, which describes the earlier gate.
Verify exporter provenance separately. Digests identify input bytes and cannot
authenticate a source. The command neither collects metrics nor changes traffic.
