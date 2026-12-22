# Developer guide

[Try the demos](README.md) · [Bitcoin Lab](#bitcoin-lab) · [Messaging](#how-messaging-works) · [Security limits](#security-limits) · [Tests](#development-and-tests) · [Deployment](#github-pages)

## Run the demos

Use Node.js 24, as in CI, and a modern browser. Web Crypto requires localhost, a loopback address or HTTPS. Install dependencies once from the repository root.

```sh
npm ci --ignore-scripts
```

### Two tabs on one device

Run `npm run demo` and open the URL printed by Vite, usually [http://127.0.0.1:5173/](http://127.0.0.1:5173/). The command selects the same tabs-only mode as GitHub Pages. Use [PQC Messenger](http://127.0.0.1:5173/#messenger) in two tabs of the same browser profile or [Bitcoin Lab](http://127.0.0.1:5173/#bitcoin) in one tab.

Messenger uses [BroadcastChannel](https://developer.mozilla.org/en-US/docs/Web/API/Broadcast_Channel_API). Each tab generates its own keys and adds a short ID to its nickname. You can send text and sample files up to 5 MB. A chat stays connected while you explore Bitcoin Lab.

### WebSocket relay

To test the relay, stop the tabs-only server first. Run these commands in separate terminals and open [PQC Messenger](http://127.0.0.1:5173/#messenger).

```sh
# Terminal 1
RELAY_HOST=127.0.0.1 npm run server

# Terminal 2
npm run dev -- --host 127.0.0.1
```

Alternatively, `make dev` installs dependencies and starts both servers on all interfaces. For separate devices, use a trusted network with HTTPS and WSS. Bitcoin Lab works with either mode and needs no relay or nickname.

## Bitcoin Lab

> **Experimental drafts.** Use public sample text only. Never enter a wallet key or recovery phrase. Never send bitcoin to a demo output. This lab cannot create a wallet, migrate funds or sign a Bitcoin transaction.

Both experiments use [`fips-crypto/bitcoin`](https://github.com/fzheng/fips-crypto/blob/v2.2.1/docs/BITCOIN.md). They run locally and are separate from the FIPS algorithms used in chat.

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

1. Alice sends Bob her ML-KEM public key. Bob calls `encapsulate(publicKey)` with [fresh randomness](https://github.com/fzheng/fips-crypto/blob/v2.2.1/docs/MIGRATION.md#upgrading-to-220) and returns the ciphertext. Alice decapsulates it. Both parties now have a 32-byte session key.
2. The sender encrypts text or file bytes with XChaCha20-Poly1305 and a fresh 24-byte nonce. ML-DSA-65 signs an envelope containing the ciphertext, message type, timestamp and any file name and MIME type.
3. The receiver checks the signature against the peer's public key before decrypting. Messages with invalid signatures are rejected.

Open **Learn** to follow the steps. **Benchmark** compares ML-KEM and ML-DSA operations in the WebAssembly implementation and `@noble/post-quantum` on your device. Each test warms up five times, then times 100 operations in batches of ten. Timings exclude the pauses between batches and depend on the browser and hardware.

## Security limits

This is an educational demo without a production security audit. Use disposable data.

- In relay mode, the server forwards encrypted payloads and can see nicknames, public keys, timing, message sizes and file metadata. It limits WebSocket payloads to 8 MB.
- On the public site and in local tabs-only mode, tabs in the same browser storage partition and origin can listen for discovery messages and encrypted payloads, including file metadata. The channel name is public. Other scripts on the same origin could impersonate peers.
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

The browser command builds the app and runs Playwright against a production preview. Vite targets ES2022 and emits ES module workers. Serve the generated JavaScript and WASM assets together. See the library's [browser and worker guide](https://github.com/fzheng/fips-crypto/blob/v2.2.1/docs/BROWSERS.md).

In relay mode, chat connects to `ws://<page-host>:3001` over HTTP. On HTTPS, it uses `wss://<page-host>:3001`. The included Node.js relay speaks plain WebSocket, so an HTTPS deployment needs a TLS proxy on port 3001 forwarding to the relay on a separate internal port.

### GitHub Pages

[CI and Pages](https://github.com/fzheng/fips-crypto-demo/actions/workflows/ci.yml) checks pull requests and pushes to `main`. It runs the unit suite, exercises the default build in Chromium and checks the Pages build in Chromium, Firefox and WebKit. Only a successful run on `main` can deploy the tested `dist/` artifact. The Pages build never connects to the WebSocket relay.

To run the same checks on the live site with Chromium installed, use the following command.

```sh
DEMO_URL=https://fzheng.github.io/fips-crypto-demo/ node tests/browser.mjs chromium --pages
```

### Automatic library updates

[Update fips-crypto](https://github.com/fzheng/fips-crypto-demo/actions/workflows/update.yml) checks npm’s `latest` tag at 17 and 47 minutes past each hour. It skips prereleases, downgrades and unchanged versions. Select **Run workflow** on `main` to check immediately. A manual run also verifies the current archive when the demo is up to date, without rebuilding or deploying it.

1. The updater checks the npm archive’s SHA-512 digest and verifies its GitHub attestation against the library’s publishing workflow and exact release tag. Changes to runtime dependencies, CLI entries, Node.js requirements or licensing need manual review.
2. CI tests the new exact pin, lockfile and versioned documentation links using the same checks as a pull request. The test job has read-only access.
3. After all checks pass, a separate job recreates the four files, compares the Git tree to the tested one and pushes to `main` without forcing. The same run deploys the tested Pages artifact if the commit is still current. Only the built-in GitHub token is needed.

If verification or tests fail, the next check retries while the pin is unchanged. If deployment fails after the commit, run **CI and Pages** on `main` to retest and redeploy. [GitHub schedules](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) can run late and are disabled after 60 days without repository activity in a public repository. Re-enable the update workflow in Actions if that happens.

## Project layout

- `src/crypto/` contains the chat primitives and Bitcoin examples.
- `src/protocol/`, `src/hooks/` and `src/store/` manage relay messages, sessions and Zustand state.
- `src/components/` contains the React views styled with Tailwind CSS, including light and dark themes.
- `src/benchmark/` runs the comparisons. `server/server.ts` implements the relay with `ws`.
- `tests/` contains the Vitest and browser checks.

[Back to the demos](README.md) · [MIT license](LICENSE)
