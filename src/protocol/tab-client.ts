import type { ClientMessage, RegisterMessage, RelayMessage } from './messages';
import type { MessageHandler, StateHandler } from './ws-client';

type Packet =
  | RegisterMessage
  | { type: 'present'; peerId: string; mlDsaPublicKey: string }
  | { type: 'leave'; peerId: string }
  | (RelayMessage & { peerId: string });

/** Local discovery and delivery for the static site. No network fallback. */
export class TabClient {
  private channel?: BroadcastChannel;
  private self?: RegisterMessage;
  private peers = new Map<string, string>();

  constructor(
    private onMessage: MessageHandler,
    private onStateChange: StateHandler,
    private onConnected: () => void,
  ) {}

  connect() {
    if (this.channel) return;
    try {
      this.channel = new BroadcastChannel('fips-crypto-demo:v1:' + import.meta.env.BASE_URL);
    } catch {
      this.onStateChange('disconnected');
      return;
    }
    this.channel.onmessage = ({ data }: MessageEvent<Packet>) => {
      const me = this.self;
      if (!me || !data || typeof data.peerId !== 'string' || data.peerId === me.peerId) return;
      const peerId = data.peerId;
      if (!peerId || peerId.length > 64) return;
      switch (data.type) {
        case 'register':
        case 'present': {
          const { mlDsaPublicKey } = data;
          if (typeof mlDsaPublicKey !== 'string' || mlDsaPublicKey.length > 4096) return;
          if (!this.peers.has(peerId)) {
            this.peers.set(peerId, mlDsaPublicKey);
            this.onMessage({ type: 'peer-joined', peerId, mlDsaPublicKey });
          }
          // Only the initial greeting needs a response. Never replace a known key.
          if (data.type === 'register') this.channel?.postMessage({ ...me, type: 'present' });
          break;
        }
        case 'leave':
          if (this.peers.delete(peerId)) this.onMessage({ type: 'peer-left', peerId });
          break;
        case 'relay':
          if (data.to === me.peerId && this.peers.has(peerId) && data.payload) {
            this.onMessage({ type: 'relayed', from: peerId, payload: data.payload });
          }
          break;
      }
    };
    this.onStateChange('connected');
    this.onConnected();
  }

  send(message: ClientMessage) {
    if (message.type === 'register') {
      this.self = message;
      this.channel?.postMessage(message);
    } else if (message.type === 'relay' && this.self && this.peers.has(message.to)) {
      this.channel?.postMessage({ ...message, peerId: this.self.peerId });
    }
  }

  disconnect() {
    if (this.self) this.channel?.postMessage({ type: 'leave', peerId: this.self.peerId });
    this.channel?.close();
    this.channel = undefined;
    this.self = undefined;
    for (const peerId of this.peers.keys()) this.onMessage({ type: 'peer-left', peerId });
    this.peers.clear();
    this.onStateChange('disconnected');
  }
}
