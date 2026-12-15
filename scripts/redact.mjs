#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function redactEvidence(text) {
  return text
    .replace(/(\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+):([^\s/@]+)(@)/gi, '$1:[REDACTED]$3')
    .replace(/\bBearer\s+[a-z0-9._~+\/-]+=*/gi, 'Bearer [REDACTED]')
    .replace(/((?:"|')?(?:password|passwd|secret|client_secret|api[_-]?key|access[_-]?token|refresh[_-]?token|session[_-]?token|authorization|cookie|set-cookie)(?:"|')?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,}]+)/gi, '$1[REDACTED]');
}

function main() {
  process.stdout.write(redactEvidence(readFileSync(0, 'utf8')));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
