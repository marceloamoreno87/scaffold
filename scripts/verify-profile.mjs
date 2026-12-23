import { execFileSync, spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { classify } from './classify-change.mjs';
import { loadConfig } from './lib/project-config.mjs';

const profiles = ['lite', 'standard', 'production', 'critical'];
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd();
const project = 'scripts/project.mjs';

function plan(base, minimum) {
  if (!base || !profiles.includes(minimum)) throw Error('Expected --base and a valid profile floor');
  const head = git('rev-parse', 'HEAD');
  const target = git('rev-parse', '--verify', '--end-of-options', base + '^{commit}');
  const size = JSON.parse(execFileSync(process.execPath, [
    'scripts/check-pr-size.mjs', '--base', target, '--head', head,
  ], { encoding: 'utf8' }));
  const paths = git('diff', '--no-ext-diff', '--no-renames', '--name-only', '-z', size.base, head, '--')
    .split('\0').filter(Boolean);
  const { risk, guidance } = classify(paths);
  const riskFloor = { R0: 0, R1: 1, R2: 1, R3: 3, R4: 3 }[risk];
  const broad = size.lines >= 100 || size.files >= 5;
  const level = Math.max(riskFloor, broad ? 2 : 0, profiles.indexOf(minimum));
  const commands = level ? [[project, 'verify']] : [[project, 'test'], [project, 'gates']];
  const folder = 'verification/scaffold-regressions';
  if (git('diff', '--no-renames', '--diff-filter=a', '--name-only', size.base, head, '--', folder)) {
    throw Error('Existing regression records must be preserved');
  }
  if (git('ls-tree', '-r', '--name-only', head, '--', folder)) commands.unshift(['scripts/regressions.mjs', 'check']);
  if (level >= 2) commands.push(['scripts/run-journeys.mjs'], [project, 'run', 'security'],
    [project, 'run', 'recovery']);
  if (level === 3) commands.push([project, 'run', 'invariants']);
  const external = level >= 2 ? ['release-gate'] : [];
  if (level === 3) external.push('independent-review', 'owner-approval');
  return { target, size, risk, guidance, broad, minimum, profile: profiles[level], commands, external };
}

function run(report, base) {
  const config = loadConfig(process.cwd());
  if (!config || Object.values(config.packages).some(pkg => !pkg.tests.all)) {
    throw Error('Configure the full test suite for each package');
  }
  for (const [, action, task] of report.commands) {
    if (action === 'run' && !Object.hasOwn(config.tasks ?? {}, task)) throw Error('Missing project task: ' + task);
  }
  const results = [];
  for (const args of report.commands) {
    const { status } = spawnSync(process.execPath, args, { stdio: ['ignore', 2, 2] });
    results.push({ args, status });
    if (status !== 0) break;
  }
  const unchanged = git('rev-parse', '--verify', '--end-of-options', base + '^{commit}') === report.target
    && git('rev-parse', 'HEAD') === report.size.head && !git('status', '--porcelain');
  const passed = unchanged && results.every(result => result.status === 0);
  if (!passed) process.exitCode = 1;
  return { ...report, results, unchanged, stage: passed ? 'local-pass' : 'failed' };
}

try {
  const { values } = parseArgs({ options: {
    base: { type: 'string' }, minimum: { type: 'string', default: 'lite' }, run: { type: 'boolean' },
  } });
  if (realpathSync(fileURLToPath(new URL('../', import.meta.url))) !== realpathSync('.')
      || git('rev-parse', '--show-prefix') || git('status', '--porcelain')) throw Error('Use a clean project root');
  const report = plan(values.base, values.minimum);
  console.log(JSON.stringify(values.run ? run(report, values.base) : { ...report, stage: 'planned' }));
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
