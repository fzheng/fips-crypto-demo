import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';
import { preview } from 'vite';

const name = process.argv[2] ?? 'chromium';
const engine = { chromium, firefox, webkit }[name];
assert(engine, 'Choose chromium, firefox or webkit');
const server = await preview({ preview: { host: '127.0.0.1', port: 0, strictPort: true } });
const url = 'http://127.0.0.1:' + server.httpServer.address().port;
let browser;
let home;
try {
  if (engine === firefox && process.platform === 'darwin') {
    // macOS Firefox also writes app data outside the Playwright profile.
    home = mkdtempSync(join(tmpdir(), 'pqc-firefox-'));
    mkdirSync(join(home, 'Library', 'Application Support'), { recursive: true });
    mkdirSync(join(home, 'Downloads'));
  }
  browser = await engine.launch({
    env: home ? { ...process.env, HOME: home, CFFIXED_USER_HOME: home } : undefined,
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('websocket', socket => errors.push('Unexpected relay connection ' + socket.url()));
  page.on('request', request => requests.push(request));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
  });
  page.setDefaultTimeout(20000);

  await page.goto(url);
  await page.getByRole('link', { name: 'Open Bitcoin Lab' }).click();
  const input = page.getByLabel('Public sample text');
  const sign = page.getByRole('button', { name: 'Sign & verify' });
  await input.fill('  ');
  assert(await sign.isDisabled());
  await input.fill('A public message ₿');
  // A blocked worker should show an error and let the visitor retry.
  await page.evaluate(() => {
    const Worker = window.Worker;
    window.Worker = function () {
      window.Worker = Worker;
      throw new Error('Worker blocked');
    };
  });
  await sign.click();
  await page.getByRole('alert').waitFor();
  assert.equal(await page.getByText('Unavailable', { exact: true }).count(), 3);
  await sign.click();
  await page.getByText('✓ Verified', { exact: true }).waitFor();
  assert.equal(await page.getByRole('alert').count(), 0);
  assert.equal(await page.getByText('✕ Rejected', { exact: true }).count(), 2);
  await page.getByText('Signature · 5,777 bytes').click();
  assert.match(await page.locator('details[open] code').innerText(), /^ff[0-9a-f]{11552}$/);
  await input.fill('Different message');
  assert.equal(await page.getByText('Pending', { exact: true }).count(), 3);

  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole('button', { name: /Merkle proofs/ }).click();
  const status = page.locator('.proof-status');
  await status.getByText('✓ Verified').waitFor();
  for (const script of ['A', 'B']) {
    await page.getByRole('button', { name: new RegExp('Script ' + script) }).click();
    assert((await status.innerText()).includes('Script ' + script));
    const original = await page.locator('.proof-bytes').innerText();
    await page.getByRole('button', { name: 'Flip one bit' }).click();
    await status.getByText('✕ Rejected').waitFor();
    const changed = await page.locator('.proof-bytes').innerText();
    assert.equal(BigInt('0x' + original) ^ BigInt('0x' + changed), 1n);
    await page.getByRole('button', { name: 'Original proof' }).click();
    await status.getByText('✓ Verified').waitFor();
  }
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await page.reload();
  await page.getByRole('heading', { name: 'Bitcoin Lab' }).waitFor();
  await page.getByRole('link', { name: 'Back to demos' }).click();
  await page.getByRole('heading', { name: 'PQC Messenger' }).waitFor();
  assert.deepEqual(errors, []);
  assert(requests.every(req => req.method() === 'GET' && new URL(req.url()).origin === url));
  console.log(name + ' passed the production Bitcoin Lab checks without a relay or external requests.');
} finally {
  await browser?.close();
  if (home) rmSync(home, { recursive: true, force: true });
  server.httpServer.closeAllConnections();
  await server.close();
}
