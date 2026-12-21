import { beforeEach, describe, expect, it, vi } from 'vitest';
import { p2mr, shrincs } from 'fips-crypto/bitcoin';
import { proveExample, signExample } from '../../src/crypto/bitcoin';

// The module freezes its API. Wrap sign to observe the caller's key buffer
// while still using the published implementation for every normal operation.
vi.mock(import('fips-crypto/bitcoin'), async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, shrincs: { ...actual.shrincs, sign: vi.fn(actual.shrincs.sign) } };
});

describe('SHRINCS message demo', () => {
  beforeEach(() => vi.clearAllMocks());

  it('binds the exact message and context, then returns only public results', async () => {
    const message = '  Bitcoin demo ₿  ';
    const result = await signExample(message);
    expect(Object.keys(result).sort()).toEqual(['altered', 'publicKey', 'signature', 'valid', 'wrongContext']);
    expect(result.publicKey).toHaveLength(48);
    expect(result.signature).toHaveLength(5777);
    expect(result.signature[0]).toBe(0xff);
    expect(result.valid).toBe(true);
    expect(result.altered).toBe(false);
    expect(result.wrongContext).toBe(false);

    const encoder = new TextEncoder();
    expect(await shrincs.verify(
      result.publicKey, encoder.encode(message), result.signature, encoder.encode('demo/bitcoin/v1'),
    )).toBe(true);
    const [secretKey] = vi.mocked(shrincs.sign).mock.calls[0];
    expect(secretKey).toEqual(new Uint8Array(shrincs.params.secretKeyBytes));
  });

  it('uses a fresh key on each run, including at the message limit', async () => {
    const message = '🔑'.repeat(140);
    const first = await signExample(message);
    const second = await signExample(message);
    expect(second.valid).toBe(true);
    expect(first.publicKey).not.toEqual(second.publicKey);
  });

  it('rejects blank and oversized messages before signing', async () => {
    for (const message of ['', ' \n\t ', '🔑'.repeat(140) + 'x']) {
      await expect(signExample(message)).rejects.toThrow(RangeError);
    }
    expect(shrincs.sign).not.toHaveBeenCalled();
  });

  it('clears the disposable key even if signing fails', async () => {
    vi.mocked(shrincs.sign).mockRejectedValueOnce(new Error('Signing failed'));
    await expect(signExample('example')).rejects.toThrow('Signing failed');
    const [secretKey] = vi.mocked(shrincs.sign).mock.calls[0];
    expect(secretKey).toEqual(new Uint8Array(shrincs.params.secretKeyBytes));
  });
});

describe('P2MR script inclusion demo', () => {
  it('commits to the two OP_RETURN scripts and returns intact sibling proofs', async () => {
    const result = await proveExample();
    expect(Object.keys(result).sort()).toEqual(['altered', 'leaves', 'proofs', 'root', 'valid']);
    // Independent SHA-256 fixture for TapLeaf(c0036a0141), TapLeaf(c0036a0142) and sorted TapBranch.
    expect(Buffer.from(result.root).toString('hex')).toBe(
      '83d378bb6a23c9eb413cb44e042ad3595d83faf801b258dd92256e67cf8b0f88',
    );
    expect(result.valid).toEqual([true, true]);
    expect(result.altered).toEqual([false, false]);

    const output = p2mr.scriptPubKey(result.root);
    for (const i of [0, 1]) {
      const script = Uint8Array.of(0x6a, 1, 0x41 + i);
      const proof = result.proofs[i];
      expect(result.leaves[i]).toEqual(await p2mr.leafHash(script));
      expect(proof).toEqual(Uint8Array.of(0xc1, ...result.leaves[1 - i]));
      expect(await p2mr.verifyCommitment(output, script, proof)).toBe(true);
      expect(await p2mr.verifyCommitment(output, script, result.proofs[1 - i])).toBe(false);
    }
  });
});
