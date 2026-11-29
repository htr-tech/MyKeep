const LOGIN_ERROR = "Please check your login. Keep your edits here and open MyKeep in another tab to sign in.";
const NETWORK_ERROR = "Could not connect. Check your connection and retry. If this continues, open MyKeep in another tab to check whether your login has expired.";
const SERVER_ERROR = "The server could not process the request. Keep your edits and try again later.";
const RESPONSE_ERROR = "The response format was invalid. Keep your edits and retry.";
export const TIMEOUT_ERROR = "The request timed out. It may already have been saved. Keep your input and try again.";

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); }
}

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers);
  if (options?.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const controller = new AbortController();
  const abort = () => controller.abort(options?.signal?.reason);
  if (options?.signal?.aborted) abort();
  else options?.signal?.addEventListener("abort", abort, { once: true });
  let timedOut = false;
  const timeout = setTimeout(() => { timedOut = true; controller.abort(); },
    !options?.method || options.method === "GET" ? 30_000 : 60_000);
  try {
    let response: Response;
    try {
      response = await fetch(path, { ...options, headers, signal: controller.signal });
    } catch (cause) {
      if (timedOut) throw new Error(TIMEOUT_ERROR);
      if (options?.signal?.aborted || cause instanceof DOMException && cause.name === "AbortError") throw cause;
      // Access redirects can be blocked by CORS and appear as a network error.
      // Do not claim that every fetch failure is an expired login.
      throw new Error(NETWORK_ERROR);
    }
    const url = new URL(response.url || path, window.location.origin);
    const accessRedirect = url.pathname.startsWith("/cdn-cgi/access/") || url.hostname.endsWith(".cloudflareaccess.com");
    if (response.status === 401) {
      window.dispatchEvent(new CustomEvent("mykeep:unauthorized"));
      throw new Error(LOGIN_ERROR);
    }
    if (accessRedirect) throw new Error(LOGIN_ERROR);
    if (response.status >= 500) throw new Error(SERVER_ERROR);
    const text = await response.text().catch((cause) => {
      if (timedOut) throw new Error(TIMEOUT_ERROR);
      if (options?.signal?.aborted || cause instanceof DOMException && cause.name === "AbortError") throw cause;
      throw new Error(NETWORK_ERROR);
    });
    if (/text\/html/i.test(response.headers.get("Content-Type") ?? "")
      && /Cloudflare Access|\/cdn-cgi\/access\//i.test(text)) throw new Error(LOGIN_ERROR);
    let data: T & { error?: string; code?: string };
    try { data = JSON.parse(text); }
    catch {
      if (response.status === 403) throw new Error("Access was denied. Open MyKeep in another tab to check your login and permissions.");
      throw new Error(RESPONSE_ERROR);
    }
    if (!response.ok) throw new ApiError(data && typeof data.error === "string" ? data.error : "The operation failed.", response.status, data?.code);
    return data;
  } finally {
    clearTimeout(timeout);
    options?.signal?.removeEventListener("abort", abort);
  }
}
