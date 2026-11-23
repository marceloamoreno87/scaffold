# Scaffold

This repository provides a development harness for Codex. Product requirements and milestones will be defined when a project adopts the scaffold.

**Start with the [development guide](docs/development-guide.md).** Follow the [new project](docs/development-guide.md#new-project) or [existing project](docs/development-guide.md#existing-project) walkthrough from the first request through evaluation.

- [Harness operation](docs/harness.md)
- [Skills adapted from pstack, with examples](docs/pstack.md)
- [Local design systems and prototypes](docs/design-workflow.md)
- [Project instructions](AGENTS.md)
- [Local architecture and analysis skills](plugins.md)
- [Feature progress](docs/prd_progress.json)

Check the scaffold from the repository root.

```bash
node scripts/check-harness.mjs
node --test scripts/test/*.test.mjs
./scripts/init.sh
```

To get started, describe the product and its first milestone to Codex or use `$prd-writer`.

To investigate a regression in existing code, use `$verify-change`. The harness guide includes [reproduction, compatibility, and performance examples](docs/harness.md#investigate-a-change).
