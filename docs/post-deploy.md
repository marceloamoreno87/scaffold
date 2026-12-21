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
