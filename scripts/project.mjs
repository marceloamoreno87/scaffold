#!/usr/bin/env node
// Runs the commands a project declares in scaffold.config.json. Keep this file stack-neutral.
import { spawn } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { CONFIG_FILE, ConfigError, TEST_KINDS, loadConfig, packageForFile } from './lib/project-config.mjs';
import { environmentIsReady, projectEnvironment, runSteps, startEnvironment, stopEnvironment } from './lib/project-environment.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MISSING_PREREQUISITE = 64;
const UNMATCHED_NAME = 'scaffold-probe-no-such-test-7f3a';
const USAGE = `Usage: node scripts/project.mjs <command>

  show                             Print every declared command
  check                            Validate ${CONFIG_FILE}
  verify                           Run every test kind, the false-green probe, and the gates
  init                             Prepare and start the environment
  stop [--clean]                   Stop it; --clean also removes development data
  test [${TEST_KINDS.slice(0, 5).join('|')}]
  test file <path>
  test name "<name>"
  gates                            Run every quality gate
  run <task> [arguments]           Run a declared task, such as a migration

test and gates accept --package <name>.`;

class UsageError extends Error {}

const log = (message) => console.log(`[project] ${message}`);
const quote = (value) => `'${value.replaceAll("'", `'\\''`)}'`;

function takePackage(args, config) {
  const index = args.indexOf('--package');
  if (index === -1) return Object.keys(config.packages);
  const [, name] = args.splice(index, 2);
  if (!Object.hasOwn(config.packages, name ?? '')) {
    throw new UsageError(`Unknown package "${name ?? ''}". Expected one of ${Object.keys(config.packages).join(', ')}.`);
  }
  return [name];
}

// Stream output while keeping it, so a run without tests can be recognized.
function execute(command, cwd, environment) {
  return new Promise((done) => {
    const child = spawn(command, { cwd, env: environment, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    for (const [source, target] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) {
      source.setEncoding('utf8');
      source.on('data', (chunk) => { output += chunk; target.write(chunk); });
    }
    child.once('error', (error) => done({ status: 1, output: error.message }));
    child.once('close', (status) => done({ status: status ?? 1, output }));
  });
}

async function runTest(config, name, kind, value) {
  const entry = config.packages[name];
  const test = entry.tests[kind];
  if (test.needs_environment && !environmentIsReady(config, root)) {
    console.error(`[project] ${name} ${kind} tests need the environment. Run ./scripts/init.sh first.`);
    return MISSING_PREREQUISITE;
  }
  const command = test.run.replaceAll(`{${kind}}`, () => quote(value ?? ''));
  log(`${name} ${kind}: ${command}`);
  const { status, output } = await execute(command, resolve(root, entry.path), projectEnvironment(config, root));
  if (status === 0 && test.ran_pattern && !new RegExp(test.ran_pattern, 'm').test(stripVTControlCharacters(output))) {
    console.error(`[project] ${name} ${kind}: the command passed without running any test.`);
    return 1;
  }
  return status;
}

function testTargets(config, kind, value, names) {
  if (kind !== 'file') return { names: names.filter((name) => config.packages[name].tests[kind]), value };
  const file = resolve(root, value);
  if (!existsSync(file) || !statSync(file).isFile()) throw new UsageError(`Test file not found: ${value}. Use a path relative to the repository root.`);
  const owner = packageForFile(config, root, file);
  if (!owner) throw new UsageError(`No declared package contains ${value}.`);
  return { names: config.packages[owner].tests.file ? [owner] : [], value: relative(resolve(root, config.packages[owner].path), file) };
}

async function testCommand(config, args) {
  const names = takePackage(args, config);
  const [kind = 'all', value, ...extra] = args;
  if (!TEST_KINDS.includes(kind)) throw new UsageError(`Unknown test kind "${kind}". Expected one of ${TEST_KINDS.join(', ')}.`);
  const takesValue = kind === 'file' || kind === 'name';
  if (takesValue !== Boolean(value) || extra.length) throw new UsageError(takesValue ? `test ${kind} takes one value.` : `test ${kind} takes no value. Use "test file <path>" or "test name <name>" to filter.`);
  const targets = testTargets(config, kind, value, names);
  if (!targets.names.length) {
    console.error(`[project] No selected package has ${kind} tests.`);
    return MISSING_PREREQUISITE;
  }
  if (kind === 'name' && targets.names.length > 1) {
    throw new UsageError(`Select the package that owns the test with --package. Expected one of ${targets.names.join(', ')}.`);
  }
  const results = [];
  for (const name of targets.names) results.push(await runTest(config, name, kind, targets.value));
  return results.find((status) => status !== 0) ?? 0;
}

async function gatesCommand(config, args) {
  const names = takePackage(args, config);
  if (args.length) throw new UsageError(`Unexpected argument for gates: ${args[0]}.`);
  const environment = projectEnvironment(config, root);
  const failed = [];
  for (const name of names) {
    const entry = config.packages[name];
    for (const gate of entry.gates) {
      log(`Gate ${name} / ${gate.name}: ${gate.run}`);
      const { status } = await execute(gate.run, resolve(root, gate.cwd ?? entry.path), environment);
      log(`Gate ${name} / ${gate.name}: ${status === 0 ? 'passed' : `FAILED with exit ${status}`}`);
      if (status !== 0) failed.push(`${name} / ${gate.name}`);
    }
  }
  if (failed.length) console.error(`[project] Failed gates: ${failed.join(', ')}`);
  else log('All gates passed.');
  return failed.length ? 1 : 0;
}

async function verifyCommand(config) {
  const problems = [];
  for (const [name, entry] of Object.entries(config.packages)) {
    for (const kind of ['all', 'unit', 'integration', 'e2e', 'changed']) {
      if (entry.tests[kind] && await runTest(config, name, kind) !== 0) problems.push(`${name}: ${kind} tests did not pass`);
    }
    if (!entry.tests.name) continue;
    log(`${name}: checking that an unmatched test name fails`);
    if (await runTest(config, name, 'name', UNMATCHED_NAME) === 0) {
      problems.push(`${name}: an unmatched test name passes. Use a stricter command or set ran_pattern`);
    }
  }
  if (await gatesCommand(config, []) !== 0) problems.push('quality gates did not pass');
  if (problems.length) console.error(`[project] Verification failed:\n  - ${problems.join('\n  - ')}`);
  else log('Verification passed.');
  return problems.length ? 1 : 0;
}

function runTask(config, [name, ...args]) {
  const tasks = config.tasks ?? {};
  if (!name || !Object.hasOwn(tasks, name)) throw new UsageError(`Unknown task "${name ?? ''}". Declared tasks: ${Object.keys(tasks).join(', ') || 'none'}.`);
  const task = tasks[name];
  const run = [task.run, ...args.filter((arg, index) => index !== 0 || arg !== '--').map(quote)].join(' ');
  runSteps([{ name, ...task, run }], root, projectEnvironment(config, root), 'Task');
  return 0;
}

function showCommand(config) {
  console.log(`Stack: ${config.stack}`);
  for (const step of config.setup ?? []) console.log(`Setup / ${step.name}: ${step.run}`);
  for (const service of config.services ?? []) console.log(`Service / ${service.name}: ${service.run}`);
  for (const [name, task] of Object.entries(config.tasks ?? {})) console.log(`Task / ${name}: ${task.run}`);
  for (const [name, entry] of Object.entries(config.packages)) {
    console.log(`\nPackage ${name} (${entry.path})`);
    for (const kind of TEST_KINDS) console.log(`  test ${kind}: ${entry.tests[kind]?.run ?? 'not applicable'}`);
    for (const gate of entry.gates) console.log(`  gate ${gate.name}: ${gate.run}`);
  }
  return 0;
}

const COMMANDS = {
  show: showCommand,
  check: () => { log(`${CONFIG_FILE} is valid.`); return 0; },
  verify: verifyCommand,
  init: async (config) => { await startEnvironment(config, root); return 0; },
  stop: async (config, args) => {
    if (args.some((arg) => arg !== '--clean')) throw new UsageError(`Unknown option for stop: ${args.join(' ')}. Expected --clean.`);
    await stopEnvironment(config, root, args.includes('--clean'));
    return 0;
  },
  test: testCommand,
  gates: gatesCommand,
  run: runTask,
};

async function main([command, ...args]) {
  if (!Object.hasOwn(COMMANDS, command ?? '')) throw new UsageError(command ? `Unknown command "${command}".` : 'Missing command.');
  const config = loadConfig(root);
  if (config) return COMMANDS[command](config, args);
  const message = `No ${CONFIG_FILE} yet. The scaffold harness is ready; use the stack-setup skill to configure the application.`;
  if (command === 'init' || command === 'stop') { log(message); return 0; }
  console.error(`[project] ${message}`);
  return MISSING_PREREQUISITE;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  console.error(`[project] ERROR: ${error.message}`);
  if (error instanceof UsageError) console.error(`\n${USAGE}`);
  process.exitCode = error instanceof UsageError || error instanceof ConfigError ? 2 : 1;
}
