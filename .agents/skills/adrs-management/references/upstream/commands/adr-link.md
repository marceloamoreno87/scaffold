# Link ADRs

Use `$adrs-management link [MODULE...] [--validate] [--report-only] [--adrs-path=PATH] [--output-dir=PATH]`.

- `--adrs-path` defaults to `docs/adrs/generated`.
- `--output-dir` specifies the report directory and defaults to `docs/adrs/reports`.
- With no modules specified, examine all modules. Include records under `needs-input/` and exclude indexes and archived files.
- `--validate` checks existing links and writes a report.
- `--report-only` detects relationships and writes a report while preserving ADRs.

Run [adr-linker](../agents/adr-linker.md) in the current session. Identify Supersedes, Depends on, Related to and Amends relationships from chronological, semantic and technical evidence. Preserve manually documented relationships. Git history can provide additional context.

In default mode, update each relationship and its inverse using relative Markdown links. Read-only modes write only the report. Check targets, reciprocity and conflicting relationships. Distinguish confirmed relationships from tentative suggestions in `{output-dir}/adr-link-report-{timestamp}.md`.
