# Small pull requests

Choose one observable outcome and one way to verify it before editing.
Keep its tests and essential documentation with the implementation.
Separate unrelated cleanup, formatting and dependency upgrades.
Split larger features into compatible increments. Deliver a backward-compatible
reader before changing writers, then remove the old format after migration.
Each intermediate state must work and be independently reviewable.

Run the following after committing, against the actual target of the PR.

    node scripts/check-pr-size.mjs --base origin/main

The default budget is 200 added plus deleted lines across at most eight files.
Renames count as removal and addition. Binary diffs require separate review.
Use --max-lines and --max-files for local experiments. Change CI budgets
only through a reviewed policy change. Never split tests away to meet a limit.

Install the script on the target branch before enabling the workflow.
Protect this workflow and the checker with code-owner review. Make the size
check required only after agreeing on an exception process for indivisible
changes and binary assets. A failing check alone does not prevent merging.
Reviewers still verify scope, contract evidence and reversibility.
