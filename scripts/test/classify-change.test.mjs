import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify } from '../classify-change.mjs';

for (const [path, risk] of [
  ['README.md', 'R0'],
  ['docs/setup.md', 'R0'],
  ['scripts/test/parser.test.mjs', 'R1'],
  ['src/unknown.go', 'R2'],
  ['docs/PRD.md', 'R2'],
  ['docs/F01-orders/contract.md', 'R2'],
  ['src/processPayment.ts', 'R3'],
  ['test/auth.test.ts', 'R3'],
  ['db/migrations/001.sql', 'R3'],
  ['.github/workflows/test.yml', 'R4'],
  ['.agents/skills/evaluator/SKILL.md', 'R4'],
  ['scripts/check-pr-size.mjs', 'R4'],
  ['scaffold.config.json', 'R4'],
]) {
  test(path + ' gets ' + risk, () => assert.equal(classify([path]).risk, risk));
}

test('retains per-file reasons and highest risk regardless of order', () => {
  const paths = ['docs/guide.md', 'infra/main.tf', 'src/checkout.ts'];
  const report = classify(paths);
  assert.equal(report.risk, 'R4');
  assert.equal(classify(paths.reverse()).risk, 'R4');
  assert.ok(report.files.every(file => file.reason));
  assert.deepEqual(report.files.map(file => file.risk), ['R0', 'R4', 'R3']);
});

test('empty changes cannot be classified as low risk', () => {
  assert.throws(() => classify([]), /No changed paths/);
});
