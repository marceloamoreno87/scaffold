import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const driver = fileURLToPath(new URL('../../.agents/skills/implement-and-evaluate-tmux/scripts/team-driver.sh', import.meta.url));

async function waitForStatus(path, child) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (existsSync(path)) {
      const content = readFileSync(path, 'utf8');
      if (/^phase=done$/m.test(content)) return content;
    }
    if (child.exitCode !== null) throw new Error(`Driver exited early: ${child.exitCode}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error('Timed out waiting for driver status');
}

test('a stale success journal cannot override a failed Codex execution', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'scaffold-parallel-'));
  const wave = join(root, '.codex/worktrees/.wave-test');
  const worktree = join(root, '.codex/worktrees/F01-demo');
  const bin = join(root, 'bin');
  mkdirSync(join(wave, 'status'), { recursive: true });
  mkdirSync(join(worktree, 'docs/F01-demo'), { recursive: true });
  mkdirSync(bin);
  writeFileSync(join(worktree, 'docs/F01-demo/orchestration-old.md'), [
    '# Orchestration Journal — F01 Demo', '', '## Final Verdict', '',
    '**Status:** `success`', '**Total cycles:** `1`', '',
  ].join('\n'));
  writeFileSync(join(bin, 'codex'), '#!/bin/bash\nexit 42\n', { mode: 0o755 });
  const child = spawn('/bin/bash', [driver, 'F01', 'demo', wave, ''], {
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
    stdio: 'ignore',
  });
  t.after(() => {
    child.kill();
    rmSync(root, { recursive: true, force: true });
  });
  const status = await waitForStatus(join(wave, 'status/F01.status'), child);
  assert.match(status, /^codex_exit=42$/m);
  assert.match(status, /^status=aborted$/m);
  assert.doesNotMatch(status, /^status=success$/m);
});


test('a new successful journal is accepted when Codex exits cleanly', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'scaffold-parallel-success-'));
  const wave = join(root, '.codex/worktrees/.wave-test');
  const worktree = join(root, '.codex/worktrees/F01-demo');
  const bin = join(root, 'bin');
  mkdirSync(join(wave, 'status'), { recursive: true });
  mkdirSync(join(worktree, 'docs/F01-demo'), { recursive: true });
  mkdirSync(bin);
  writeFileSync(join(bin, 'codex'), '#!/bin/bash\nprintf \'# Orchestration Journal — F01 Demo\\n\\n## Final Verdict\\n\\n**Status:** `success`\\n**Total cycles:** `1`\\n\' > docs/F01-demo/orchestration-current.md\nexit 0\n', { mode: 0o755 });
  const child = spawn('/bin/bash', [driver, 'F01', 'demo', wave, ''], {
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
    stdio: 'ignore',
  });
  t.after(() => {
    child.kill();
    rmSync(root, { recursive: true, force: true });
  });
  const status = await waitForStatus(join(wave, 'status/F01.status'), child);
  assert.match(status, /^codex_exit=0$/m);
  assert.match(status, /^status=success$/m);
  assert.match(status, /^journal=docs\/F01-demo\/orchestration-current\.md$/m);
});
