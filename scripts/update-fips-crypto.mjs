import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const registry = 'https://registry.npmjs.org/fips-crypto';
const archiveURL = version => `${registry}/-/fips-crypto-${version}.tgz`;
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const readJSON = path => JSON.parse(readFileSync(path, 'utf8'));

export function shouldUpdate(current, latest) {
  assert(typeof current === 'string' && stable.test(current), 'Expected an exact stable pin');
  assert(typeof latest === 'string' && latest.length <= 128, 'Invalid npm version');
  if (/^\d+\.\d+\.\d+-[\w.-]+$/.test(latest)) return false;
  assert(stable.test(latest), 'Invalid npm version');
  const previous = current.split('.').map(BigInt);
  const next = latest.split('.').map(BigInt);
  const change = previous.findIndex((n, i) => n !== next[i]);
  return change !== -1 && next[change] > previous[change];
}

export function checkArchive(release, bytes) {
  assert.equal(release.name, 'fips-crypto');
  assert.equal(release.dist.tarball, archiveURL(release.version));
  const integrity = 'sha512-' + createHash('sha512').update(bytes).digest('base64');
  assert.equal(release.dist.integrity, integrity, 'npm archive integrity mismatch');
  return integrity;
}

// A different dependency graph or new install requirements need a reviewed lockfile.
export function checkManifest(pkg, version, locked) {
  assert.equal(pkg.name, 'fips-crypto');
  assert.equal(pkg.version, version);
  for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies',
    'bundledDependencies', 'bundleDependencies']) {
    assert.equal(Object.keys(pkg[field] ?? {}).length, 0, `Unexpected ${field}`);
  }
  assert.equal(pkg.license, locked.license);
  assert.deepEqual(pkg.engines, locked.engines);
  const bin = Object.fromEntries(Object.entries(pkg.bin ?? {}).map(([k, v]) => [k, v.replace(/^\.\//, '')]));
  assert.deepEqual(bin, locked.bin);
}

function download(url) {
  return execFileSync('curl', ['--fail', '--silent', '--show-error', '--retry', '2',
    '--max-time', '30', '--max-filesize', '16777216', url], { maxBuffer: 16 * 1024 * 1024 });
}

function check(current, locked, verifyCurrent) {
  const release = JSON.parse(download(`${registry}/latest`));
  const { version } = release;
  const newer = shouldUpdate(current, version);
  if (newer || (verifyCurrent && version === current)) {
    // Never follow a URL from the registry metadata. Verify the actual npm bytes.
    const bytes = download(archiveURL(version));
    const integrity = checkArchive(release, bytes);
    const dir = mkdtempSync(join(tmpdir(), 'fips-crypto-'));
    try {
      const file = join(dir, `fips-crypto-${version}.tgz`);
      writeFileSync(file, bytes);
      execFileSync('gh', ['attestation', 'verify', file, '--repo', 'fzheng/fips-crypto',
        '--signer-workflow', 'fzheng/fips-crypto/.github/workflows/publish.yml',
        '--source-ref', `refs/tags/v${version}`], { stdio: 'inherit' });
      const manifest = JSON.parse(execFileSync('tar', ['-xOf', file, 'package/package.json']));
      checkManifest(manifest, version, locked);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    if (!newer) assert.equal(integrity, locked.integrity, 'Current pin integrity mismatch');
    if (newer) appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\nintegrity=${integrity}\n`);
  }
  console.log(newer ? `Testing fips-crypto ${current} → ${version}` : `No stable upgrade from ${current}.`);
}

// Run before npm ci and reproduce in a fresh checkout after CI passes.
export function applyUpdate(root, version, integrity) {
  const pkg = readJSON(join(root, 'package.json'));
  const lock = readJSON(join(root, 'package-lock.json'));
  const current = pkg.dependencies['fips-crypto'];
  const entry = lock.packages['node_modules/fips-crypto'];
  assert(shouldUpdate(current, version), 'Expected a newer stable release');
  assert(/^sha512-[A-Za-z0-9+/]{86}==$/.test(integrity), 'Invalid SHA-512 integrity');
  assert.equal(lock.packages[''].dependencies['fips-crypto'], current);
  assert.equal(entry.version, current);
  assert.equal(entry.resolved, archiveURL(current));

  const docs = ['README.md', 'DEVELOPMENT.md'].map(name => {
    const path = join(root, name);
    const original = readFileSync(path, 'utf8');
    const source = 'https://github.com/fzheng/fips-crypto/blob/v';
    const npm = v => `[fips-crypto ${v}](https://www.npmjs.com/package/fips-crypto/v/${v})`;
    assert(original.includes(source + current + '/'), `Check version links in ${name}`);
    if (name === 'README.md') assert(original.includes(npm(current)), 'Check the npm link');
    return [path, original.replaceAll(source + current + '/', source + version + '/')
      .replaceAll(npm(current), npm(version))];
  });

  pkg.dependencies['fips-crypto'] = version;
  lock.packages[''].dependencies['fips-crypto'] = version;
  Object.assign(entry, { version, resolved: archiveURL(version), integrity });
  writeFileSync(join(root, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');
  writeFileSync(join(root, 'package-lock.json'), JSON.stringify(lock, null, 2) + '\n');
  for (const [path, content] of docs) writeFileSync(path, content);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , command, arg, integrity] = process.argv;
  if (command === 'check') {
    check(readJSON('package.json').dependencies['fips-crypto'],
      readJSON('package-lock.json').packages['node_modules/fips-crypto'], arg === '--verify-current');
  } else if (command === 'apply') {
    applyUpdate('.', arg, integrity);
  } else {
    throw new Error('Expected check or apply');
  }
}
