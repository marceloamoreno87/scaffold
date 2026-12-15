---
name: implement-and-evaluate
description: Implement a specified feature, evaluate its contract, and run bounded correction cycles with a journal.
---

# Implement, evaluate, and fix a feature

Locate the feature and its three documents. Read `AGENTS.md` and the progress protocol in `docs/harness.md`. Coordinate the sibling skills `implement-feature`, `evaluator`, and `fix-runner`.

1. Check dependencies and the working state. Run `node scripts/feature-lock.mjs acquire FXX --owner-pid "$PPID"` and retain the returned token. The command records PID, host, branch, and start time, rejects a live concurrent owner, and recovers a lock whose owner no longer exists. Report an active lock as a concurrent run.
2. Create `orchestration-<UTC-timestamp>.md` following the [journal template](references/journal-template.md). Record inputs, authorized scope, retry budget, and each cycle as it happens.
3. Run `implement-feature` once, or preserve the existing implementation if the request is to resume evaluation. Next, run `evaluator` for the canonical verdict.
4. For a fixable FAIL, run `fix-runner` with the report and IDs, increment `cycles`, and evaluate again. The default permits up to three correction cycles after the initial implementation. Use `no retries` for the initial evaluation only or `max N retries` to set the budget.
5. Stop if the causes cannot be fixed locally, the same items still fail without improvement after a fix, or the budget is exhausted. Record `aborted`, `stuck`, or `exhausted`, respectively. Outstanding manual checks with no failures yield `manual-pending`.
6. A `success` requires a complete, clean evaluation. Finish the journal and progress entry and report paths, evidence, and outstanding items. In a `finally` path, including aborts, run `node scripts/feature-lock.mjs release FXX --token <token>`. Create a commit or PR, or push changes, only within the authorized task.

Run the steps in the current session. When the current request authorizes delegation, provide each agent with the feature, skill, canonical sources, and permitted write scope. This workflow runs independently of Claude's `Task` tool and the `claude` executable.

Honor `pause between cycles` when requested and `keep eval env` on the final evaluation. Pass explicit scopes to the relevant steps and record filters. A filtered run remains partial.
