---
name: prd-writer
description: Create or revise the project PRD and define features, acceptance criteria, dependencies, and execution waves with stable IDs.
---

# Write the project PRD

Use the requirements supplied by the user and the project's canonical files.

1. Read `AGENTS.md`, the existing PRD, and `docs/prd_progress.json` when present. Identify settled decisions and gaps that affect scope.
2. Clarify material gaps with short questions, one decision at a time. When the user defines features incrementally, record only what has been defined. Identify assumptions and leave unsupported numeric targets and business decisions open.
3. Use the [PRD format and progress schema](references/prd-format.md) to write `docs/PRD.md`. Include an executive summary, problem and opportunity, audience, objectives, stories, features, exclusions, dependency graph, and acceptance criteria. Write the PRD in English unless the user explicitly requests another language.
4. Keep IDs such as `F01` and `F02` stable. Each feature must appear in the stories, feature descriptions, dependency table, and acceptance criteria. Document inputs and outputs shared between features and the criteria for accepting their integration.
5. Verify that dependencies exist, form a directed acyclic graph, and appear before the features that depend on them. A feature's wave is `1 + max(dependency waves)`, or 1 if it has no dependencies. Mark foundations that share files for sequential execution.
6. Update each feature through `node scripts/progress.mjs update FXX`, passing its name, priority, wave, dependencies, and requested status. The command preserves history and unrelated entries, assigns timestamps, validates the DAG and waves, and writes atomically. New features start at `pending` with no cycles, reports, or completion date. Mark withdrawn features `removed` and preserve their original numbers.

The PRD is ready when it reflects the supplied requirements and the progress file matches the documented features and dependencies. Defining the PRD does not start implementation.
