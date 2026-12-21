import assert from 'node:assert/strict';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { evaluationContext } from '../evaluation-context.mjs';

function section(text, name) {
  const match = text.match(new RegExp(`^## ${name}\\s*$`, 'm'));
  if (!match) return '';
  const start = match.index + match[0].length;
  const next = text.slice(start).match(/^##\s/m);
  return text.slice(start, next ? start + next.index : undefined);
}

export function itemBlocks(text) {
  const headings = [...text.matchAll(/^#{4,5}\s+`([^`]+)`[^\n]*$/gm)];
  return headings.map((heading, index) => ({
    id: heading[1],
    body: text.slice(heading.index, headings[index + 1]?.index),
  }));
}

export function manifestRows(text, name) {
  return section(text, name).split('\n').filter((line) => /^\|.*\|$/.test(line)).slice(2).map((line) =>
    line.slice(1, -1).split('|').map((cell) => cell.trim()),
  );
}

function validateContext(root, id, report) {
  const current = evaluationContext(id, root);
  for (const [label, key] of [
    ['Implementation SHA-256', 'implementation_sha256'],
    ['Contract SHA-256', 'contract_sha256'],
    ['PRD SHA-256', 'prd_sha256'],
  ]) {
    const match = report.match(new RegExp('^\\*\\*' + label + ':\\*\\* `([a-f0-9]{64})`$', 'm'));
    assert.ok(match, `${id}: missing ${label}`);
    assert.equal(match[1], current[key], `${id}: ${label} does not match the current evaluation input`);
  }
  assert.match(report, /^\*\*Commit:\*\* `(?:[a-f0-9]{40,64}|unavailable)`$/m, `${id}: missing evaluation commit`);
}

function validateGates(id, contract, report) {
  const declared = [...section(contract, 'Quality gates').matchAll(/^- \*\*(.+?)\*\* — `([^`]+)`/gm)];
  const actual = [...section(report, 'Quality gates').matchAll(/^- (✓|✗|—) `(.+?)` — exit `(\d+)` — `([^`]+)`/gm)];
  assert.equal(actual.length, declared.length, `${id}: quality gate count differs from the contract`);
  declared.forEach((gate, index) => {
    assert.equal(actual[index][2], gate[1], `${id}: quality gate order or name differs from the contract`);
    assert.equal(actual[index][1], '✓', `${id}: quality gate did not pass: ${gate[1]}`);
    assert.equal(actual[index][3], '0', `${id}: quality gate has a nonzero exit: ${gate[1]}`);
    assert.equal(actual[index][4], gate[2], `${id}: quality gate command differs from the contract: ${gate[1]}`);
  });
}

export function validateFeatureCompletion(root, id, feature) {
  assert.ok(typeof feature.completed_at === 'string' && Number.isFinite(Date.parse(feature.completed_at)),
    `${id}: completed_at is missing or invalid`);
  assert.ok(feature.failure_reason == null, `${id}: done status has a failure_reason`);
  const path = feature.report_path;
  const expectedPath = new RegExp(`^docs/${id}-[^/]+/eval-report-[^/]+\\.md$`);
  assert.ok(typeof path === 'string' && expectedPath.test(path), `${id}: report_path must point to this feature's evaluation`);
  const file = resolve(root, path);
  assert.ok(existsSync(file) && statSync(file).isFile(), `${id}: missing report: ${path}`);
  assert.equal(realpathSync(file), resolve(realpathSync(root), path), `${id}: report_path must identify this feature's local report`);

  const report = readFileSync(file, 'utf8');
  const header = report.split(/^(?:---|##\s).*$/m, 1)[0].replaceAll('`', '');
  assert.match(header, new RegExp(`^# Eval Report — ${id}\\b`), `${id}: report title is missing or identifies another feature`);
  assert.match(header, /^\*\*Status:\*\*[ \t]+clean[ \t]*\r?$/m, `${id}: missing clean verdict in the report header`);
  const items = header.match(/^\*\*Items:\*\* (\d+) PASS · (\d+) FAIL · (\d+) BLOCKED · (\d+) MANUAL · (\d+) SKIPPED \(out of (\d+)\)$/m);
  assert.ok(items, `${id}: Items summary is incomplete or inconsistent with done`);
  assert.ok(Number(items[6]) > 0, `${id}: a clean evaluation requires at least one contract item`);
  assert.equal(Number(items[1]), Number(items[6]), `${id}: every contract item must PASS`);
  assert.equal(Number(items[1]) + Number(items[2]) + Number(items[3]) + Number(items[4]) + Number(items[5]), Number(items[6]), `${id}: Items totals are inconsistent`);
  const acs = header.match(/^\*\*ACs:\*\* (\d+) ✓ verified · (\d+) ✗ failed · (\d+) ⊘ undetermined \(out of (\d+)\)$/m);
  assert.ok(acs && Number(acs[4]) > 0, `${id}: a clean evaluation requires at least one acceptance criterion`);
  assert.equal(Number(acs[1]), Number(acs[4]), `${id}: every acceptance criterion must be verified`);
  assert.equal(Number(acs[1]) + Number(acs[2]) + Number(acs[3]), Number(acs[4]), `${id}: AC totals are inconsistent`);

  const contractFile = join(dirname(file), 'contract.md');
  assert.ok(existsSync(contractFile), `${id}: missing contract for completed feature`);
  const contract = readFileSync(contractFile, 'utf8');
  const contractItems = itemBlocks(contract);
  const reportItems = itemBlocks(section(report, 'Items'));
  assert.ok(contractItems.length > 0, `${id}: contract has no executable items`);
  assert.equal(new Set(contractItems.map((item) => item.id)).size, contractItems.length, `${id}: duplicate contract item IDs`);
  assert.deepEqual(reportItems.map((item) => item.id), contractItems.map((item) => item.id), `${id}: report items differ from contract.md`);
  for (const item of reportItems) {
    assert.match(item.body, /^\*\*Verdict:\*\* PASS$/m, `${id}: ${item.id} did not PASS`);
    const evidence = item.body.match(/\*\*Evidence\*\*[\s\S]*?<details>([\s\S]*?)<\/details>/);
    assert.ok(evidence && evidence[1].trim(), `${id}: ${item.id} has no recorded evidence`);
  }

  const declaredCoverage = manifestRows(contract, 'Coverage Manifest');
  const actualCoverage = manifestRows(report, 'Coverage Manifest');
  assert.ok(declaredCoverage.length > 0, `${id}: contract Coverage Manifest is empty`);
  assert.equal(actualCoverage.length, declaredCoverage.length, `${id}: acceptance criteria differ from the contract`);
  declaredCoverage.forEach((row, index) => {
    assert.ok(row[0] && row[1], `${id}: incomplete contract Coverage Manifest row`);
    for (const item of row[1].split(',').map((value) => value.trim())) {
      assert.ok(contractItems.some((candidate) => candidate.id === item), `${id}: unknown covering item ${item}`);
    }
    assert.equal(actualCoverage[index][0], row[0], `${id}: acceptance criterion order or text differs from the contract`);
    assert.equal(actualCoverage[index][1], '✓ verified', `${id}: acceptance criterion is not verified: ${row[0]}`);
    assert.equal(actualCoverage[index][2]?.replaceAll('`', ''), row[1], `${id}: covering items differ from the contract: ${row[0]}`);
  });
  assert.equal(Number(acs[4]), declaredCoverage.length, `${id}: AC totals differ from the Coverage Manifest`);
  validateGates(id, contract, report);
  validateContext(root, id, report);
}
