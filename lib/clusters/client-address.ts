import {AsyncLocalStorage} from 'node:async_hooks';
import {subscribe} from 'node:diagnostics_channel';
import type {IncomingMessage} from 'node:http';
import {isIP} from 'node:net';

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
  const value = process.env.VERCEL === '1'
    ? request.headers.get('x-vercel-forwarded-for')
    : process.env.NODE_ENV === 'development' || process.env.POLLYBASE_DIRECT_HTTP === '1'
      ? runtime.pollybasePeer?.getStore()
      : null;
  return value && isIP(value) ? value : '';
}
