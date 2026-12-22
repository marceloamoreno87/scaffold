import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { diagnose } from '../doctor.mjs';

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), 'doctor-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (path, contents = '') => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), contents);
  };
  return { root, write };
}

test('new repository requires setup and remains empty', t => {
  const { root } = setup(t);
  const report = diagnose(root);
  assert.equal(report.empty, true);
  assert.deepEqual(report.next, ['preview-adoption', 'stack-setup']);
  assert.deepEqual(readdirSync(root), []);
});

test('reports existing client instructions and stack without exposing invalid config', t => {
  const { root, write } = setup(t);
  for (const path of ['go.mod', 'CLAUDE.md', 'GEMINI.md']) write(path);
  write('scaffold.config.json', '{"secret":"private-value"}');
  const report = diagnose(root);
  assert.deepEqual(report.instructions, ['CLAUDE.md', 'GEMINI.md']);
  assert.deepEqual(report.markers, ['go.mod']);
  assert.equal(report.configuration, 'invalid');
  assert.ok(!JSON.stringify(report).includes('private-value'));
});

test('blocks symlinks in both directory and config paths', t => {
  const { root } = setup(t);
  for (const path of ['scripts', 'scaffold.config.json']) symlinkSync(root, join(root, path));
  const report = diagnose(root);
  assert.ok(report.blocked.includes('scripts/project.mjs'));
  assert.equal(report.configuration, 'blocked');
  assert.equal(report.readyToVerify, false);
});

test('checks monorepo configuration without executing project commands', t => {
  const { root, write } = setup(t);
  for (const file of diagnose(root).missing) write(file);
  const pack = path => ({
    path, tests: { all: { run: 'touch unexpected' }, unit: null, integration: null,
      e2e: null, changed: null, file: null, name: null },
    gates: [{ name: 'check', run: 'touch unexpected' }],
  });
  write('api/go.mod');
  write('scaffold.config.json', JSON.stringify({ version: 1, stack: 'mixed',
    packages: { app: pack('.'), api: pack('api') } }));
  const report = diagnose(root);
  assert.deepEqual(report.packages, ['app', 'api']);
  assert.equal(report.readyToVerify, true);
  assert.ok(!existsSync(join(root, 'unexpected')));
  assert.ok(!existsSync(join(root, 'api/unexpected')));
});
