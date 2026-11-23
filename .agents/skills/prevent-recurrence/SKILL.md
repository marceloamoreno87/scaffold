---
name: prevent-recurrence
description: Investigate recurring development errors and encode the correction in the appropriate code, type, test, or gate.
---

# Prevent a recurring error

Gather concrete examples from the tests, diffs, reports, or corrections the user identified. Find the common condition and a similar valid case. If the examples have different causes, address each in its own context.

Trace the path where the error enters. When two sources must agree, check whether one can be derived from the other. If the problem is an invalid combination of states, examine the data model. For a static convention, look for an existing checker. For an observable effect, use a test at the boundary that exposes it. Choose the smallest intervention that covers the confirmed examples and preserves the valid case.

For a diagnostic request, report the examples, cause, proposed intervention, and how to verify it. When the request includes a fix, exercise the invalid case and valid control with disposable data through the project's normal command. Show that the check catches the error for the expected reason and accepts the control. If a decision still needs human judgment, state which part a tool can verify.
