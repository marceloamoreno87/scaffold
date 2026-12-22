import { lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { CONFIG_FILE, TEST_KINDS, validateConfig } from './lib/project-config.mjs';

function detect(root) {
  const has = name => {
    const entry = lstatSync(join(root, name), { throwIfNoEntry: false });
    if (entry && !entry.isFile()) throw Error('Expected regular file: ' + name);
    return Boolean(entry);
  };
  const read = name => has(name) ? readFileSync(join(root, name), 'utf8') : '';
  const manual = () => { throw Error('Use stack-setup for ambiguous or unsupported projects.'); };
  if (has(CONFIG_FILE)) throw Error('Existing configuration preserved. Review it with stack-setup.');
  const stacks = [
    ['Go', has('go.mod')], ['Rust', has('Cargo.toml')], ['Node', has('package.json')],
    ['Python', has('pyproject.toml') || has('requirements.txt') || has('pytest.ini')],
  ].filter(([, present]) => present).map(([name]) => name);
  if (stacks.length !== 1 || ['go.work', 'pom.xml', 'build.gradle', 'build.gradle.kts',
    'pnpm-workspace.yaml', 'Gemfile', 'composer.json', 'deno.json'].some(has)) manual();
  if (stacks.includes('Go')) return ['Go', 'go test -count=1 -v ./...', '^--- PASS: (Test|Example)', ['go vet ./...']];
  if (stacks.includes('Rust')) {
    if (/^\s*\[workspace\]/m.test(read('Cargo.toml'))) manual();
    return ['Rust', 'cargo test', '^test result: ok[.] [1-9][0-9]* passed', ['cargo check --all-targets']];
  }
  if (stacks.includes('Python')) {
    if (!has('pytest.ini') && !/^\s*\[tool\.pytest[.\]]/m.test(read('pyproject.toml'))
        && !/^\s*pytest\b(?!-)/mi.test(read('requirements.txt'))) manual();
    return ['Python / pytest', 'python -m pytest', '\\b[1-9][0-9]* passed\\b', ['python -m pip check']];
  }
  let pkg;
  try { pkg = JSON.parse(read('package.json')); } catch { manual(); }
  const scripts = pkg?.scripts;
  if (pkg?.workspaces || typeof scripts?.test !== 'string' || !scripts.test.trim()) manual();
  const locks = ['npm', 'pnpm', 'yarn'].filter((_, i) =>
    has(['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock'][i]));
  if (pkg.packageManager !== undefined && typeof pkg.packageManager !== 'string') manual();
  const manager = pkg.packageManager?.split('@')[0] ?? locks[0] ?? 'npm';
  if (!['npm', 'pnpm', 'yarn'].includes(manager) || locks.some(m => m !== manager)
      || has('bun.lock') || has('bun.lockb')) manual();
  const gates = ['lint', 'typecheck', 'build'].filter(k => typeof scripts[k] === 'string' && scripts[k].trim());
  const pattern = /^node --test (?:\.\/)?(?:test|tests|src)\//.test(scripts.test) ? '^(?:#|ℹ) pass [1-9]'
    : /^(jest|vitest run)\b/.test(scripts.test) ? 'Tests:?[^\\n]*\\b[1-9][0-9]* passed' : null;
  if (!pattern || !gates.length) manual();
  return ['Node.js', manager + ' run test', pattern, gates.map(k => manager + ' run ' + k)];
}

try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { apply: { type: 'boolean' } } });
  if (positionals.length > 1) throw Error('Expected at most one project directory');
  const root = realpathSync(positionals[0] ?? '.');
  if (!lstatSync(root).isDirectory()) throw Error('Expected a project directory');
  const [stack, run, ran_pattern, commands] = detect(root);
  const tests = Object.fromEntries(TEST_KINDS.map(kind => [kind, null]));
  tests.all = { run, ran_pattern };
  const gates = commands.map(run => ({ name: run, run }));
  const config = { version: 1, stack, packages: { root: { path: '.', tests, gates } } };
  if (validateConfig(config, root).length) throw Error('Invalid generated configuration');
  const output = JSON.stringify(config, null, 2) + '\n';
  if (values.apply) writeFileSync(join(root, CONFIG_FILE), output, { flag: 'wx' });
  process.stdout.write(output);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
