import { integrationQueue } from './integration-queue.mjs';

function principal(value) {
  if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9._@/-]{0,127}$/.test(value)) {
    throw new Error('Expected a canonical principal ID');
  }
  return value;
}

// Identities come from trusted project policy and authenticated transport.
// The review payload cannot supply its own identity or grant publication.
export function reviewedQueue({ authorFor, reviewer, review, validate, ...queue }) {
  const expected = principal(reviewer);
  if (![authorFor, review, validate].every(fn => typeof fn === 'function')) {
    throw new Error('Missing independent review policy');
  }
  return integrationQueue({
    ...queue,
    async validate(candidate) {
      const { id, parent, commit, tree, cwd } = candidate;
      const author = principal(await authorFor({ id, parent, commit, tree }));
      if (author === expected || await validate({ ...candidate }) !== true) return false;
      const response = await review({ id, parent, commit, tree, cwd });
      if (response?.principal !== expected) return false;
      const report = response.report;
      return report?.id === id && report.parent === parent && report.commit === commit
        && report.tree === tree && report.verdict === 'approve'
        && Array.isArray(report.blockers) && report.blockers.length === 0
        && typeof report.evidence === 'string' && report.evidence.trim().length > 0;
    },
  });
}
