import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { diagnose } from './doctor.mjs';

const usage = 'Usage: node scripts/start.mjs <directory> [--ci-only] [--apply] [--json]';

function start() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    'ci-only': { type: 'boolean' }, apply: { type: 'boolean' }, json: { type: 'boolean' }, help: { type: 'boolean' },
  } });
  if (values.help) return console.log(usage);
  if (positionals.length !== 1) throw new Error(usage);
  const before = diagnose(positionals[0]);
  const mode = before.empty ? 'new' : 'existing';
  const args = [fileURLToPath(new URL('./adopt.mjs', import.meta.url)), before.root];
  if (values['ci-only']) args.push('--ci-only');
  if (values.apply && !before.blocked.length) args.push('--apply');
  const child = spawnSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (![0, 1].includes(child.status)) throw new Error(child.stderr?.trim() || 'Adoption failed');
  const { plan, revision, applied } = JSON.parse(child.stdout);
  const state = applied ? diagnose(before.root) : before;
  const paths = action => plan.filter(item => item.action === action).map(item => item.path);
  const blocked = [...new Set([...state.blocked, ...paths('blocked')])];
  const conflicts = paths('conflict');
  const additions = paths('add');
  const next = [];
  if (values['ci-only']) {
    if (blocked.length) next.push('Check blocked paths and commit both unmodified policies at the project Git root first.');
    else if (conflicts.length) next.push('Keep the existing workflow and reconcile it manually.');
    else if (!applied && additions.length) next.push('Review scripts/templates/scaffold-pr.yml and repeat with --ci-only --apply.');
    else next.push('Review the workflow diff and verify Scaffold PR on a test pull request.');
  } else if (blocked.length) {
    next.push('Review blocked paths before retrying. No installation through symlinks.');
  } else {
    if (conflicts.length) next.push('Reconcile conflicts manually. Keep local instructions and native tests.');
    if (!applied && additions.length) {
      if (mode === 'existing') next.push('Record native test results on a clean branch before adoption.');
      next.push('Review additions, then repeat with --apply to install missing files.');
    } else {
      if (state.missing.length) next.push('Review missing core files and the template revision.');
      if (state.configuration === 'invalid') next.push('Repair scaffold.config.json using the stack-setup guide.');
      if (state.configuration === 'missing') next.push('Preview node scripts/configure-checks.mjs in the destination or use stack-setup for custom commands.');
      if (mode === 'new') next.push('Describe the first milestone and acceptance criteria in docs/PRD.md.');
      if (state.readyToVerify && !conflicts.length) {
        next.push('Review configured commands. Run node scripts/check-harness.mjs and node scripts/project.mjs test.');
      }
      next.push('Read AGENTS.md and docs/development-guide.md. Verify one small change against the original behavior.');
    }
  }
  const report = { mode, ciOnly: Boolean(values['ci-only']), revision, applied, additions, conflicts, blocked, state, next };
  if (values.json) console.log(JSON.stringify(report, null, 2));
  else {
    console.log('Scaffold', mode, 'project', JSON.stringify(state.root), applied ? '(applied)' : '(preview)');
    console.log('Template revision', revision);
    console.log('Stack markers', state.markers.join(', ') || 'none', '| configuration', state.configuration);
    console.log('Instructions', state.instructions.join(', ') || 'none');
    console.log(applied ? 'Added' : 'Planned additions', additions.length, '(use --json for paths)');
    for (const path of conflicts) console.log('Preserved conflict', JSON.stringify(path));
    for (const path of blocked) console.log('Blocked', JSON.stringify(path));
    for (const step of next) console.log('-', step);
  }
  if (blocked.length || conflicts.length || state.configuration === 'invalid') process.exitCode = 1;
}

try {
  start();
} catch (error) {
  console.error(error.code === 'ENOENT' ? 'Create the destination directory first.' : error.message);
  process.exitCode = 2;
}
