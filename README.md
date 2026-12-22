# PQC Messenger and Bitcoin Lab

Try post-quantum cryptography in your browser with [fips-crypto 2.2.1](https://www.npmjs.com/package/fips-crypto/v/2.2.1). Send an encrypted message between tabs or see what happens when you change one bit in a Bitcoin proof. No installation required.

[![Try it live – PQC Messenger](https://img.shields.io/badge/Try%20it%20live-PQC%20Messenger-1d4ed8?style=for-the-badge)](https://fzheng.github.io/fips-crypto-demo/#messenger)
[![Try it live – Bitcoin Lab](https://img.shields.io/badge/Try%20it%20live-Bitcoin%20Lab-b45309?style=for-the-badge)](https://fzheng.github.io/fips-crypto-demo/#bitcoin)

> Use sample data only. Never enter wallet keys or recovery phrases, or send bitcoin to a demo output. [Security limits](DEVELOPMENT.md#security-limits)

## PQC Messenger

1. Enter **Alice** and click **Start chatting**. Choose **Open second tab** and join as **Bob** in the same browser profile.
2. Select Bob in Alice’s tab, then Alice in Bob’s. Send a message or a sample file.
3. Look for **verified** on the receiving side. Expand **crypto** to see the signature size and how long verification and decryption took.

Open **Learn** to follow the key exchange or **Benchmark** to compare `fips-crypto` with `@noble/post-quantum` on your device.

## Bitcoin Lab

Use one tab to explore two experimental Bitcoin proposals.

- Click **Sign & verify**. The original message passes. Changing the message or signing context causes verification to fail.
- Choose **Merkle proofs** and click **Flip one bit**. Watch **Verified** change to **Rejected**. Click **Original proof** to restore it.

## Build with fips-crypto

These React and TypeScript examples show how to [establish a shared secret with ML-KEM](src/crypto/kem.ts), [sign and verify with ML-DSA](src/crypto/signing.ts) and [run the Bitcoin experiments](src/crypto/bitcoin.ts).

To try both demos locally, use Node.js 24 and run the following commands.

```sh
git clone https://github.com/fzheng/fips-crypto-demo.git
cd fips-crypto-demo
npm ci --ignore-scripts
npm run demo
```

Open the local URL printed by Vite. Both demos work without a relay.

[Library quick start](https://github.com/fzheng/fips-crypto/blob/v2.2.1/README.md#quick-start) · [Browser setup](https://github.com/fzheng/fips-crypto/blob/v2.2.1/docs/BROWSERS.md#browser-project) · [Developer guide](DEVELOPMENT.md) · [MIT license](LICENSE)
