// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Message } from "@/state/store";
import type { SessionState } from "./session";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const draftId = "bot:pepper:thread";
const send = { sendId: "send-1", text: "Hi", requestText: "Hi", threadId: "thread" };
const page = async () => {
  vi.resetModules();
  return { drafts: await import("./drafts"), sender: await import("./unsent-sender") };
};
const signedIn = (person?: string, environmentId = "home"): SessionState =>
  ({ kind: "session", id: "s", label: "", environmentId, ...(person ? { person } : {}), scopes: [], expiresAt: 0 });

describe("whose unsent messages a page shows", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("shows them to the person who sent them, on that server only", async () => {
    const first = await page();
    first.sender.followUnsentSender(signedIn("ada"));
    first.drafts.holdUnsentSend(draftId, send);
    for (const [session, shown] of [[signedIn("bob"), 0], [signedIn("ada", "elsewhere"), 0], [signedIn(), 0], [{ kind: "loopback", environmentId: "home" }, 0], [signedIn("ada"), 1]] as const) {
      const next = await page();
      next.sender.followUnsentSender(session);
      expect(next.drafts.failedComposerSends(draftId), JSON.stringify(session)).toHaveLength(shown);
    }
  });

  it("asks again until a server that could not be reached says who is signed in", async () => {
    vi.useFakeTimers();
    const first = await page();
    first.sender.followUnsentSender({ kind: "loopback", environmentId: "home" });
    first.drafts.holdUnsentSend(draftId, send);

    let up = false;
    vi.stubGlobal("fetch", vi.fn(async () => {
      if (!up) throw new TypeError("offline");
      return new Response(JSON.stringify({ kind: "loopback", environmentId: "home" }));
    }));
    const next = await page();
    next.sender.followUnsentSender({ kind: "unreachable", error: "offline" });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(next.drafts.failedComposerSends(draftId)).toEqual([]);
    up = true;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(next.drafts.failedComposerSends(draftId)).toHaveLength(1);
  });

  it("drops the row once the conversation shows the server's copy", async () => {
    const { drafts, sender } = await page();
    drafts.rememberFailedComposerSend(draftId, send);
    let shown: number | undefined;
    const Row = ({ messages }: { messages: Message[] }) => { shown = sender.useUnsentSends(draftId, messages).length; return null; };
    const root = createRoot(document.createElement("div"));
    const message = (id: string) => ({ id, role: "user", kind: "text", text: "Hi", at: 1, sendId: "send-1" }) as unknown as Message;
    await act(async () => root.render(createElement(Row, { messages: [message("optimistic-send-1")] })));
    expect(shown).toBe(1);
    await act(async () => root.render(createElement(Row, { messages: [message("from-server")] })));
    expect(shown).toBe(0);
    expect(localStorage.getItem("omb-unsent-sends")).toBe("[]");
    await act(async () => root.unmount());
  });
});
