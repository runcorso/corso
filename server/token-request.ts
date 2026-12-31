// Whether a token request reached the server (server/mcp-oauth.ts). A refresh token that was sent must never be sent
// again, and one that was not is still good, so "timed out" is not enough to know: a stalled network times out while the
// connection is still opening, with nothing sent.
import { AsyncLocalStorage } from "node:async_hooks";
import { subscribe } from "node:diagnostics_channel";

const REQUEST_TIMEOUT_MS = 10_000;

/** Node's fetch (undici) announces each request it creates and the moment its headers are written. A fetch that
 * announces nothing is treated as maybe sent. */
export class TokenRequest {
  readonly requests = new Set<object>();
  written = false;
  private readonly abort = new AbortController();
  readonly signal = AbortSignal.any([this.abort.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]);

  get surelyUnsent(): boolean { return this.requests.size > 0 && !this.written; }

  /** Gives the request up if it has not left yet, and says whether that is certain. */
  abandonUnsent(): boolean {
    if (!this.surelyUnsent) return false;
    this.abort.abort();
    return true;
  }
}

const attempts = new AsyncLocalStorage<TokenRequest>();
const open = new Set<TokenRequest>();
subscribe("undici:request:create", (message) => { attempts.getStore()?.requests.add((message as { request: object }).request); });
subscribe("undici:client:sendHeaders", (message) => {
  const { request } = message as { request: object };
  for (const attempt of open) if (attempt.requests.has(request)) attempt.written = true;
});

export async function sendTokenRequest(attempt: TokenRequest, url: string, init: RequestInit): Promise<Response> {
  open.add(attempt);
  try {
    return await attempts.run(attempt, () => fetch(url, { ...init, signal: attempt.signal }));
  } finally {
    open.delete(attempt);
  }
}
