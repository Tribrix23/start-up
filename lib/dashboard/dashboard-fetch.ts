import { sessionCheckRequested } from "../auth/session-activity.ts";

// Only workspace reads with known side-effect-free endpoints can be repeated.
// Session checks, SQL, downloads, provider probes and mutations stay single-shot.
const readPath = /^\/api\/clusters(?:\/[a-zA-Z0-9_-]+\/(?:settings|endpoint|databases|topology|monitoring|logs|events|alerts|operations|replication|sharding|backups|cron|automations|queries|cascades|managed-databases|sql-sharding))?\/?$/;
const transient = new Set([502, 503, 504]);

export function retryDelay(response: Response | undefined, attempt: number) {
  const hint = response?.headers.get("retry-after");
  const backoff = (350 + Math.random() * 300) * 2 ** attempt;
  if (!hint) return backoff;
  const wait = /^\d+$/.test(hint) ? Number(hint) * 1000 : Date.parse(hint) - Date.now();
  // Don't keep a tab waiting indefinitely or retry earlier than requested.
  return !Number.isFinite(wait) || wait > 5000 ? null : Math.max(wait, backoff);
}

function pause(ms: number, signal?: AbortSignal | null) {
  return new Promise<void>((resolve, reject) => {
    signal?.throwIfAborted();
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", cancel);
      resolve();
    }, ms);
    function cancel() {
      clearTimeout(timer);
      reject(signal?.reason);
    }
    signal?.addEventListener("abort", cancel, { once: true });
  });
}

export const connectionCheck = "pollybase:check-connection";
export const reconnected = "pollybase:reconnected";

async function request(path: string, init: RequestInit) {
  const response = await fetch(path, init);
  // A provider may reject credentials too. Confirm with the account service before redirecting.
  if (response.status === 401 && typeof window !== "undefined") {
    window.dispatchEvent(new Event(sessionCheckRequested));
  }
  return response;
}

export async function dashboardFetch(path: string, init: RequestInit = {}): Promise<Response> {
  if (!path.startsWith("/api/clusters")) return request(path, init);
  const pathname = path.split("?")[0];
  const read = /^(GET|HEAD)$/i.test(init.method ?? "GET") && init.body == null && readPath.test(pathname)
    && (path === pathname || path === pathname + "?includeLocks=1");
  const signal = init.signal;
  const deadline = read ? AbortSignal.timeout(20000) : null;
  const options = deadline ? { ...init, signal: signal ? AbortSignal.any([signal, deadline]) : deadline } : init;
  const check = () => {
    if (typeof window !== "undefined") {
      // Never send credentials, request bodies or query strings to listeners.
      const cluster = /^\/api\/clusters\/([\da-f-]{36})\/(?:databases|monitoring|topology|sharding|logs|events|replication|queries|operations|automations|cron|backups|cascades|sql-sharding)(?:\/|$)/i.exec(pathname)?.[1];
      window.dispatchEvent(new CustomEvent(connectionCheck, { detail: cluster }));
    }
  };
  for (let attempt = 0; ; attempt++) {
    let response: Response | undefined;
    let failure: unknown;
    try {
      response = await request(path, options);
      if (!transient.has(response.status)) return response;
    } catch (error) {
      if (signal?.aborted && signal.reason?.name !== "TimeoutError") throw error;
      if (!(error instanceof TypeError) && !(error instanceof DOMException && error.name === "TimeoutError")) throw error;
      failure = error;
    }
    const delay = read && attempt < 2 && !options.signal?.aborted ? retryDelay(response, attempt) : null;
    if (delay === null) {
      check();
      if (response) return response;
      throw failure;
    }
    void response?.body?.cancel().catch(() => {});
    try {
      await pause(delay, options.signal);
    } catch (error) {
      if (options.signal?.reason?.name === "TimeoutError") check();
      throw error;
    }
  }
}
