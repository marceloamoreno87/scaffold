#!/usr/bin/env node
import assert from 'node:assert/strict';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { validateProgress } from './lib/progress-schema.mjs';
import { loadConfig } from './lib/project-config.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(resolve(root, path), 'utf8');
const requiredSkills = [
  'prd-writer', 'spec-writer', 'clean-arch', 'implement-feature', 'evaluator',
  'fix-runner', 'implement-and-evaluate', 'implement-and-evaluate-tmux',
  'frontend-ui-design', 'playwright-cli', 'adrs-management', 'diagrams-generator',
  'project-analyzer', 'development-guidelines', 'design-system', 'screen-prototype',
  'verify-change', 'review-diff', 'map-verification', 'evaluate-skill',
  'prevent-recurrence', 'stack-setup', 'contract-critic',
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
    ...walk(join(root, '.agents/skills/stack-setup/scripts')),
  ].filter((path) => /\.(sh|mjs)$/.test(path));
  for (const path of files) {
    const command = path.endsWith('.sh') ? 'bash' : process.execPath;
    const flag = path.endsWith('.sh') ? '-n' : '--check';
    const result = spawnSync(command, [flag, path], { encoding: 'utf8' });
    assert.equal(result.status, 0, `${path}: ${result.stderr || result.error || 'syntax error'}`);
  }
  console.log(`[harness] Checked syntax for ${files.length} scripts.`);
}

function checkProgress() {
  const progress = JSON.parse(read('docs/prd_progress.json'));
  const count = validateProgress(progress, root);
  if (count) assert.ok(existsSync(join(root, progress.prd_path)), 'Features require a PRD');
  console.log(`[harness] Validated progress: ${count} features.`);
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
  const configured = loadConfig(root) !== null;
  console.log(`[harness] Structure validated. ${configured ? 'Project configuration is valid.' : 'Configure the application with the stack-setup skill.'}`);
} catch (error) {
  console.error(`[harness] FAILED: ${error.message}`);
  process.exitCode = 1;
}
