import { lstatSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG_FILE, loadConfig } from './lib/project-config.mjs';

const instructions = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', '.agents/rules/scaffold.md'];
const markers = ['package.json', 'go.mod', 'go.work', 'Cargo.toml', 'pyproject.toml', 'requirements.txt',
  'pom.xml', 'build.gradle', 'build.gradle.kts', 'Gemfile', 'composer.json', 'Makefile', 'CMakeLists.txt'];
const core = ['AGENTS.md', 'scripts/project.mjs', 'scripts/check-harness.mjs', 'scripts/run-gates.mjs',
  'scripts/lib/project-config.mjs', 'scripts/lib/project-environment.mjs', 'docs/prd_progress.json',
  '.agents/skills/stack-setup/SKILL.md', '.agents/skills/implement-and-evaluate/SKILL.md'];

function inspect(root, path) {
  let current = root;
  const parts = path.split('/');
  for (const [i, part] of parts.entries()) {
    current = join(current, part);
    const entry = lstatSync(current, { throwIfNoEntry: false });
    if (!entry) return 'missing';
    if (i === parts.length - 1) return entry.isFile() ? 'file' : 'blocked';
    if (!entry.isDirectory()) return 'blocked';
  }
}

export function diagnose(directory) {
  const root = realpathSync(directory);
  if (!statSync(root).isDirectory()) throw new Error('Expected a directory');
  const status = new Map([...instructions, ...markers, ...core, CONFIG_FILE].map(p => [p, inspect(root, p)]));
  const present = files => files.filter(path => status.get(path) === 'file');
  const missing = core.filter(path => status.get(path) === 'missing');
  const blocked = [...status.keys()].filter(path => status.get(path) === 'blocked');
  let configuration = status.get(CONFIG_FILE);
  let packages = [];
  if (configuration === 'file') {
    try {
      packages = Object.keys(loadConfig(root).packages);
      configuration = 'valid';
    } catch {
      configuration = 'invalid';
    }
  }
  const empty = readdirSync(root).every(name => name === '.git');
  const next = [];
  if (blocked.length) next.push('review-blocked-paths');
  if (configuration === 'invalid') next.push('repair-configuration');
  if (missing.length) next.push('preview-adoption');
  if (configuration === 'missing') next.push('stack-setup');
  const readyToVerify = !next.length;
  if (readyToVerify) next.push('review-commands', 'verify-harness-and-project');
  return { root, empty, instructions: present(instructions), markers: present(markers),
    missing, blocked, configuration, packages, readyToVerify, next };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length > 3) throw new Error('Expected one directory');
    const report = diagnose(process.argv[2] ?? process.cwd());
    console.log(JSON.stringify(report, null, 2));
    if (!report.readyToVerify) process.exitCode = 1;
  } catch {
    console.error('Cannot inspect project. Provide one readable directory.');
    process.exitCode = 2;
  }
}
