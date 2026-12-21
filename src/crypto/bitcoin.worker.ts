import { proveExample, signExample } from './bitcoin';

export type Request = { kind: 'sign'; message: string } | { kind: 'proof' };
export type Reply =
  | { kind: 'sign'; result: Awaited<ReturnType<typeof signExample>> }
  | { kind: 'proof'; result: Awaited<ReturnType<typeof proveExample>> }
  | { kind: 'error' };

// The only values sent back to the page are public artifacts and verification results.
self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    const reply: Reply = data.kind === 'sign'
      ? { kind: 'sign', result: await signExample(data.message) }
      : { kind: 'proof', result: await proveExample() };
    self.postMessage(reply);
  } catch {
    self.postMessage({ kind: 'error' });
  }
};
