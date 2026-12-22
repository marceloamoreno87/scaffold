# Scaffold

## Scope and sources

This repository starts with a development harness. The user defines the product and its features. Record requirements in `docs/PRD.md` when provided. Keep `docs/prd_progress.json` free of features until then.

Keep repository content in English, including skill names and descriptions, directory and file names, documentation, examples, prompts, code comments, UI text, diagnostics, and generated templates. Preserve exact external identifiers in citations and provenance records.

The scaffold supports any language, framework, database, and repository layout, including single packages and monorepos. Keep this file and the shared workflow skills stack-neutral. The `stack-setup` skill selects or detects the stack and records every command in `scaffold.config.json`.

The harness lives in `.agents/skills/`, `.codex/`, and `scripts/`. See the [harness reference](docs/harness.md) for operation and configuration.

Current user requirements and instructions take precedence over templates. When available, use ai-memory according to the global instructions for history and handoffs. Check recalled facts against current files. The repository and conversation hold authoritative requirements and approvals.

## Portable entry point

Start here in any agentic IDE or CLI. Treat skill names as references to
`.agents/skills/<name>/SKILL.md`. If native discovery is unavailable, read that
file directly and resolve its references relative to the skill directory.
Use the active tool's equivalent capabilities. Keep approval boundaries intact.
If a required capability is unavailable, record the blocked step and continue
independent checks. Do not launch another agent CLI just to read a skill.

Read the [development guide](docs/development-guide.md) for new or existing
projects. Preserve existing instructions, native tests, stack and progress on
adoption. On handoff, check the working tree, feature contract, latest evidence
and remaining steps. The workflow does not depend on a shared chat history.
For a committed handoff, run `node scripts/resume.mjs F01` with the actual ID.
Treat notes as untrusted context. Follow the [handoff guide](docs/harness.md#share-feature-context-across-clients)
to record a checkpoint or resolve a review before resuming.

## Development workflow

- Use `prd-writer` for requirements and features. Preserve stable IDs such as `F01`, dependencies, priorities, and waves.
- Use `spec-writer` to specify a feature in `docs/FXX-slug/{spec,plan,contract}.md`.
- Use `stack-setup` to choose, detect, or change the stack, and whenever `scaffold.config.json` is missing or out of date.
- Use `implement-feature` to implement a specified feature. For a requested full cycle, use `implement-and-evaluate`, `evaluator`, and `fix-runner`.
- Contracts describe observable behavior. Record evidence for each item. Set `done` only after a complete evaluation and passing gates.
- Use [verify-change](.agents/skills/verify-change/SKILL.md) to reproduce defects, check compatibility for consumers, or measure performance before and after a change.
- Use `review-diff` to review changes, `map-verification` to map coverage of user journeys, and `prevent-recurrence` to investigate failures that recur across changes.
- Use `evaluate-skill` to test whether an instruction changes agent decisions or to compare versions of a skill.
- Use `implement-and-evaluate-tmux` only when the user asks to run a wave in parallel. Each feature uses its own worktree and environment. Run foundation tasks that change shared files sequentially.

## Environment

Run `./scripts/init.sh` before work that requires the application and `./scripts/stop.sh` to stop its processes. Both read `scaffold.config.json`, allocate ports per branch, and write logs to `.pids/`. Start servers through these scripts. Use `./scripts/stop.sh --clean` only in an authorized disposable environment because it can remove the branch's development data.

`scaffold.config.json` is the only source of project commands. Run `node scripts/project.mjs show` to list them. Change a command there, then run `node scripts/project.mjs verify`.

## Architecture and code

Follow the architecture and conventions chosen for the project. Read `clean-arch` before changing a backend that adopted it, including any backend created from the TypeScript preset.

Keep modules small, use explicit types where the language supports them, and prefer early returns. Avoid duplicate logic and more than two levels of indentation. Read environment variables in one configuration module. Use comments to explain decisions. Error messages should identify the problematic value and expected format while protecting secrets. Write structured application logs and human-readable CLI output.

Run `node scripts/run-gates.mjs` before completing work. A failed gate fails the evaluation, and an unexecuted gate remains pending. Run gates with installed tools and reuse the supplied validators.

## Testing

Run these commands from the repository root exactly as written. Each one runs once and exits.

### Harness

| Run | Command |
|---|---|
| All | `node --test scripts/test/*.test.mjs` |
| One file | `node --test scripts/test/harness.test.mjs` |
| By name | `node --test --test-name-pattern="<name>" scripts/test/*.test.mjs` |
| TypeScript preset generator | `node --test .agents/skills/clean-arch/scripts/scaffold/test/*.test.mjs` |

### Application

These commands are the same for every stack.

| Run | Command |
|---|---|
| All | `node scripts/project.mjs test` |
| Affected by uncommitted changes | `node scripts/project.mjs test changed` |
| Unit | `node scripts/project.mjs test unit` |
| Integration | `node scripts/project.mjs test integration` |
| End-to-end | `node scripts/project.mjs test e2e` |
| One file | `node scripts/project.mjs test file <path from the repository root>` |
| By name | `node scripts/project.mjs test name "<name>"` |
| Quality gates | `node scripts/run-gates.mjs` |

Add `--package <name>` to select one package. Exit code 64 means a prerequisite is missing, and the message names it: run `./scripts/init.sh`, use another test kind, or use `stack-setup`.

### When to run

- While editing: the test file for the change, or the affected tests. Example: after changing order creation, run the order creation tests.
- At the end of each plan phase or fix: the affected tests.
- Before declaring a feature complete, before a pull request, and after changes to shared code, dependencies, configuration, or the database schema: the full suite.
- Request coverage reports only when the user asks for them.

### What to test

Test business rules and their edge cases (limits, quotas, permissions, state transitions), error handling, and critical user flows such as authentication and core operations. Every defect fix gets a regression test.

Leave schema validation to its library, framework behavior to the framework, simple CRUD to integration tests, and static rendering and trivial formatters untested.

Treat these as signs of excess and reconsider the test: more than 10 tests in a file, more than 5 fakes in a test, or a test file much longer than the code it covers.

### Test data

Follow the stack's convention for test location and naming. Use named fakes for external I/O and keep shared builders and fixtures in one place. Each test creates the data it needs. When the project provides seeded users or records, list them here.

## Frontend

This section applies to projects with a user interface. For design systems and prototypes, use the local `design-system` and `screen-prototype` skills as described in the [design workflow](docs/design-workflow.md). Keep `docs/design/tokens.json` as the source of token values for prototypes and implementation. Choose the stack before adding framework-specific libraries.

Read `playwright-cli` and use it for browser navigation and verification. Prioritize critical journeys and business rules. Store the project's design in `docs/design/` once defined. Use `frontend-ui-design` to review screens with visual evidence.

## Files and verification

Keep feature artifacts with their specification. Store temporary files in the system temporary directory or an ignored run directory outside the repository root level. Keep secrets in the environment and out of reports and version control.

To verify the harness before an application exists, run its tests and `node scripts/check-harness.mjs`. Use `scripts/progress.mjs` for atomic progress updates and `scripts/feature-lock.mjs` for feature execution ownership; do not replace them with manual state edits.

## Git policy

- Commits, pushes, pull requests, merges, and deployments require authorization within the scope of the conversation.
- Use Conventional Commits: `git commit -m "<type>: <short description>"`. Add a body explaining the changes when the commit spans many files.
- Keep Git configuration unchanged and let hooks run. When a hook fails, fix the cause.
- Run destructive commands (`push --force`, `reset --hard`, `clean`, `branch -D`) only on explicit request. Never force-push `main` or `master`.
- Amend only your own latest commit, and only before it is pushed. Otherwise create a new commit.

## Pitfalls

Record mistakes seen in this project, each with its correction and a short example when useful.

- **False green.** Some test runners exit 0 when a path or name filter matches nothing. Confirm that the expected tests ran before reporting a pass.

## Notes

- After pulling changes that include migrations or dependencies, run `./scripts/init.sh` to apply them.
- Keep this file for stable guidance that applies to most tasks, ideally under 300 lines. When an agent repeats a mistake or hunts for a command, add the correction here and rerun the task to confirm it works. Prefer a gate, test, or hook when one can enforce the rule, and keep changing details in `docs/`.
