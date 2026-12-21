import { test } from 'node:test';
import assert from 'node:assert/strict';
import { critique } from '../critique-contract.mjs';

const contract = [
  '## Coverage Manifest', '', '| PRD Acceptance Criterion | Covered by |', '|---|---|',
  '| The export completes | CLI-EXPORT-01 |', '', '## CLI', '',
  '#### `CLI-EXPORT-01` — export', '', '- given: valid input', '- when: export',
  '- then:', '  - output exists', '',
].join('\n');

test('accepts the existing export contract with either newline convention', () => {
  assert.deepEqual(critique(contract), []);
  assert.deepEqual(critique(contract.replaceAll('\n', '\r\n')), []);
});

for (const [name, input, reason] of [
  ['empty', '', /No contract items/],
  ['missing coverage', contract.replace('Coverage Manifest', 'Other'), /Empty Coverage/],
  ['unknown reference', contract.replace('CLI-EXPORT-01', 'UNKNOWN'), /unknown item/],
  ['duplicate ID', contract + contract, /Duplicate item/],
  ['missing given', contract.replace('valid input', ''), /concrete given/],
  ['missing action', contract.replace('when: export', 'when: TODO'), /concrete when/],
  ['missing result', contract.replace('  - output exists', '- notes: text'), /concrete then/],
]) {
  test(name, () => assert.match(critique(input).join('\n'), reason));
}
