// This entry point has no dependency on the server SDK.
export class AppError extends Error {
  constructor(status) {
    super("Application API request failed (" + status + ")");
    this.name = "AppError";
    this.status = status;
  }
}
export function createAppClient({origin, getToken, getCsrfToken, fetch: send = globalThis.fetch, timeout = 22000} = {}) {
  if (typeof send !== "function" || !Number.isInteger(timeout) || timeout <= 0) throw new TypeError("Invalid transport options");
  let base = "";
  if (origin !== undefined) {
    const url = new URL(origin);
    if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" ||
        url.search || url.hash || typeof getToken !== "function") throw new TypeError("Use an HTTPS app origin and session token provider");
    base = url.origin;
  }
  async function request(method, resource, body, {signal, query = {}} = {}) {
    if (typeof resource !== "string" || !resource.split("/").every(s => /^[a-zA-Z0-9_-]+$/.test(s)))
      throw new TypeError("Use a relative application resource such as items");
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) if (value != null) params.set(key,String(value));
    const search = params.toString();
    const headers = {Accept:"application/json"};
    if (getToken) {
      const token = await getToken();
      if (typeof token !== "string" || !/^[!-~]+$/.test(token) || /^pb_(prod|dev|pat)_/.test(token))
        throw new TypeError("Use a short-lived application session token");
      headers.Authorization = "Bearer " + token;
    } else if (method !== "GET" && getCsrfToken) {
      headers["X-CSRFToken"] = await getCsrfToken();
    }
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (signal?.aborted) cancel();
    signal?.addEventListener("abort", cancel);
    const timer = setTimeout(cancel, timeout);
    try {
      const response = await send(base + "/api/" + resource + (search ? "?" + search : ""), {
        method, headers, credentials:getToken ? "omit" : "same-origin", redirect:"error",
        cache:"no-store", signal:controller.signal, body:JSON.stringify(body)
      });
      if (!response.ok) throw new AppError(response.status);
      return response.status === 204 ? null : await response.json();
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    }
  }
  return {
    get: (resource, options) => request("GET", resource, undefined, options),
    post: (resource, body, options) => request("POST", resource, body, options),
    put: (resource, body, options) => request("PUT", resource, body, options),
    delete: (resource, options) => request("DELETE", resource, undefined, options)
  };
}
