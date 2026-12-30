// Shared by the drive scripts: a real browser on the running instance, plus the
// API and database to check what the browser did.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

// Playwright lives outside the checkout; verify.sh points NODE_PATH at it
const { chromium } = createRequire(`${process.env.NODE_PATH}/`)('playwright');

export { assert };
export const { WEB_URL, API_URL, PROJECT, EVIDENCE } = process.env;

export async function api(path, method = 'GET', body) {
  const res = await fetch(`${API_URL}/api${path}`, {
    method,
    headers: body && { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: res.status === 204 ? null : await res.json() };
}

export function sql(query) {
  return execFileSync('podman', ['exec', `${PROJECT}_db_1`, 'psql', '-U', 'fretlog', '-d', 'fretlog', '-tAc', query])
    .toString().trim();
}

// Drives run on the same database one after another, so each starts it empty
export function reset() {
  sql(`TRUNCATE sessions, session_songs, session_techniques, songs, song_tabs, techniques,
       suggestion_preferences, dismissed_suggestions RESTART IDENTITY CASCADE`);
}

export function today(daysAgo = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toLocaleDateString('sv-SE');
}

export async function drive(journey) {
  reset();
  const browser = await chromium.launch();
  const context = await browser.newContext({ baseURL: WEB_URL, viewport: { width: 1280, height: 900 } });
  context.setDefaultTimeout(15_000);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  let shots = 0;
  const shot = async name => {
    const file = `${String(++shots).padStart(2, '0')}-${name}.png`;
    await page.screenshot({ path: `${EVIDENCE}/${file}`, fullPage: true });
    console.log(`  shot ${file}`);
  };
  const ok = what => console.log(`ok  ${what}`);
  const visible = locator => locator.waitFor({ state: 'visible' });
  const gone = locator => locator.waitFor({ state: 'detached' });
  // Types into a library picker and takes the option with this text
  const pick = async (scope, placeholder, text, option = text) => {
    await scope.getByPlaceholder(placeholder).fill(text);
    await scope.getByRole('option', { name: option, exact: true }).click();
    await visible(scope.getByRole('button', { name: `Remove ${text}` }));
  };

  try {
    await journey({ page, context, shot, ok, visible, gone, pick });
    assert.deepEqual(errors, [], 'uncaught errors in the page');
    console.log('PASS');
  } catch (err) {
    await shot('failure').catch(() => {});
    console.log(`FAIL ${err.message}`);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}
