# Audit dependencies

Use `$project-analyzer dependencies [scope] [--project-folder=PATH] [--output-folder=PATH] [--ignore-folders=LIST]`.

The default scope is the project root. The default destination is `docs/agents/dependency-auditor` relative to that root. Respect explicit exclusions and exclude generated dependencies and harness templates from conclusions about the product.

Run [dependency-auditor](../agents/dependency-auditor.md) in the current session. Read manifests and lockfiles to determine the versions in use. Use available tools and official sources to check current releases, maintenance and vulnerabilities. Identify information you could not verify.

The audit writes only the report. Dependency installation and updates require their own request. Save `dependencies-report-{timestamp}.md` with a summary, confirmed risks, a dependency table, evidence, usage in the code and unverified items. Analyze the critical files that actually exist. Report the path and limitations.
