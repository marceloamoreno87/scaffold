# Ecosystem notes

Starting points for `scaffold.config.json`. Versions change these details, so run each command and let `node scripts/project.mjs verify` decide.

## Exercised with this harness

These commands and patterns ran through `verify`. The patterns are JSON-escaped for direct use.

| Runner | By name | When no name matches | `ran_pattern` |
|---|---|---|---|
| pytest | `pytest -k {name}` | Fails | Not needed |
| Go | `go test ./... -run {name}` | Passes | `"^ok\\s+\\S+\\s+(\\S+s\|\\(cached\\))$"` |
| Cargo | `cargo test {name}` | Passes | `"^running [1-9]\\d* tests?"` |
| Vitest | `vitest run -t {name}` | Passes | `"^\\s*Tests\\s.*\\d+ passed"` |

Inside this table `\|` escapes the column separator. Write a plain `|` in the JSON file.

- **pytest**: separate kinds with registered markers, such as `-m unit`.
- **Go**: files share a package, so `file` is usually `null`. Separate integration tests with a build tag or their own package.
- **Cargo**: `--lib` selects unit tests and `--test '*'` selects the integration tests in `tests/`. `file` is usually `null`.
- **Vitest**: use `vitest run`. Filter kinds by directory, changes with `--changed`, and files by path. `--passWithNoTests` hides mistyped paths, so leave it out.

## Other runners

For Jest, Playwright Test, JUnit through Maven or Gradle, `dotnet test`, RSpec, PHPUnit, ExUnit, and others, read the current documentation for these five points:

1. How to run once without watch mode. Jest accepts `--watchAll=false`.
2. How to select by file and by name.
3. The exit code when nothing matches. Test it with a nonsense name.
4. How to avoid generated report directories. Playwright Test accepts `--reporter=list`.
5. How the project separates unit from integration tests.

## Several packages

- Declare one package for each part with its own test command. A workspace tool that runs everything from the root can be a single package at `"."`.
- Keep the dependency installation in `setup`, once per manifest or once per workspace root.
- Put checks that span the repository, such as contract compatibility, in the gates of the package that owns them, with `"cwd": "."`.

## Projects without a server

Libraries, CLIs, and batch jobs omit `ports` and `services`. `init` then only runs `setup`.

## Tests in containers

Include the prefix in the command, for example `docker compose exec -T api pytest {file}`. Use `-T` because the runner provides no terminal. Set `needs_environment`, and start the container in `setup`.
