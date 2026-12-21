---
name: map-verification
description: Create or update a map of verifiable project journeys using real entry points, repeatable commands, evidence, and coverage gaps.
---

# Map verification coverage

Define the scope of the requested product, subsystem, or tool. Identify journeys through entry points people actually use, such as CLI commands, public routes, and UI actions. Cross-check them against the PRD and available contracts. In a repository still being set up, identify which operations belong to the harness and which require the future application.

Use one row per in-scope journey. Group cases only when they share the same setup and observation.

| Journey or contract ID | Initial state and data | How to exercise it | Expected result | Latest observation or blocker |
|---|---|---|---|---|

Start with the project's existing environment and drivers. Specify the working directory and how to prepare and clean up disposable data when needed. Exercise the journey when the prerequisites and authorization are in place. Check the output or effect the user would see. Mark each journey **observed**, **divergent**, **blocked**, or **unverified**. Identify the specific prerequisite behind a blocker. A route found in the code remains **unverified** until exercised.

When updating a map, check its entries against the current code and rerun affected journeys. Trace differences between the documentation, driver, and product before editing the procedure. Preserve the expected result from the contract and record any observed divergence. Return the map in the response or update the requested document, preferring the existing map. The [evaluator](../evaluator/SKILL.md) owns feature status.

## Executable journeys

For a repeatable check, add an entry to `verification/journeys.json` in the
adopting project. Use a JSON array like this example.

```json
[{
  "id": "API-EXPORT-01",
  "paths": ["src/export", "src/shared/format.ts"],
  "expected": "A retry produces exactly one export",
  "testFile": "tests/export.test.ts"
}]
```

Use repository-relative file or directory paths. The runner detects the owning
package from the test file. The test must exercise the stated outcome and fail on a known bad
case. Verify the project runner first with `node scripts/project.mjs verify`.
Prepare fixtures and an isolated environment before running
`node scripts/run-journeys.mjs API-EXPORT-01`. Omit IDs for a full pass.
The runner sends test output to stderr and JSON results to stdout. Preserve
sanitized evidence separately. Check the observations before reporting PASS.
