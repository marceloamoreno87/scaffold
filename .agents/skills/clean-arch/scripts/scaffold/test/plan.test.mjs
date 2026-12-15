import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createScaffoldPlan } from "../plan.mjs";
import { writeTemplates } from "../writer.mjs";
import { createHarnessConfig } from "../harness-config.mjs";
import { runScaffoldPlan } from "../runner.mjs";
import { loadConfig, validateConfig } from "../../../../../../scripts/lib/project-config.mjs";

test("backend plan omits web and db templates", () => {
  const plan = createScaffoldPlan({ projectName: "demo", shape: "backend", db: false });
  assert.equal(plan.web, false);
  assert.equal(plan.db, false);
  assert.ok(plan.groups.includes("health-no-db"));
  assert.ok(!plan.groups.includes("backend-db"));
});

test("backend and nextjs plan includes web overlay and db templates", () => {
  const plan = createScaffoldPlan({ projectName: "demo", shape: "backend-n-nextjs", db: true });
  assert.equal(plan.web, true);
  assert.equal(plan.db, true);
  assert.ok(plan.groups.includes("web-overlay"));
  assert.ok(plan.groups.includes("backend-db"));
});

test("explicit target current directory is honored", () => {
  const plan = createScaffoldPlan({ projectName: "demo", shape: "backend", db: false, target: "." });

  assert.equal(plan.target, resolve(process.cwd(), "."));
});

test("generated backend resolves the source alias in tests and fails on empty test runs", (t) => {
  const target = mkdtempSync(join(tmpdir(), "scaffold-preset-"));
  t.after(() => rmSync(target, { recursive: true, force: true }));
  writeTemplates(createScaffoldPlan({ projectName: "demo", shape: "backend", db: false, target }));

  const read = (path) => readFileSync(join(target, "apps/backend", path), "utf8");
  assert.match(read("vitest.config.mjs"), /alias: \{ "@": resolve\(import\.meta\.dirname, "src"\) \}/);
  assert.ok(JSON.parse(read("knip.json")).entry.includes("src/**/*.spec.ts"));
  assert.equal(JSON.parse(read("package.json")).scripts.test, "vitest run");
});

test("harness mode adds only the application and a valid configuration", async (t) => {
  const target = mkdtempSync(join(tmpdir(), "scaffold-preset-"));
  t.after(() => rmSync(target, { recursive: true, force: true }));
  writeFileSync(join(target, "AGENTS.md"), "existing");
  const options = { projectName: "demo", shape: "backend", db: true, harness: true, target };
  await runScaffoldPlan(createScaffoldPlan(options));

  assert.equal(readFileSync(join(target, "AGENTS.md"), "utf8"), "existing");
  assert.ok(!existsSync(join(target, "scripts")));
  assert.equal(loadConfig(target).ports.postgres, 5432);
  await assert.rejects(runScaffoldPlan(createScaffoldPlan(options)), /Refusing to overwrite/);
});

test("harness configuration is valid for the web shape", (t) => {
  const target = mkdtempSync(join(tmpdir(), "scaffold-preset-"));
  t.after(() => rmSync(target, { recursive: true, force: true }));
  for (const path of ["apps/backend", "apps/web"]) mkdirSync(join(target, path), { recursive: true });
  assert.deepEqual(validateConfig(createHarnessConfig({ db: true, web: true }), target), []);
});
