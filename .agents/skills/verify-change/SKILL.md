---
name: verify-change
description: Reproduce a defect, check compatibility with existing consumers, or measure a performance regression using evidence from execution.
---

# Verify a change

Choose the question the run needs to answer. A diagnostic request ends with what you observed and which explanations still fit the symptom. When the request includes a fix, use the same input before and after the edit.

## When does the defect occur?

Start with the affected operation. Record the input, initial state, expected result, and observed result. For an intermittent failure, also record the event sequence or frequency. Choose an observation that distinguishes the plausible causes. For example, if a retry creates a duplicate record, check the persisted state after the second call even if both calls return success.

Once you can reproduce the problem, keep the smallest regression test that fails for the observed reason. After the fix, repeat the operation through the interface where the defect appeared. If you can reproduce it only in an isolated component, limit the conclusion to that component and identify the condition still to be tested.

## Who relies on the current behavior?

Trace the changed value to its readers. Look for consumers beyond direct calls, such as records written by older versions, keys in configuration files, or scripts that parse CLI output. Select the consumers that actually exist in the project.

State a testable compatibility claim. For example, “a file exported by the previous version still opens.” Capture a representative input and exercise the consumer with it. For refactoring, compare outputs and observable effects before and after the change. For an intentional contract change, use the new expected result and check the consumers that need to migrate.

## Does the same work run faster?

Measure the operation that matters to the user. Record the metric, unit, workload, version, and conditions that affect cost, such as a warm or cold cache. Before comparing times, check the amount processed, errors, and output content. An export that skips rows invalidates the comparison.

Use a profile to locate the cost. Compare versions with the same workload and configuration, repeat runs to estimate variation, and report the before and after values. If the ranges overlap or a comparable baseline is missing, report the uncertainty and what you could measure.

Provide a command or journey someone else can repeat, the decisive observation, and the limits of the conclusion. For a feature, link the evidence to the corresponding item in the workflow's existing report.
