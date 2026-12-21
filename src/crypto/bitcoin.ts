import { p2mr, shrincs } from 'fips-crypto/bitcoin';

const utf8 = new TextEncoder();

/** Sign a public demo message once with a fresh, disposable SHRINCS key. */
export async function signExample(message: string) {
  if (typeof message !== 'string' || message.length > 280 || !message.trim()) {
    throw new RangeError('Enter a nonblank message of up to 280 characters.');
  }

  const bytes = utf8.encode(message);
  const context = utf8.encode('demo/bitcoin/v1');
  const { publicKey, secretKey } = await shrincs.keygen(undefined, { shape: 'UXMSS', depth: 3 });
  let signature: Uint8Array;
  try {
    signature = await shrincs.sign(secretKey, bytes, context);
  } finally {
    secretKey.fill(0);
  }

  const valid = await shrincs.verify(publicKey, bytes, signature, context);
  const altered = await shrincs.verify(publicKey, utf8.encode(message + '!'), signature, context);
  const wrongContext = await shrincs.verify(publicKey, bytes, signature, utf8.encode('demo/bitcoin/v2'));
  return { publicKey, signature, valid, altered, wrongContext };
}

/** Check inclusion only. Both scripts start with OP_RETURN and the output stays local. */
export async function proveExample() {
  const scriptA = Uint8Array.of(0x6a, 0x01, 0x41);
  const scriptB = Uint8Array.of(0x6a, 0x01, 0x42);
  const leaves = await Promise.all([p2mr.leafHash(scriptA), p2mr.leafHash(scriptB)]);
  const root = await p2mr.branchHash(...leaves);
  const output = p2mr.scriptPubKey(root);

  // Each script needs the other leaf's hash to reconstruct the root.
  const proofs: [Uint8Array, Uint8Array] = [
    p2mr.controlBlock([leaves[1]]),
    p2mr.controlBlock([leaves[0]]),
  ];
  const verify = (a: Uint8Array, b: Uint8Array) => Promise.all([
    p2mr.verifyCommitment(output, scriptA, a),
    p2mr.verifyCommitment(output, scriptB, b),
  ]);
  const valid = await verify(...proofs);
  const [changedA, changedB] = proofs.map((proof) => {
    const changed = proof.slice();
    changed[changed.length - 1] ^= 1;
    return changed;
  });
  const altered = await verify(changedA, changedB);
  return { root, leaves, proofs, valid, altered };
}
