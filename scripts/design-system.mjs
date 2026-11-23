#!/usr/bin/env node
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';

const templates = fileURLToPath(new URL('../.agents/skills/design-system/templates/', import.meta.url));
const keyPattern = /^[a-z][a-z0-9-]*$/;
const aliasPattern = /^\{([a-z][a-z0-9.-]*)\}$/;
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function flatten(tree, prefix = '', result = new Map(), names = new Set()) {
  assert.ok(object(tree), `Invalid token group: ${prefix || 'root'}; expected an object.`);
  for (const [key, value] of Object.entries(tree)) {
    assert.match(key, keyPattern, `Invalid name: ${key}; expected kebab-case.`);
    const path = prefix ? `${prefix}.${key}` : key;
    if (object(value)) {
      flatten(value, path, result, names);
      continue;
    }
    assert.ok(typeof value === 'string' && value.trim(), `Token ${path}: expected a CSS string or an alias such as {group.name}.`);
    const name = path.replaceAll('.', '-');
    assert.ok(!names.has(name), `CSS name collision: ${path} -> --${name}.`);
    names.add(name);
    result.set(path, value);
  }
  return result;
}

function validateReferences(tokens) {
  const checked = new Set();
  function visit(path, visiting = new Set()) {
    assert.ok(tokens.has(path), `Unknown alias: ${path}.`);
    assert.ok(!visiting.has(path), `Alias cycle: ${[...visiting, path].join(' -> ')}.`);
    if (checked.has(path)) return;
    const value = tokens.get(path);
    const alias = value.match(aliasPattern);
    if (alias) visit(alias[1], new Set([...visiting, path]));
    else assert.ok(!/[;{}<>\\]|\/\*|\*\/|url\s*\(|var\s*\(|@import/i.test(value), `Invalid value at ${path}: use a local CSS value or an alias such as {group.name}.`);
    checked.add(path);
  }
  for (const path of tokens.keys()) visit(path);
}

function declarations(tokens) {
  return [...tokens].map(([path, value]) => {
    const alias = value.match(aliasPattern);
    const css = alias ? `var(--${alias[1].replaceAll('.', '-')})` : value;
    return `  --${path.replaceAll('.', '-')}: ${css};`;
  }).join('\n');
}

function compile(data) {
  assert.equal(data.version, 1, 'Expected token format version 1.');
  assert.ok(object(data.themes) && Object.keys(data.themes).length, 'Expected at least one theme.');
  assert.ok(Object.hasOwn(data.themes, data.defaultTheme), 'defaultTheme must identify an existing theme.');
  const base = flatten(data.tokens);
  validateReferences(base);
  const defaults = flatten(data.themes[data.defaultTheme]);
  const blocks = ['/* Generated from tokens.json. Edit the source and run design-system.mjs build. */', `:root {\n${declarations(base)}\n${declarations(defaults)}\n}`];
  let expected;
  for (const [name, tree] of Object.entries(data.themes)) {
    assert.match(name, keyPattern, `Invalid theme: ${name}.`);
    const theme = flatten(tree);
    const keys = [...theme.keys()].sort();
    expected ??= keys;
    assert.deepEqual(keys, expected, `Theme ${name}: all themes must define the same semantic tokens.`);
    const cssNames = new Set([...base.keys()].map((key) => key.replaceAll('.', '-')));
    for (const path of theme.keys()) {
      assert.ok(!cssNames.has(path.replaceAll('.', '-')), `Theme token conflicts with a base token: ${path}.`);
    }
    validateReferences(new Map([...base, ...theme]));
    blocks.push(`[data-theme="${name}"] {\n${declarations(theme)}\n}`);
  }
  return `${blocks.join('\n\n')}\n`;
}

function init(dir) {
  assert.ok(!existsSync(dir) || readdirSync(dir).length === 0, `Destination is not empty: ${dir}. Use build to update the existing stylesheet.`);
  const files = readdirSync(templates).map((name) => [name, readFileSync(join(templates, name), 'utf8')]);
  const data = JSON.parse(files.find(([name]) => name === 'tokens.json')[1]);
  const css = compile(data);
  mkdirSync(dir, { recursive: true });
  for (const [name, content] of files) writeFileSync(join(dir, name), content, { flag: 'wx' });
  writeFileSync(join(dir, 'tokens.css'), css, { flag: 'wx' });
  console.log(`[design] Created the sample design kit in ${dir}. Complete the design brief before adopting it for your product.`);
}

function preview(dir) {
  const root = realpathSync(dir);
  const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
  const home = existsSync(join(root, 'catalog.html')) ? '/catalog.html' : '/design/catalog.html';
  const server = createServer((request, response) => {
    if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405).end(); return; }
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      const path = realpathSync(resolve(root, `.${pathname === '/' ? home : pathname}`));
      if (!path.startsWith(`${root}${sep}`)) { response.writeHead(403).end(); return; }
      const data = readFileSync(path);
      response.writeHead(200, { 'Content-Type': `${types[extname(path)] || 'application/octet-stream'}; charset=utf-8`, 'Cache-Control': 'no-store' });
      response.end(request.method === 'HEAD' ? undefined : data);
    } catch {
      response.writeHead(404).end('Local file not found.');
    }
  });
  server.on('error', (error) => { console.error(`[design] Preview unavailable: ${error.message}`); process.exitCode = 1; });
  server.listen(0, '127.0.0.1', () => {
    console.log(`[design] Local preview: http://127.0.0.1:${server.address().port}${home} (press Ctrl+C to stop).`);
  });
}

try {
  const [command, directory = 'docs/design', ...extra] = process.argv.slice(2);
  assert.ok(['init', 'build', 'preview'].includes(command) && !extra.length, 'Usage: node scripts/design-system.mjs init|build|preview [directory].');
  const dir = resolve(directory);
  if (command === 'init') init(dir);
  else if (command === 'preview') preview(dir);
  else {
    const css = compile(JSON.parse(readFileSync(join(dir, 'tokens.json'), 'utf8')));
    writeFileSync(join(dir, 'tokens.css'), css);
    console.log(`[design] Validated tokens and themes. Generated CSS at ${join(dir, 'tokens.css')}.`);
  }
} catch (error) {
  console.error(`[design] FAILED: ${error.message}`);
  process.exitCode = 1;
}
