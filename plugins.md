# Local scaffold resources

The scaffold bundles four former Full Cycle plugins as local skills, including their commands and procedures. Codex discovers them in the repository's `.agents/skills/` directory. Setup works without a personal plugin cache or installation from the Full Cycle marketplace.

| Local skill | Operations | Instructions |
|---|---|---|
| `adrs-management` | `map`, `identify`, `generate`, `link` | [Skill](.agents/skills/adrs-management/SKILL.md) |
| `diagrams-generator` | `c4`, `mermaid` | [Skill](.agents/skills/diagrams-generator/SKILL.md) |
| `project-analyzer` | `architecture`, `component`, `dependencies`, `how`, `why` | [Skill](.agents/skills/project-analyzer/SKILL.md) |
| `development-guidelines` | Language and stack options | [Skill](.agents/skills/development-guidelines/SKILL.md) |

```text
$adrs-management map
$adrs-management identify AUTH
$diagrams-generator mermaid docs/F01-example/spec.md
$project-analyzer architecture
$development-guidelines TypeScript --testing=vitest
```

The procedures under `references/upstream/commands/` and `references/upstream/agents/` were adapted from the original plugins. They run in the current session using the tools available there.

When copying the scaffold, include `.agents/`, `.codex/`, and `.playwright/`. Verify the copied files locally.

```bash
./scripts/setup-codex.sh
```

Setup requires Node.js and Bash and also works outside a Git repository. It checks local files, links, and scripts offline and leaves the personal profile untouched. A missing resource produces a validation error.

Tasks that need current documentation, version information, or vulnerability data use external sources as needed. Generating diagram source works locally. Rendering diagrams requires an available renderer.

The [source manifest](.codex/harness-sources.json) records upstream names, versions, and revisions. Review reference updates manually in the scaffold. Other workflows are covered in the [harness reference](docs/harness.md).

## Design and prototyping

The local `design-system`, `screen-prototype`, and `frontend-ui-design` skills cover design, prototypes, and visual review. Templates, tokens, the component catalog, and the CSS compiler ship with the repository. External design tools mentioned as inspiration are optional. [Design workflow](docs/design-workflow.md)
