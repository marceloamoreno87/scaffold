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
