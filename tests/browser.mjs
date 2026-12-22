import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';
import { preview } from 'vite';

const { dependencies } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const version = dependencies['fips-crypto'];
const guide = `https://github.com/fzheng/fips-crypto/blob/v${version}/docs/BITCOIN.md`;

const name = process.argv[2] ?? 'chromium';
const engine = { chromium, firefox, webkit }[name];
assert(engine, 'Choose chromium, firefox or webkit');
const pages = process.argv.includes('--pages');
const base = pages ? '/fips-crypto-demo/' : '/';
const deployed = pages && process.env.DEMO_URL;
if (deployed) {
  const target = new URL(deployed);
  assert(target.protocol === 'https:' && target.pathname.endsWith('/') && !target.search && !target.hash,
    'DEMO_URL must be a base HTTPS URL ending in /');
}
const server = deployed ? null : await preview({
  base,
  preview: { host: '127.0.0.1', port: 0, strictPort: true },
});
const url = deployed || 'http://127.0.0.1:' + server.httpServer.address().port + base;

async function login(tab, nickname) {
  await tab.getByLabel('Display name').fill(nickname);
  await tab.getByRole('button', { name: 'Start chatting' }).click();
  await tab.getByText('Connected', { exact: true }).waitFor();
}

async function checkMessenger(context) {
  const alice = await context.newPage();
  await alice.goto(url + '#messenger');
  await alice.getByRole('heading', { name: 'PQC Messenger' }).waitFor();
  const release = alice.getByRole('link', { name: `v${version}`, exact: true });
  assert.equal(await release.getAttribute('href'), `https://www.npmjs.com/package/fips-crypto/v/${version}`);
  await alice.reload();
  await login(alice, 'Alice');

  // The two tabs must share a browser profile for local peer discovery.
  const [bob] = await Promise.all([
    context.waitForEvent('page'),
    alice.getByRole('link', { name: 'Open second tab' }).click(),
  ]);
  await login(bob, 'Bob');
  await alice.getByRole('button', { name: /Bob/ }).click();
  const draft = alice.getByPlaceholder('Type a message');
  await draft.fill('Draft from Alice');
  await bob.getByRole('button', { name: /Alice/ }).click();

  await alice.getByRole('link', { name: 'Bitcoin Lab' }).click();
  await alice.getByRole('heading', { name: 'Bitcoin Lab' }).waitFor();
  await bob.getByPlaceholder('Type a message').fill('Hello from Bob');
  await bob.getByRole('button', { name: 'Send message' }).click();
  await alice.getByRole('link', { name: 'Back to chat' }).click();
  await alice.getByText('Hello from Bob', { exact: true }).waitFor();
  await alice.getByText('verified', { exact: true }).waitFor();
  assert.equal(await draft.inputValue(), 'Draft from Alice');
  await draft.press('Enter');
  await bob.getByText('Draft from Alice', { exact: true }).waitFor();
  await bob.getByText('verified', { exact: true }).waitFor();

  const buffer = Buffer.from('Public demo attachment');
  await alice.locator('input[type=file]').setInputFiles({ name: 'sample.txt', mimeType: 'text/plain', buffer });
  await bob.getByText('verified', { exact: true }).nth(1).waitFor();
  const [download] = await Promise.all([
    bob.waitForEvent('download'),
    bob.getByText('sample.txt', { exact: true }).click(),
  ]);
  assert.deepEqual(readFileSync(await download.path()), buffer);
}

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
  const context = await browser.newContext({ viewport: { width: 1280, height: 850 } });
  context.setDefaultTimeout(20000);
  const errors = [];
  context.on('page', tab => {
    tab.on('pageerror', error => errors.push(error.message));
    tab.on('websocket', socket => errors.push('Unexpected relay connection ' + socket.url()));
  });
  context.on('request', request => {
    const target = new URL(request.url());
    if (request.method() !== 'GET' || target.origin !== new URL(url).origin ||
        (target.protocol !== 'blob:' && !target.href.startsWith(url))) {
      errors.push('Unexpected request ' + request.method() + ' ' + request.url());
    }
  });
  context.on('response', response => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
  });

  const page = await context.newPage();
  await page.goto(pages ? url + '#bitcoin' : url);
  if (!pages) await page.getByRole('link', { name: 'Open Bitcoin Lab' }).click();
  const release = page.getByRole('link', { name: `fips-crypto v${version}`, exact: true });
  assert.equal(await release.getAttribute('href'), `https://www.npmjs.com/package/fips-crypto/v/${version}`);
  const docs = page.getByRole('link', { name: /View API and draft limits/ });
  assert.equal(await docs.getAttribute('href'), guide + '#shrincs-api');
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
  assert.equal(await docs.getAttribute('href'), guide + '#p2mr-api');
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
  if (pages) await checkMessenger(context);
  assert.deepEqual(errors, []);
  console.log(name, 'passed Bitcoin Lab' + (pages ? ' and PQC Messenger' : ''), 'at', url, 'without a relay or external requests.');
} finally {
  await browser?.close();
  if (home) rmSync(home, { recursive: true, force: true });
  server?.httpServer.closeAllConnections();
  await server?.close();
}
