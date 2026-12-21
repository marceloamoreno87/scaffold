---
name: implement-feature
description: Implement a specified project feature from spec.md, plan.md, and contract.md, and prepare the artifacts needed for evaluation.
---

# Implement a feature

1. Locate `docs/FXX-slug/` and read the PRD, `spec.md`, `plan.md`, `contract.md`, `AGENTS.md`, and current progress. Identify any missing essential documents and avoid inventing scope.
2. Review the current inputs with [contract-critic](../contract-critic/SKILL.md) before changing code. Resolve blockers first. Check completed dependencies, Git status, and existing user work. Preserve local changes. If isolation is needed, reuse a suitable worktree and keep features separate.
3. Execute authorized phases in plan order. Load `clean-arch` when the backend follows that architecture and `playwright-cli` for browser navigation. For a foundation or a stack change, follow [stack-setup](../stack-setup/SKILL.md). For UI work, use the local tokens and component contracts in `docs/design/` and the feature prototypes. Use libraries from the chosen stack, keep a single token source, and record differences between simulated and implemented behavior.
4. Create the migrations, fixtures, seeds, and configuration declared in Prerequisites. Refer to secrets by environment variable name. During execution run `node scripts/progress.mjs update FXX --status implementing`; the command changes only this feature and validates completed dependencies.
5. Verify each phase with the applicable tests and gates. For defects, compatibility, or performance, follow the corresponding [verification procedure](../verify-change/SKILL.md) and collect before-and-after evidence. Record changes and results per phase within the authorized commit scope.
6. At completion, run final checks and write `impl-report.md` with changed files, phases, prerequisites produced, commands, results, and outstanding issues per contract item. Run `node scripts/progress.mjs update FXX --status implemented` when the work is ready for evaluation. On terminal failure, use `--status fail --reason "<reason>"`.

The `implemented` status signals preliminary readiness. A complete contract evaluation owns the `done` verdict. Preserve the specification, plan, and contract. Make any requirement change explicit and ground it in the user's current instructions.
