import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export function listTemplateFiles(plan) {
  const files = plan.groups.flatMap((group) => filesForGroup(plan, group));
  return files.filter((file) => !providedByHarness(plan, file));
}

// The harness owns its instructions and scripts. The generator adds only the application.
export function providedByHarness(plan, file) {
  if (!plan.options.harness) return false;
  return ["AGENTS.md", "README.md", ".gitignore"].includes(file) || file.startsWith("scripts/");
}

export function filesForGroup(plan, group) {
  const base = join(plan.templateDir, group);
  return walk(base).map((file) => destinationFor(group, relative(base, file)));
}

export function destinationFor(group, relativePath) {
  if (group === "root" || group === "root-db") return relativePath;
  if (group === "backend") return join("apps/backend", relativePath);
  if (group === "backend-db") return join("apps/backend", relativePath);
  if (group === "web-overlay") return join("apps/web", relativePath);
  if (group === "health-db" || group === "health-no-db") {
    return join("apps/backend/src/usecase/health", relativePath);
  }
  return join("apps/backend/src/usecase/health", relativePath);
}

export function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}
