---
name: fix-runner
description: Fix failed feature evaluation items or resolve explicitly requested integration conflicts.
---

# Make a targeted fix

For an evaluation fix, obtain the report path, failed item IDs, and cycle number. For a conflict, identify the merge or rebase in progress or the reference the user asked to integrate. A PR reference alone does not authorize starting a merge.

1. Read `AGENTS.md`, the specification, contract, and original evidence. Identify the observed symptom and hypothesized cause for each item.
2. For a behavioral defect, follow the [reproduction procedure](../verify-change/SKILL.md#when-does-the-defect-occur) and preserve the case that exposes the failure.
3. If an earlier cycle addressed the same item, identify the assumption behind that attempt. Make an observation that would differ if the assumption were false and record what it rules out. Make the necessary fix and use `clean-arch` when the backend follows that architecture. Preserve the contract, specification, plan, and report history.
4. Run applicable tests and gates and record the results. Report missing tools or credentials as blockers.
5. Hand off the addressed IDs, changes, results, and outstanding items for another canonical evaluation. Record the cycle with `node scripts/progress.mjs update FXX --cycles N`. The evaluator owns `done`.

If commits are authorized, create one per cycle, for example `fix(F03): cycle 1 — address API-EXAMPLE-01`. Push, PR, and integration must be within the authorized scope. Preserve the user's files and existing conflicts outside the requested resolution. Report any product decision needed to resolve a conflict.
