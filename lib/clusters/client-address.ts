import {AsyncLocalStorage} from 'node:async_hooks';
import {subscribe} from 'node:diagnostics_channel';
import type {IncomingMessage} from 'node:http';
import {isIP} from 'node:net';
import {apiServer, visitor} from '../server-bridge.ts';

// Use the socket peer for direct Node deployments. A browser-provided
// forwarding header cannot establish a client's network identity.
const runtime = process as NodeJS.Process & {pollybasePeer?: AsyncLocalStorage<string>};
export function registerClientAddress() {
  if (runtime.pollybasePeer) return;
  const peer = runtime.pollybasePeer = new AsyncLocalStorage<string>();
  subscribe('http.server.request.start', message => {
    const {request} = message as {request: IncomingMessage};
    peer.enterWith(request.socket.remoteAddress ?? '');
  });
}

export function clientAddress(request: Request) {
  if (apiServer()) return visitor(request.headers);
  // Only enable on targets whose security group permits the ALB alone.
  // With ALB append mode and client ports disabled, earlier entries are untrusted.
  if (process.env.POLLYBASE_ALB === '1') {
    const peer = request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim();
    return peer && isIP(peer) ? peer : '';
  }
  const value = process.env.VERCEL === '1'
    ? request.headers.get('x-vercel-forwarded-for')
    : process.env.NODE_ENV === 'development' || process.env.POLLYBASE_DIRECT_HTTP === '1'
      ? runtime.pollybasePeer?.getStore()
      : null;
  return value && isIP(value) ? value : '';
}
