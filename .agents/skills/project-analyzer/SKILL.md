---
name: project-analyzer
description: Analyze architecture, components and dependencies, explain an execution path or investigate the origin of a project decision.
---

# Analyze a project

Use `$project-analyzer architecture|component|dependencies|how|why [scope]`.

- `architecture` uses [generate-architectural-report](references/upstream/commands/generate-architectural-report.md) and [architectural-analyzer](references/upstream/agents/architectural-analyzer.md).
- `component` uses [component-deep-analyzer](references/upstream/agents/component-deep-analyzer.md).
- `dependencies` uses [run-dependency-audit](references/upstream/commands/run-dependency-audit.md) and [dependency-auditor](references/upstream/agents/dependency-auditor.md).
- `how` follows a concrete input from its consumer to its output or side effect. Identify which component owns the state and where it changes. Cite the files on the active path. If the question depends on runtime behavior, exercise a representative input.
- `why` looks for the commit that introduced the choice, an ADR or an available discussion, including later revisions. Search history for the relevant symbol or wording. Attribute a motivation to the team only when a source records it. If only current code is available, explain its effect and identify the motivation as inferred or unknown.

Read the selected references and use the tools available in the current Codex session. Run phases sequentially by default. Parallel agents require authorization in the current request. Consult available sources for current documentation, versions and vulnerabilities. Record what you could not verify.

Base conclusions about the product on its own code. Exclude generated dependencies and harness templates. If the application has yet to be scaffolded, identify the harness as the only existing implementation. Cite observed files and relationships and distinguish confirmed problems from hypotheses. Installing or updating dependencies is outside the scope of an audit. Answer focused questions in the conversation. Deliver a report to the requested destination when the task calls for one.
