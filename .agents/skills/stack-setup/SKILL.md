---
name: stack-setup
description: Set up, detect, or change a project's technology stack. Use when choosing a stack, creating the application foundation, adopting the scaffold in an existing codebase, adding a package or service, or when scaffold.config.json is missing, invalid, or out of date.
---

# Set up the stack

Turn a stack choice or an existing codebase into a project whose environment, tests, and gates run through `scaffold.config.json`. The work is finished when `node scripts/project.mjs verify` passes from a stopped environment.

## 1. Gather evidence

Run the detector from the repository root. It reads files only and prints the names of environment variables without values.

```bash
node .agents/skills/stack-setup/scripts/detect-stack.mjs
```

Read the manifests, CI workflows, task runners, and container files it lists. CI usually holds the commands that really work. Also read the PRD and any foundation spec.

- **`state: existing`**: adopt the stack in use. Keep its tools, versions, layout, and commands. Go to step 3.
- **`state: empty`**: choose the stack in step 2.
- **`config_present: true`**: change only what the request affects, then go to step 6.

## 2. Choose the stack

Use what the user, PRD, and spec already decide. For each open decision, recommend one option with its main tradeoff: language and framework, data store, repository layout, test runner, and UI if the product has one. Prefer a single package until the product needs independently built parts.

Ask the user to confirm before generating, in one message covering every open decision. Completion: each decision has an owner and a value.

## 3. Plan what is missing

Compare the project with this list and note what exists, what to create, and what does not apply:

- Application skeleton for each package, with one real behavior
- Dependency manifest, lockfile, and pinned runtime version
- Services such as databases, with health checks and ports taken from the environment
- Migrations, when there is a database
- One passing unit test per package, and one integration test per external service
- Gates: formatting or lint, static types or compilation, tests, and build
- `.gitignore` entries for build output, and `.env.example` with names and safe local values
- A health endpoint or readiness command for each long-running service

Add CI, containers for deployment, or hooks only when requested or already present.

## 4. Generate

Use the ecosystem's official generator in a temporary directory, inspect the result, and copy in the application files. Check current official documentation for the generator and for any version-dependent option. Preserve harness files, existing user files, and existing instructions.

For TypeScript with Fastify, optionally Next.js and PostgreSQL/Prisma, use the bundled preset. It writes the application and `scaffold.config.json` beside the harness and stops before writing if a file already exists. Preview it with `--dry-run`.

```bash
node .agents/skills/clean-arch/scripts/scaffold.mjs <ProjectName> --yes --harness --no-install --target . \
  --shape <backend|backend-n-nextjs> <--db|--no-db>
```

Keep secrets out of every generated file. Local development credentials for a disposable container are acceptable.

## 5. Write the configuration

Create `scaffold.config.json` using the [configuration reference](references/configuration.md). Read [ecosystem notes](references/ecosystems.md) for the test runner in use. Take each command from a manifest, CI file, or documentation, then run it yourself.

Declare every test kind for every package. Use `null` only when the kind does not apply, and tell the user why.

## 6. Prove it

Run in order. Fix the cause of each failure and repeat the sequence.

```bash
node scripts/project.mjs check
./scripts/stop.sh
./scripts/init.sh
node scripts/project.mjs verify
node scripts/project.mjs test file <one test file per package>
./scripts/stop.sh
```

`verify` runs every test kind, confirms that an unmatched test name fails, and runs the gates. Then break one assertion in each package, confirm that its tests fail, and restore it. If a required tool or service is unavailable, report which commands remain unverified.

Existing projects may already have failing tests. Record those failures separately and leave unrelated code unchanged.

## 7. Record and hand off

- In `AGENTS.md`, add the architecture, conventions, and pitfalls that commands cannot express. Commands stay in the configuration.
- In `README.md`, add the prerequisites a new contributor must install.
- Use `development-guidelines` when the team wants written conventions for the stack.

Report the stack, files created, commands verified with their results, anything `null` or unverified, and the next step in the development workflow.
