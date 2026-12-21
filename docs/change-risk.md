# Review risk

Run `node scripts/classify-change.mjs --base origin/main` after committing.
Use the actual target for stacked PRs. Pass `--head <ref>` to inspect another commit.
The report lists each changed path from the merge base and takes the highest
risk. Both sides of a rename count. Empty changes and invalid refs fail.

| Level | Typical impact | Review focus |
| --- | --- | --- |
| R0 | Ordinary documentation | Accuracy |
| R1 | Tests | Assertions and coverage |
| R2 | Contracts, application code and unknown paths | Regression and consumer checks |
| R3 | Sensitive domains or migrations | Domain review and recovery |
| R4 | Infrastructure, CI or harness policy | Owner review and rollback |

The Actions summary is advisory. A green job means classification ran successfully.
It does not authorize merging or deploying. Inspect the diff for risks that
filenames miss, such as a permission check in a generic helper. Escalate when
needed. The workflow prefers the target branch policy and labels the first
run without that script as a bootstrap preview. Keep required approvals separate.
