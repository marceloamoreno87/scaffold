---
name: development-guidelines
description: Write development guidelines for the project’s chosen language and technology stack using local procedures and current official documentation.
---

# Development guidelines

Use `$development-guidelines <language> [--orm=...] [--web=...] [--testing=...]`.

Read [guidelines-generate.md](references/upstream/commands/guidelines-generate.md) for parameters, categories and structure. Use the selected stack and current official documentation for its components. Where Context7 is available, resolve the library and confirm its APIs.

Work in the current Codex session. Preserve the project's choices. Adapt the suggested defaults, rules, formats and examples to actual project needs. Let usage determine the detail required.

Write to the requested destination or `docs/development-guidelines.md`. Cite sources, distinguish existing rules from proposals and verify the examples. The scope of generation is the guidelines document. Changes to `AGENTS.md`, tooling or dependencies require a separate request.
