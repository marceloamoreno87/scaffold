---
name: review-diff
description: Review a diff, branch, or PR for regressions introduced by the change and ground each finding in behavior visible to a consumer.
---

# Review a diff

1. Identify the base and proposed revision the user wants to compare. For local changes, include the index, working tree, and relevant new files. For a branch, compare from its merge base with the specified base branch. Read the request or contract to identify intended changes.
2. Trace each relevant change to its consumer. Look for an input, previously stored value, or sequence of events that would produce an incorrect result. Check that the path is reachable and that tests actually exercise the case.
3. Try the smallest counterexample through the public interface. If the origin of a problem is unclear, use the same input on the base and proposed versions in isolated copies. Preserve local work. A preexisting defect is a finding about this diff only if the change makes it worse or makes it reachable.
4. For each finding, give a severity based on impact, the changed file and line, the triggering condition, and the consequence. For an executed check, include the command and expected and observed results. For code evidence, cite the full execution path that demonstrates the error. Report an unproven hypothesis as a question or test gap.

Lead with findings that affect the decision about the change. If none hold up, state the review scope and what you checked. A review request ends with the findings. To reproduce an intermittent case or check an older consumer, consult [verify-change](../verify-change/SKILL.md).
