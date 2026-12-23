import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadConfig } from './lib/project-config.mjs';
import { environmentIsReady } from './lib/project-environment.mjs';

const digest = data => createHash('sha256').update(data).digest('hex');
const sizes = { mobile: { width: 390, height: 844 }, desktop: { width: 1366, height: 768 } };

export function validate({ service, path, button, heading, maxMs, baseline = {} }) {
  if (![service, button, heading].every(s => typeof s === 'string' && s.trim())
      || typeof path !== 'string' || !/^\/(?!\/)[\w./-]*$/.test(path)
      || new URL(path, 'http://127.0.0.1').pathname !== path
      || !Number.isInteger(maxMs) || maxMs < 1 || maxMs > 30000
      || !baseline || typeof baseline !== 'object' || Array.isArray(baseline)
      || Object.entries(baseline).some(([k, v]) => !Object.hasOwn(sizes, k)
        || typeof v !== 'string' || !/^[a-f0-9]{64}$/.test(v))) throw Error('Invalid UI plan');
}

async function run(browser, origin, plan, name, dir) {
  const context = await browser.newContext({ viewport: sizes[name], serviceWorkers: 'block', reducedMotion: 'reduce' });
  const failures = new Set();
  try {
    context.setDefaultTimeout(30000);
    await context.route('**/*', async route => {
      if (new URL(route.request().url()).origin === origin) {
        try {
          const response = await route.fetch({ maxRedirects: 0, timeout: 15000 });
          if (response.status() < 300 || response.status() >= 400) return await route.fulfill({ response });
        } catch { /* Treat failed requests as verification failures. */ }
      }
      failures.add('blocked-or-failed-request');
      return route.abort();
    });
    const page = await context.newPage();
    page.on('pageerror', () => failures.add('page-error'));
    const heading = page.getByRole('heading', { name: plan.heading, exact: true });
    const start = performance.now();
    if (!(await page.goto(origin + plan.path))?.ok()) throw Error();
    if (await heading.isVisible()) return { name, failures: ['already-visible'] };
    await page.getByRole('button', { name: plan.button, exact: true }).click();
    await heading.waitFor({ state: 'visible' });
    const elapsedMs = Math.ceil(performance.now() - start);
    if (elapsedMs > plan.maxMs) failures.add('slow');
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) failures.add('overflow');
    const png = await page.screenshot({ animations: 'disabled', path: join(dir, name + '.png') });
    const sha256 = digest(png);
    if (!plan.baseline?.[name]) failures.add('missing-baseline');
    else if (plan.baseline[name] !== sha256) failures.add('visual-change');
    if (new URL(page.url()).origin !== origin || !await heading.isVisible()) failures.add('unexpected-state');
    return { name, elapsedMs, sha256, failures: [...failures] };
  } catch {
    return { name, failures: [...failures, 'journey-error'] };
  } finally {
    await context.close();
  }
}

export async function verify(browser, port, plan) {
  validate(plan);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error();
  const dir = mkdtempSync(join(tmpdir(), 'ui-check-'));
  const checks = [];
  for (const name of Object.keys(sizes)) checks.push(await run(browser, 'http://127.0.0.1:' + port, plan, name, dir));
  return { dir, checks, passed: checks.every(c => !c.failures.length) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let browser;
  try {
    const root = process.cwd();
    const bytes = readFileSync(process.argv[2]);
    const plan = JSON.parse(bytes);
    validate(plan);
    const config = loadConfig(root);
    const service = config.services.find(s => s.name === plan.service);
    if (!service?.port || !environmentIsReady(config, root)) throw Error();
    const port = JSON.parse(readFileSync(join(root, '.pids/ports.json')))[service.port];
    browser = await createRequire(import.meta.url)('playwright-core').chromium.launch({ channel: 'chrome' });
    const report = await verify(browser, port, plan);
    report.passed &&= environmentIsReady(config, root);
    console.log(JSON.stringify({ planSha256: digest(bytes), ...report }));
    if (!report.passed) process.exitCode = 1;
  } catch {
    console.error('Check UI plan, managed service, playwright-core and Chrome installation.');
    process.exitCode = 2;
  } finally {
    await browser?.close();
  }
}
