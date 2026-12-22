# Scaffold development guide

The harness helps you answer three questions when developing with your agent. **What did we agree to deliver?** The PRD and the contract record that agreement. **What changed?** The implementation and its report show the changes. **What proves that it works?** The evaluator runs the agreed operations and records what happened in each case.

Start from [AGENTS.md](../AGENTS.md) in any IDE or CLI. The template includes
CLAUDE.md, GEMINI.md and .agents/rules/scaffold.md as short pointers. Explicitly
attach AGENTS.md if the active client does not load the pointer. Keep the
distribution metadata under .codex/ for harness validation. The shared checks
run without an agent binary. Use provider-specific adapters only when selected.

Choose the walkthrough that matches your starting point.

| Your starting point | Start here | What you will have at the end |
|---|---|---|
| I have an idea and a new directory | [New project](#new-project) | A running ticket desk with ticket lookup and closure |
| I have an application with users, data, or automation | [Existing project](#existing-project) | Three CLI enhancements with evidence that existing scripts still work |
| We want to add or change a requirement | [When to use the PRD writer](#when-to-use-the-prd-writer) | An updated product agreement and a clear next step for the affected feature |
| Implementation is finished and I need to decide whether to accept it | [Check the delivery](#check-the-delivery) | A decision supported by contract items and gate results |
| I want to choose a skill or investigate a specific issue | [Shortcuts by task](#shortcuts-by-task) | An investigation, review, or fix scoped to the request |

**How to use the examples.** Run Bash blocks in a terminal at the indicated project root. Send plain-text blocks to your agent with the **target project** open. A name such as `$stack-setup` refers to `.agents/skills/stack-setup/SKILL.md`. If your tool does not support that shortcut, ask it to read the file and follow the procedure. You can also describe your task in ordinary language. The products, IDs, and expected outcomes in this guide are examples. Use the feature IDs the agent records in your PRD.

**Four terms used in both walkthroughs**

- A **PRD** (product requirements document) records who the product is for, what it should deliver, and how you will recognize an acceptable result.
- A **feature** is a deliverable with a stable ID such as `F02`. The **foundation** is the deliverable that makes the project ready to run and verify later features.
- A **contract** describes situations someone can exercise to decide whether the feature meets the agreement.
- A **gate** is a required check, such as a test command specified in the contract. A failing gate blocks evaluation.

## When to use the PRD writer

Use `$prd-writer` at kickoff to record the requirements you know. Use it again whenever the team adds or withdraws a feature, changes what counts as success, or revises a dependency or priority. You can define one feature now and add the next one later.

The delivery cycle updates `docs/prd_progress.json` as work moves through implementation and evaluation. For example, a clean, complete evaluation marks the feature `done` and records its report. Updating `docs/PRD.md` requires a request to revise the requirements. When you make that request, the PRD writer also aligns the affected progress entries and preserves their IDs and history.

| What happened in the ticket desk project? | What to do next |
|---|---|
| F01 passed evaluation. F02 is already in the PRD and its requirements still hold. | Go straight to `$spec-writer F02`. If its spec, plan, and contract are already current, proceed to implementation. |
| While planning F03, the team decided that closing a ticket requires a reason. | Ask `$prd-writer Update F03 so a representative must give a reason to close a ticket.` Then use `$spec-writer F03` to align the spec, plan, and contract before implementation. |
| After F03 shipped, the team agreed to support reopening closed tickets. | Ask `$prd-writer Add reopening a closed ticket as the next feature. Preserve the delivered F03 history.` Then specify the newly assigned ID. |
| The contract already says closure preserves the ticket number, but evaluation shows the number changed. | Keep the agreed criterion. Use the failed item and its report to fix the implementation, then evaluate again. |

## When to request a diff review

Ask two questions before choosing the workflow.

1. **What should this feature do?** The evaluator runs the contract and records whether each acceptance criterion passed. Every feature in these walkthroughs gets a full evaluation.
2. **Who already relies on something this change touches?** Look for a startup script, another feature, stored records, or an external consumer. If you can name one, give `$review-diff` the feature baseline, that consumer, and a representative input. A first feature may already change a harness script that developers use. By the third feature, the data written by the second may be your most important compatibility case.

`$implement-and-evaluate` implements, evaluates, and runs correction cycles. **It does not automatically call `$review-diff`.** A small, isolated first feature can use the standard cycle. When you want review before acceptance, send three requests in order: `$implement-feature`, `$review-diff`, then `$evaluator`. Between review and evaluation, request fixes for confirmed findings and rerun the examples that exposed them. Evaluate the version you intend to integrate.

For a branch, identify the base revision before starting the feature. For uncommitted work, identify the files and working changes that belong to the feature, including new files. On the very first feature, a copy of the original scaffold can serve as the comparison if there is no earlier product revision.

## New project

We will build a ticket desk for a support team. A support representative needs to open a ticket and look it up later. The representative will also need to close a resolved ticket without losing its history. Plan three sequential features.

| Feature | Depends on | Acceptance example | Diff review decision |
|---|---|---|---|
| F01 · Runnable foundation | Fresh scaffold | Start the services, query backend health, and open the home page. | Use the standard cycle if the supplied environment scripts stay intact. Review changes to those scripts if integration requires editing them. |
| F02 · Open and look up tickets | F01 | A ticket survives a reload and a blank title creates no record. | Review the new migration and route registration for their effect on F01 startup and health. |
| F03 · Close a ticket | F02 | Close a ticket created under F02 and retrieve it by its original number. | Review the status migration against actual F02-shaped records. An empty database cannot demonstrate that upgrade. |

### 1. Prepare your working directory

If you already have a dedicated copy of the scaffold for your product, skip straight to the verification commands below. If you are at the root of this **template** and want to keep it for other projects, the example creates a sibling directory, copies the local distribution and skills, and starts a separate Git history. Choose a directory name that does not already exist.

```bash
(
  set -e
  destination=../support-desk
  mkdir "$destination"
  mkdir "$destination/.codex"
  cp -R .agents .playwright docs scripts .gitignore AGENTS.md CLAUDE.md GEMINI.md README.md plugins.md "$destination/"
  cp -R .codex/agents .codex/config.toml .codex/harness-sources.json "$destination/.codex/"
  git -C "$destination" init
)
```

Once the copy succeeds, open a terminal in the new directory and check the setup.

```bash
node scripts/check-harness.mjs
node --test scripts/test/*.test.mjs
./scripts/init.sh
```

**What to expect.** Setup uses Node.js and Bash to check the local skills, references, and scripts. The tests exercise the harness. If the application does not exist yet, the last command reports that the harness is ready and the application foundation still needs to be created. That is the expected result at this stage. Open your agent in the same directory. Project skills live in `.agents/skills/`.

### 2. Turn the idea into three deliverables

Paste this request into your agent. It identifies the user, the action they need to take, and a condition for success.

```text
$prd-writer Let's build a ticket desk for an internal support team.
A representative enters a title and a description, receives a ticket number,
and can look up that ticket by number after reloading the page.
Reject blank titles. Leave notifications and attachments for later.
Plan F01 for the runnable foundation, F02 for opening and looking up tickets,
and F03 for closing them. In F03, existing tickets start open and keep their number,
title, and description when closed. Closing an already closed ticket leaves it closed.
F02 depends on F01, and F03 depends on F02. Record acceptance criteria and open decisions.
```

**Inspect the result.** In `docs/PRD.md`, find the criterion that describes what happens when the title is blank. In `docs/prd_progress.json`, check all three IDs, both dependencies, and the initial `pending` status. Resolve ambiguous requirements now. For example, decide whether a title containing only spaces counts as blank.

### 3. Choose the foundation and inspect the contract

Suppose the team has chosen TypeScript/Fastify, PostgreSQL/Prisma, and Next.js. This is a choice **for this example**. The scaffold includes a preset for this combination. For any other stack, `$stack-setup` uses its official generator and records the commands in `scaffold.config.json`. The rest of this guide stays the same.

Harness setup checks the local files. To run this foundation, the machine also needs npm, the application dependencies, and access to a development PostgreSQL instance. For the browser journey, check that `playwright-cli` and Chromium are available. Ask the agent which command it used to verify each prerequisite. See [Environment and gates](harness.md#environment-and-gates).

```text
$spec-writer F01. The team chose TypeScript/Fastify, PostgreSQL/Prisma, and Next.js.
A new team member should be able to prepare the environment in a fresh copy, start
the application, check backend health, and open the home page. Specify how to observe
each result and how to stop the services. Preserve the harness when integrating the templates.
```

The agent creates a directory such as `docs/F01-foundation/`. Read the three files with different questions in mind.

| File | Question to ask while reading | Example for F01 |
|---|---|---|
| `spec.md` | Which decisions and constraints must the implementer respect? | Where do the frontend, backend, and database configuration belong? |
| `plan.md` | What is the implementation order, and how will we know each phase has finished? | Prepare the database before exercising the backend that depends on it. |
| `contract.md` | What operation can someone repeat to accept or reject the deliverable? | With the services ready, query backend health and observe the specified response. |

Read **Prerequisites** to see which data, tools, and services you will need. In the **Coverage Manifest**, pick a PRD criterion and follow the referenced ID to a contract item. Read the item as a sentence. **Given** an initial state, **when** I take an action, **then** I observe an effect. If you and the agent expect different effects, resolve that before implementation.

### 4. F01 · Run and accept the foundation

```text
$implement-and-evaluate F01. Implement the plan, evaluate the whole contract,
and fix any failures you can reproduce. At the end, show me the report, the gate
results, and the commands I can use to open the application locally.
```

The cycle implements and evaluates the feature, then fixes and reevaluates as needed. The default allows up to three fix cycles after the initial implementation. During foundation setup, the agent generates the application scaffold in a temporary directory and integrates the necessary files into the project. Open the resulting report. **Move on to F02 when F01 is `done`** and its full contract has passed. If something is pending, use the [results table](#check-the-delivery).

To see the application yourself, run `./scripts/init.sh` at the root of your copy and use the URLs it prints. Ports depend on the branch and on local availability. When you finish, run `./scripts/stop.sh`.

### 5. F02 · Open and look up tickets

The foundation now works and you know what the representative should be able to do. Send the specification request first.

```text
$spec-writer F02. Specify how to open a ticket and look it up by ticket number after
reloading the page. Include a title containing only spaces. The representative should
see a validation message and the application must leave the ticket count unchanged.
Define the test data and how to verify these results.
```

**Check a concrete case.** For input `"   "`, displaying a message proves only one part of the requirement. The business rule also requires the ticket count to stay the same. Find where the contract verifies each effect.

If the visual design is still open, use `$design-system` for shared components and tokens, `$screen-prototype` to walk through the journey with simulated data, and `$frontend-ui-design` to review the screens. For a product with an established design, start from its existing components. Use the real application to prove persistence across reloads. [Design and prototyping guide](design-workflow.md)

Here the first product journey changes shared startup behavior: the backend must now apply a migration and register ticket routes. Send each line as a separate request, in order.

```text
$implement-feature F02. Implement the agreed ticket journey and prepare the test data.
```

```text
$review-diff Compare F02 with the accepted F01 foundation. Start a fresh development
database, apply the new migration, and check the original health route and home page.
Show which change explains any difference.
```

```text
$evaluator F02. Run the full contract. In the browser, open a ticket and look it up
after reload. Show the ticket number and the evidence for the rejected blank title.
```

**Before F03:** read the clean F02 evaluation, then use the F02 application to create a disposable ticket. Record its ticket number, title, and description and keep that database or a restorable fixture for the upgrade test. Use a disposable copy when running migrations.

### 6. F03 · Close a ticket created under F02

A fresh-install test could pass even if the migration makes older tickets disappear from lookup. Start the spec with the ticket you just saved.

```text
$spec-writer F03. Specify the upgrade from F02 and the close-ticket action. An existing
ticket must initially appear open. Closing it twice must leave one closed ticket,
retrievable after reload with its original number, title, and description.
```

Once you agree on the contract, send the following requests one at a time.

```text
$implement-feature F03. Implement the migration and close action. Provide a repeatable
way to prepare an F02 record and upgrade a disposable copy.
```

```text
$review-diff Compare F03 with accepted F02. Run the upgrade against the saved F02
record and look it up by its old number. Also open a new ticket to check that F02
callers can still submit the same title and description.
```

```text
$evaluator F03. Run every contract item and gate. Record the same ticket before the
upgrade, after closing, and after a second close and reload.
```

**Finish the walkthrough.** Check the three feature entries and their evaluation reports. The F03 evidence should let you follow one ticket across both versions. That is the point at which this once-new project has demonstrated compatibility with its own earlier release.

## Existing project

Imagine a statement-processing CLI that takes a JSON file path and totals the units in its rows. Existing automations depend on its output. Suppose F01–F06 already exist in the PRD. The team wants three enhancements. Start by discovering how consumers use the released CLI today.

| Feature | Baseline for this example | Acceptance example | What the diff review should protect |
|---|---|---|---|
| F07 · Read from standard input (`stdin`) | Released file-based CLI | The same statement yields the same total from a file or stdin. | Scheduled jobs that pass a file path and parse stdout. |
| F08 · Optional JSON output | Accepted F07 | `--format json` returns a numeric `total` for either input source. | Scripts that omit the flag still receive the original plain-text output. |
| F09 · Write the report to a file | Accepted F08 | `--output PATH` writes the selected format and leaves stdout empty on success. | Existing pipelines and previously written reports, including on input errors. |

The three features are sequential in this example. F08 covers both F07 input paths, and F09 supports both F08 output formats. Use your project's actual IDs and dependency graph.

### 1. Integrate the harness into the existing project

Work in an isolated branch or worktree. Record the existing test baseline first.
Compare instruction files, workspace rules, scripts and CI by path. Merge links
into existing files where appropriate. Never copy the template over the project
root or replace its PRD, configuration, CI or history. When a skill or script
collides, resolve the overlap before enabling it. Verify the native suite again
and compare the result with the baseline.

Open your agent at the application root. If the harness is already integrated, continue to the next step. Otherwise, provide the actual path to a scaffold copy. Start with a plain-language request because the template's skills might not yet be in the project's catalog.

```text
I want to use the harness from /path/to/scaffold in this project.
Check the Git working tree, local instructions, existing PRD if any, and the commands
the team already uses. Integrate the distribution's skills, references, and checks.
Reconcile files with the same name while preserving our rules, history, and scripts.
Adapt the environment and test paths to our actual layout. Keep the application on its current stack.
Show what was integrated, which commands you ran, and what remains pending.
```

**Check the integration.** Review overlaps in `AGENTS.md`, `.agents/`, `.codex/`, `docs/`, and `scripts/` across both sources. Preserve existing IDs and evaluation records. Run `node scripts/check-harness.mjs` in the integrated distribution and run the product's native tests. Record the result of each separately. If newly copied skills are missing from the current session, reopen your agent at the target project's root.

Use `$stack-setup` to detect the stack and write `scaffold.config.json` with the commands the project already uses. It supports single packages, monorepos, libraries, and CLIs. Record any unmet prerequisites and existing failures.

### 2. Capture the current behavior

Send these messages in sequence. Use the first answer to narrow the scope of the second.

```text
$project-analyzer how does the total command read a file and write its result?
Trace one example from input to output and identify who consumes the result.
```

```text
$map-verification Map file input for the statement CLI. In disposable files,
exercise one row with units set to zero and one row with units missing. Record
the working directory, actual command, input, stdout, and exit code so we can repeat
the check later. Identify the consumers we can verify locally.
```

Suppose the current version returns `0` for `[{"units":0}]` and `1` for `[{}]`. These numbers illustrate two distinct inputs, an explicit zero and a missing field. **Use the values you observe in your project**, and confirm which behaviors must be preserved. If the historical rationale matters, use `$project-analyzer why` and name the symbol or decision. Its answer should distinguish the historical record from inference.

### 3. Record the three enhancements and specify F07

```text
$prd-writer Preserve existing IDs and plan the next three features in order:
read the same JSON from stdin; add opt-in JSON output; then write the chosen format
to a file on request. Preserve default file input and stdout behavior for scripts.
For the file feature, invalid input must leave any existing destination untouched.
Use the journey map as the compatibility baseline.
```

Use F07, F08, and F09 below only if they match the IDs from your PRD. Specify one feature at a time, starting with stdin.

```text
$spec-writer F07. Cover file input and stdin. Use inputs from the journey map to
compare values and exit codes through both paths. Describe how to prepare the test
data and include the CLI's native tests in the applicable gates.
```

**Inspect the contract.** The same statement should produce the same total through both paths. A test using only positive quantities would miss a regression that turns zero into one unit. If an external consumer is unavailable, record the limit of what local execution can prove.

Follow a requirement through to a report in this example. The IDs and observation are illustrative.

| PRD requirement | Contract item | Observation in a defective version |
|---|---|---|
| “File input preserves zero units.” | `CLI-TOTAL-01` · Given a file containing `[{"units":0}]`, when the CLI processes it, then it prints `0` and exits with code `0`. | Printed `1` and exited with code `0`. Item `FAIL` because the output was incorrect. |

### 4. F07 · Implement, review, and accept stdin

Here it helps to separate implementation and evaluation so you can review compatibility between the two. Send each block as a separate message.

```text
$implement-feature F07. Implement the plan and retain regression coverage for
an explicit zero and a missing field. Record the commands in impl-report.md.
```

```text
$review-diff Review the local F07 changes. Compare the previous and proposed versions
using the same inputs. Look for regressions affecting consumers of file-based output.
```

If the review demonstrates that a file that used to produce `0` now produces `1`, request a fix and a repeat of the same case at the actual CLI boundary. Use `$verify-change` if you need to isolate the defect. Once the diff has been reviewed, request a complete evaluation.

```text
$evaluator F07. Run the full CLI contract using the declared data. Record the expected
and observed results, output, and exit code for the compatibility items.
```

Before moving on, check that F07's report demonstrates both input paths. Keep a sample statement, the exact plain-text stdout (including the trailing newline, if present), and the exit code from the accepted version. Those are the controls for F08.

### 5. F08 · Add optional JSON output

For the sample `[{"units":0},{}]`, the example baseline totals one unit. A script that reads a plain number should keep working when it omits the format flag. Send these messages in order, inspecting the contract before implementation.

```text
$spec-writer F08. Specify --format json for file input and stdin. The sample should
produce a JSON object with a numeric total of 1. Omitting the flag must preserve
the exact F07 stdout and exit code.
```

```text
$implement-feature F08. Add the formatter and tests for both input paths and formats.
```

```text
$review-diff Compare F08 with F07. Replay the saved input through an existing
plain-text consumer. Compare default stdout byte for byte, including the newline.
```

```text
$evaluator F08. Run the full contract and gates. Parse the opt-in JSON to verify
the total is a number and attach the default-output compatibility result.
```

### 6. F09 · Write the chosen report format to a file

This feature introduces a different risk: opening the destination too early could truncate yesterday's report before the CLI discovers that today's input is invalid. Prepare a disposable destination containing a known marker.

```text
$spec-writer F09. Specify --output PATH for plain text and JSON. On success the file
contains the chosen format and stdout is empty. With invalid JSON input, return a
nonzero exit code and preserve the existing destination bytes. Keep the behavior
of commands that omit --output.
```

```text
$implement-feature F09. Implement the output option and use a disposable directory
for file-write and failure tests.
```

```text
$review-diff Compare F09 with F08. Try invalid input with a prefilled destination
and compare its contents before and after. Replay an F08 stdout pipeline without
--output to check that redirecting output is still opt-in.
```

```text
$evaluator F09. Run the full contract and gates. Report destination contents, stdout,
and exit code for success and invalid input, plus the existing pipeline result.
```

**Finish the walkthrough.** Check the reports for the file and stdin paths in F07, the default and JSON formats in F08, and file preservation in F09. Address any contract failure using the correction workflow below. After a clean evaluation, request the Git action you want. For a local commit, for example: “Commit the evaluated F09 changes and their reports. Leave the push to me.”

## Check the delivery

Open the `docs/FXX-slug/` directory identified by the agent. The implementation report, `impl-report.md`, explains what was implemented and tested. The `eval-report-<timestamp>.md` file records a verdict per item. In the full cycle, `orchestration-<timestamp>.md` also tracks fix attempts. In progress tracking, `implemented` means **ready for evaluation**. For `done`, inspect the report linked by `report_path`, the `clean` verdict, the gates, and coverage of all criteria.

| Report result | Meaning | Next action |
|---|---|---|
| `PASS` | Execution produced the expected result for that item. | Trace the evidence to the PRD criterion and check the remaining items. |
| `FAIL` | The operation ran and its result differed from the contract. | Give `$fix-runner` the report path, failing item ID, and cycle number. Then request another full evaluation. |
| `BLOCKED` | A prerequisite or gate prevented execution. | Resolve the recorded blocker, such as an unavailable service or missing migration, and reevaluate. |
| `MANUAL` | The criterion needs human judgment. | Perform the indicated inspection and record the decision. If the criterion needs an observable definition, agree on it explicitly and reevaluate. |
| `SKIPPED` | The item was excluded from the run, for example by a filter. | Use the result for diagnosis and exercise the entire contract to finish. |

For example, after a failure, replace the bracketed fields with the values in the actual report.

```text
$fix-runner Use the report at [path] and fix item [ID], cycle 1.
Reproduce the error with the recorded input and repeat the command after the fix.
```

Next, request `$evaluator F07` to evaluate the whole feature. For a quick diagnosis of failures from the last run, use `$evaluator F07 only failed-last-run`. That partial run leaves other items pending. Use `node scripts/check-harness.mjs` to check consistency between progress and the report header. The evaluator's recorded execution provides the functional evidence.

## Shortcuts by task

**What do I actually type?** For a new product, start with `$prd-writer`. For a change to an unfamiliar system, start with `$project-analyzer how` and use `$map-verification` if you need a baseline. Once the PRD identifies the feature, use `$spec-writer F02`. With the contract ready, `$implement-and-evaluate F02` runs the delivery cycle. Substitute your feature ID.

Use the examples below as a menu. Pick the row that matches the decision in front of you and send its prompt to your agent. Replace bracketed values with real paths, IDs, or revisions from your checkout. The last column tells you what to inspect before taking the next step.

| What do you need to decide? | Jump to the examples |
|---|---|
| How does the existing system behave? | [Project analysis and verification maps](#understand-the-project-and-agree-on-the-work) |
| What should we build and accept? | [Requirements and contracts](#define-or-revise-the-work) |
| How do we explain our technical choices? | [Guidelines, ADRs, and diagrams](#document-architecture-and-decisions) |
| How should a screen work and look? | [Design, prototypes, and browser checks](#design-and-exercise-an-interface) |
| How should we implement this feature and review its impact? | [Implementation and diff review](#deliver-and-review-a-feature) |
| How do we accept a feature, diagnose a failed item, or resume? | [Evaluation and correction](#evaluate-and-correct-a-feature) |
| Can independent features run together? | [Parallel waves](#run-independent-features-in-parallel) |
| Is this a defect, a repeat mistake, or a problem with the agent instructions? | [Diagnosis and harness improvement](#investigate-a-problem-or-improve-the-harness) |

### Understand the project and agree on the work

| Use case | Prompt to send | What to inspect |
|---|---|---|
| Onboard to an unfamiliar codebase | `$project-analyzer architecture. Map the statement CLI, from its entry points to parsing, calculation, and output. Cite the files behind each boundary.` | The architecture report shows where a change could affect other components. |
| Decide where one change belongs | `$project-analyzer component. Inspect the statement parser, its callers, error handling, and tests before we add stdin.` | A focused account of what the parser owns and what callers assume. |
| Audit dependencies before extending a tool | `$project-analyzer dependencies. Audit the CLI dependencies and identify which are involved in reading and validating a statement.` | An inventory with evidence for each reported issue. Dependency updates require a separate request. |
| Explain a result to a maintainer | `$project-analyzer how. Trace a row with zero units from file input to stdout. Where is the default quantity applied?` | The path through the active code and the result for the sample input. |
| Recover the reason for a rule | `$project-analyzer why. Find the origin of the default for a missing units field. Check history and decision records.` | A cited decision, or an explicit indication that the rationale is inferred or unknown. |
| Establish a baseline before F07 | `$map-verification Map the released CLI journeys for zero units, missing units, and invalid JSON. Use disposable files and record stdout, stderr, and exit codes.` | A repeatable command, input, expected result, and observation for each journey. |
| Refresh coverage after a change | `$map-verification Update the existing CLI map after F08. Rerun file and stdin cases in both output formats and flag any differences from the contract.` | A map distinguishing observed, divergent, blocked, and unverified journeys. A blocked row names its missing prerequisite. |

### Define or revise the work

| Use case | Prompt to send | What to inspect |
|---|---|---|
| Turn a product idea into features | `$prd-writer Define a ticket desk in three deliveries: runnable foundation, ticket creation and lookup, then closure. Identify what each delivery needs from the previous one.` | In `docs/PRD.md`, each feature has an ID, a user outcome, dependencies, and acceptance criteria. The IDs match `docs/prd_progress.json`. |
| Extend a live product | `$prd-writer Add stdin, optional JSON output, and file output to the existing CLI roadmap. Preserve the IDs and history of F01 through F06.` | New entries start pending. Acceptance criteria name the existing callers and outputs to preserve. |
| Change an agreed requirement | `$prd-writer We now require closure to preserve the original ticket number. Update F03 and identify affected acceptance criteria and dependencies.` | The revised PRD retains F03's identity. Use its revised criteria when updating the feature specification. |
| Withdraw a planned feature | `$prd-writer We are withdrawing the pending F09 file-output feature. Record that decision and check which planned features depend on it.` | The withdrawn ID remains in progress as `removed`. Treat this row as an alternative to delivering F09 in the walkthrough. |
| Specify a foundation | `$spec-writer F01. Specify the startup command, health response, home page, and how to prepare a clean development environment.` | In the feature directory, `spec.md` defines scope, `plan.md` orders the work, and `contract.md` explains how to observe success and failure. |
| Specify a user-facing change | `$spec-writer F02. Link the form and its blank-title state to acceptance items. Specify how a representative can retrieve a saved ticket after reload.` | The contract maps PRD criteria to stable item IDs and describes the required data, actions, and visible outcomes. |
| Specify a change that must read old data | `$spec-writer F03. Specify the upgrade from F02 with a disposable ticket created by F02. Include how to restore the fixture and verify the original number after closure.` | A reproducible prerequisite and an upgrade item that actually exercises the older record. |
| Prepare several approved features | `$spec-writer Prepare F07, F08, and F09 in dependency order. Use F07's input paths in F08 and F08's output formats in F09.` | A separate spec, plan, and contract for each feature, with the shared inputs and outputs in agreement. |

### Document architecture and decisions

| Use case | Prompt to send | What to inspect |
|---|---|---|
| Give contributors stack-specific conventions | `$development-guidelines TypeScript --orm=prisma --web=fastify --testing=vitest. Document how the ticket API validates requests and how to run its tests.` | Guidelines grounded in the selected stack, with checked examples and sources. Use the libraries your project actually chose. |
| Update conventions after a stack change | `$development-guidelines TypeScript. Revise the testing section to match the runner and scripts now in the backend package. Preserve unrelated conventions.` | The documented test command works with the project's declared dependencies. |
| Find modules worth examining for decisions | `$adrs-management map --project-dir=apps/backend` | Start with `docs/adrs/mapping.md`. Copy a real module ID from the map into the next request. |
| Select candidate architecture decisions | `$adrs-management identify [module-ID]` | Candidate decisions grouped by priority, with evidence and existing records checked for duplicates. |
| Draft a decision from a candidate | `$adrs-management generate [module-ID]` | A draft with context, alternatives, consequences, and decision status. Missing essential input is flagged for the decision owner. |
| Preview relationships between decisions | `$adrs-management link --report-only` | A report of potential links you can inspect before editing the records. |
| Link records or check existing links | `$adrs-management link [module-ID]` then `$adrs-management link --validate` | Related ADRs link back to one another and the validation report identifies broken or inconsistent links. |
| Explain system boundaries | `$diagrams-generator c4 [path-to-F01-spec.md] --no-images` | PlantUML source and linked analysis. Only levels supported by the foundation spec should appear. |
| Explain a sequence to a teammate | `$diagrams-generator mermaid [path-to-F02-spec.md]. Show ticket creation and lookup. Render the diagram if a local renderer is available.` | A readable sequence from the form to storage and back, with the source and actual rendering result. |

### Design and exercise an interface

| Use case | Prompt to send | What to inspect |
|---|---|---|
| Establish a visual language before building screens | `$design-system Create the ticket desk design for support representatives who use a keyboard throughout the day. Define form, button, focus, and validation states.` | The brief in `docs/design/MASTER.md`, semantic tokens in `tokens.json`, component contracts, and the rendered catalog. |
| Evolve a shared component | `$design-system Add a closed-ticket status to the existing catalog. Reuse the current tokens where possible and check contrast in each supported theme.` | The updated component, CSS built from the canonical tokens, and contrast observations. |
| Explore an interaction before a feature has an ID | `$screen-prototype Prototype lookup by ticket number with simulated data. Let me try a successful lookup and a missing ticket.` | An editable journey under `docs/design/prototypes/` with the simulated behavior identified. |
| Review a feature prototype and hand it to implementation | `$screen-prototype For F03, update the ticket detail prototype with a close action. Walk through success and failure, then link those states to tokens, components, and acceptance items.` | The navigable prototype in the feature directory, the journey outline, and the states the implementation must reproduce against the real API. |
| Verify the implemented journey | `$playwright-cli Exercise F02 in its own browser session. Create a ticket, reload, and look it up by the number the application returned. Capture the result.` | The actual number, page state after reload, and screenshot or snapshot. |
| Investigate a browser-only failure | `$playwright-cli Reproduce the missing confirmation on F03. Inspect the open dialog at a narrow viewport, try keyboard navigation, and capture console and network evidence for the failing action.` | The viewport, focused element, open dialog, and observations that distinguish a hidden confirmation from a failed request. |
| Critique the interface | `$frontend-ui-design Review the F02 form at phone and desktop widths. Score the design and show where focus, contrast, clipping, or layout affects task completion.` | Screenshots, measured contrast, criterion scores, and specific changes a designer can act on. |
| Compare with an approved reference | `$frontend-ui-design Compare the F02 error state with [reference-image-path] using the same data, theme, fonts, viewport, and scale. Identify differences by region.` | Paired screenshots and an account of where they differ. |
| Check an exact visual acceptance criterion | `$frontend-ui-design Compare the rendered form with [reference-image-path] at its original dimensions. The agreed tolerance is zero differing pixels. Report the count.` | A measured pixel difference at the agreed settings. Use this example only when exact matching is part of the agreement. |

### Deliver and review a feature

The standard cycle invokes implementation, evaluation, and targeted fixes for fixable failures. Request implementation separately when you want to inspect a diff before evaluating it.

| Use case | Prompt to send | What to inspect |
|---|---|---|
| Preview the backend foundation | `$clean-arch Show the foundation generator's dry run for the F01 stack. Explain which generated files we would need to integrate into this checkout.` | A generation plan you can compare with the existing harness files. |
| Assign backend responsibilities | `$clean-arch Trace F03's close-ticket operation. Identify where to validate input, enforce the ticket's closure rule, persist the change, and wire dependencies.` | A concrete path through the handler, entity, use case, repository, and composition root. |
| Refactor backend structure | `$clean-arch Move ticket lookup into the backend query layer. Preserve its HTTP response and run the project gates.` | The lookup still returns the agreed response and the structural checks have recorded results. |
| Implement a foundation for inspection | `$implement-feature F01. Generate the approved foundation in a temporary directory, integrate the needed files, and verify startup and backend health.` | The harness still starts, and `impl-report.md` records what was integrated and exercised. |
| Implement an ordinary feature before review | `$implement-feature F08. Implement the specified formatter. Exercise file and stdin input with default and JSON output, then hand off for review.` | The implementation report and an `implemented` entry ready for evaluation. |
| Run the complete feature cycle | `$implement-and-evaluate F02. Deliver the specified ticket creation and lookup journey.` | A journal, implementation report, and evaluation report. The default budget is three correction cycles after the initial implementation. |
| See the first verdict before authorizing corrections | `$implement-and-evaluate F03 no retries` | The journal and initial evaluation, including any failing item IDs. |
| Limit fixes and inspect each attempt | `$implement-and-evaluate F03 max 2 retries, pause between cycles` | The journal shows the budget, the evidence from each attempted fix, and where the run paused. |
| Resume from existing implementation | `$implement-and-evaluate F03. Resume evaluation of the current implementation and keep eval env so I can inspect the upgraded ticket after the final run.` | The new run starts at evaluation. The report identifies the retained environment and its cleanup command. |
| Review work before committing | `$review-diff Review local F07 changes against HEAD, including staged, unstaged, and relevant new files. Try the original file-based invocation with zero units.` | Findings name a changed line, a reachable input, and the consequence for an existing caller. |
| Review a feature branch against its base | `$review-diff Compare [F03-branch] with its merge base on [base-branch]. Exercise the migration on a disposable copy of an F02 ticket.` | Evidence shows whether the change introduced a regression for previously stored tickets. |
| Review a proposed PR | `$review-diff Review [PR-URL] against its target branch. Check whether a script that expects plain numeric stdout can still parse the result. Report findings.` | Findings or a summary of the inputs checked. Request a fix separately for confirmed findings. |

### Evaluate and correct a feature

| Use case | Prompt to send | What to inspect |
|---|---|---|
| Make the acceptance decision | `$evaluator F08. Run the full contract and gates. Record the result for each item and each acceptance criterion.` | `done` requires a complete, clean report and passing gates. |
| Isolate one surface or one assertion | `$evaluator F07 only CLI` or `$evaluator F07 only CLI-TOTAL-01` | A focused result for the selected surface or item. Use the ID from the actual contract. |
| Defer an unavailable surface during diagnosis | `$evaluator F02 skip UI` | The report identifies the skipped items. Run the full contract when the browser is available. |
| Inspect the first failure in place | `$evaluator F02 pause on first failure, keep env` | The triggering input, expected and observed results, and cleanup instructions for the retained environment. |
| Repair a failed contract item | `$fix-runner Use [evaluation-report-path] to fix CLI-TOTAL-01, cycle 1. Reproduce the zero-units failure, fix its cause, and rerun the same file input.` | The original sample exposes the defect before the fix and passes afterward. The contract and report history are preserved. |
| Investigate a failed correction | `$fix-runner Use [latest-report-path] for CLI-TOTAL-01, cycle 2. Check whether zero changes during parsing or formatting before trying another fix.` | An observation that tests the previous assumption and identifies what still needs correction. |
| Recheck the last failures | `$evaluator F07 only failed-last-run` then `$evaluator F07` | The first report helps diagnose the fix. Use the second, complete report for acceptance. |
| Recover from a blocker or manual item | `$evaluator F03. The missing F02 fixture is now restored. Rerun the full contract, link the upgrade evidence, and identify any criterion that still requires human judgment.` | The new report distinguishes executed checks from outstanding decisions. Follow the [delivery checklist](#check-the-delivery) for each verdict. |
| Resolve an integration conflict | `$fix-runner Resolve the formatter conflict in the F09 rebase already in progress. Preserve F08 default stdout and verify F09 file output.` | Both behaviors are exercised. The prompt assumes an active, authorized rebase. |

### Run independent features in parallel

F02 and F03 share ticket state, and F08 depends on F07's two input paths. Run those examples sequentially. For the examples below, imagine a later wave containing independent, already specified features. Substitute the IDs from your PRD. Each selected feature needs satisfied dependencies and a Git base that contains its specification, plan, and contract.

| Use case | Prompt to send | What to inspect |
|---|---|---|
| Run an entire eligible wave | `$implement-and-evaluate-tmux wave 2. Run the independent features in parallel using isolated worktrees and environments.` | One branch, environment, journal, and verdict per feature. The coordinator records the results in `wave-status.md`. |
| Select features or exclude one | `$implement-and-evaluate-tmux Run F10,F12 in parallel. Exclude F11 because its contract is still under discussion.` | Only the selected entries and their evidence appear in the consolidated results. |
| Watch workers in tmux | `$implement-and-evaluate-tmux Run F10,F12 in parallel using tmux. Report the dashboard location and preserve any failed worktree for inspection.` | The run directory, worker status, and logs. The ordinary parallel workflow can use native agents. |

### Investigate a problem or improve the harness

| Use case | Prompt to send | What to inspect |
|---|---|---|
| Reproduce a defect | `$verify-change Diagnose why F09 sometimes clears yesterday's report. Start with a disposable file containing known text, supply invalid input, and compare the bytes afterward.` | Exact inputs, command, exit code, and destination contents before and after. |
| Investigate an intermittent failure | `$verify-change A ticket lookup sometimes fails just after creation. Record the create response, ticket number, lookup timing, and stored state for successful and failing runs.` | The sequence or frequency that triggers the failure, and which explanations fit the observations. |
| Verify backward compatibility | `$verify-change Run the F07 plain-text consumer against F08 with the same statement and no format flag. Compare stdout bytes and exit codes.` | A compatibility claim tested through the existing consumer. |
| Check a refactor or an intentional migration | `$verify-change Compare the old and refactored formatter on the same statements. For consumers migrating to JSON, also parse the new output and check that total is numeric.` | Evidence for unchanged behavior and a separate check for callers adopting the new contract. |
| Measure a performance claim | `$verify-change Compare the released CLI with this branch on the same large statement. Verify equal totals and row counts, repeat the timing runs, and profile the slow step.` | Times with units, workload, variation, and output checks. An inconclusive comparison should explain the uncertainty. |
| Understand a recurring mistake | `$prevent-recurrence Investigate the zero-versus-missing failures in file and stdin processing. Trace both examples and propose the smallest check that distinguishes them.` | A common cause if one exists, a valid control, and a way to verify the proposed intervention. |
| Prevent a confirmed recurrence | `$prevent-recurrence Fix the confirmed defaulting mistake in both input paths. Exercise explicit zero and a missing field through the CLI, and keep the regression cases.` | The check catches the original error and accepts the valid case on both paths. |
| Test a skill's procedure | `$evaluate-skill Evaluate an explicit review-diff invocation on a CLI change with a known stdout regression. Judge whether the review demonstrates the failure and preserves the checkout.` | Preset criteria, observed decisions, and evidence for this case. |
| Test whether the agent selects the right skill | `$evaluate-skill Test discovery with two natural requests: explain how stdout is produced, and review a change that breaks stdout. Keep skill names and expected choices out of the test requests.` | A routing result for each request, including the near-miss where a different skill fits. |
| Compare two versions of a skill | `$evaluate-skill Compare [previous-skill-path] and [revised-skill-path] in separate sessions on the same CLI diff. Hold inputs, permissions, and model configuration constant and judge anonymized outputs.` | A side-by-side result grounded in the same criteria, including ties or regressions. |
| Evaluate existing agent outputs | `$evaluate-skill Assess [first-review-path] and [second-review-path] against the known F07 case. Use the saved outputs and state what you can verify about how they were produced.` | An assessment with provenance and limitations when a controlled rerun is unavailable. |

**Resume tomorrow.** Ask your agent, “Check the PRD, progress, this feature's latest report, and the Git working tree. Identify the last verified item and continue from the first outstanding item.” If the team uses ai-memory and there is a handoff, request it along with these checks. Current files and decisions in the conversation determine scope.

## Command reference

Run commands at the project root. For an existing project, consult the adaptations recorded during integration.

| Command | When to use it and what to expect |
|---|---|
| `node scripts/check-harness.mjs` | After copying or integrating the harness. Validates local resources using Node.js and Bash. |
| `node --test scripts/test/*.test.mjs` | Runs the harness tests. The project and feature contract define the product tests. |
| `./scripts/init.sh` | Before working with the application. Runs the declared setup, starts the services, and prints local URLs. |
| `node scripts/project.mjs test` | Runs the application tests. Add a kind such as `unit`, or `file <path>`. |
| `node scripts/project.mjs verify` | After changing `scaffold.config.json`. Proves that the declared tests and gates work. |
| `node scripts/run-gates.mjs` | Runs every declared quality gate. Before stack setup, exit code 64 indicates missing prerequisites. |
| `node scripts/check-harness.mjs` | Checks the structure, references, and progress records, including entries marked `done`. |
| `./scripts/stop.sh` | After working with the local application. `--clean` also runs the declared clean steps, which may remove the branch development data. Reserve this option for disposable data whose removal is authorized. |

For ports, migrations, worktrees, and statuses, consult the [operations reference](harness.md). For other skills, see the [design guide](design-workflow.md), [architecture procedures](../plugins.md), and [pstack examples](pstack.md). Project rules live in [AGENTS.md](../AGENTS.md).

To review the documents your agent produces, consult the [PRD and progress format](../.agents/skills/prd-writer/references/prd-format.md), the [specification and plan template](../.agents/skills/spec-writer/references/feature-template.md), and the [contract template with a worked example](../.agents/skills/spec-writer/references/contract-template.md).

## Run the portable acceptance pilot

From the scaffold checkout, run `node --test scripts/test/portable-pilot.test.mjs`.
It creates two disposable Git repositories and uses the local project runner,
journey selection, release gate and trace verifier. No model credentials are needed.

One case starts empty. The other has a CLI, a native test and existing instruction
files. Both must reject the missing JSON feature before the change and pass after
it, including the original plain output. The pilot checks local merges and runs the
CLI behind a simulated smoke response. CI metadata, transport and telemetry are
fixtures. This does not install a client, call an agent or deploy anything.
