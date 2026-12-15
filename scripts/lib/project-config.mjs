import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

export const CONFIG_FILE = 'scaffold.config.json';
export const TEST_KINDS = ['all', 'unit', 'integration', 'e2e', 'changed', 'file', 'name'];
const PLACEHOLDERS = { file: '{file}', name: '{name}' };
const KEYS = {
  root: ['version', 'stack', 'ports', 'env', 'setup', 'services', 'teardown', 'clean', 'tasks', 'packages'],
  step: ['name', 'run', 'cwd'],
  service: ['name', 'run', 'cwd', 'port', 'port_env', 'env', 'ready'],
  ready: ['url', 'command', 'timeout_seconds'],
  package: ['path', 'tests', 'gates'],
  test: ['run', 'needs_environment', 'ran_pattern'],
};

export class ConfigError extends Error {}

export function loadConfig(root) {
  const path = join(root, CONFIG_FILE);
  if (!existsSync(path)) return null;
  let config;
  try {
    config = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new ConfigError(`${CONFIG_FILE} is not valid JSON: ${error.message}`);
  }
  const problems = validateConfig(config, root);
  if (problems.length) throw new ConfigError(`${CONFIG_FILE} is invalid:\n  - ${problems.join('\n  - ')}`);
  return config;
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isName = (value) => typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value);

export function validateConfig(config, root) {
  if (!isObject(config)) return ['Expected a JSON object.'];
  const problems = [];
  const check = (condition, message) => { if (!condition) problems.push(message); };
  const keys = (value, allowed, at) => {
    for (const key of Object.keys(value)) check(allowed.includes(key), `${at}: unknown field "${key}". Expected one of ${allowed.join(', ')}.`);
  };
  const directory = (path, at) => check(isProjectDirectory(root, path), `${at}: "${path}" must be an existing directory inside the project.`);
  const texts = (value, at) => {
    if (value === undefined) return;
    check(isObject(value) && Object.values(value).every((item) => typeof item === 'string'), `${at}: expected an object with string values.`);
  };
  const steps = (value, at) => {
    if (value === undefined) return;
    if (!Array.isArray(value)) { problems.push(`${at}: expected an array.`); return; }
    value.forEach((step, index) => {
      const where = `${at}[${index}]`;
      if (!isObject(step)) { problems.push(`${where}: expected an object with name and run.`); return; }
      keys(step, KEYS.step, where);
      check(isText(step.name) && isText(step.run), `${where}: name and run are required strings.`);
      if (step.cwd !== undefined) directory(step.cwd, where);
    });
  };

  keys(config, KEYS.root, 'config');
  check(config.version === 1, `version: expected 1, received ${JSON.stringify(config.version)}.`);
  check(isText(config.stack), 'stack: describe the languages, frameworks, and services in one line.');
  const ports = config.ports ?? {};
  check(isObject(ports), 'ports: expected an object of names and base ports.');
  for (const [name, port] of Object.entries(isObject(ports) ? ports : {})) {
    check(isName(name) && Number.isInteger(port) && port > 1023 && port < 64000, `ports.${name}: expected a lowercase name and a base port from 1024 to 63999.`);
  }
  texts(config.env, 'env');
  for (const list of ['setup', 'teardown', 'clean']) steps(config[list], list);
  checkServices(config, ports, { check, keys, texts, directory });
  check(config.tasks === undefined || isObject(config.tasks), 'tasks: expected an object of named tasks.');
  for (const [name, task] of Object.entries(isObject(config.tasks) ? config.tasks : {})) {
    check(isName(name), `tasks: "${name}" must be a lowercase name.`);
    steps([{ name, ...task }], `tasks.${name}`);
  }
  checkPackages(config, { check, keys, steps, directory });
  return problems;
}

function checkServices(config, ports, { check, keys, texts, directory }) {
  const services = config.services ?? [];
  if (!Array.isArray(services)) { check(false, 'services: expected an array.'); return; }
  const names = services.map((service) => service?.name);
  check(new Set(names).size === names.length, 'services: names must be unique.');
  services.forEach((service, index) => {
    const at = `services[${index}]`;
    if (!isObject(service)) { check(false, `${at}: expected an object.`); return; }
    keys(service, KEYS.service, at);
    check(isName(service.name) && isText(service.run), `${at}: expected a lowercase name and a run command.`);
    if (service.cwd !== undefined) directory(service.cwd, at);
    if (service.port !== undefined) check(Object.hasOwn(ports, service.port), `${at}: port "${service.port}" is not declared in ports.`);
    texts(service.env, `${at}.env`);
    if (service.ready === undefined) return;
    if (!isObject(service.ready)) { check(false, `${at}.ready: expected an object.`); return; }
    keys(service.ready, KEYS.ready, `${at}.ready`);
    check(isText(service.ready.url) !== isText(service.ready.command), `${at}.ready: declare either url or command.`);
    const timeout = service.ready.timeout_seconds;
    check(timeout === undefined || (Number.isFinite(timeout) && timeout > 0), `${at}.ready: timeout_seconds must be a positive number.`);
  });
}

function checkPackages(config, { check, keys, steps, directory }) {
  if (!isObject(config.packages) || !Object.keys(config.packages).length) {
    check(false, 'packages: declare at least one package. Use path "." for a single-package project.');
    return;
  }
  for (const [name, entry] of Object.entries(config.packages)) {
    const at = `packages.${name}`;
    if (!isName(name) || !isObject(entry)) { check(false, `${at}: expected a lowercase name and an object.`); continue; }
    keys(entry, KEYS.package, at);
    directory(entry.path, at);
    steps(entry.gates ?? null, `${at}.gates`);
    check(Array.isArray(entry.gates) && entry.gates.length > 0, `${at}.gates: declare at least one quality gate.`);
    if (!isObject(entry.tests)) { check(false, `${at}.tests: expected an object.`); continue; }
    keys(entry.tests, TEST_KINDS, `${at}.tests`);
    for (const kind of TEST_KINDS) checkTest(entry.tests[kind], kind, `${at}.tests.${kind}`, { check, keys });
  }
}

function checkTest(test, kind, at, { check, keys }) {
  if (test === null) return;
  if (!isObject(test)) { check(false, `${at}: expected an object with run, or null when the kind does not apply.`); return; }
  keys(test, KEYS.test, at);
  check(isText(test.run), `${at}: run is required.`);
  const placeholder = PLACEHOLDERS[kind];
  if (placeholder) check(String(test.run).includes(placeholder), `${at}: run must contain ${placeholder}.`);
  check(test.needs_environment === undefined || typeof test.needs_environment === 'boolean', `${at}: needs_environment must be a boolean.`);
  if (test.ran_pattern === undefined) return;
  try {
    new RegExp(test.ran_pattern, 'm');
  } catch (error) {
    check(false, `${at}: ran_pattern is not a valid regular expression: ${error.message}`);
  }
}

function isProjectDirectory(root, path) {
  if (!isText(path)) return false;
  const absolute = resolve(root, path);
  if (!existsSync(absolute) || !statSync(absolute).isDirectory()) return false;
  const inside = relative(realpathSync(root), realpathSync(absolute));
  return inside !== '..' && !inside.startsWith(`..${sep}`);
}

// Find the package that owns a file. The most specific path wins.
export function packageForFile(config, root, file) {
  const owners = Object.entries(config.packages).filter(([, entry]) => {
    const inside = relative(resolve(root, entry.path), file);
    return inside !== '..' && !inside.startsWith(`..${sep}`);
  });
  return owners.sort(([, a], [, b]) => resolve(root, b.path).length - resolve(root, a.path).length)[0]?.[0];
}
