# Analyze project architecture

Use `$project-analyzer architecture [scope] [--project-folder=PATH] [--output-folder=PATH] [--ignore-folders=LIST]`.

The default scope is the project root. The default destination is `docs/agents` relative to that root.

1. Create `MANIFEST.md` with the scope, exclusions, date and pending statuses for dependency, architecture and component analysis.
2. Run [dependency-auditor](../agents/dependency-auditor.md) and [architectural-analyzer](../agents/architectural-analyzer.md) sequentially. Save reports under `dependency-auditor/` and `architectural-analyzer/`. Preserve the analyzed code and identify any external information you could not verify.
3. Extract the observed components from the architecture report. Run [component-deep-analyzer](../agents/component-deep-analyzer.md) for each and save the results under `component-deep-analyzer/`. Record business rules, relationships and tests with real file paths.
4. Update the manifest after each phase. Use COMPLETED when a file and evidence exist, FAILED for errors and PARTIAL for incomplete analysis. Continue with independent phases after a failure and record the cause.
5. Check all files and create `PROJECT-OVERVIEW-{timestamp}.md` covering architecture, dependency health, components, risks and recommendations grounded in the reports. Link to the evidence using relative paths and list outstanding items.

Run the phases in the current session. If the user authorizes parallel agents, assign independent analyses and consolidate the shared manifest sequentially. Before an application exists, limit conclusions to the harness. Its templates describe potential implementations.
