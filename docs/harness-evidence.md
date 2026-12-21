# Check harness evidence

Open the Harness run for the PR and download the artifact for the relevant
run ID and attempt. Extract both files together and run
`sha256sum -c harness-evidence.sha256`. Compare the digest to the job summary.
Compare the repository, PR, base, head and tested merge commit with the
candidate under review. Reject missing or stale evidence and any result
other than success. Re-run the full workflow when the candidate changes.

The separate job records the validation job result, including failures when
the runner can still execute. An upload succeeding does not imply validation
passed. The digest detects file changes but is not a signature. Review workflow
changes separately. This artifact covers harness validation only. It cannot
establish feature acceptance, independent approval or production health.

## Trace a successful release

Run from a trusted Git checkout with the deployed merge and its parents.
The Harness workflow records the raw tested commit in tested_commit_b64 before
running project code. The trace command verifies its Git object ID without writing
to the object store. This preserves commit metadata, not a repository backup.
Archive the evidence before the 30-day retention expires. Legacy artifacts without
this field still require the temporary merge in the checkout. Only ordinary
two-parent merges are supported. Squash, rebase and missing history fail closed.
The tested and deployed commits may have different IDs but must share the exact
tree and ordered base and head parents.

Have the trusted release controller assemble manifest.json from the approved
requirement mapping, GitHub PR metadata, deployment record and archived evidence.
Use full lowercase Git SHAs and lowercase SHA-256 digests of the original bytes.
Replace placeholders below with independently verified values.

```json
{
  "requirement": "F01", "repository": "org/repo", "pr": 123,
  "base": "<base SHA>", "head": "<PR head SHA>", "merge": "<deployed merge SHA>",
  "stable": "<previous stable SHA>", "deployment": "deploy-123",
  "service": "api", "environment": "prod", "origin": "https://api.example",
  "deployedAtMs": 1767225600000,
  "harnessDigest": "<verified artifact file digest>",
  "gateDigest": "<archived release result file digest>"
}
```

```sh
node scripts/release-trace.mjs manifest.json harness-evidence.json release-result.json > trace.json
```

Use the [combined release gate](post-deploy.md) for the release result. Synchronize
clocks and use the candidate deployment time in Unix milliseconds before smoke probes.
Exit 0 emits the trace for archival. Exit 2 rejects missing or inconsistent inputs.
Retain failed release reports separately. The trace does not authorize deployment,
authenticate the manifest, establish requirement coverage or prove ongoing health.
