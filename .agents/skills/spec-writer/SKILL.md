---
name: spec-writer
description: Specify a feature from the project PRD in spec.md, plan.md, and contract.md with verifiable acceptance criteria.
---

# Write the specification, plan, and contract

Locate the feature by ID, name, or directory. Read its PRD entry, dependencies, and current files. If the ID is ambiguous or missing, clarify it before creating documents.

1. Identify public surfaces, rules, integrations, data, architectural impact, and outstanding decisions. Consult `clean-arch` when the backend follows or will adopt that architecture. For UI work, consult the existing design and prototype journeys, and link states and components to the acceptance criteria. Use `design-system` and `screen-prototype` when visual design is part of the request.
2. For interface changes, illustrate the input and output from a real consumer's perspective. Use the [compatibility procedure](../verify-change/SKILL.md#who-relies-on-the-current-behavior) to identify existing data and consumers the plan needs to exercise. Resolve decisions that affect the contract or implementation and record assumptions and external prerequisites.
3. Produce `docs/FXX-slug/spec.md` and `plan.md` using the [feature template](references/feature-template.md). Scale the detail to the feature's complexity. Order phases by dependency and state how to verify each phase.
4. Produce `contract.md` using the [contract template](references/contract-template.md). Include Prerequisites, Quality gates when applicable, the Coverage Manifest, and surfaces with Given/When/Then items and stable IDs. Map each PRD acceptance criterion to the items that cover it.
5. Describe observable behavior, including failure cases and integration. Keep internal tests in the technical strategy. State how to create and verify every prerequisite, including fixtures, seeds, or required credentials.
6. Use `node scripts/run-gates.mjs` as the gate entry point. It runs the gates declared for every package in `scaffold.config.json`; name each declared gate. For a foundation feature, use [stack-setup](../stack-setup/SKILL.md) to settle the stack and specify its environment, test, and gate commands. Until they exist, record them as a missing prerequisite.
7. Run [contract-critic](../contract-critic/SKILL.md) before handing off the contract. Check consistency across the PRD, dependencies, files, plan, and contract. Return the three paths and any outstanding decisions. Leave `done` for evaluation.

For batch requests, process foundations sequentially. Generate documents in parallel only when the user authorizes that mode. Specifying one feature grants no authority to execute others.
