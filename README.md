# PQC Messenger and Bitcoin Lab

Try [fips-crypto 2.2.0](https://www.npmjs.com/package/fips-crypto/v/2.2.0) in the browser. **Bitcoin Lab** lets you verify a signature and a script inclusion proof in one tab. **PQC Messenger** lets you exchange encrypted messages and files between two tabs and inspect the cryptographic operations.

## Try it live

- [**PQC Messenger**](https://fzheng.github.io/fips-crypto-demo/#messenger) — Enter a nickname, click **Open second tab** and choose another name. Select the peer in one tab, then select the connected peer in the other. Send sample text or a file and expand **crypto** to see verification details.
- [**Bitcoin Lab**](https://fzheng.github.io/fips-crypto-demo/#bitcoin) — Click **Sign & verify**, then try **Merkle proofs** and **Flip one bit**. Use public sample data only.

The hosted Messenger uses [BroadcastChannel](https://developer.mozilla.org/en-US/docs/Web/API/Broadcast_Channel_API) within one browser profile. Each tab generates its own keys and adds a short ID to its nickname. No chat server runs on GitHub Pages. To try separate devices, run the relay locally on a trusted network with HTTPS and WSS.

## Quick start

Use Node.js 22.12 or later and a modern browser. Run on localhost or HTTPS so Web Crypto is available.

### Try Bitcoin Lab in one tab

```sh
npm ci --ignore-scripts
npm run dev
```

Open [Bitcoin Lab](http://localhost:5173/#bitcoin). You can also open it from the sign-in screen or from chat. The standalone lab needs no nickname, chat identity or relay server. An existing chat stays connected while you explore the lab.

### Try encrypted chat in two tabs

Stop the standalone dev server first if it is already running.

```sh
make dev
```

This starts Vite and the WebSocket relay. Open [PQC Messenger](http://localhost:5173/) in two tabs, choose different nicknames and select a peer in one tab to establish a session. Send a message or share a file up to 5 MB. Expand the message's crypto details to inspect sizes and timings.

Without Make, run `npm ci --ignore-scripts` once, then `npm run server` and `npm run dev` in separate terminals.

By default the development app and relay listen on all interfaces. For a local-only preview, use `RELAY_HOST=127.0.0.1 npm run server` and `npm run dev -- --host 127.0.0.1`, then open [127.0.0.1](http://127.0.0.1:5173/).

## Bitcoin Lab

> **Experimental drafts.** Use public sample text only. Never enter a wallet key or recovery phrase. Never send bitcoin to a demo output. This lab cannot create a wallet, migrate funds or sign a Bitcoin transaction.

Both experiments use [`fips-crypto/bitcoin`](https://github.com/fzheng/fips-crypto/blob/v2.2.0/docs/BITCOIN.md). They run locally and are separate from the FIPS algorithms used in chat.

| Experiment | What to try | What to look for |
| --- | --- | --- |
| SHRINCS signature · draft BIP 363 | Sign a sample message. Compare the results when the lab appends `!` or changes the verification context from `demo/bitcoin/v1` to `demo/bitcoin/v2`. | The original message and context verify. Both changes fail verification with the same signature. |
| Pay-to-Merkle-Root (P2MR) · draft BIP 360 | Inspect two `OP_RETURN` scripts for A and B. Each proof uses the other script's leaf hash to reconstruct the root. | Both original proofs verify. Flipping a bit in the proof causes rejection. Inclusion alone does not authorize a spend. |

A Web Worker generates a fresh SHRINCS key for each run using a depth-3 UXMSS tree, makes one stateless signature and clears the secret-key buffer. Only public results go back to the page. The signature and proof experiments do not contact a Bitcoin node.

## How messaging works

When you choose a nickname, the browser generates two key pairs through `fips-crypto/auto`.

| Role | Algorithm | Public key | Secret key |
| --- | --- | ---: | ---: |
| Key exchange | ML-KEM-768 (FIPS 203) | 1,184 bytes | 2,400 bytes |
| Message signatures | ML-DSA-65 (FIPS 204) | 1,952 bytes | 4,032 bytes |

1. Alice sends Bob her ML-KEM public key. Bob calls `encapsulate(publicKey)` with [fresh randomness](https://github.com/fzheng/fips-crypto/blob/v2.2.0/docs/MIGRATION.md#upgrading-to-220) and returns the ciphertext. Alice decapsulates it. Both parties now have a 32-byte session key.
2. The sender encrypts text or file bytes with XChaCha20-Poly1305 and a fresh 24-byte nonce. ML-DSA-65 signs an envelope containing the ciphertext, message type, timestamp and any file name and MIME type.
3. The receiver checks the signature against the peer's public key before decrypting. Messages with invalid signatures are rejected.

Open **Learn** to follow the steps. **Benchmark** compares ML-KEM and ML-DSA operations in the WebAssembly implementation and `@noble/post-quantum` on your device. Each test warms up five times, then times 100 operations in batches of ten. Timings exclude the pauses between batches and depend on the browser and hardware.

### Security limits

This is an educational demo without a production security audit. Use disposable data.

- The relay forwards encrypted payloads and can see nicknames, public keys, timing, message sizes and file metadata. It limits WebSocket payloads to 8 MB.
- On the public site, tabs in the same browser storage partition and origin can listen for discovery messages and encrypted payloads, including file metadata. The channel name is public. Other scripts on the same origin could impersonate peers.
- The client checks the peer's signing key against the key announced by the relay. There is no independent identity verification, so a malicious relay could substitute keys during discovery.
- Chat keys live in browser memory until reload. This protocol provides no forward secrecy, replay protection or guaranteed message ordering.

## Development and tests

| Command | Purpose |
| --- | --- |
| `npm test` | Run Vitest checks for cryptographic operations, Bitcoin examples, sessions, stores, relay, integration flows and benchmark output. |
| `npm run test:watch` | Rerun tests while editing. |
| `npm run build` | Type-check and build the production app into `dist/`. |
| `npm run build:pages` | Build the static, tabs-only app for `/fips-crypto-demo/`. |
| `npm run test:pages` | Build the Pages site and test both direct links, two-tab delivery and file downloads in Chromium. |
| `npm run preview` | Serve the production build locally. |
| `make clean` | Remove build artifacts and the Vite cache. |

To check the production build in a real Chromium browser, install the Playwright browser once and run the browser suite.

```sh
npx playwright install chromium
npm run test:browser
```

The browser command builds the app and runs Playwright against a production preview. Vite targets ES2022 and emits ES module workers. Serve the generated JavaScript and WASM assets together. See the library's [browser and worker guide](https://github.com/fzheng/fips-crypto/blob/v2.2.0/docs/BROWSERS.md).

Chat connects to `ws://localhost:3001` in local development. On HTTPS, it uses `wss://<page-host>:3001`. The included Node.js relay speaks plain WebSocket, so an HTTPS deployment needs a TLS proxy on port 3001 forwarding to the relay on a separate internal port.

### GitHub Pages

[CI and Pages](https://github.com/fzheng/fips-crypto-demo/actions/workflows/ci.yml) checks pull requests and pushes to `main`. It runs the unit suite, exercises the default build in Chromium and checks the Pages build in Chromium, Firefox and WebKit. Only a successful run on `main` can deploy the tested `dist/` artifact. The Pages build never connects to the WebSocket relay.

To run the same checks on the live site with Chromium installed, use the following command.

```sh
DEMO_URL=https://fzheng.github.io/fips-crypto-demo/ node tests/browser.mjs chromium --pages
```

### Project layout

- `src/crypto/` contains the chat primitives and Bitcoin examples.
- `src/protocol/`, `src/hooks/` and `src/store/` manage relay messages, sessions and Zustand state.
- `src/components/` contains the React views styled with Tailwind CSS, including light and dark themes.
- `src/benchmark/` runs the comparisons. `server/server.ts` implements the relay with `ws`.
- `tests/` contains the Vitest and browser checks.

## License

[MIT](LICENSE)
