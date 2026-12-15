# Configuration reference

`scaffold.config.json` at the repository root is the only place that names the project's commands. `node scripts/project.mjs check` validates it and lists every problem. Unknown fields are errors.

## Example

A repository with a Python API, a web client, and PostgreSQL. A single-package project declares one package with `"path": "."`.

```json
{
  "version": 1,
  "stack": "Python, FastAPI, pytest; TypeScript, React, Vitest; PostgreSQL",
  "ports": { "postgres": 5432, "api": 8000, "web": 5173 },
  "env": {
    "DATABASE_URL": "postgresql://postgres:postgres@127.0.0.1:${SCAFFOLD_PORT_POSTGRES}/app_${SCAFFOLD_BRANCH}"
  },
  "setup": [
    { "name": "Start PostgreSQL", "run": "docker compose up --detach --wait postgres" },
    { "name": "Install API dependencies", "run": "uv sync --locked", "cwd": "services/api" }
  ],
  "services": [
    {
      "name": "api",
      "run": "uv run uvicorn app.main:app --port \"$PORT\"",
      "cwd": "services/api",
      "port": "api",
      "ready": { "url": "http://localhost:${PORT}/health" }
    }
  ],
  "teardown": [{ "name": "Stop PostgreSQL", "run": "docker compose stop postgres" }],
  "clean": [{ "name": "Remove PostgreSQL data", "run": "docker compose down --volumes" }],
  "tasks": { "migration": { "run": "uv run alembic revision --autogenerate -m", "cwd": "services/api" } },
  "packages": {
    "api": {
      "path": "services/api",
      "tests": {
        "all": { "run": "uv run pytest", "needs_environment": true },
        "unit": { "run": "uv run pytest -m unit" },
        "integration": { "run": "uv run pytest -m integration", "needs_environment": true },
        "e2e": null,
        "changed": null,
        "file": { "run": "uv run pytest {file}", "needs_environment": true },
        "name": { "run": "uv run pytest -k {name}", "needs_environment": true }
      },
      "gates": [
        { "name": "Lint", "run": "uv run ruff check ." },
        { "name": "Tests", "run": "uv run pytest" }
      ]
    }
  }
}
```

## Fields

| Field | Meaning |
|---|---|
| `stack` | One line naming languages, frameworks, and services |
| `ports` | Name and base port. Each branch gets an offset and the next free port |
| `env` | Variables for every command. Never put secrets here |
| `setup` | Ordered steps run by every `init`. Each must be safe to repeat |
| `services` | Long-running processes, started in order once the previous one is ready |
| `services[].port` | A name from `ports`. The value arrives as `PORT`, or as the variable in `port_env` |
| `services[].ready` | `url` that returns a 2xx status, or a `command` that exits 0. Optional `timeout_seconds`, default 60 |
| `teardown` | Steps run by every `stop`, after the services stop |
| `clean` | Steps run by `stop --clean`. They may delete this branch's development data |
| `tasks` | Other repeatable commands. Arguments after the task name are appended |
| `packages` | Each independently tested part of the repository |

Commands run through the shell in `cwd`, relative to the repository root. Tests run in the package `path`; gates do too unless they set `cwd`.

## Variables

Commands can use these as ordinary shell variables. In `env`, `services[].env`, and `ready.url`, write `${NAME}`. An unset name is an error.

- `SCAFFOLD_BRANCH`: the branch name in lowercase letters, digits, and underscores. Use it to isolate databases.
- `SCAFFOLD_PORT_<NAME>`: the port allocated to each entry in `ports`, such as `SCAFFOLD_PORT_POSTGRES`.

Map container ports with them, for example `"${SCAFFOLD_PORT_POSTGRES:-5432}:5432"` in a Compose file, so parallel worktrees can run together. Make servers listen on the port they receive.

Secrets stay in the shell environment or in ignored files that the application loads itself.

## Tests

Declare all seven kinds for each package. Use `null` when a kind does not apply.

| Kind | Must do |
|---|---|
| `all` | Run the whole suite |
| `unit` | Run tests that need no external service |
| `integration` | Run tests that cross a process, network, or storage boundary |
| `e2e` | Run complete user journeys |
| `changed` | Run tests affected by uncommitted changes, when the runner supports it |
| `file` | Contain `{file}`, replaced by the quoted path relative to the package |
| `name` | Contain `{name}`, replaced by the quoted test name |

Each command runs once and exits, without watch mode, prompts, coverage, or generated report directories. When tests run in a container, include the container prefix in `run`.

Set `needs_environment` when a test needs `init` first. The runner then stops with exit 64 and a clear message.

Set `ran_pattern` when the runner exits 0 after matching nothing. It is a multiline regular expression that must match the output of a passing command, with colors removed. Choose text that appears only when at least one test ran.

## Exit codes

| Code | Meaning |
|---|---|
| 0 | Passed |
| 1 | A command failed or no test ran |
| 2 | Invalid usage or configuration |
| 64 | Missing prerequisite: no configuration, no tests of that kind, or the environment is not running |

Test commands otherwise return the runner's own exit code.
