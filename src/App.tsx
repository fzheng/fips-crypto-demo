import { lazy, Suspense, useState, useEffect, useCallback } from 'react';
import { useIdentityStore } from './store/identity-store';
import { usePeerStore } from './store/peer-store';
import { useSettingsStore, getServerUrl, tabsOnly } from './store/settings-store';
import { useWebSocket } from './hooks/useWebSocket';
import ConnectionStatus from './components/ConnectionStatus';
import Layout from './components/Layout';
import Sidebar from './components/Sidebar';
import ChatView from './components/ChatView';
import DemoHeader from './components/DemoHeader';
import DemoArt from './components/DemoArt';
import HowItWorksView from './components/HowItWorksView';
import './demo.css';

const BenchmarkView = lazy(() => import('./components/BenchmarkView'));
const BitcoinLab = lazy(() => import('./components/BitcoinLab'));

function LoginScreen() {
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState('');
  const { generate, isGenerating } = useIdentityStore();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nickname.trim() || isGenerating) return;
    setError('');
    try {
      // Give each tab its own identity even when both visitors use the same name.
      await generate(tabsOnly ? nickname.trim() + ' · ' + crypto.randomUUID().slice(0, 8) : nickname.trim());
    } catch {
      setError('Could not generate keys. Use HTTPS or localhost and try again.');
    }
  };

  return (
    <div className="demo-shell">
      <DemoHeader />
      <main className="demo-home">
        <h1>Post-quantum demos</h1>
        <div className="demo-choices">
          <section className="demo-choice" id="messenger">
            <DemoArt />
            <form onSubmit={handleSubmit} className="demo-body">
              <h2>PQC Messenger</h2>
              <p>{tabsOnly
                ? 'Exchange encrypted messages and sample files between two tabs in this browser.'
                : 'Exchange encrypted messages and files. Open a second tab to chat with yourself.'}</p>
              <label className="sr-only" htmlFor="nickname">Display name</label>
              <input id="nickname" type="text" value={nickname} autoComplete="off" maxLength={32}
                autoFocus={window.location.hash === '#messenger'}
                onChange={e => setNickname(e.target.value)} placeholder="Enter your name" />
              <button className="demo-action" disabled={!nickname.trim() || isGenerating}>
                {isGenerating ? 'Generating keys…' : 'Start chatting'}
              </button>
              {error && <p role="alert">{error}</p>}
              <small>ML-KEM-768 · ML-DSA-65</small>
            </form>
          </section>
          <section className="demo-choice bitcoin">
            <DemoArt bitcoin />
            <div className="demo-body">
              <h2>Bitcoin Lab</h2>
              <p>Sign a message and explore a Merkle proof. See what happens when the data changes.</p>
              <div className="demo-tags"><span>BIP 363 · SHRINCS</span><span>BIP 360 · P2MR</span></div>
              <a className="demo-action" href="#bitcoin">Open Bitcoin Lab <span aria-hidden="true">→</span></a>
              <small>Runs locally · No wallet or relay needed</small>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

function MainApp() {
  const { connectionState, initiateKeyExchange, sendEncryptedMessage, sendFile } = useWebSocket();
  const activePeerId = usePeerStore((s) => s.activePeerId);
  const setActivePeer = usePeerStore((s) => s.setActivePeer);
  const activeTab = useSettingsStore((s) => s.activeTab);
  const serverUrl = getServerUrl();

  const handleSelectPeer = useCallback(
    (peerId: string) => {
      setActivePeer(peerId);
      useSettingsStore.getState().setActiveTab('chat');
    },
    [setActivePeer],
  );

  return (
    <div className="h-dvh flex flex-col bg-slate-50 dark:bg-[#0A0F1E]">
      <ConnectionStatus state={connectionState} serverUrl={tabsOnly ? 'This browser only' : serverUrl} />
      {tabsOnly && connectionState === 'disconnected' && (
        <p role="alert" className="text-center p-3">Enable BroadcastChannel in your browser and reload to connect tabs.</p>
      )}
      <Layout
        sidebar={
          <Sidebar onSelectPeer={handleSelectPeer} onInitiateKE={initiateKeyExchange} />
        }
      >
        {activeTab === 'chat' && activePeerId ? (
          <ChatView peerId={activePeerId} onSendMessage={sendEncryptedMessage} onSendFile={sendFile} />
        ) : activeTab === 'benchmark' ? (
          <Suspense fallback={<p role="status" className="p-5">Loading benchmark…</p>}><BenchmarkView /></Suspense>
        ) : activeTab === 'how-it-works' ? (
          <HowItWorksView />
        ) : (
          <div className="flex-1 flex items-center justify-center bg-slate-50 dark:bg-[#0A0F1E]">
            <div className="text-center text-slate-400 dark:text-slate-600">
              <svg className="w-16 h-16 mx-auto mb-3 opacity-30" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
              <p className="text-sm">Select a chat to start messaging</p>
            </div>
          </div>
        )}
      </Layout>
    </div>
  );
}

export default function App() {
  const identity = useIdentityStore((s) => s.identity);
  const [lab, setLab] = useState(() => window.location.hash === '#bitcoin');

  useEffect(() => {
    const onChange = () => setLab(window.location.hash === '#bitcoin');
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  // Keep a live session and unsent drafts intact when visiting the lab from chat.
  return (
    <>
      {identity ? <div hidden={lab}><MainApp /></div> : !lab && <LoginScreen />}
      {lab && (
        <Suspense fallback={<p className="p-6" role="status">Loading Bitcoin Lab…</p>}>
          <BitcoinLab chatting={!!identity} />
        </Suspense>
      )}
    </>
  );
}
