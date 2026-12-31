import { useLayoutEffect } from "react";
import { retryRequest } from "@/state/api";
import { sendArrived } from "@/state/optimistic-send";
import type { Message } from "@/state/store";
import { confirmSend, showUnsentSendsOf, useFailedComposerSends, type FailedComposerSend } from "./drafts";
import { readSessionState, type SessionState } from "./session";

/** Shows the unsent messages of whoever is signed in, once the server says who that is and which server it is. */
export function followUnsentSender(session: SessionState): void {
  // A paired desktop reaches its host through the companion, which has no session route.
  if (window.ogb?.remoteClient?.active === true) return show();
  if (tell(session)) return;
  retryRequest(() => true, async () => {
    const next = await readSessionState();
    if (!tell(next)) throw new Error(next.kind === "unreachable" ? next.error : next.kind);
  });
}

const show = (server?: string, person?: string) => showUnsentSendsOf(JSON.stringify([server ?? null, person ?? null]));

/** Whether there is nothing more to wait for. A session with no `person` is an older server's: its messages stay unseen. */
function tell(session: SessionState): boolean {
  if (session.kind === "unreachable") return false;
  if (session.kind === "loopback") show(session.environmentId);
  else if (session.kind === "session" && session.person) show(session.environmentId, session.person);
  return true;
}

/** The messages waiting beside this draft to be sent again, less those the conversation shows the server already has. */
export function useUnsentSends(draftId: string, messages: readonly Message[] | undefined): FailedComposerSend[] {
  const failedSends = useFailedComposerSends(draftId);
  useLayoutEffect(() => {
    for (const failed of failedSends) if (sendArrived(messages, failed.sendId)) confirmSend(failed.sendId);
  }, [failedSends, messages]);
  return failedSends;
}
