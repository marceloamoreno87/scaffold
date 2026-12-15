import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { writeClaudeSymlink, writeTemplateGroups } from "./writer.mjs";
import { runCommand } from "./commands.mjs";
import { createHarnessConfig } from "./harness-config.mjs";
import { listTemplateFiles } from "./templates.mjs";

export async function runScaffoldPlan(plan) {
  assertSupportedPlatform();
  runPreflight(plan);
  prepareTarget(plan);
  writeTemplateGroups(plan, plan.groups.filter((group) => group !== "web-overlay"));
  if (plan.options.harness) writeHarnessConfig(plan);
  else writeClaudeSymlink(plan);

  for (const command of plan.commands) {
    runCommand(plan, command);
    if (command.label === "Create Next.js app") {
      writeTemplateGroups(plan, ["web-overlay"], { allowOverwrite: true });
      adaptWebPackage(plan);
    }
  }

  printNextSteps(plan);
}

// Keep the dependencies chosen by create-next-app. Pinning our own copy breaks when its templates change.
function adaptWebPackage(plan) {
  const path = join(plan.target, "apps/web/package.json");
  const manifest = JSON.parse(readFileSync(path, "utf8"));
  manifest.name = plan.names.webPackage;
  manifest.scripts = { ...manifest.scripts, typecheck: "tsc --noEmit" };
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
}

function runPreflight(plan) {
  requireCommand("npm");
  if (plan.web) requireCommand("npx");
  if (plan.options.git) requireCommand("git");
}

function requireCommand(command) {
  const result = spawnSync(command, ["--version"], { stdio: "ignore" });
  if (result.status !== 0) throw new Error(`Missing required command: ${command}`);
}

function assertSupportedPlatform() {
  if (process.platform === "win32") {
    throw new Error("Native Windows is not supported yet. Use WSL, macOS, or Linux.");
  }
}

function prepareTarget(plan) {
  if (!existsSync(plan.target)) {
    mkdirSync(plan.target, { recursive: true });
    return;
  }
  if (plan.options.harness) {
    assertNoCollisions(plan);
    return;
  }
  if (!plan.options.force && readdirSync(plan.target).length > 0) {
    throw new Error(`Target directory is not empty. Re-run with --force to add missing scaffold files.`);
  }
}

// Check everything first so a collision leaves the existing repository untouched.
function assertNoCollisions(plan) {
  const files = [...listTemplateFiles(plan), "scaffold.config.json"];
  if (plan.web) files.push("apps/web");
  const existing = files.filter((file) => existsSync(join(plan.target, file)));
  if (existing.length) throw new Error(`Refusing to overwrite existing files: ${existing.join(", ")}`);
}

function writeHarnessConfig(plan) {
  writeFileSync(join(plan.target, "scaffold.config.json"), `${JSON.stringify(createHarnessConfig(plan), null, 2)}\n`);
}

function printNextSteps(plan) {
  console.log("\n[scaffold] Ready.");
  console.log(`  cd ${plan.target}`);
  console.log("  ./scripts/init.sh");
}
