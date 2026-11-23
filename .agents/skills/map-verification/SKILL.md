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
