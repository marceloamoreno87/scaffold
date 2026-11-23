---
name: playwright-cli
description: Navigate and verify project interfaces with the installed playwright-cli, capturing snapshots and screenshots of critical journeys.
---

Use the `playwright-cli` executable. Consult `--help` and the relevant subcommand help for the installed version's options. Verify the application with `./scripts/init.sh` before starting the journey. Give each run its own session to avoid interfering with another feature.

The project configuration at `.playwright/cli.config.json` uses isolated headless Chromium. Install the browser with `playwright-cli install-browser chromium` when the cache is missing. Outside the repository root, pass `--config=<root>/.playwright/cli.config.json` to `open`.

Use the URL and element references observed in the current run in place of the example values below.

```bash
playwright-cli -s=scaffold-F01 open http://localhost:3000
playwright-cli -s=scaffold-F01 snapshot
playwright-cli -s=scaffold-F01 click e12
playwright-cli -s=scaffold-F01 screenshot
playwright-cli -s=scaffold-F01 close
```

Element references such as `e12` come from the current snapshot. Take a fresh snapshot after navigation or DOM changes. Use `fill`, `press`, `upload`, `resize`, `eval`, `console`, and `network` as appropriate for the journey and the CLI's documented options. Inspect screenshots for visual checks and record expected and observed results.

Store evidence alongside the feature or in `.playwright-cli/`, as indicated in the report. Close the session when finished. Keep this workflow in the existing harness rather than generating a separate Playwright test project or replacement `e2e/` directories. Keep credentials and tokens out of shared snapshots and reports.
