// The deals that cards in the chat show, each read from GET /api/deals/:id while a card of it is on screen. Like the Today
// page (src/state/deals-today.ts), a deal is read again every minute, when the window comes back and when a Desk's turn
// ends, because the server pushes no event when a deal changes. Nothing read is kept once no card shows it.
import { useCallback, useSyncExternalStore } from "react";
import type { DealDetail } from "../../shared/deals";
import { onRuntimeEvent } from "@/lib/runtime-event-listeners";
import { api, ApiError } from "./api";

export const DEAL_CARD_POLL_MS = 60_000;

export type DealCardRead =
  | { state: "loading" | "failed" | "gone" | "refused" }
  /** `stale`: the last read failed, and `detail` is the one before it. */
  | { state: "shown"; detail: DealDetail; stale: boolean };

const LOADING: DealCardRead = { state: "loading" };

interface Entry {
  read: DealCardRead;
  listeners: Set<() => void>;
  stop: () => void;
}
const entries = new Map<string, Entry>();

/** What a failed read leaves on the card. A person refused the deal keeps nothing of it, even if they saw it before. */
function afterFailure(cause: unknown, before: DealCardRead): DealCardRead {
  const status = cause instanceof ApiError ? cause.status : 0;
  if (status === 401 || status === 403) return { state: "refused" };
  if (status === 404) return { state: "gone" };
  return before.state === "shown" ? { ...before, stale: true } : { state: "failed" };
}

function open(dealId: string): Entry {
  let sent = 0, shown = 0;
  const refresh = async () => {
    if (entry.read.state === "refused") return;
    const seq = ++sent;
    let next: DealCardRead;
    try {
      const detail = await api<DealDetail>(`/api/deals/${encodeURIComponent(dealId)}`, { background: true });
      next = detail?.deal && Array.isArray(detail.deadlines) ? { state: "shown", detail, stale: false } : afterFailure(null, entry.read);
    } catch (cause) {
      next = afterFailure(cause, entry.read);
    }
    // A slow answer never replaces a later one.
    if (seq < shown) return;
    shown = seq;
    entry.read = next;
    for (const listener of entry.listeners) listener();
  };
  const timer = setInterval(() => void refresh(), DEAL_CARD_POLL_MS);
  const onFocus = () => void refresh();
  window.addEventListener("focus", onFocus);
  const unhear = onRuntimeEvent((event) => {
    if (event.type === "turn.completed" || event.type === "cap.exhausted" || event.type === "session.exited") void refresh();
  });
  const entry: Entry = {
    read: LOADING,
    listeners: new Set(),
    stop: () => { clearInterval(timer); window.removeEventListener("focus", onFocus); unhear(); },
  };
  entries.set(dealId, entry);
  void refresh();
  return entry;
}

export function useDealCard(dealId: string): DealCardRead {
  const subscribe = useCallback((listener: () => void) => {
    const entry = entries.get(dealId) ?? open(dealId);
    entry.listeners.add(listener);
    return () => {
      entry.listeners.delete(listener);
      if (entry.listeners.size > 0) return;
      entry.stop();
      entries.delete(dealId);
    };
  }, [dealId]);
  return useSyncExternalStore(subscribe, () => entries.get(dealId)?.read ?? LOADING);
}
