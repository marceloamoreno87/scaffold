import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { itemBlocks, manifestRows } from './lib/completion.mjs';

export function critique(text) {
  const contract = text.replaceAll('\r\n', '\n');
  const rows = manifestRows(contract, 'Coverage Manifest');
  const issues = [];
  const ids = new Set();
  for (const { id, body } of itemBlocks(contract)) {
    if (ids.has(id)) issues.push('Duplicate item ' + id);
    ids.add(id);
    const item = body.split(/\n#{1,3} /)[0];
    for (const field of ['given', 'when', 'then']) {
      const match = item.match(new RegExp('^- ' + field + ':[ \\t]*(.*(?:\\n[ \\t]+- .*)*)', 'm'));
      const value = match?.[1].replace(/^[ \t]*- /gm, '').trim();
      if (!value || /^(TBD|TODO|TBC|\?+)$/i.test(value)) {
        issues.push(id + ': missing concrete ' + field);
      }
    }
  }
  if (!ids.size) issues.push('No contract items');
  if (!rows.length) issues.push('Empty Coverage Manifest');
  for (const [criterion, references, ...extra] of rows) {
    if (!criterion || !references || extra.length) {
      issues.push('Invalid coverage row: ' + criterion);
      continue;
    }
    for (const ref of references.split(',').map(value => value.trim())) {
      if (!ids.has(ref)) issues.push(criterion + ': unknown item ' + ref);
    }
  }
  return issues;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 3) throw new Error('Expected one contract.md path');
    const issues = critique(readFileSync(process.argv[2], 'utf8'));
    console.log(JSON.stringify({ structure: issues.length ? 'BLOCKED' : 'PASS', issues }));
    if (issues.length) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
