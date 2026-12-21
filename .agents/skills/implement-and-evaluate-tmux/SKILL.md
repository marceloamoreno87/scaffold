---
name: implement-and-evaluate-tmux
description: Run a project wave in parallel on explicit request, with an isolated worktree per feature and consolidated evidence. tmux is optional.
---

# Run a wave in Codex

The skill name preserves the original reference. By default, use Codex agents in isolated worktrees. tmux is available when requested. Reading this skill for reference does not authorize launching teams.

1. Resolve `wave N`, `F03,F05`, or explicit exclusions against the PRD and progress records. Check `spec.md`, `plan.md`, `contract.md`, and dependencies for each selected feature. Run foundations and changes that share files sequentially.
2. Check for a base commit and uncommitted local work. Worktrees do not automatically inherit local changes. Prepare the base within the authorized scope. If a usable base is missing, report the specific blocker before launching teams.
3. Reuse suitable active worktrees or create one per feature under `.codex/worktrees/FXX-slug`, each with its own branch, ports, and database. Limit concurrency according to Codex capacity and actual feature independence.
4. Invoke `implement-and-evaluate` in each worktree with the feature and explicit parameters. In native mode, give each agent its directory and confirm that it uses it. In tmux mode, use this skill's `scripts/team-driver.sh` and a `.codex/worktrees/.wave-<run>/` directory containing `wave.meta` and `status/`. The driver requires a new journal for the current invocation and treats every nonzero Codex exit as aborted, regardless of earlier journals.
5. Each team writes progress in its worktree. The coordinator reads the final reports and consolidates only the selected entries. Before recording a feature as `done` in the destination checkout, place the report there at the same relative path along with the local evidence it references.
6. Monitor completion and failures, preserve failed worktrees for inspection, and write `wave-status.md` with IDs, branches, cycles, verdicts, journals, and limitations. Merge or publish only within the current scope.

In tmux mode, `scripts/team-driver.sh` launches Codex without bypass flags. `dashboard.sh` shows status, `services-tail.sh` displays logs, and `ports-tail.sh` shows ports. Use the [wave status template](references/wave-status-template.md) for the consolidated report.

## Check write ownership before dispatch

Before step 3, run `node scripts/check-wave.mjs <plan.json>` for each concurrent batch.
List every expected write, including generated files, shared configuration and both sides of moves.
Use literal repository-relative files or directory roots without trailing slashes.

```json
[
  {"id":"F03","writes":["src/orders","tests/orders.test.ts"]},
  {"id":"F05","writes":["src/catalog"]}
]
```

Exit 1 lists overlapping claims. Split those tasks into sequential batches and recheck.
Exit 2 requires a corrected plan. Only proceed on exit 0. Recheck whenever scope changes.
Comparison ignores case and normalizes Unicode. Resolve symlink aliases before declaring paths.
This checks declarations only. Keep worktrees isolated and review actual diffs before merging.

## Plan bounded batches

Before dispatch, run `node scripts/plan-wave.mjs <plan.json> 2` with the actual available
worker limit in place of 2. Use the array above and optionally add `"dependsOn":["F03"]`
to F05 to require F03 first. Include all pending prerequisites. Omit completed prerequisites
only after verifying their evidence and presence in the common base.

The planner returns ordered batches of IDs. It prefers input order among eligible tasks,
defers overlapping writes and exits 2 without a plan on invalid input or cycles.
For each batch, check its write claims separately as above and assign one isolated worker
per ID. Wait for all tasks to pass evaluation and integrate their outputs into the next
base before continuing. Stop on failure or changed scope and replan remaining work.
The planner neither starts workers nor authorizes merges.
