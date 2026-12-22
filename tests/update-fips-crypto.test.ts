import { createHash } from 'node:crypto';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyUpdate, checkArchive, checkManifest, shouldUpdate } from '../scripts/update-fips-crypto.mjs';

const bytes = Buffer.from('archive');
const integrity = 'sha512-' + createHash('sha512').update(bytes).digest('base64');
const url = (v: string) => `https://registry.npmjs.org/fips-crypto/-/fips-crypto-${v}.tgz`;

describe('npm release gate', () => {
  it.each([
    ['1.2.9', '1.2.10', true],
    ['1.2.9', '1.3.0', true],
    ['1.2.9', '2.0.0', true],
    ['1.2.9', '1.2.9', false],
    ['1.2.9', '1.1.10', false],
    ['1.2.9', '2.0.0-rc.1', false],
  ] as const)('compares %s with %s numerically', (current, latest, update) => {
    expect(shouldUpdate(current, latest)).toBe(update);
  });

  it.each(['latest', '^1.3.0', '1.03.0', '1.3.0\nother=value', '1.3.0; command'])(
    'rejects noncanonical version %j', value => {
      expect(() => shouldUpdate('1.2.9', value)).toThrow();
    },
  );

  it('requires the right package, canonical URL and exact archive bytes', () => {
    const release = { name: 'fips-crypto', version: '1.3.0', dist: { tarball: url('1.3.0'), integrity } };
    expect(checkArchive(release, bytes)).toBe(integrity);
    expect(() => checkArchive(release, Buffer.from('different'))).toThrow();
    expect(() => checkArchive({ ...release, name: 'other' }, bytes)).toThrow();
    expect(() => checkArchive({ ...release, dist: { ...release.dist, tarball: url('1.2.9') } }, bytes)).toThrow();
  });

  it('rejects mismatched archives and changes that require a new dependency graph', () => {
    const locked = { license: 'MIT', engines: { node: '>=20' }, bin: { verify: 'dist/verify.cjs' } };
    const pkg = { ...locked, name: 'fips-crypto', version: '1.3.0', bin: { verify: './dist/verify.cjs' } };
    checkManifest(pkg, pkg.version, locked);
    expect(() => checkManifest(pkg, '1.3.1', locked)).toThrow();
    for (const change of [{ dependencies: { other: '1' } }, { optionalDependencies: { other: '1' } },
      { peerDependencies: { other: '1' } }, { bundledDependencies: ['other'] }, { bin: {} }]) {
      expect(() => checkManifest({ ...pkg, ...change }, pkg.version, locked)).toThrow();
    }
  });
});

describe('demo release files', () => {
  function fixture() {
    const dir = mkdtempSync(join(tmpdir(), 'demo-update-'));
    const files = ['package.json', 'package-lock.json', 'README.md', 'DEVELOPMENT.md'];
    for (const file of files) copyFileSync(file, join(dir, file));
    const read = (file: string) => readFileSync(join(dir, file), 'utf8');
    const snapshot = () => files.map(read);
    const pkg = JSON.parse(read('package.json'));
    const current = pkg.dependencies['fips-crypto'];
    const next = (BigInt(current.split('.')[0]) + 1n) + '.0.0';
    return { dir, read, snapshot, current, next, clean: () => rmSync(dir, { recursive: true, force: true }) };
  }

  it('reproduces identical changes to only the pin, locked archive and versioned links', () => {
    const a = fixture();
    const b = fixture();
    try {
      const { dir, next, current, read } = a;
      const pkg = JSON.parse(read('package.json'));
      const lock = JSON.parse(read('package-lock.json'));
      const buttons = (text: string) => text.split('\n').filter(line => line.includes('Try it live'));
      const original = buttons(read('README.md'));
      applyUpdate(dir, next, integrity);
      applyUpdate(b.dir, next, integrity);
      expect(a.snapshot()).toEqual(b.snapshot());
      pkg.dependencies['fips-crypto'] = next;
      lock.packages[''].dependencies['fips-crypto'] = next;
      Object.assign(lock.packages['node_modules/fips-crypto'], { version: next, resolved: url(next), integrity });
      expect(JSON.parse(read('package.json'))).toEqual(pkg);
      expect(JSON.parse(read('package-lock.json'))).toEqual(lock);
      expect(buttons(read('README.md'))).toEqual(original);
      expect(read('README.md')).toContain(`[fips-crypto ${next}](https://www.npmjs.com/package/fips-crypto/v/${next})`);
      for (const doc of ['README.md', 'DEVELOPMENT.md']) {
        expect(read(doc)).toContain(`/fips-crypto/blob/v${next}/`);
        expect(read(doc)).not.toContain(`/fips-crypto/blob/v${current}/`);
      }
    } finally {
      a.clean();
      b.clean();
    }
  });

  it('leaves every file alone on a bad pin, integrity string or inconsistent checkout', () => {
    const { dir, next, current, snapshot, clean } = fixture();
    try {
      const before = snapshot();
      expect(() => applyUpdate(dir, current, integrity)).toThrow();
      expect(() => applyUpdate(dir, next, integrity + '\nother=value')).toThrow();
      expect(snapshot()).toEqual(before);
      writeFileSync(join(dir, 'DEVELOPMENT.md'), 'missing version links');
      const edited = snapshot();
      expect(() => applyUpdate(dir, next, integrity)).toThrow();
      expect(snapshot()).toEqual(edited);
    } finally {
      clean();
    }
  });
});
