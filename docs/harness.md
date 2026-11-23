# Project harness

The project harness organizes development in Codex from requirements through specification, planning, contract definition, implementation, evaluation, and fixes. The skills, scripts, templates, and validators ship with the project. The initial repository has no defined features or generated application.

For step-by-step walkthroughs for new and existing projects, see the [development guide](development-guide.md).

## Configuration

| Location | Responsibility |
|---|---|
| `AGENTS.md` | Project rules and authoritative sources |
| `.codex/config.toml` | Project configuration without enabling external plugins |
| `.agents/skills/` | Adapted workflows and reusable resources |
| `.codex/agents/` | Implementation, evaluation, and fix roles available when delegation is authorized |
| `scripts/` | Environment, quality gates, harness setup, and verification |
| `.playwright/cli.config.json` | Headless Chromium and isolated browser sessions |
| `docs/prd_progress.json` | Feature execution state, initially empty |
| `.codex/harness-sources.json` | Provenance of references incorporated into the scaffold |

The existing personal configuration supplies the model, reasoning effort, permissions, MCP servers, and ai-memory hooks. This checkout was marked trusted in its original Codex environment. On another machine, the user controls trust locally. The setup script preserves permissions.

Codex discovers project skills in `.agents/skills/`. The four resources previously provided by the Full Cycle marketplace ship as local skills with their commands and full procedures. They use scaffold files and tools available in the session and work without a plugin installation or personal plugin cache.

## Define the first milestones

1. Describe the product, audience, problem, and scope. Use `$prd-writer` to create `docs/PRD.md` with IDs, dependencies, acceptance criteria, and waves.
2. Use `$spec-writer F01` to produce `docs/F01-slug/spec.md`, `plan.md`, and `contract.md`.
3. During the foundation milestone, choose the frontend and database and integrate the application scaffold. Template options include TypeScript/Fastify, Next.js, and PostgreSQL/Prisma. The application is installed when the selected foundation calls for it.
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
node scripts/run-gates.mjs
./scripts/migrate-dev.sh -- --name example_change
```

Before the application is scaffolded, `init.sh` reports the preparation status without generating application state. The gate runner exits with prerequisite error code 64 until the backend and its dependencies exist. Application evaluation can start once those prerequisites are in place.

After foundation setup, the scripts expect npm workspaces in `apps/backend` and optionally `apps/web`. The presence of `apps/backend/prisma/schema.prisma` enables the database lifecycle. The web package enables frontend startup. If the team chooses a different stack, adapt the lifecycle during foundation setup. The backend needs a `dev` script and a `/health` endpoint. With Prisma, it also needs `prisma:generate` and migrations. The root package must declare the workspaces.

The environment uses the database `scaffold_<normalized-branch>` and looks for available ports starting from 4000/3000 with a branch-specific offset. The scripts manage ports, logs, and process IDs and preserve additional environment variables. They can use an existing PostgreSQL instance or Docker Compose. The database scripts use local development credentials and assume disposable data.

`stop.sh` stops processes identified as belonging to this checkout. `stop.sh --clean` also drops the branch development database when database support is enabled. Use it only for a disposable database whose removal is authorized.

The canonical runner in `clean-arch/scripts/run-gates.mjs` runs TypeScript, ESLint, Dependency Cruiser, Architecture, Madge, and Knip. The wrapper at the repository root checks prerequisites and targets the backend. The skill contains the linters, validators, and generator tests.

## Integrate the application scaffold

The application generator lives at `.agents/skills/clean-arch/scripts/scaffold.mjs`. It protects existing files. Generate into a temporary directory, inspect the preview, and selectively incorporate application files. Reserve `--force` for operations that explicitly require replacement.

```bash
node .agents/skills/clean-arch/scripts/scaffold.mjs ExampleProject --yes --shape backend --no-db --no-install --no-gates --no-git --dry-run
```

Choose `backend-n-nextjs` or `--db` when the foundation calls for them. Preserve `AGENTS.md`, the README, `.gitignore`, `.codex/`, `.agents/`, and the existing adapted scripts during integration. The templates also include a `CLAUDE.md` compatibility option for other consumers. The authoritative project instructions are in `AGENTS.md`.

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

Update only the feature being executed and preserve the other entries and fields sourced from the PRD. Write to a temporary file and rename it atomically. Serialize the entire read-modify-write operation within a worktree. For parallel work, each worktree keeps its own JSON file and the coordinator consolidates individual entries to prevent lost updates.

Use UTC timestamps in RFC 3339 format. `cycles` counts fix cycles. `failure_reason` describes a failure or blocker in up to 200 characters. On completion, write `completed_at` and `report_path` and clear `failure_reason`. Clear `completed_at` when reopening a feature. Use evidence from the current evaluation.

The evaluator generates `eval-report-<timestamp>.md`. The full cycle also generates `orchestration-<timestamp>.md`. PASS requires evidence. BLOCKED, MANUAL, and SKIPPED leave items pending. Preserve previous contracts and reports.

For each `done` entry, `node scripts/check-harness.mjs` checks the completion date, the absence of a failure reason, and the report in the feature's own directory. Its header must show `clean` with every item and acceptance criterion approved in the [evaluator's report format](../.agents/skills/evaluator/references/report-template.md). This check verifies consistency across records. The evaluator executes the gates and the contract.

When upgrading a project with old completions missing a `report_path`, link the corresponding evaluation. If the evidence was lost, run a fresh evaluation to restore the record.

## Local skills and tools

See the four architecture and analysis skills and their examples in [plugins.md](../plugins.md). When copying the scaffold, include the hidden directories and validate the resources in the new environment.

```bash
./scripts/setup-codex.sh
```

The script validates the local distribution using Node.js and Bash. It works with an empty profile and outside Git, without invoking the Codex CLI, installing plugins, or downloading files. Personal tool installation and configuration remain under the user's control.

Browser verification uses `playwright-cli` and isolated headless Chromium configured in `.playwright/cli.config.json`. On a new machine, install the CLI and run `playwright-cli install-browser chromium`. The local skill covers snapshots and screenshots. The harness uses Node.js, npm, and Git. The application lifecycle also uses tools such as `lsof` and `curl`. tmux is optional. Install PostgreSQL, Docker, and diagram renderers when a milestone needs them.

Codex lists local skills on the next discovery refresh. If a session still lists the previous catalog, open a new session at the root of this scaffold.

## Validation and provenance

```bash
node scripts/check-harness.mjs
node --test scripts/test/*.test.mjs
node --test .agents/skills/clean-arch/scripts/scaffold/test/*.test.mjs
./scripts/setup-codex.sh
```

These checks exercise local resources and scripts. Tests validate a copy of the scaffold using an empty profile with plugin and download tools blocked. They also verify that setup fails if a bundled procedure is missing. To validate configuration with the CLI without starting a session, run `codex --strict-config app-server --print-startup-config` and keep the output private because it may contain local details. Application tests, gates, and journeys run once the application exists. The full parallel workflow requires specified features, a base commit, and working environments. The initial scaffold contains only the harness.

The Full Cycle revision is recorded in `.codex/harness-sources.json`, which setup uses locally. [Full Cycle Claude Marketplace](https://github.com/devfullcycle/claude-mkt-place) · [Codex configuration](https://learn.chatgpt.com/docs/config-file/config-basic) · [Skills](https://learn.chatgpt.com/docs/extend/skills) · [Plugins](https://developers.openai.com/plugins/build)
