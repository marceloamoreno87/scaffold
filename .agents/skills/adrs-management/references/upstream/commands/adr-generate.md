# Generate decision records

Use `$adrs-management generate [MODULE...|file...] [--all] [--context-dir=PATH] [--language=LOCALE] [--include-consider] [--output-dir=PATH]`.

- The base destination is `docs/adrs` unless overridden with `--output-dir`.
- Select candidates from `potential-adrs/must-document/{MODULE}/`. Include `consider` only with `--include-consider`.
- `--all` selects all modules. If no target can be identified, ask which to use.
- `--context-dir` provides extra context. English is the default output language.

Read [adr-generator](../agents/adr-generator.md) and apply its procedure to each selected candidate in the current session. Preserve context, alternatives, consequences, evidence and relationships with existing ADRs. Use the placeholder `XXX` and report that final numbering is pending.

Save records under `{output-dir}/generated/{MODULE}/` or `needs-input/` when essential information is missing. Preserve existing records and flag conflicts before overwriting content. Check links, language, generated files and gaps. List deliverables and pending items, keeping proposal or approval status as recorded by the decision owner.
