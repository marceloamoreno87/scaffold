import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

const guidance = [
  'Review documentation accuracy',
  'Check affected tests and assertion strength',
  'Run affected contracts and regression tests',
  'Request domain review and verify recovery',
  'Request explicit owner review of controls and rollback',
];

export function classifyPath(path) {
  const name = path.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
  const tokens = name.split(/[^a-z0-9]+/);
  const has = pattern => tokens.some(token => pattern.test(token));
  if (/^(\.github|\.codex|\.agents|policies|infra|terraform|delivery)\//.test(name)
      || /^(agents\.md|scaffold\.(config|policy)\.|scripts\/[^/]+\.mjs$)/.test(name)
      || has(/^(codeowners|iam|terraform|tf|tfvars|rbac|secrets?|deploy|credentials)$/)) {
    return [4, 'delivery, infrastructure or policy'];
  }
  if (has(/^(auth|authn|authz|authentication|authorization|oauth2?|login|passwords?|tokens?|permissions?|payments?|billing|checkout|migrations?|schema|sql|crypto|security)$/)) {
    return [3, 'sensitive domain or data'];
  }
  if (/^docs\/(.*\/)?(contract|spec|plan)\.md$/.test(name)
      || /^docs\/prd[._]/.test(name)) return [2, 'requirements or contract'];
  if (/^(readme\.md|docs\/.+\.md)$/.test(name)) return [0, 'documentation'];
  if (/(^|\/)(__tests__|tests?)\/|[._]test\.[^/]+$/.test(name)) return [1, 'tests'];
  return [2, 'application or unknown path'];
}

export function classify(paths) {
  if (!paths.length) throw new Error('No changed paths to classify');
  let highest = 0;
  const files = paths.map(path => {
    const [rank, reason] = classifyPath(path);
    highest = Math.max(highest, rank);
    return { path, risk: 'R' + rank, reason };
  });
  return { risk: 'R' + highest, guidance: guidance[highest], files };
}

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' });
}

function commit(ref) {
  if (!ref) throw new Error('Provide --base <target branch or commit>');
  return git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}').trim();
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: {
    base: { type: 'string' }, head: { type: 'string', default: 'HEAD' },
  } });
  const head = commit(values.head);
  const base = git('merge-base', commit(values.base), head).trim();
  const paths = git('diff', '--no-ext-diff', '--no-renames', '--name-only',
    '-z', base, head, '--').split('\0').filter(Boolean);
  console.log(JSON.stringify({ base, head, ...classify(paths) }));
}
