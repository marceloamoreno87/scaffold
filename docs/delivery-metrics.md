# Monthly delivery metrics

Export closed PRs for one repository and target branch. Keep the export time and filter
with the report. A partial export or a month still in progress gives partial counts.

```sh
repo=marceloamoreno87/scaffold
gh api --paginate "repos/$repo/pulls?state=closed&base=main&per_page=100" > pages.jsonl &&
  jq -s '[.[][] | {number, created_at, merged_at}]' pages.jsonl > pulls.json &&
  node scripts/delivery-metrics.mjs "$repo" 2026-12 pulls.json
```

For CI metrics, append an evidence.json path to the Node command. Supply a JSON array
of [verified harness records](harness-evidence.md) from all attempts for these PRs,
including attempts before the merge month. Archive them before artifacts expire.
The CLI checks record shape and identity. Verify provenance separately.

- merged counts unique PRs merged in the UTC month. Duplicate PR numbers fail.
- integrationSeconds reports nearest-rank p50 and p95 from PR creation to merge.
  This includes review and waiting time. Empty periods return null percentiles.
- failureRate divides failed attempts by successes plus failures. Duplicate attempt
  URLs count once. Conflicting records fail. Skipped and cancelled attempts are excluded.
- revisionRate is the fraction of covered PRs with multiple distinct tested head SHAs.
  It approximates rework. Rebases can increase it. Retrying the same SHA does not.
- covered counts merged PRs with any success or failure. Check missing before comparing
  rates. Partial histories can hide failures. Rates are fractions or null without data.

These are metrics for merged PRs only. Abandoned work, deployments, rollbacks and
production incidents require separate data. productionVerified stays false.

## Automated report

Actions → Delivery metrics reports on the default branch daily at 03:23 UTC.
The first day also covers the previous month. Use Run workflow with YYYY-MM for a
manual refresh. Changes to the collector or workflow on main also trigger a report.
Download the delivery artifact for JSON, retained up to 90 days.

The automated harnessRuns section counts the latest conclusion per Harness workflow
run linked to one merged PR in the month. Failures include workflow errors.
Retries of a run replace its earlier conclusion. Use verified records above for
attempt-level analysis. Only successes and failures enter the rates. Other conclusions
are excluded. unlinkedAllMonths counts ambiguous or unresolved PR links across all available
pull request runs. Missing history can understate revisions and failures.

The workflow pages through closed PRs by update time and available Harness history.
API errors or duplicate run IDs fail collection. Rerun if pagination shifted during
collection. A successful report is not a production acceptance check.

### Final revision coverage

finalHead.confirmed counts merged PRs whose latest observed Harness run on the final
PR head during the PR was completed successfully. The collector uses the workflow
updated_at timestamp, from opening until strictly before merge. Same-second merges,
missing timestamps and conflicting latest outcomes cannot establish a pass.
A rerun can replace earlier history. The tested merge base and other required checks
are outside this measure. It is a retrospective signal, not a merge authorization.

finalHead.rate is the confirmed fraction of all merged PRs or null for an empty month.
The summary lists up to 20 unconfirmed PR numbers. The JSON includes the entire list.
Inspect the original run and evidence before treating a gap as a failed check.

When a run lacks PR links, the collector infers a match only for a unique final head
among the scanned closed PRs on the target branch and a run created during that PR.
Explicit or ambiguous links are never reassigned. associations.inferred counts such
matches, including excluded outcomes. associations.scanned covers all PR runs scanned.
Inferred matches are reporting hints only. They cannot prove which base was tested.
