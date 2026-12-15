import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { evaluationContext } from '../evaluation-context.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'scaffold-harness-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(new URL('../', import.meta.url), join(root, 'scripts'), {
    recursive: true,
    filter: (source) => !source.endsWith('/test'),
  });
  const git = spawnSync('git', ['init', '--quiet', '--initial-branch=main', root]);
  assert.equal(git.status, 0);
  return root;
}

test('init before scaffolding succeeds without generating app state', (t) => {
  const root = fixture(t);
  const before = readdirSync(root).sort();
  const result = spawnSync('bash', ['scripts/init.sh'], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /scaffold/i);
  assert.deepEqual(readdirSync(root).sort(), before);
});

test('gates fail before stack setup without invoking or downloading tools', (t) => {
  const root = fixture(t);
  const bin = join(root, 'bin');
  mkdirSync(bin);
  const marker = join(root, 'unexpected-tool-execution');
  writeFileSync(join(bin, 'npx'), '#!/bin/sh\ntouch "$HARNESS_TEST_MARKER"\nexit 99\n', { mode: 0o755 });
  const result = spawnSync(process.execPath, ['scripts/run-gates.mjs'], {
    cwd: root, encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, HARNESS_TEST_MARKER: marker },
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /stack-setup/);
  assert.equal(existsSync(marker), false);
});

function portableHarness(t) {
  const root = mkdtempSync(join(tmpdir(), 'scaffold-portable-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const path of ['scripts', '.agents', '.codex', '.playwright', 'docs', 'AGENTS.md', 'README.md', 'plugins.md']) {
    cpSync(new URL(`../../${path}`, import.meta.url), join(root, path), { recursive: true });
  }
  const bin = join(root, 'bin');
  const profile = join(root, 'empty-profile');
  mkdirSync(bin);
  mkdirSync(profile);
  symlinkSync(process.execPath, join(bin, 'node'));
  symlinkSync('/bin/bash', join(bin, 'bash'));
  const marker = join(root, 'unexpected-tool-execution');
  for (const tool of ['codex', 'claude', 'git', 'curl', 'wget', 'npm', 'npx']) {
    writeFileSync(join(bin, tool), '#!/bin/bash\nprintf "%s\\n" "$0" >> "$HARNESS_TEST_MARKER"\nexit 99\n', { mode: 0o755 });
  }
  return {
    root, profile, marker,
    env: { PATH: bin, HOME: profile, CODEX_HOME: join(profile, '.codex'), HARNESS_TEST_MARKER: marker },
  };
}

function runPortableSetup(copy) {
  return spawnSync('/bin/bash', [join(copy.root, 'scripts/setup-codex.sh')], {
    cwd: copy.profile, encoding: 'utf8', env: copy.env,
  });
}

test('a copied scaffold validates with an empty profile and no plugin or download tools', (t) => {
  const copy = portableHarness(t);
  const result = runPortableSetup(copy);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.ok(existsSync(join(copy.root, '.agents/skills/verify-change/SKILL.md')));
  assert.equal(existsSync(copy.marker), false);
  assert.deepEqual(readdirSync(copy.profile), []);
});

test('setup checks the evaluation behind a completed feature in the copied scaffold', (t) => {
  const copy = portableHarness(t);
  const directory = 'docs/F01-export';
  const filename = 'eval-report-2026-05-02T14-30-00Z.md';
  const reportPath = join(directory, filename);
  mkdirSync(join(copy.root, directory));
  const feature = {
    name: 'Export', priority: 1, wave: 1,
    status: 'done', cycles: 0, dependencies: [],
    started_at: '2026-05-02T14:00:00Z', updated_at: '2026-05-02T14:30:00Z',
    completed_at: '2026-05-02T14:30:00Z', failure_reason: null, report_path: reportPath,
  };
  function saveProgress(overrides = {}) {
    writeFileSync(join(copy.root, 'docs/prd_progress.json'), JSON.stringify({
      schema_version: 1, prd_path: 'docs/PRD.md', generated_at: feature.completed_at,
      features: { F01: { ...feature, ...overrides } },
    }));
  }
  function checkFailure(pattern) {
    const result = runPortableSetup(copy);
    assert.notEqual(result.status, 0, result.stdout);
    assert.match(result.stderr, pattern);
  }
  writeFileSync(join(copy.root, 'docs/PRD.md'), '# PRD\n\nThe export completes.\n');
  writeFileSync(join(copy.root, directory, 'contract.md'), [
    '# Contract: Export', '', '## Quality gates', '',
    '- **Harness tests** — `node --test` — all harness tests pass.', '',
    '## Coverage Manifest', '', '| PRD Acceptance Criterion | Covered by |', '|---|---|',
    '| The export completes | CLI-EXPORT-01 |', '', '## CLI', '',
    '#### `CLI-EXPORT-01` — export', '', '- given: valid input', '- when: export',
    '- then:', '  - output exists', '',
  ].join('\n'));
  const context = evaluationContext('F01', copy.root);
  const report = [
    '# Eval Report — F01 Export', '', '**Status:** `clean`',
    `**Commit:** \`${context.commit}\``,
    `**Implementation SHA-256:** \`${context.implementation_sha256}\``,
    `**Contract SHA-256:** \`${context.contract_sha256}\``,
    `**PRD SHA-256:** \`${context.prd_sha256}\``,
    '**Items:** `1` PASS · `0` FAIL · `0` BLOCKED · `0` MANUAL · `0` SKIPPED (out of `1`)',
    '**ACs:** `1` ✓ verified · `0` ✗ failed · `0` ⊘ undetermined (out of `1`)', '',
    '---', '', '## Quality gates', '', '- ✓ `Harness tests` — exit `0` — `node --test`', '',
    '## Coverage Manifest', '', '| AC (verbatim from PRD) | Mark | Items |', '|---|---|---|',
    '| The export completes | ✓ verified | `CLI-EXPORT-01` |', '',
    '## Items', '', '### CLI', '', '#### `CLI-EXPORT-01` — export', '', '**Verdict:** PASS', '',
    '**Evidence**', '', '<details>', '', 'export completed', '', '</details>', '',
  ].join('\n');
  const reportFile = join(copy.root, reportPath);
  saveProgress();
  checkFailure(/eval-report/);
  writeFileSync(reportFile, report.replace('# Eval Report — F01', '# Eval Report — F02'));
  checkFailure(/F01.*title/);
  writeFileSync(reportFile, report.replace('`clean`', '`pending`') + '\n**Status:** `clean`\n');
  checkFailure(/F01.*clean/);
  writeFileSync(reportFile, report.replace('`1` PASS', '`0` PASS').replace('`0` MANUAL', '`1` MANUAL'));
  checkFailure(/F01.*item/i);
  writeFileSync(reportFile, report.replace('`1` ✓ verified', '`0` ✓ verified'));
  checkFailure(/F01.*(?:ACs|acceptance criterion)/i);
  writeFileSync(reportFile, report);
  saveProgress({ report_path: join('docs/F02-other', filename) });
  checkFailure(/F01.*report_path/);
  saveProgress({ completed_at: null });
  checkFailure(/F01.*completed_at/);
  saveProgress({ failure_reason: 'export pending' });
  checkFailure(/F01.*failure_reason/);
  saveProgress();
  const valid = runPortableSetup(copy);
  assert.equal(valid.status, 0, valid.stderr);
  assert.equal(existsSync(copy.marker), false);
  writeFileSync(join(copy.root, 'scripts/source-change.mjs'), 'export const changed = true;\n');
  checkFailure(/Implementation SHA-256/);
  rmSync(join(copy.root, 'scripts/source-change.mjs'));
  assert.equal(runPortableSetup(copy).status, 0);
});

test('a copied scaffold creates a design kit without plugin or download tools', (t) => {
  const copy = portableHarness(t);
  const design = join(copy.root, 'design-example');
  const result = spawnSync(process.execPath, [join(copy.root, 'scripts/design-system.mjs'), 'init', design], {
    cwd: copy.profile, encoding: 'utf8', env: copy.env,
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.ok(existsSync(join(design, 'tokens.css')));
  assert.ok(existsSync(join(design, 'catalog.html')));
  assert.equal(existsSync(copy.marker), false);
  assert.deepEqual(readdirSync(copy.profile), []);
});

test('setup fails if a bundled procedure is missing instead of downloading a replacement', (t) => {
  const copy = portableHarness(t);
  rmSync(join(copy.root, '.agents/skills/adrs-management/references/upstream/agents/adr-analyzer.md'));
  const result = runPortableSetup(copy);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /adr-analyzer\.md/);
  assert.equal(existsSync(copy.marker), false);
});

test('setup rejects a procedure symlink that would depend on a personal profile', (t) => {
  const copy = portableHarness(t);
  const procedure = join(copy.root, '.agents/skills/adrs-management/references/upstream/agents/adr-analyzer.md');
  const personalFile = join(copy.profile, 'adr-analyzer.md');
  cpSync(procedure, personalFile);
  rmSync(procedure);
  symlinkSync(personalFile, procedure);
  const result = runPortableSetup(copy);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /adr-analyzer\.md/);
  assert.equal(existsSync(copy.marker), false);
});
