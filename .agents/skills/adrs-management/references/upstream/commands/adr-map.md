# Map the codebase for ADRs

Use `$adrs-management map [--project-dir=PATH] [--context-dir=PATH] [--output-dir=PATH]`.

- `--project-dir` selects the project to map and defaults to `.`.
- `--context-dir` supplies optional supporting documentation.
- `--output-dir` selects the destination and defaults to `docs/adrs`.

Read [adr-analyzer](../agents/adr-analyzer.md) and run Phase 1 in the current session. Identify the stack, modules and their IDs, boundaries and cross-cutting relationships. Check claims in supporting documents against the current files.

Write `{output-dir}/mapping.md` with an overview, modules, evidence and guidance for incremental identification. If only the harness exists, record that the application has yet to be built. Report the map path and the modules found. Candidate identification is a separate operation.
