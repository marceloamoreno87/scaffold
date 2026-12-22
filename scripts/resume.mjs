import { checkpoint, git, validateNotes } from './handoff.mjs';

function resume(id) {
  const current = checkpoint(id);
  const path = 'docs/handoffs/' + id + '.json';
  const source = git('ls-tree', '--name-only', current.revision, '--', path) || 'handoffs/' + id + '.json';
  const record = JSON.parse(git('show', current.revision + ':' + source));
  const { revision, notes } = record;
  const keys = ['version', 'id', 'revision', 'name', 'status', 'notes'];
  if (record.version !== 1 || record.id !== id || typeof revision !== 'string'
      || revision.length !== current.revision.length || !/^[0-9a-f]+$/.test(revision)
      || Object.keys(record).some(key => !keys.includes(key))) throw new Error('Invalid record');
  git('merge-base', '--is-ancestor', revision, current.revision);
  const original = JSON.parse(git('show', revision + ':docs/prd_progress.json')).features[id];
  if (record.name !== original.name || record.status !== original.status) throw new Error('Invalid snapshot');
  validateNotes(notes, revision);

  const changed = git('diff', '--no-ext-diff', '--no-renames', '--name-only', '-z',
    revision, current.revision, '--').split('\0').filter(p => p && p !== source && !/^docs\/handoffs\/F\d{2,}\.json$/.test(p));
  const { features } = JSON.parse(git('show', current.revision + ':docs/prd_progress.json'));
  const dependencies = features[id].dependencies;
  if (!Array.isArray(dependencies) || dependencies.some(d => typeof d !== 'string' || !/^F\d{2,}$/.test(d))) {
    throw new Error('Invalid dependencies');
  }
  const pending = dependencies.filter(d => features[d]?.status !== 'done');
  const reasons = [];
  if (changed.length) reasons.push('checkout-changed');
  if (pending.length) reasons.push('dependencies');
  if (notes.blockers.length) reasons.push('blockers');
  if (!['pending', 'implementing', 'implemented'].includes(current.status)) reasons.push('feature-status');
  if (reasons.length) {
    process.exitCode = 1;
    return { result: 'REVIEW', current, revision, reasons, changed, pending, blockerCount: notes.blockers.length };
  }
  return { result: 'READY', current, revision, notes };
}

try {
  if (process.argv.length !== 3) throw new Error('Expected feature ID');
  console.log(JSON.stringify(resume(process.argv[2]), null, 2));
} catch {
  console.error('Cannot resume. Check clean root, feature, committed handoff, evidence and Git ancestry.');
  process.exitCode = 2;
}
