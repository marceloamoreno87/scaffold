---
name: adrs-management
description: Map architectural decisions, identify candidates for architecture decision records (ADRs), write records and link related decisions using local procedures.
---

# Manage architecture decision records

Use `$adrs-management map|identify|generate|link` with the relevant modules or paths.

| Operation | Command reference | Detailed procedure |
|---|---|---|
| map | [adr-map](references/upstream/commands/adr-map.md) | [adr-analyzer, Phase 1](references/upstream/agents/adr-analyzer.md) |
| identify | [adr-identify](references/upstream/commands/adr-identify.md) | [adr-analyzer, Phase 2](references/upstream/agents/adr-analyzer.md) |
| generate | [adr-generate](references/upstream/commands/adr-generate.md) | [adr-generator](references/upstream/agents/adr-generator.md) |
| link | [adr-link](references/upstream/commands/adr-link.md) | [adr-linker](references/upstream/agents/adr-linker.md) |

Read the references for the selected operation, resolve its parameters and run the procedure in the current session with the available Codex tools. Run operations sequentially by default. Delegate only when the current request authorizes agents. Git history provides optional context. If it is unavailable, use the current files and disclose the limitation.

Ground ADRs in the code and the actual decision record. Distinguish proposals from accepted decisions. Save to `docs/adrs/` by default, preserve existing records and create valid relative links. If the project has no application yet, state what evidence is missing. Report the files produced and the evidence consulted.
