import { useEffect, useState } from 'react';
import { dependencies } from '../../package.json';
import type { Request, Reply } from '../crypto/bitcoin.worker';
import DemoHeader from './DemoHeader';

const guide = `https://github.com/fzheng/fips-crypto/blob/v${dependencies['fips-crypto']}/docs/BITCOIN.md`;

function useExperiment(initial: Request | null) {
  const [request, setRequest] = useState(initial);
  const [reply, setReply] = useState<Reply | null>(null);

  useEffect(() => {
    if (!request) return;
    let worker: Worker;
    try {
      worker = new Worker(new URL('../crypto/bitcoin.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      setReply({ kind: 'error' });
      return;
    }
    const timer = setTimeout(() => finish({ kind: 'error' }), 60000);
    function stop() {
      clearTimeout(timer);
      worker.terminate();
    }
    function finish(data: Reply) {
      stop();
      setReply(data);
    }
    worker.onmessage = ({ data }: MessageEvent<Reply>) => finish(data);
    worker.onerror = worker.onmessageerror = () => finish({ kind: 'error' });
    worker.postMessage(request);
    return stop;
  }, [request]);

  function run(next: Request | null) {
    setReply(null);
    setRequest(next);
  }
  return { run, reply, busy: !!request && !reply };
}

function verdict(valid?: boolean, failed = false) {
  if (valid === undefined) return <span className="result">{failed ? 'Unavailable' : 'Pending'}</span>;
  return <span className={valid ? 'result valid' : 'result rejected'}>{valid ? '✓ Verified' : '✕ Rejected'}</span>;
}

function hex(bytes: Uint8Array) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function Bytes({ label, bytes }: { label: string; bytes: Uint8Array }) {
  return (
    <details className="public-bytes">
      <summary>{label} · {bytes.length.toLocaleString('en-US')} bytes</summary>
      <code tabIndex={0}>{hex(bytes)}</code>
    </details>
  );
}

function Signature() {
  const [message, setMessage] = useState('Hello from Bitcoin Lab');
  const { run, busy, reply } = useExperiment(null);
  const result = reply?.kind === 'sign' ? reply.result : null;
  const failed = reply?.kind === 'error';
  return (
    <div className="experiment">
      <form onSubmit={e => { e.preventDefault(); run({ kind: 'sign', message }); }}>
        <h2>Sign a message</h2>
        <p>SHRINCS binds a message to a signing context. Each run uses a fresh key in a browser worker.</p>
        <label htmlFor="demo-message">Public sample text <small>{message.length} / 280</small></label>
        <textarea id="demo-message" value={message} maxLength={280} rows={3} disabled={busy}
          onChange={e => { setMessage(e.target.value); run(null); }} />
        <button className="demo-action" disabled={busy || !message.trim()}>
          {busy ? 'Signing and checking…' : 'Sign & verify'}
        </button>
        {failed && <p role="alert">Signing failed. Check WebAssembly support and try again.</p>}
      </form>

      <section aria-live="polite" aria-busy={busy}>
        <h2>Verification results</h2>
        <p>Check the same signature three ways. Only the original message and context should verify.</p>
        <ul className="checks">
          <li><div>Original message<code>demo/bitcoin/v1</code></div>{verdict(result?.valid, failed)}</li>
          <li><div>Changed message<small>Append one <code>!</code> to the text</small></div>{verdict(result?.altered, failed)}</li>
          <li><div>Changed context<code>demo/bitcoin/v2</code></div>{verdict(result?.wrongContext, failed)}</li>
        </ul>
        {result && (
          <div className="mt-4">
            <Bytes label="Public key" bytes={result.publicKey} />
            <Bytes label="Signature" bytes={result.signature} />
          </div>
        )}
      </section>
    </div>
  );
}

function Proof() {
  const { run, reply, busy } = useExperiment({ kind: 'proof' });
  const [index, select] = useState<0 | 1>(0);
  const [changed, flip] = useState(false);
  if (busy) return <p className="p-8" role="status">Computing script commitments…</p>;
  if (reply?.kind !== 'proof') return (
    <div className="p-8">
      <p role="alert">Could not compute the Merkle proof. This example needs Web Crypto.</p>
      <button className="underline mt-4" onClick={() => run({ kind: 'proof' })}>Try again</button>
    </div>
  );

  const { root, leaves, proofs, valid, altered } = reply.result;
  const verified = changed ? altered[index] : valid[index];
  const proof = proofs[index];
  const last = proof[proof.length - 1];
  const script = index === 0 ? 'A' : 'B';
  const sibling = index === 0 ? 'B' : 'A';
  return (
    <div className="experiment">
      <section>
        <h2>Pick a script</h2>
        <p>Pay-to-Merkle-Root (P2MR) commits to both scripts. Select a leaf to inspect its inclusion proof.</p>
        <div className="tree">
          <div>Merkle root<code>{hex(root).slice(0, 14)}…</code></div>
          <svg viewBox="0 0 300 36" preserveAspectRatio="none" aria-hidden="true">
            <path stroke={index ? 'currentColor' : 'var(--accent)'} d="M150 0V14H73V36" />
            <path stroke={index ? 'var(--accent)' : 'currentColor'} d="M150 0V14H227V36" />
          </svg>
          <div className="leaf-row">
            {([0, 1] as const).map(i => (
              <button key={i} aria-pressed={index === i} onClick={() => { select(i); flip(false); }}>
                Script {i ? 'B' : 'A'}<code>6a 01 {i ? '42' : '41'}</code>
              </button>
            ))}
          </div>
        </div>
        <small>Both scripts start with OP_RETURN. A proof checks inclusion only and cannot authorize spending.</small>
        <Bytes label="Merkle root" bytes={root} />
        <Bytes label={'Leaf ' + script + ' hash'} bytes={leaves[index]} />
      </section>
      <section>
        <h2>Check the proof</h2>
        <p>Combine script {script}’s hash with the hash of leaf {sibling}. Change the last bit of the proof to see what breaks.</p>
        <div className="proof-controls">
          <button aria-pressed={!changed} onClick={() => flip(false)}>Original proof</button>
          <button aria-pressed={changed} onClick={() => flip(true)}>Flip one bit</button>
        </div>
        <div aria-live="polite">
          <div className="proof-status">Script {script} {verdict(verified)}</div>
          <p className="proof-label">Control block · {proof.length} bytes</p>
          <code className="proof-bytes">{hex(proof.subarray(0, -1))}<mark>{hex(Uint8Array.of(changed ? last ^ 1 : last))}</mark></code>
          <p>{verified ? 'The proof reconstructs the committed root.' : 'The sibling hash produces a different root.'}</p>
        </div>
      </section>
    </div>
  );
}

export default function BitcoinLab({ chatting }: { chatting: boolean }) {
  const [mode, setMode] = useState<'sign' | 'proof'>('sign');
  return (
    <div className="demo-shell bitcoin">
      <DemoHeader back={chatting ? 'Back to chat' : 'Back to demos'} />
      <main className="lab">
        <div className="lab-title">
          <span aria-hidden="true">₿</span>
          <div>
            <h1>Bitcoin Lab</h1>
            <p>Try two draft Bitcoin proposals in your browser.</p>
          </div>
        </div>
        <p className="lab-note"><strong>Research only.</strong> Never enter wallet keys or recovery phrases.
          This lab cannot sign transactions or send funds.</p>
        {!window.isSecureContext || !globalThis.crypto?.subtle ? (
          <p className="p-6" role="alert">Open this demo on localhost or over HTTPS to enable Web Crypto.</p>
        ) : (
          <div className="lab-card">
            <div className="experiment-switch" role="group" aria-label="Bitcoin experiment">
              <button aria-pressed={mode === 'sign'} onClick={() => setMode('sign')}>SHRINCS signatures <span>BIP 363</span></button>
              <button aria-pressed={mode === 'proof'} onClick={() => setMode('proof')}>Merkle proofs <span>BIP 360</span></button>
            </div>
            {mode === 'sign' ? <Signature /> : <Proof />}
          </div>
        )}
        <div className="lab-footer">
          <code>fips-crypto/bitcoin</code>
          <a href={guide + (mode === 'sign' ? '#shrincs-api' : '#p2mr-api')} target="_blank" rel="noopener noreferrer">
            View API and draft limits ↗
          </a>
        </div>
      </main>
    </div>
  );
}
