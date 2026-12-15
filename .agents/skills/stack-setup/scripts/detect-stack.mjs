#!/usr/bin/env node
// Reports evidence about a repository's stack without running project code or printing secret values.
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';

const root = resolve(process.argv[2] ?? '.');
const IGNORED = new Set(['.git', '.agents', '.codex', '.claude', '.pids', 'node_modules', 'vendor', 'target', 'dist', 'build', '.next', '.venv', 'venv', '__pycache__', 'coverage']);
const MANIFESTS = [
  [/^package\.json$/, 'JavaScript/TypeScript'], [/^deno\.jsonc?$/, 'Deno'],
  [/^(pyproject\.toml|requirements.*\.txt|Pipfile|setup\.(py|cfg))$/, 'Python'],
  [/^go\.(mod|work)$/, 'Go'], [/^Cargo\.toml$/, 'Rust'],
  [/^(pom\.xml|(build|settings)\.gradle(\.kts)?)$/, 'JVM'], [/\.(sln|slnx|csproj|fsproj)$/, '.NET'],
  [/^Gemfile$/, 'Ruby'], [/^composer\.json$/, 'PHP'], [/^mix\.exs$/, 'Elixir'],
  [/^pubspec\.yaml$/, 'Dart/Flutter'], [/^Package\.swift$/, 'Swift'], [/^CMakeLists\.txt$/, 'C/C++'],
];
const LOCKS = /^(package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|deno\.lock|uv\.lock|poetry\.lock|pdm\.lock|Pipfile\.lock|go\.sum|Cargo\.lock|Gemfile\.lock|composer\.lock|mix\.lock|pubspec\.lock|gradle\.lockfile|packages\.lock\.json)$/;
const TOOLING = /^((vite|vitest|jest|playwright|cypress|eslint|prettier|biome|turbo|nx|next|nuxt|svelte|astro|angular|webpack|tsconfig)(\..+)?\.(js|cjs|mjs|ts|json)|\.eslintrc.*|\.prettierrc.*|pytest\.ini|tox\.ini|noxfile\.py|ruff\.toml|mypy\.ini|conftest\.py|\.golangci\.ya?ml|clippy\.toml|rustfmt\.toml|phpunit\.xml(\.dist)?|\.rubocop\.yml|\.rspec|\.pre-commit-config\.yaml|lerna\.json|pnpm-workspace\.yaml)$/;
const VERSIONS = /^(\.nvmrc|\.node-version|\.python-version|\.ruby-version|\.tool-versions|mise\.toml|\.mise\.toml|rust-toolchain(\.toml)?|global\.json|\.java-version)$/;
const CONTAINERS = /^((docker-)?compose(\..+)?\.ya?ml|Dockerfile(\..+)?|.+\.Dockerfile)$/;
const CI = /^(\.github\/workflows\/.+\.ya?ml|\.gitlab-ci\.yml|\.circleci\/config\.yml|azure-pipelines\.yml|Jenkinsfile|bitbucket-pipelines\.yml)$/;
const TASKS = /^(Makefile|makefile|[Jj]ustfile|Taskfile\.ya?ml|Rakefile|Procfile(\..+)?)$/;
const TESTS = /(^|\/)(tests?|specs?|__tests__)\/.+\.\w+$|(\.|_)(test|spec)\.\w+$|(^|\/)test_[^/]+\.py$|Tests?\.(java|kt|cs|php|swift)$/;

function projectFiles() {
  const git = spawnSync('git', ['-C', root, 'ls-files', '--cached', '--others', '--exclude-standard', '-z'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const files = git.status === 0 ? git.stdout.split('\0').filter(Boolean) : walk(root);
  return [...new Set(files)].filter((file) => !file.split('/').some((part) => IGNORED.has(part))).sort();
}

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (IGNORED.has(entry.name)) return [];
    const path = join(directory, entry.name);
    return entry.isDirectory() ? walk(path) : [relative(root, path).split(sep).join('/')];
  });
}

function text(file) {
  try {
    const path = join(root, file);
    return statSync(path).size < 1024 * 1024 ? readFileSync(path, 'utf8') : '';
  } catch {
    return '';
  }
}

function describeManifest(file, ecosystem) {
  const result = { path: dirname(file), manifest: file, ecosystem };
  if (!/^(package|composer)\.json$/.test(basename(file))) return result;
  try {
    const manifest = JSON.parse(text(file));
    const dependencies = { ...manifest.dependencies, ...manifest.devDependencies, ...manifest.require, ...manifest['require-dev'] };
    return {
      ...result,
      package_manager: manifest.packageManager, workspaces: manifest.workspaces, engines: manifest.engines,
      scripts: manifest.scripts, dependencies: Object.keys(dependencies).sort(),
    };
  } catch {
    return { ...result, problem: 'invalid JSON' };
  }
}

// Names are enough to recreate an environment. Values may be secrets.
const variableNames = (file) => [...text(file).matchAll(/^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=/gm)].map((match) => match[1]);

const taskNames = (file) => /^[Mm]akefile$/.test(basename(file))
  ? [...new Set([...text(file).matchAll(/^([A-Za-z0-9][\w.-]*)\s*:(?!=)/gm)].map((match) => match[1]))]
  : undefined;

const files = projectFiles();
const named = (pattern) => files.filter((file) => pattern.test(basename(file)));
const manifests = files.flatMap((file) => {
  const ecosystem = MANIFESTS.find(([pattern]) => pattern.test(basename(file)))?.[1];
  return ecosystem ? [describeManifest(file, ecosystem)] : [];
});

console.log(JSON.stringify({
  root,
  state: manifests.length ? 'existing' : 'empty',
  ecosystems: [...new Set(manifests.map((item) => item.ecosystem))],
  manifests,
  lockfiles: named(LOCKS),
  tool_configs: named(TOOLING),
  runtime_versions: named(VERSIONS),
  containers: named(CONTAINERS),
  ci: files.filter((file) => CI.test(file)),
  task_runners: named(TASKS).map((file) => ({ file, targets: taskNames(file) })),
  environment_examples: files.filter((file) => /^\.env.*(example|sample|template|dist)/.test(basename(file))).map((file) => ({ file, variables: variableNames(file) })),
  test_files: files.filter((file) => TESTS.test(file) && !file.startsWith('scripts/test/')).slice(0, 40),
  config_present: files.includes('scaffold.config.json'),
}, null, 2));
