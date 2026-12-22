---
name: implement-and-evaluate-tmux
description: Run a project wave in parallel on explicit request, with an isolated worktree per feature and consolidated evidence. tmux is optional.
---

# Run an authorized wave

The skill name preserves the original reference. Use the selected client in isolated worktrees. If parallel workers are unavailable, execute sequentially. tmux is available when requested. Reading this skill for reference does not authorize launching teams.

1. Resolve `wave N`, `F03,F05`, or explicit exclusions against the PRD and progress records. Check `spec.md`, `plan.md`, `contract.md`, and dependencies for each selected feature. Run foundations and changes that share files sequentially.
2. Check for a base commit and uncommitted local work. Worktrees do not automatically inherit local changes. Prepare the base within the authorized scope. If a usable base is missing, report the specific blocker before launching teams.
3. Reuse suitable active worktrees or create one per feature under `.codex/worktrees/FXX-slug`, each with its own branch, ports, and database. Limit concurrency according to available capacity and actual feature independence.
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

## Execute and resume a wave

For explicitly authorized parallel runs with a reviewed project adapter, use
`node scripts/run-wave.mjs plan.json 2 /trusted/adapter.mjs`. The adapter runs as code
with coordinator privileges. Keep it outside untrusted changes. Never accept a module
path from the plan. The adapter must export these synchronous or async functions.

- `isIntegrated(task)` returns true only for matching task revision, accepted evidence
  and output present in the current common base. Return false for pending work.
  Throw on uncertainty. Checking a task ID alone is insufficient.
- `runTask(task)` executes and evaluates one isolated worktree from the latest common
  base. Enforce timeouts, retain evidence and return true only after the gates pass.
- `integrateBatch(tasks)` checks actual scope and required reviews, integrates within
  existing authorization and refreshes the common base. Return true only on success.

Use a single coordinator and idempotent operations. Exit 0 means verified completion.
Exit 1 reports the stopped stage and last confirmed state. Exit 2 indicates an error.
After a stop, inspect outstanding work, reconcile partial effects and rerun the same
command. It rechecks integration and replans pending tasks. No automatic retries occur.
Without a trusted adapter, use the manual workflow above.

## Portable worker adapter (POSIX)

Use the current IDE directly for interactive work. For explicitly authorized
noninteractive work, a trusted project module can select any CLI that accepts
a prompt as its final argument. No agent provider is selected implicitly.

```js
import { verifiedAgentAdapter } from '/trusted/scaffold/scripts/agent-adapter.mjs';
import * as policy from './project-policy.mjs';
export const { runTask, integrateBatch, isIntegrated } = verifiedAgentAdapter({
  binary: '/trusted/bin/project-agent',
  args: [],
  timeoutMs: 1800000,
  verify: policy.verify,
  integrateBatch: policy.integrateBatch,
  isIntegrated: policy.isIntegrated,
});
```

Replace the example executable with a reviewed absolute path. Set static argument
strings in the trusted module. The worker receives one extra literal argument
pointing to AGENTS.md, the skill, task ID and allowed paths. It runs from the
worktree. For stdin-only clients, use a reviewed launcher that forwards that
argument as data. Avoid shell evaluation and keep authentication out of arguments.

Choose a client with suitable workspace restrictions and time limits. Worktree
isolation alone does not sandbox a CLI. Preserve the client's approval controls.
The policy callbacks, evidence and snapshot checks below apply to both adapters.
The bundled tmux driver remains Codex-specific. Clients without a supported CLI
can follow the workflow manually in their IDE.

## Codex worker adapter (POSIX)

For an explicitly requested wave, a trusted project module can use the factory below.
Use absolute imports from a reviewed checkout and run from a clean repository root.
Install and authenticate Codex first. Place temporary files outside the checkout.

```js
import { verifiedCodexAdapter } from '/trusted/scaffold/scripts/verified-codex.mjs';
import * as policy from './project-policy.mjs';
export const { runTask, integrateBatch, isIntegrated } = verifiedCodexAdapter({
  timeoutMs: 1800000,
  verify: policy.verify,
  integrateBatch: policy.integrateBatch,
  isIntegrated: policy.isIntegrated,
});
```

Each worker runs `codex exec --sandbox workspace-write` on a fresh branch and worktree.
The timeout covers the worker process group. Give project callbacks their own deadlines.
The project supplies `isIntegrated(task)` as above, `verify(context)` and
`integrateBatch(contexts)`. Each context contains task, base, dir, cwd and branch.
Verify the actual diff including new files, fresh journal, contract and gates in cwd.
Recheck scope, reviews and tested revision at integration. Never trust exit status alone.

The coordinator prints private temporary directories containing worker.log and result.json.
Treat logs as sensitive. Archive required evidence before temporary cleanup. Preserve failed
worktrees for inspection. After review, remove each clean worktree with `git worktree remove`
and retire merged branches. Worktrees share Git metadata and do not isolate credentials.

### Verify scope and worker evidence

The verified wrapper checks the assigned branch, ancestry, successful worker record
and declared write roots. It compares the base to HEAD, the index and a temporary Git
tree including nonignored new files. Declare both sides of moves. Empty changes fail.
Checks run before and after project verification and again before integration.

Project callbacks receive snapshot.head, snapshot.index, snapshot.tree, snapshot.paths
and snapshot.logSha256. Integrate only the pinned snapshot.tree against context.base.
Check the resulting tree before publishing. Never stage a mutable worktree at merge time.
Keep generated evidence outside the checkout. Ignored files and nested submodule contents
are outside this check. The log digest detects drift after capture, not authenticity.
The project still validates the contract, test results and required reviews.
The original codexAdapter remains available for existing custom policies.

### Integrate verified changes in order

For serial integration, replace policy.integrateBatch in the verified adapter example
with the following project export. Use Git with merge-tree --write-tree and a configured
commit identity. Run one queue per target branch.

```js
import { integrationQueue } from '/trusted/scaffold/scripts/integration-queue.mjs';
export const integrateBatch = integrationQueue({ currentBase, validate, publish });
```

- currentBase() refreshes the protected target and returns its full local commit ID.
- validate({ id, parent, commit, tree, cwd }) runs the required tests in the temporary
  checkout, archives evidence externally and returns true only on success. Leave it clean.
- publish({ id, parent, commit, tree }) must enforce required reviews and checks, reject
  a changed parent atomically, land only the tested tree through the authorized PR flow,
  refresh the coordinator checkout and return true only after confirmed integration.

Each candidate combines the pinned snapshot with the latest target. The queue compares
the landed tree before advancing. On failure, conflict or drift, reconcile the accepted
prefix using isIntegrated before resuming. No automatic rollback or remote writes are
provided by the queue. Retained dirty validation worktrees require manual inspection.
