import { afterEach, describe, expect, it, vi } from 'vitest';
import { TabClient } from '../../src/protocol/tab-client';
import type { ServerMessage } from '../../src/protocol/messages';

const clients: TabClient[] = [];

function openTab(peerId: string) {
  const messages: ServerMessage[] = [];
  const state = vi.fn();
  const tab: TabClient = new TabClient(
    msg => messages.push(msg), state,
    () => tab.send({ type: 'register', peerId, mlDsaPublicKey: 'key-' + peerId }),
  );
  clients.push(tab);
  tab.connect();
  return { tab, messages, state };
}

afterEach(() => {
  for (const tab of clients.splice(0)) tab.disconnect();
  vi.unstubAllGlobals();
});

describe('static demo tab transport', () => {
  it('discovers existing tabs and routes only to the selected peer', async () => {
    const alice = openTab('Alice');
    const bob = openTab('Bob');
    const carol = openTab('Carol');
    await vi.waitFor(() => {
      for (const tab of [alice, bob, carol]) {
        expect(tab.messages.filter(m => m.type === 'peer-joined')).toHaveLength(2);
      }
    });

    const payload = { kind: 'ke-init', mlKemPublicKey: 'example', mlDsaPublicKey: 'key-Alice' } as const;
    alice.tab.send({ type: 'relay', to: 'Bob', payload });
    alice.tab.disconnect();
    await vi.waitFor(() => {
      for (const tab of [bob, carol]) {
        expect(tab.messages).toContainEqual({ type: 'peer-left', peerId: 'Alice' });
      }
    });
    expect(bob.messages).toContainEqual({ type: 'relayed', from: 'Alice', payload });
    expect(carol.messages.some(msg => msg.type === 'relayed')).toBe(false);
    expect(alice.state).toHaveBeenLastCalledWith('disconnected');

    alice.tab.connect();
    await vi.waitFor(() => expect(bob.messages.at(-1)).toMatchObject({ type: 'peer-joined', peerId: 'Alice' }));
  });

  it('stays disconnected when the browser blocks the channel', () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    const ws = vi.fn();
    vi.stubGlobal('WebSocket', ws);
    const tab = openTab('Alice');
    expect(tab.state).toHaveBeenLastCalledWith('disconnected');
    expect(ws).not.toHaveBeenCalled();
  });
});
