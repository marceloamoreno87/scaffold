---
name: evaluate-skill
description: Evaluate how a skill or prompt changes agent decisions and deliverables on realistic tasks, including comparisons between versions.
---

# Evaluate skill behavior

1. Identify the decision you want to improve and what would demonstrate improvement in the output. For a review skill, check whether the agent finds the introduced defect, demonstrates it, and preserves the files. Set the criteria before reading the responses.
2. Prepare a natural request with the inputs a user would have. Include a case where the skill should apply. For routing changes, add a similar case where another approach fits. Keep the expected result separate from the materials given to the agent. To test discovery, present only the request. To test the procedure, invoke the skill explicitly.
3. When comparing versions, use the same inputs, permissions, and model configuration. Use separate checkouts and contexts so neither run sees the other's result. Independent sessions or delegation require authorization within the task. If only existing outputs are available, evaluate those artifacts and record how they were obtained. Identify any simulation conducted by the author.
4. Give the outputs neutral labels and judge them against the preset criteria before revealing the versions. Rerun the decisive commands or inspect the resulting files. Check for unintended effects, such as editing a project during a request for an explanation. If rounds produce different results, report the variation.

For each case, report the expected decision, the observed decision, and the evidence. Identify ties, regressions, and limitations. A run of one version demonstrates its behavior on that case. A claim of improvement requires a comparison. Frontmatter and link checks can supplement the exercise.
