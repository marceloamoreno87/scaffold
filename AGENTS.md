# Scaffold

## Scope and sources

This repository starts with a development harness. The user defines the product and its features. Record requirements in `docs/PRD.md` when provided. Keep `docs/prd_progress.json` free of features until then.

Keep repository content in English, including skill names and descriptions, directory and file names, documentation, examples, prompts, code comments, UI text, diagnostics, and generated templates. Preserve exact external identifiers in citations and provenance records.

The harness lives in `.agents/skills/`, `.codex/`, and `scripts/`. See the [harness reference](docs/harness.md) for operation and configuration.

Current user requirements and instructions take precedence over templates. Use ai-memory according to the global instructions for history and handoffs. Check recalled facts against current files. The repository and conversation hold authoritative requirements and approvals.

## Development workflow

- Use `prd-writer` for requirements and features. Preserve stable IDs such as `F01`, dependencies, priorities, and waves.
- Use `spec-writer` to specify a feature in `docs/FXX-slug/{spec,plan,contract}.md`.
- Use `implement-feature` to implement a specified feature. For a requested full cycle, use `implement-and-evaluate`, `evaluator`, and `fix-runner`.
- Contracts describe observable behavior. Record evidence for each item. Set `done` only after a complete evaluation and passing gates.
- Use [verify-change](.agents/skills/verify-change/SKILL.md) to reproduce defects, check compatibility for consumers, or measure performance before and after a change.
- Use `review-diff` to review changes, `map-verification` to map coverage of user journeys, and `prevent-recurrence` to investigate failures that recur across changes.
- Use `evaluate-skill` to test whether an instruction changes agent decisions or to compare versions of a skill.
- Use `implement-and-evaluate-tmux` only when the user asks to run a wave in parallel. Each feature uses its own worktree and environment. Run foundation tasks that change shared files sequentially.
- Commits, pushes, pull requests, merges, and deployments require authorization within the scope of the conversation.

## Environment

Run `./scripts/init.sh` before work that requires the application. Use `./scripts/stop.sh` to stop its processes. Before application scaffolding, `init.sh` reports preparation status. With Prisma enabled, `stop.sh --clean` also removes the branch's development database. Use it only in an authorized disposable environment.

The reference layout uses `apps/backend/` and `apps/web/`. Choose the database and frontend during the foundation feature. Start servers through the environment scripts and preserve port isolation and the `scaffold_` database prefix.

## Backend

Read `clean-arch` before changing the backend. Preserve the `domain/` ← `usecase/` ← `infra/` dependency direction, constructor injection, and composition in `src/main.ts`. Access `process.env` in `src/config/env.ts`. Handlers validate input, call use cases, and delegate errors to the central error handler.

Keep modules small, use explicit types, and prefer early returns. Avoid `any`, duplicate logic, and more than two levels of indentation. Use comments to explain decisions. Error messages should identify the problematic value and expected format while protecting secrets.

Cover business rules and defects with meaningful tests. Use named fakes for external I/O. Write structured JSON application logs and human-readable CLI output.

Run `node scripts/run-gates.mjs` before completing backend work. It runs TypeScript, ESLint, Dependency Cruiser, Architecture, Madge, and Knip. Reuse the supplied validators. A failed gate fails the evaluation, and an unexecuted gate remains pending.

## Frontend

For design systems and prototypes, use the local `design-system` and `screen-prototype` skills as described in the [design workflow](docs/design-workflow.md). Keep `docs/design/tokens.json` as the source of token values for prototypes and implementation. Choose the stack before adding framework-specific libraries.

Read `playwright-cli` and use it for browser navigation and verification. Prioritize critical journeys and business rules. Store the project's design in `docs/design/` once defined. Use `frontend-ui-design` to review screens with visual evidence.

## Files and verification

Keep feature artifacts with their specification. Store temporary files in the system temporary directory or an ignored run directory outside the repository root level. Keep secrets in the environment and out of reports and version control.

To verify the harness before an application exists, run `node --test scripts/test/*.test.mjs` and `node scripts/check-harness.mjs`. Run application gates and tests once the application exists.
