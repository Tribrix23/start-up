import {dashboardFetch} from "../dashboard/dashboard-fetch.ts";

const periods: Record<string, readonly [number, number]> = {
  Developer: [10, 60],
  Pro: [5, 60],
  "Business Basic": [3, 45],
  "Business Pro": [2, 30],
  Enterprise: [2, 30],
};

export function policyDelay(plan: string, active: boolean, jitter = Math.random()) {
  const seconds = (periods[plan] ?? periods.Developer)[active ? 0 : 1];
  return Math.round(seconds * 1000 * (1 + 0.15 * jitter));
}

type Snapshot = {
  tableAllowance?: {plan: string};
  limits?: {plan: string};
  jobs?: {state: string; preparation?: {state:string}|null}[];
  collections?: {importState?: string; groupState?: string; movingBuckets?: number; repairingRecords?: number; publicCleanupBuckets?: number}[];
};
export function policyInterval(value: Snapshot) {
  const busy = (state?: string) => !!state && ["queued","running","copying","stopping","migrating","rebalancing"].includes(state);
  const active = value.jobs?.some(job => busy(job.state) || (job.preparation && job.preparation.state !== "failed")) ||
    value.collections?.some(c => busy(c.importState) || busy(c.groupState) || c.movingBuckets || c.repairingRecords || c.publicCleanupBuckets);
  return policyDelay(value.limits?.plan ?? value.tableAllowance?.plan ?? "Developer", !!active);
}

type Observer = (value: unknown, error?: Error) => void;
type Channel = {stop:()=>void; listeners: Set<Observer>; refresh: (invalidate?: boolean) => Promise<void>};
const channels = new Map<string, Channel>();

// Share a single timer and request among every policy panel for this cluster.
// Never retain a response after the last observer leaves or use it for another account.
export function watchPolicies<T>(path: string, receive: (value: T) => void, fail: (reason: Error) => void, invalidate = false) {
  const listener: Observer = (value, error) => error ? fail(error) : receive(value as T);
  const channel = channels.get(path);
  if (channel) {
    channel.listeners.add(listener);
    void channel.refresh(invalidate);
    return () => { channel.listeners.delete(listener); channel.stop(); };
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: Promise<void> | undefined;
  let current: AbortController | undefined;
  const listeners = new Set([listener]);
  function refresh(force = false): Promise<void> {
    if (timer) clearTimeout(timer);
    if (force || document.hidden || !navigator.onLine) {
      current?.abort();
      pending = undefined;
    }
    if (!listeners.size || document.hidden || !navigator.onLine) return Promise.resolve();
    if (pending) return pending;
    const controller = new AbortController();
    current = controller;
    let delay = policyDelay("Developer", false);
    pending = dashboardFetch(path, {cache: "no-store", signal: controller.signal})
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw Error(data.error || "Policy status unavailable.");
        if (controller.signal.aborted) return;
        delay = policyInterval(data);
        listeners.forEach(next => next(data));
      })
      .catch(error => {
        if (!controller.signal.aborted) listeners.forEach(next => next(undefined, error));
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        pending = undefined;
        if (listeners.size) timer = setTimeout(refresh, delay);
      });
    return pending;
  }
  const resume = () => { void refresh(); };
  const events = ["online", "offline", "focus"];
  const stop = () => {
    if (listeners.size || channels.get(path)?.listeners !== listeners) return;
    channels.delete(path);
    if (timer) clearTimeout(timer);
    current?.abort();
    events.forEach(event => window.removeEventListener(event, resume));
    document.removeEventListener("visibilitychange", resume);
  };
  channels.set(path, {listeners, refresh, stop});
  events.forEach(event => window.addEventListener(event, resume));
  document.addEventListener("visibilitychange", resume);
  void refresh();
  return () => { listeners.delete(listener); stop(); };
}

export async function refreshPolicies(path: string) {
  await channels.get(path)?.refresh(true);
}
