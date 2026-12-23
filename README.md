# Scaffold

This repository provides a shared development harness for new and existing projects. It supports any language, framework, and repository layout, including monorepos. Product requirements and milestones will be defined when a project adopts the scaffold.

## Quick start

From a trusted Scaffold Git clone, choose a separate destination directory.
Create an empty one for a new product. For an existing repository, use a clean
branch and record the current native test results. Both use the same command.

```bash
node scripts/start.mjs ../my-project
```

Review the preview. Add `--json` for exact paths and structured output in any
agentic IDE or CLI. To install missing files and see the next steps, run

```bash
node scripts/start.mjs ../my-project --apply
```

Save the template revision for updates. Conflicts preserve existing files while
other additions proceed. Blocked paths prevent installation. Exit 1 means review
conflicts, blocked paths or invalid configuration. Exit 2 means a command error.
Exit 0 means the command succeeded. Follow the reported setup and verification
steps in the destination before developing. Project commands are never run
by this installer. GitHub workflows require separate setup.

## Configure checks from the stack

In the adopted **project root**, after creating or locating the application
manifest, preview a starter configuration. No commands or installers run
during detection. Review the output and the project's own scripts first.

```bash
node scripts/configure-checks.mjs
node scripts/configure-checks.mjs --apply
node scripts/project.mjs check
node scripts/project.mjs verify
```

Only --apply creates scaffold.config.json. It never replaces an existing file.
The last command executes the configured tests and gates. Use a trusted
checkout with its toolchain and dependencies installed.

| Root evidence | Test suite | Additional checks |
|---|---|---|
| go.mod | Go verbose tests without cached results | go vet |
| Cargo.toml, single crate | cargo test | cargo check --all-targets |
| pytest.ini, pytest configuration in pyproject.toml or pytest in requirements.txt | python -m pytest | python -m pip check in the active environment |
| package.json with recognized test and gate scripts | npm, pnpm or Yarn test script | Declared lint, typecheck and build scripts |

Node detection supports Jest, Vitest run and node --test scoped to test/,
tests/ or src/. Avoid unscoped discovery that can count Scaffold tests as
application coverage. Each preset checks standard output summaries for a
positive pass count. Customize ran_pattern for other reporters. Verify a
deliberately failing assertion before trusting the setup.

Detection uses root markers only. Use stack-setup for mixed stacks, workspaces,
existing configurations, unsupported tools or custom commands. Add service
setup, race checks, integration and browser journeys where relevant. Null test
kinds have no configured coverage.

## First task

Use Claude Code, Codex, Antigravity or another agentic IDE or CLI. Start with [AGENTS.md](AGENTS.md). If your tool does not discover repository instructions, give it this prompt from the project root:

> Read AGENTS.md and docs/development-guide.md. Inspect the current project before changing it. Follow the relevant local SKILL.md files, preserve existing instructions and conventions, and report what you actually verified.

**Start with the [development guide](docs/development-guide.md).** Follow the [new project](docs/development-guide.md#new-project) or [existing project](docs/development-guide.md#existing-project) walkthrough from the first request through evaluation.

- [Harness operation](docs/harness.md)
- [Skills adapted from pstack, with examples](docs/pstack.md)
- [Local design systems and prototypes](docs/design-workflow.md)
- [Project instructions](AGENTS.md)
- [Local architecture and analysis skills](plugins.md)
- [Feature progress](docs/prd_progress.json)

## Inspect a new or existing project

Run `node scripts/doctor.mjs ../my-project` from a trusted Scaffold checkout
before adoption and after updates. Omit the path to inspect the current directory.
The command reads core path types, root stack markers, instruction filenames and
the shared project configuration. It does not run project commands or require
credentials, plugins or any particular AI client.

- Exit 0 means the inspected files and configuration are ready for verification.
  Review configured commands, then run the harness and project checks below.
- Exit 1 lists preparation steps. Review blocked paths and configuration errors,
  preview missing files and follow the stack-setup skill when needed.
- Exit 2 indicates that the directory could not be inspected.

Markers are hints. This check cannot verify installed toolchains, instruction
compatibility, test coverage or support for a specific client. For a monorepo,
package names come from scaffold.config.json. Nested stacks are not auto-detected.

## Adopt from a dedicated Scaffold Git clone

Use a trusted, unmodified template clone and an existing, separate destination
directory. For a new project create an empty directory first. For existing code
use a clean branch or worktree, record native tests and review the preview.
Run from the template root. Save the reported source revision for updates.

```bash
node scripts/adopt.mjs ../my-project
node scripts/adopt.mjs ../my-project --apply
```

The default is a read-only preview. Apply copies missing files from the committed
HEAD distribution only. The report lists add, same, conflict and blocked paths.
Exit 1 means review is required. Conflicts are skipped while additions proceed.
Blocked paths such as symlinks prevent all writes. Exit 2 means an error. Inspect
partial additions after an interruption. Keep the target idle during installation.

Review client settings before trusting the destination. Reconcile conflicts manually,
preserve local instructions and rerun native checks. Application code, project commands,
Git history and GitHub workflows are not installed. Run the checks below in the target.

## Add optional GitHub Actions checks

Default adoption leaves workflows alone. After adoption, merge the unmodified
scripts/check-pr-size.mjs and scripts/classify-change.mjs into the destination
base branch first. Use a clean checkout of that branch at the Git root. From
the trusted Scaffold clone, preview the separate CI step and inspect
[scripts/templates/scaffold-pr.yml](scripts/templates/scaffold-pr.yml).

```bash
node scripts/start.mjs ../my-project --ci-only --json
node scripts/start.mjs ../my-project --ci-only --apply
```

Only .github/workflows/scaffold-pr.yml can be added. Existing workflows are
never replaced. Conflicts require manual reconciliation. Missing or different
policy files in HEAD, the index or the working tree block installation.
The installer cannot confirm the remote base. Review and submit the workflow
in a separate PR. Verify the Scaffold PR job before requiring it in branch rules.

The read-only job reports change risk and checks size against the base branch
policies (default 200 changed lines, 8 files, no binary changes). Risk is
advisory. Keep native tests, deployment and branch protection in the project.
Review workflow edits separately. No secrets, pushes or rule changes are needed
by the installer. To roll back, remove the added workflow through normal review
after checking required statuses.

## Update an existing installation

Use a full template clone with the installed revision in its history. Supply the
exact 40-character revision recorded at the last adoption. Never guess a baseline.

```bash
node scripts/adopt.mjs ../my-project --from "$INSTALLED_SHA"
node scripts/adopt.mjs ../my-project --from "$INSTALLED_SHA" --apply
```

Review before applying. Byte-identical copies of the previous version can be
updated. Local-only changes are kept as customized. Changes on both sides require
manual reconciliation. Local deletions and files retired upstream are reported
for review and left alone. New files may be added. Update decisions compare bytes,
not file permissions. File replacements are individual, not a batch transaction.
Keep a clean, idle checkout and inspect the diff and native tests before recording
the new revision. Without a known baseline, use the add-only preview above.

## Check the scaffold

Run from the repository root.

```bash
node scripts/check-harness.mjs
node --test scripts/test/*.test.mjs
./scripts/init.sh
```

## Run and test the application

Ask your agent to use `$stack-setup` first. It chooses a stack with you, or detects the one already in the repository, then generates what is missing and records every command in `scaffold.config.json`. The commands below stay the same for any stack.

| Task | Command |
|---|---|
| Start the environment | `./scripts/init.sh` |
| Stop the environment | `./scripts/stop.sh` |
| Run all tests | `node scripts/project.mjs test` |
| Run all quality gates | `node scripts/run-gates.mjs` |
| List the project's commands | `node scripts/project.mjs show` |

See [Testing](AGENTS.md#testing) for unit, integration, and single-test commands. The [configuration reference](.agents/skills/stack-setup/references/configuration.md) describes each field.

## Turn a reproduced defect into a regression check

Use prevent-recurrence to document the cause in the test and check a nearby
valid case. Prefer a structural fix when possible. Use a dedicated test file
with a stable ID and a trusted tests.file command that forwards stdout and
exit codes. Use synthetic data. For example, a Node test can finish with

```js
const correct = add(2, 3) === 5 && add(2, 0) === 2;
console.log('REGRESSION BUG-7 ' + (correct ? 'PASS' : 'FAIL'));
if (!correct) process.exitCode = 1;
```

1. Commit the reproducer on a local topic branch before fixing the defect.
   From a clean Git root, run
   `node scripts/regressions.mjs capture BUG-7 tests/total.mjs`.
   Only the exact FAIL line with exit 1 creates a new JSON record under
   verification/scaffold-regressions/. The record includes the revision,
   test path and SHA-256 of the test. It contains no captured logs.
2. Fix the implementation. Run `node scripts/regressions.mjs check` with
   the same test. Each record requires its exact PASS line and exit 0.
   Review the fix, test and record together. Commit the record and fix.
3. Run `node scripts/verify-profile.mjs --base origin/main --run` in CI.
   All four profiles replay committed records before other local checks.
   Changing or deleting a base record blocks planning. Changing its pinned
   test blocks replay. Keep tests small and stable. Plan migrations separately.

Review new records and runner changes independently. A marker cannot prove
the assertion is meaningful. The recorded revision is provenance, not a
requirement to fetch or execute historical code. Projects without records
keep their existing profile commands.

## Select a verification profile

From a clean Git root, preview checks against the actual PR target. Review
the project commands and prepare the isolated test environment before --run.

```bash
node scripts/verify-profile.mjs --base origin/main
node scripts/verify-profile.mjs --base origin/main --minimum standard --run
```

| Profile | Automatic floor | Local checks |
|---|---|---|
| lite | R0 documentation | Full test command and configured gates |
| standard | R1 tests or R2 application | Project verify including all configured test kinds and gates |
| production | At least 100 changed lines or five files | Standard plus all mapped journeys and security and recovery tasks |
| critical | R3 sensitive domain or R4 controls | Production plus the invariants task |

The highest applicable level wins. --minimum can only raise it. Paths and
diff size are heuristics. Set a production or critical floor in trusted CI
when required by the project. Existing size limits and required checks apply.

Configure tests.all for every package. Production and critical also require
verification/journeys.json, file test support and project tasks named security
and recovery in scaffold.config.json. Critical adds invariants. Use read-only
checks or isolated rehearsals. Never configure recovery to change production.

JSON on stdout distinguishes planned from local-pass. Logs go to stderr.
Exit 1 means a check failed or the checkout changed. Exit 2 means planning
or setup failed. Local success grants no release or merge permission. Enforce
the external list separately through the release gate and, for critical
changes, independent review and owner approval. No CI settings change automatically.

## Split a feature branch into focused PRs

Commit independently testable changes on a linear topic branch. Include the
journey map and tests described in [journey planning](docs/journey-impact.md)
at each proposed tip. From a clean Git root with an up-to-date base, run

```bash
node scripts/plan-stack.mjs --base origin/main
```

The JSON array describes a linear stack. Each item has a base SHA, head SHA,
predecessor number, changed paths, line count, risk, expected behaviors and
verification arguments. The first PR targets the supplied branch. Each later
PR targets the previous PR branch. Adjacent commits with identical mapped
journeys can share a PR if the combined diff stays within 200 additions plus
deletions and eight files. Full-suite fallbacks stay separate.

1. Review each boundary. Keep a behavior and its tests together. Split a
   single oversized commit manually before retrying. Binary changes, empty
   commits, merges and a diverged target require separate attention.
2. In an isolated checkout at each head, prepare the environment and run the
   reported verify argument array. Run the full suite and check-pr-size.mjs
   against that item's base. Record results before publishing.
3. Publish only with authorization. After a base moves or a squash merge,
   refresh the remaining stack and verify the new diffs again.

Planning reads Git objects. It does not rewrite history, create branches, run
project code or open PRs. The planner cannot infer semantic independence.
Review map changes and verify coverage against the original requirements.

## Enforce architectural boundaries

Start with a concrete dependency your architecture forbids. For example,
keep SQL drivers and environment access out of a Go domain layer. Save
the following as verification/architecture.json in the project.

```json
[
  {
    "id": "domain-isolation",
    "scope": "internal/domain",
    "suffix": ".go",
    "forbid": ["database/sql", "os.Getenv("]
  }
]
```

Run `node scripts/check-architecture.mjs verification/architecture.json`
from the Git root. Append the following gate to the appropriate package's
gates in scaffold.config.json. Keep all existing checks.

```json
{"name":"Architecture","cwd":".","run":"node scripts/check-architecture.mjs verification/architecture.json"}
```

Run `node scripts/project.mjs gates` locally and in CI before merge. Verify
that adding a forbidden dependency fails and removing it passes. Review
policy changes separately. The Scaffold suite exercises its own configuration
boundary in scripts/templates/architecture.json.

Each unique rule covers a file or directory and one suffix. The checker
reads tracked and nonignored new working files. Exit 1 reports violations
by rule, path and line or a rule matching no files. Exit 2 indicates invalid
input, missing files, symlinks or unreadable sources. Only regular UTF-8
files are supported. Matching is literal, case-sensitive and line-based.
Comments can match. Aliases, indirect dependencies and split expressions
can escape detection. Keep language-specific analyzers for semantic checks.

## Verify a local UI journey

This optional check uses a project-installed `playwright-core` and Google Chrome.
Use an isolated, disposable managed service with synthetic data. The button
will be clicked twice, once per viewport. Use a repeatable flow without
external resources or redirects. Save a plan as `verification/ui.json`.

```json
{
  "service": "web",
  "path": "/checkout",
  "button": "Confirm order",
  "heading": "Order confirmed",
  "maxMs": 3000,
  "baseline": {}
}
```

After `node scripts/project.mjs init`, run
`node scripts/verify-ui.mjs verification/ui.json`. Preserve its exit status
and stop services you started with `node scripts/project.mjs stop`.

The first run exits 1. Review mobile.png and desktop.png in the reported
temporary directory before saving their SHA-256 values under `baseline.mobile`
and `baseline.desktop`. Delete temporary images after review. Pin the OS,
fonts, browser and test data for exact PNG comparisons. Exit 0 requires both
views to match, a newly visible heading within the navigation-to-result
budget and no final horizontal overflow or uncaught page error. Exit 2
indicates a setup problem. This checks one local interaction, not production
latency or comprehensive accessibility.

## Verify local HTTP behavior

For a managed HTTP service named api with a declared port in scaffold.config.json,
save a reviewed plan as verification/http.json. Use read-only GET endpoints,
synthetic data and stable scenario IDs tied to acceptance criteria.

```json
{
  "service": "api",
  "timeoutMs": 3000,
  "checks": [
    { "id": "F01-double", "path": "/double?n=3", "status": 200, "json": { "total": 6 } },
    { "id": "F01-missing", "path": "/double", "status": 400, "json": { "error": "missing input" } }
  ]
}
```

Run from the project root in an isolated checkout. Restart stale services
before testing changed code. Stop the environment you started even on failure.

```bash
node scripts/project.mjs init
node scripts/verify-http.mjs verification/http.json
node scripts/project.mjs stop
```

Capture the verifier exit code before cleanup. Exit 0 requires every status and
JSON value to match exactly. Exit 1 indicates a failed check or lost readiness.
Exit 2 indicates invalid input or environment. Keep the JSON report with the
plan and tested revision. Compare the same plan before and after a fix.
The report omits URLs and bodies and identifies the plan by SHA-256.
It does not attest the running binary or a production deployment.

Limits are IPv4 loopback, no redirects, 1–20 checks, 1–30000 ms per request
and 1 MiB per response. To automate, add the verifier as a root package gate
after configuring service startup in your verification workflow.

## Contribute

Follow the [Git policy](AGENTS.md#git-policy) and check the known [pitfalls](AGENTS.md#pitfalls). `AGENTS.md` is a living document: when an agent repeats a mistake, record the correction there.

## Get started

To start a product, describe it and its first milestone to your agent or use `$prd-writer`. To adopt the scaffold in existing code, use `$stack-setup`.

To investigate a regression in existing code, use `$verify-change`. The harness guide includes [reproduction, compatibility, and performance examples](docs/harness.md#investigate-a-change).
