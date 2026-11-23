#!/usr/bin/env node
import assert from 'node:assert/strict';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(resolve(root, path), 'utf8');
const requiredSkills = [
  'prd-writer', 'spec-writer', 'clean-arch', 'implement-feature', 'evaluator',
  'fix-runner', 'implement-and-evaluate', 'implement-and-evaluate-tmux',
  'frontend-ui-design', 'playwright-cli', 'adrs-management', 'diagrams-generator',
  'project-analyzer', 'development-guidelines', 'design-system', 'screen-prototype',
  'verify-change', 'review-diff', 'map-verification', 'evaluate-skill',
  'prevent-recurrence',
];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return lstatSync(path).isSymbolicLink() ? [] : walk(path);
    return [path];
  });
}

function checkSkills() {
  for (const name of requiredSkills) {
    const path = `.agents/skills/${name}/SKILL.md`;
    const text = read(path);
    const frontmatter = text.match(/^---\n([\s\S]*?)\n---\n/);
    assert.ok(frontmatter, `Missing frontmatter: ${path}`);
    assert.match(frontmatter[1], new RegExp(`^name: ${name}$`, 'm'), `Invalid name: ${path}`);
    assert.match(frontmatter[1], /^description: .+/m, `Missing description: ${path}`);
    for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
      const target = match[1].split('#')[0];
      if (!target || /^(https?:|mailto:)/.test(target)) continue;
      const resolved = resolve(root, dirname(path), target);
      assert.ok(existsSync(resolved), `Broken link in ${path}: ${target}`);
      assert.ok(realpathSync(resolved).startsWith(`${realpathSync(root)}/`), `Reference outside the scaffold in ${path}: ${target}`);
    }
  }
  console.log(`[harness] ${requiredSkills.length} skills and their entry-point references validated.`);
}

function checkLocalDistribution() {
  const sources = JSON.parse(read('.codex/harness-sources.json'));
  assert.equal(sources.distribution, 'repository-local');
  assert.equal(sources.skills_directory, '.agents/skills');
  assert.doesNotMatch(read('.codex/config.toml'), /^\s*\[plugins\.[^\n]*@fullcycle-claude-marketplace/m, 'Full Cycle resources must use local skills');
  for (const upstreamName of Object.keys(sources.upstream.plugins)) {
    const localName = sources.upstream.local_skill_names?.[upstreamName] ?? upstreamName;
    assert.ok(requiredSkills.includes(localName), `Unknown local skill for ${upstreamName}: ${localName}`);
  }
  for (const name of requiredSkills) {
    const dir = join(root, sources.skills_directory, name);
    function checkLocalFiles(path) {
      const stat = lstatSync(path);
      assert.ok(!stat.isSymbolicLink(), `Resource must be contained in the scaffold: ${path}`);
      if (stat.isDirectory()) {
        for (const child of readdirSync(path)) checkLocalFiles(join(path, child));
      }
    }
    checkLocalFiles(dir);
  }
  console.log('[harness] Local distribution validated without external plugins.');
}

function checkScripts() {
  const files = [
    ...walk(join(root, 'scripts')),
    ...walk(join(root, '.agents/skills/clean-arch/scripts')),
    ...walk(join(root, '.agents/skills/implement-and-evaluate-tmux/scripts')),
  ].filter((path) => /\.(sh|mjs)$/.test(path));
  for (const path of files) {
    const command = path.endsWith('.sh') ? 'bash' : process.execPath;
    const flag = path.endsWith('.sh') ? '-n' : '--check';
    const result = spawnSync(command, [flag, path], { encoding: 'utf8' });
    assert.equal(result.status, 0, `${path}: ${result.stderr || result.error || 'syntax error'}`);
  }
  console.log(`[harness] Checked syntax for ${files.length} scripts.`);
}

// Only the evaluator judges the contract. Here we cross-check the published summary.
function checkCompletion(id, feature) {
  assert.ok(typeof feature.completed_at === 'string' && Number.isFinite(Date.parse(feature.completed_at)),
    `${id}: completed_at is missing or invalid`);
  assert.ok(feature.failure_reason == null, `${id}: done status has a failure_reason`);
  const path = feature.report_path;
  const expectedPath = new RegExp(`^docs/${id}-[^/]+/eval-report-[^/]+\\.md$`);
  assert.ok(typeof path === 'string' && expectedPath.test(path), `${id}: report_path must point to this feature's evaluation`);
  const file = resolve(root, path);
  assert.ok(existsSync(file) && statSync(file).isFile(), `${id}: missing report: ${path}`);
  assert.equal(realpathSync(file), resolve(realpathSync(root), path), `${id}: report_path must identify this feature's local report`);

  const header = read(path).split(/^(?:---|##\s).*$/m, 1)[0].replaceAll('`', '');
  assert.match(header, new RegExp(`^# Eval Report — ${id}\\b`), `${id}: report title is missing or identifies another feature`);
  assert.match(header, /^\*\*Status:\*\*[ \t]+clean[ \t]*\r?$/m, `${id}: missing clean verdict in the report header`);
  assert.match(header, /^\*\*Items:\*\* (\d+) PASS · 0 FAIL · 0 BLOCKED · 0 MANUAL · 0 SKIPPED \(out of \1\)\r?$/m,
    `${id}: Items summary is incomplete or inconsistent with done`);
  assert.match(header, /^\*\*ACs:\*\* (\d+) ✓ verified · 0 ✗ failed · 0 ⊘ undetermined \(out of \1\)\r?$/m,
    `${id}: ACs summary is incomplete or inconsistent with done`);
}

function checkProgress() {
  const progress = JSON.parse(read('docs/prd_progress.json'));
  assert.equal(progress.schema_version, 1);
  assert.equal(progress.prd_path, 'docs/PRD.md');
  assert.ok(Number.isFinite(Date.parse(progress.generated_at)), 'invalid generated_at');
  assert.ok(progress.features && !Array.isArray(progress.features));
  const features = Object.entries(progress.features);
  if (features.length) assert.ok(existsSync(join(root, progress.prd_path)), 'Features require a PRD');
  const states = new Set(['pending', 'implementing', 'implemented', 'done', 'fail', 'pr-blocked', 'removed']);
  for (const [id, feature] of features) {
    assert.match(id, /^F\d{2,}$/);
    assert.ok(states.has(feature.status), `Invalid status: ${id}`);
    if (feature.status === 'done') checkCompletion(id, feature);
    assert.ok(Number.isInteger(feature.cycles) && feature.cycles >= 0, `Invalid cycle count: ${id}`);
    assert.ok(Array.isArray(feature.dependencies), `Invalid dependencies: ${id}`);
    for (const dep of feature.dependencies) assert.ok(dep !== id && dep in progress.features, `Invalid dependency: ${id} -> ${dep}`);
  }
  console.log(`[harness] Validated progress: ${features.length} features.`);
}


try {
  for (const path of ['AGENTS.md', 'README.md', 'docs/harness.md', 'plugins.md', '.codex/config.toml', '.playwright/cli.config.json']) {
    assert.ok(existsSync(join(root, path)), `Missing required file: ${path}`);
  }
  assert.equal(JSON.parse(read('.playwright/cli.config.json')).browser.browserName, 'chromium');
  checkSkills();
  checkLocalDistribution();
  checkScripts();
  checkProgress();
  console.log('[harness] Structure validated. Application gates require a generated application.');
} catch (error) {
  console.error(`[harness] FAILED: ${error.message}`);
  process.exitCode = 1;
}
