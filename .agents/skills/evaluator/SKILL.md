---
name: evaluator
description: Evaluate a project feature against contract.md, record evidence for each item, derive acceptance criterion verdicts, and save the report.
---

# Evaluate a feature against its contract

Read the feature, its contract, and `AGENTS.md`. The evaluator writes only its report, execution evidence, and the feature's entry in `docs/prd_progress.json`. Implementation fixes belong to `fix-runner`.

When invoked directly rather than by `implement-and-evaluate`, acquire the feature lock with `node scripts/feature-lock.mjs acquire FXX --owner-pid "$PPID"`, retain the token, and release it in a `finally` path. A coordinated run uses the orchestrator's lock.

1. Determine the environment, migrations, seeds, drivers, and commands from Prerequisites, project documents, the specification, and the code. Use the environment scripts. For mutable data, prepare a disposable environment with an ownership marker identifying this run.
2. Verify each prerequisite. Reuse existing files and fixtures. Preserve them during evaluation. Record unavailable external resources as evidence of a blocker.
3. Run the contract's quality gates and `node scripts/run-gates.mjs`, which covers every package in `scaffold.config.json`. Record commands and exit codes. If a gate fails, mark the remaining items blocked and still produce a report.
4. Exercise items in Service → HTTP API → CLI → Worker → Event → UI → E2E order, preserving the order within each surface. Use [assertion patterns](references/assertion-patterns.md) to translate each `then` into checks. Record any interpretation required.
5. For UI/E2E, use `playwright-cli`. Capture and inspect menus, dialogs, and overlays in their open state before the next click. Check actual media loading, visibility, clipping, and overlap. Where relevant, test the element near the screen edge. Use `frontend-ui-design` for requested visual criteria.
6. Assign each item `PASS`, `FAIL`, `BLOCKED`, `MANUAL`, or `SKIPPED`, with the expected and observed results and a reference to the evidence. Sanitize captured text through `node scripts/redact.mjs` before storing it, and never record secret configuration values. Subjective items without observable criteria are `MANUAL`. Treat an HTTP error as an observed result. A transport failure permits one retry. After three consecutive transport failures of the same class, you may restart the service belonging to this run once. If it fails to recover, mark the remaining items blocked and abort.
7. Derive each acceptance criterion's verdict from its items in the Coverage Manifest. If all pass, the criterion is verified. Any failure makes it failed. A blocked, manual, or skipped item with no failures makes it undetermined. A complete evaluation with all gates passed and no outstanding items yields `clean` and status `done`.
8. Run `node scripts/evaluation-context.mjs FXX` after executing the contract and include its commit and hashes in the report. Save `eval-report-<UTC-timestamp>.md` using the [report template](references/report-template.md). Update progress through `node scripts/progress.mjs update FXX --status done --report <path>` only after a complete clean evaluation; use the same command with the applicable status and reason otherwise. The command writes atomically and rejects stale code, contract, or PRD hashes on `done`. Clean up only processes and data created and identified in this run. With `keep env`, preserve the environment and record the cleanup command without exposing credentials.

Supported filters include `only <surface|ITEM-ID>`, `skip <surface>`, `only failed-last-run`, and `pause on first failure`. Mark unexecuted items SKIPPED or BLOCKED. A partial evaluation leaves the feature open. Preserve previous reports and all contracts.
