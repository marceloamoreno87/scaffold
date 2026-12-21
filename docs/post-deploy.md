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
