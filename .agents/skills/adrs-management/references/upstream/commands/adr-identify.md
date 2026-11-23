# Identify architectural decisions

Use `$adrs-management identify [MODULE...] [--output-dir=PATH] [--adrs-dir=PATH]`.

- `--output-dir` defaults to `docs/adrs`.
- `--adrs-dir` points to existing ADRs and defaults to `{output-dir}/generated`.
- When no modules are specified, show the IDs from `mapping.md` and ask which to examine.

Read `{output-dir}/mapping.md` and Phase 2 of [adr-analyzer](../agents/adr-analyzer.md). If the map is missing, generate it first. Analyze the selected modules sequentially using the procedure's filters and scoring rules. Check existing records for duplicates and use Git history when available.

Write unnumbered files to `{output-dir}/potential-adrs/must-document/{MODULE}/` for scores of at least 100, or `consider/{MODULE}/` for scores of 75–99. Discard candidates below the threshold and update the index while preserving results from other modules. Distinguish observed evidence from proposed decisions.

Report the modules analyzed, candidates, paths and limitations. Parallel execution requires authorization in the current request. Consolidate the shared index sequentially.
