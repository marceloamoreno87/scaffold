# Using pstack practices in the scaffold

At revision `7a58391` of pstack 0.15.46, the `pstack/skills/` directory contains 58 skills, including 24 engineering principles. The `poteto-mode` skill contains 22 playbooks. The plugin also includes two agents and the Benny automation with its own configuration and skills. The choices below reflect which questions the scaffold can answer with tools available locally. [Upstream catalog](https://github.com/cursor/plugins/tree/7a583913eb1b8d1a0ee76753d1a2cf072e7b54f9/pstack)

## Choose a skill

| Question | Example request in the scaffold | pstack source |
|---|---|---|
| Did this branch break a consumer? | [`$review-diff`](../.agents/skills/review-diff/SKILL.md) Review the new stdin support and check compatibility with existing files. | `interrogate`, `blast-radius` |
| How can I reproduce this defect or measure the claimed improvement? | [`$verify-change`](../.agents/skills/verify-change/SKILL.md) Compare exports using the same input and check how many rows were delivered. | `bug-fix`, `refactoring`, `benchmark-checklist` |
| Which product journeys can we verify today? | [`$map-verification`](../.agents/skills/map-verification/SKILL.md) Map the import and export journeys, including commands and coverage gaps. | `create-verification-skill`, `maintain-verification-skill` |
| Does this instruction improve the agent's work? | [`$evaluate-skill`](../.agents/skills/evaluate-skill/SKILL.md) Compare the review skill versions on the same request. Judge the findings against criteria defined before the run. | `eval` playbook |
| Why does the same mistake keep recurring across changes? | [`$prevent-recurrence`](../.agents/skills/prevent-recurrence/SKILL.md) Examine these two regressions. Find a check that detects both and accepts the valid case. | `correct` |

## Changes to existing workflows

| Workflow | What it does in practice |
|---|---|
| Understand code and decisions | `$project-analyzer how` traces an input to its effect. `$project-analyzer why` looks for a rationale in commits, ADRs, or discussions and identifies inferences where the historical record is incomplete. These modes adapt `how` and `why`. |
| Specify an interface | `spec-writer` compares alternatives from the perspective of a real caller and identifies who owns the state. The plan names an operation that demonstrates completion of each phase. The relevant decisions and components determine the depth of the specification. This adapts `architect` and the principle of verifiable steps. |
| Fix a repeated failure | When returning to an item after a previous fix, `fix-runner` tests the earlier assumption. For example, when a queue contains two entries, inspect it immediately after the first submission before attributing the duplicate to the second. This adapts `principle-attack-the-premise`. |
| Check visual fidelity | For parity requests, `frontend-ui-design` compares the same state, viewport, theme, and data. A requirement for pixel equality calls for an image comparison and a recorded difference. This adapts the `visual-parity` playbook. |

## Opportunities that depend on the project

| pstack family | Decision for the scaffold |
|---|---|
| `tdd`, `show-me-your-work`, feature, prototype, and multi-phase planning | Reuse regression tests, contract reports, the cycle journal, and existing prototypes. The local validator also checks the evaluation summary linked to each completed feature. |
| `statechart` and formal verification skill creation and maintenance | Use these when a state machine has a concrete property to verify, such as preventing two incompatible outcomes after a retry. The modeling tool depends on the product's protocol and stack. |
| `hillclimb`, runtime diagnostics, and trace analysis | The local playbook establishes a baseline. Specialized investigation becomes worthwhile with a representative workload, a target, and an actual profile to analyze. |
| `arena`, `swarm`, pstack agents, Benny automation, and `make-bot-ui` | Local waves already isolate work by feature when requested. Multi-model panels, Slack triage, and bots require project-specific channels, budget, and ownership. |
| `shipping`, `babysit`, `autopilot`, opening PRs, and cleaning worktrees | These depend on the target repository's authorization and integration rules. The operator controls them. |
| `recall`, resuming and pausing sessions, `reflect`, and `automate-me` | The project uses ai-memory for continuity. Durable instruction changes follow the user's request and can be assessed with `evaluate-skill`. |
| `poteto-mode`, `poteto-help`, `setup-pstack`, and `figure-it-out` | The local guide and `AGENTS.md` route tasks to scaffold procedures. Model selection and permissions come from the operator's configuration. |
| `sharpen`, `in-your-own-words`, `teach`, `technical-writing`, `unslop`, `bro`, `ketchup`, and `ketchup-video` | These help frame requests, explain work, and present results. The `how` and `why` modes cover technical explanations. Videos, prompt rewriting, and style editing suit specific requests. |
| Type, boundary, and simplicity principles, `typescript-best-practices`, and `no-comments` | The backend architecture and gates already cover boundaries and types. Additional language rules belong in the chosen stack's guidelines. Comments follow the local convention of explaining reasons. |

The adaptations ship with the repository. The [provenance manifest](../.codex/harness-sources.json) lists the upstream revision and references. The scaffold includes [pstack's MIT license](../.agents/skills/verify-change/LICENSE).
