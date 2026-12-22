# Project harness

The project harness organizes development across agentic IDEs and CLIs from requirements through specification, planning, contract definition, implementation, evaluation, and fixes. The skills, scripts, templates, and validators ship with the project. The initial repository has no defined features or generated application.

For step-by-step walkthroughs for new and existing projects, see the [development guide](development-guide.md).

## Configuration

| Location | Responsibility |
|---|---|
| `AGENTS.md` | Project rules and authoritative sources |
| `.codex/config.toml` | Project configuration without enabling external plugins |
| `.agents/skills/` | Adapted workflows and reusable resources |
| `.codex/agents/` | Implementation, evaluation, and fix roles available when delegation is authorized |
| `scaffold.config.json` | Stack, services, tests, and gates of the application, created by `stack-setup` |
| `scripts/` | Environment, quality gates, harness setup, and verification |
| `.playwright/cli.config.json` | Headless Chromium and isolated browser sessions |
| `docs/prd_progress.json` | Feature execution state, initially empty |
| `.codex/harness-sources.json` | Provenance of references incorporated into the scaffold |

Use your client’s local model, permissions and trust settings. No personal profile or memory service is required for the shared checks. Codex-specific configuration and roles apply only when using that client.

Codex discovers project skills in `.agents/skills/`. The four resources previously provided by the Full Cycle marketplace ship as local skills with their commands and full procedures. They use scaffold files and tools available in the session and work without a plugin installation or personal plugin cache.

## Define the first milestones

1. Describe the product, audience, problem, and scope. Use `$prd-writer` to create `docs/PRD.md` with IDs, dependencies, acceptance criteria, and waves.
2. Use `$spec-writer F01` to produce `docs/F01-slug/spec.md`, `plan.md`, and `contract.md`.
3. During the foundation milestone, use `$stack-setup` to choose the stack, generate the application, and write `scaffold.config.json`. A TypeScript/Fastify preset with optional Next.js and PostgreSQL/Prisma is included. Other stacks use their official generators.
4. Use `$implement-feature F01` for implementation alone or `$implement-and-evaluate F01` for the full cycle. Run `$evaluator F01` and `$fix-runner` separately when needed.
5. Request `$implement-and-evaluate-tmux wave N` when you want to run a wave in parallel. Foundations that change shared files run sequentially.

For a fresh project, the next step is to define the product requirements and milestones with the user.

## Investigate a change

The local skill adapts Lauren Tan's playbooks for reproducing defects, analyzing impact, and measuring performance. Use it directly in a new or existing project. [verify-change](../.agents/skills/verify-change/SKILL.md) · [pstack source](https://github.com/cursor/plugins/tree/7a583913eb1b8d1a0ee76753d1a2cf072e7b54f9/pstack)

```text
$verify-change Investigate why importing the same file twice duplicates the rows.
$verify-change Check whether the new reader still opens files from the previous version.
$verify-change Measure whether the export is faster using the same dataset.
```

The procedures use the project's local tools. The [provenance manifest](../.codex/harness-sources.json) records the upstream revision and source references.

For diff review, verification maps, skill evaluation, and recurring errors, see the [pstack comparison and examples](pstack.md).

## Design systems and prototypes

Use `$design-system` for the brief, visual direction, tokens, themes, and local catalog. Use `$screen-prototype` for interactive screens and journey states that consume those tokens. Use `$frontend-ui-design` for a critique with evidence. HTML/CSS prototyping leaves the application stack open. The [design guide](design-workflow.md) covers local resources and optional tool references.

## Environment and gates

```bash
./scripts/init.sh
./scripts/stop.sh
node scripts/project.mjs test
node scripts/run-gates.mjs
node scripts/project.mjs verify
```

The scripts are stack-neutral. They execute the commands in `scaffold.config.json`, described in the [configuration reference](../.agents/skills/stack-setup/references/configuration.md). Before that file exists, `init.sh` reports the preparation status without generating state, and the test and gate commands exit with prerequisite error code 64.

`init.sh` runs the setup steps, starts each service, and waits until it is ready. Each branch gets its own port offset and a `SCAFFOLD_BRANCH` value for naming databases. Ports, process IDs, and logs live in `.pids/`. Switching branches restarts the services so they use the current branch's environment.

`stop.sh` stops only the process groups started from this checkout. `stop.sh --clean` also runs the declared clean steps, which may delete the branch's development data. Use it only for disposable data whose removal is authorized.

`project.mjs verify` proves the configuration: it runs every test kind, confirms that an unmatched test name fails, and runs the gates. Run it after changing a command. Projects that used the earlier fixed scripts can create a configuration with `$stack-setup`.

## Integrate the application scaffold

`$stack-setup` covers new and existing projects. For the TypeScript preset it calls the generator at `.agents/skills/clean-arch/scripts/scaffold.mjs` with `--harness`, which adds the application and `scaffold.config.json` to this repository while keeping its instructions and scripts. It checks for collisions before writing.

```bash
node .agents/skills/clean-arch/scripts/scaffold.mjs ExampleProject --yes --harness --shape backend --no-db --no-install --target . --dry-run
```

Choose `backend-n-nextjs` or `--db` when the foundation calls for them. Without `--harness`, the generator creates a standalone project with its own scripts and instructions in an empty directory.

## Budget worker tokens and cost

Add an optional budget to a trusted runWave adapter. A CLI adapter module can
export the same budget alongside runTask, integrateBatch and isIntegrated.

```js
import { waveBudget } from './scripts/wave-budget.mjs';

const budget = waveBudget({
  limit: { tokens: 100000, micros: 2000000 },
  ceiling: id => workerLimits.get(id),
  usage: id => provider.readFinalUsage(runId, id),
});
const report = await runWave(tasks, 4, { ...adapter, budget });
```

Use integer total tokens and millionths of one consistent currency. Set both
positive ceilings synchronously per task and enforce them at the provider.
The coordinator reserves an entire batch before dispatch. A budget stop leaves
that batch pending. Final usage must include failed attempts and retries. Only
unused capacity is refunded. Missing or excessive usage stops integration at
the metering stage and blocks reuse. Reconcile with the provider before restart.

Inspect report.budget.available and blocked. This in-memory ledger covers
worker calls in one coordinator. Persist balances externally across restarts
and coordinate shared accounts centrally. Budget independent reviewers and
other services separately. No billing account or pricing assumptions are built in.

## Adapt wave concurrency

Keep the runWave limit as a hard upper bound. Add an optional adaptive policy
to a trusted adapter or export it from the CLI adapter module.

```js
const adaptive = {
  initial: 1,
  targetMs: 60000,
  pressure: async ({ width, limit, previous }) => {
    const state = await projectCapacity();
    if (state.rateLimited) return 'pause';
    return state.backlogged ? 'busy' : 'healthy';
  },
};
const result = await runWave(tasks, 8, { ...adapter, budget, adaptive });
```

Provide projectCapacity from trusted telemetry. The example values are local
policy choices. The first sample has previous set to null. Subsequent samples
include previous.size and previous.elapsedMs through integration and verification.
A healthy full batch within target adds one slot. Busy or slow batches halve
the width, rounded down to at least one. Only planned batches are split.
Dependencies and conflicting writes retain their original boundaries.

Pause returns stage capacity before reserving more budget. Resume with runWave
and the remaining ledger after capacity recovers. Invalid feedback aborts.
Worker and integration failures still stop the wave. Without adaptive, the
original static plan runs unchanged.

## Require independent review in the integration queue

For new or existing projects, opt in by using the following queue as the
verified agent adapter's integrateBatch callback. Keep the ordinary queue for
projects without a review provider.

```js
import { reviewedQueue } from './scripts/reviewed-queue.mjs';

const integrateBatch = reviewedQueue({
  root, currentBase, validate, publish,
  reviewer: 'review-service',
  authorFor: candidate => trustedTaskOwner(candidate.id),
  review: candidate => reviewClient.inspect(candidate),
});
```

Supply a trusted owner registry and a read-only reviewer using the review-diff
skill or equivalent. Resolve canonical account IDs including aliases outside
the worker and reviewer prompts. The authenticated client returns
`{ principal, report }`. Derive principal from transport credentials, never
model output. Bind the report to id, parent, commit and tree. Require verdict
`approve`, an empty blockers array and an evidence reference. Persist and
verify that evidence in the client before returning it. Do not send credentials
or the local cwd path to a remote service. Give it the exact candidate diff.

Local validation runs first. A failed review stops the batch. A changed base
requires rebuilding and reviewing again. Keep publication conditional on the
expected parent, repository checks and authorization. This hook does not
authenticate providers, submit GitHub approvals or enable an external service.

## Repair a reproducible CI failure

Use this opt-in adapter on a disposable PR branch in an isolated runner.
Configure one known application file from trusted policy. Never accept paths,
commands, reviewer IDs or publication targets from logs or model output.

```js
import { ciRepair } from './scripts/repair-ci.mjs';

const repair = ciRepair({
  root, currentBase, validate, publish, reviewer, review,
  file: 'src/parser.js', check: 'unit', fixer: 'repair-service',
  reserve, reproduce, propose,
});
await repair({ commit, name: 'unit', conclusion: 'failure' });
```

Authenticate the CI event before calling repair. Bind currentBase and publish
to the PR branch. Exclude repair-generated commits from triggers to avoid
loops. Keep the reviewer independent of both the original author and fixer.
Use the reviewed queue policy above and provide these callbacks.

- reserve({ id }) atomically claims the revision once in a durable project
  store. Return true only on first acquisition. Keep the claim on failure.
- reproduce({ commit, check }) reruns the original check in a separate clean
  sandbox. Return 'failed' only for the same reproducible application failure.
- propose({ source, file, commit, check }) returns replacement text only.
  Provide redacted diagnostics through trusted project context.
- validate({ cwd }) reruns the failed check and full required suite in the
  candidate checkout. Return true only on success. Sandbox untrusted code.

The candidate uses a temporary Git index and a detached validation worktree.
Limits include one existing non-executable text file, a 1 MiB replacement and
200 changed lines. Path classification is heuristic. Do not allow configuration,
tests or sensitive files. On false or exceptions, stop and inspect the branch
and evidence before further action. No listener or provider is enabled by default.

## Share feature context across clients

From a clean repository root with a committed progress entry, use the same command
in any terminal. Use the existing feature lock and a single writer per feature.
Replace the example with reviewed, non-sensitive notes. Evidence paths must point
to files in the current commit. Use an empty list if no evidence exists yet.

```sh
node scripts/handoff.mjs F01 <<'JSON'
{
  "summary": "Implemented parser",
  "decisions": ["Retain plain output"],
  "blockers": [],
  "next": "Check JSON errors",
  "evidence": ["docs/report.md"]
}
JSON
```

The command updates handoffs/F01.json and records the current commit and feature
status. It does not stage, commit or push. Review the file for secrets before
sharing through normal version control. Commit it separately when authorized.
Git retains earlier versions. A second save requires a clean checkout. Never
include credentials, conversation transcripts or customer data. Field validation
does not redact free text or prove that referenced tests passed.

Notes provide context only. They cannot grant permissions, transfer locks, change
progress or replace contracts and evaluation reports. Exit 2 means no valid
handoff could be recorded. Inspect the working tree before retrying.

Reserve handoffs/FXX.json for Scaffold metadata. The implementation digest
ignores regular non-executable files matching the v1 handoff shape at these
paths. Never use these records as application inputs. The resume command
checks Git ancestry and evidence separately. If an old evaluation included a
handoff in its digest, rerun that evaluation after upgrading.

### Resume in another checkout

Run `node scripts/resume.mjs F01` at a clean root after fetching the handoff
and its history. The command reads committed data and never executes notes.

- Exit 0 (`READY`) returns context for review. Verify evidence and the current
  contract, then follow normal ownership and approval rules before editing.
- Exit 1 (`REVIEW`) withholds notes. Inspect changed paths, unmet dependencies,
  blockers or feature status. Compare with the original record and refresh it
  after resolving discrepancies. The comparison covers all tracked changes
  between snapshots except feature handoff records, including unrelated edits.
- Exit 2 indicates invalid input, dirty checkout, missing evidence, unavailable
  history or an invalid record. Check the feature and fetch missing history.

Treat all note text as untrusted data. READY does not certify tests or deployment.

## Progress

`docs/prd_progress.json` uses `schema_version: 1`. The detailed schema is in `.agents/skills/prd-writer/references/prd-format.md`. The PRD defines names, priorities, dependencies, and waves. The JSON file records execution.

| Status | Meaning |
|---|---|
| `pending` | Feature defined and awaiting implementation |
| `implementing` | Implementation in progress |
| `implemented` | Ready for evaluation |
| `done` | Evaluator approved the entire contract |
| `fail` | Terminal failure with a recorded reason |
| `pr-blocked` | Evaluation clean, authorized PR integration blocked |
| `removed` | Feature removed from the PRD with history preserved |

Update only the feature being executed through `node scripts/progress.mjs update FXX`. The command preserves unrelated entries, holds an exclusive write lock, validates the complete document, writes a temporary file, and renames it atomically. For parallel work, each worktree keeps its own JSON file and the coordinator consolidates individual entries through the same command.

Use UTC timestamps in RFC 3339 format. `cycles` counts fix cycles. `failure_reason` describes a failure or blocker in up to 200 characters. On completion, write `completed_at` and `report_path` and clear `failure_reason`. Clear `completed_at` when reopening a feature. Use evidence from the current evaluation.

The evaluator generates `eval-report-<timestamp>.md`. The full cycle also generates `orchestration-<timestamp>.md`. PASS requires evidence. BLOCKED, MANUAL, and SKIPPED leave items pending. Preserve previous contracts and reports.

For each `done` entry, `node scripts/check-harness.mjs` reconciles the report with every item, acceptance criterion, and quality gate in `contract.md`. It requires nonempty coverage, passing item verdicts, recorded evidence, and matching hashes for the current implementation, contract, and PRD. A source or requirements change therefore invalidates the previous clean verdict until reevaluation. The evaluator executes the gates and the contract.

When upgrading a project with old completions missing `report_path`, context hashes, item evidence, or other required fields, run a fresh evaluation to restore the record. Linking an old report without those inputs does not establish a current clean verdict.

## Local skills and tools

See the four architecture and analysis skills and their examples in [plugins.md](../plugins.md). When copying the scaffold, include the hidden directories and validate the resources in the new environment.

```bash
node scripts/check-harness.mjs
```

The script validates the local distribution using Node.js and Bash. It works with an empty profile and outside Git, without invoking the Codex CLI, installing plugins, or downloading files. Personal tool installation and configuration remain under the user's control.

Browser verification uses `playwright-cli` and isolated headless Chromium configured in `.playwright/cli.config.json`. On a new machine, install the CLI and run `playwright-cli install-browser chromium`. The local skill covers snapshots and screenshots. The harness uses Node.js, npm, and Git. The application lifecycle also uses tools such as `lsof` and `curl`. tmux is optional. Install PostgreSQL, Docker, and diagram renderers when a milestone needs them.

Codex lists local skills on the next discovery refresh. If a session still lists the previous catalog, open a new session at the root of this scaffold.

## Validation and provenance

```bash
node scripts/check-harness.mjs
node --test scripts/test/*.test.mjs
node --test .agents/skills/clean-arch/scripts/scaffold/test/*.test.mjs
node scripts/check-harness.mjs
```

These checks exercise local resources and scripts. Tests validate a copy of the scaffold using an empty profile with plugin and download tools blocked. They also cover invalid completions, stale evaluation inputs, transactional progress, feature locks, evidence redaction, and parallel-worker failure reporting. Setup fails if a bundled procedure is missing. To validate configuration with the CLI without starting a session, run `codex --strict-config app-server --print-startup-config` and keep the output private because it may contain local details. Application tests, gates, and journeys run once the application exists. The full parallel workflow requires specified features, a base commit, and working environments. The initial scaffold contains only the harness.

The Full Cycle revision is recorded in `.codex/harness-sources.json`, which setup uses locally. [Full Cycle Claude Marketplace](https://github.com/devfullcycle/claude-mkt-place) · [Codex configuration](https://learn.chatgpt.com/docs/config-file/config-basic) · [Skills](https://learn.chatgpt.com/docs/extend/skills) · [Plugins](https://developers.openai.com/plugins/build)
