// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatTranscriptMarkdown } from "@/lib/export-transcript";
import { setLocale } from "@/lib/i18n";
import { emitRuntimeEvent } from "@/lib/runtime-event-listeners";
import { api, ApiError } from "@/state/api";
import { DEAL_CARD_POLL_MS } from "@/state/deal-cards";
import { setDealsToday } from "@/state/deals-today";
import type { Message } from "@/state/store";
import type { RuntimeEvent } from "../../../shared/runtime-events";
import type { DealDetail, DealStatus } from "../../../shared/deals";
import { showDealCard, type DealCardLine } from "../../../server/deals/card";
import { openDealStore, type DealStore } from "../../../server/deals/store";
import { DealCard, DealCardFace } from "./DealCard";

vi.mock("@/state/api", async (original) => ({ ...await original<typeof import("@/state/api")>(), api: vi.fn() }));
const dispatch = vi.fn();
vi.mock("@/state/store-select", async (original) => ({ ...await original<typeof import("@/state/store-select")>(), useStoreDispatch: () => dispatch }));

const NOON = Date.parse("2026-11-20T19:00:00Z");
let store: DealStore, dealId: string, root: Root | null = null, host: HTMLElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  setLocale("en");
  store = openDealStore(":memory:", { now: () => NOON });
  dealId = store.saveDeal({ address: "1847 Larkspur Ln, Boulder, CO 80304", side: "seller", price: 875_000, status: "under_contract", contract_date: "2026-11-06", closing_date: "2026-12-10" }).id;
  store.saveDeadline({ deal_id: dealId, label: "Inspection objection", due_date: "2026-11-18" });
  store.saveDeadline({ deal_id: dealId, label: "Earnest money", due_date: "2026-11-20", due_time: "17:00" });
  store.saveDeadline({ deal_id: dealId, label: "Appraisal", due_date: "2026-11-24" });
  store.saveParty({ deal_id: dealId, role: "seller", name: "Dana Whitlock", email: "dana@seller.example", phone: "303-555-0142" });
  store.saveDocument({ deal_id: dealId, name: "Lead-based paint disclosure", status: "needs_signature" });
  store.saveDocument({ deal_id: dealId, name: "Wire fraud advisory", status: "missing" });
  vi.mocked(api).mockReset().mockImplementation(async (path) => {
    const found = store.get(path.replace("/api/deals/", ""));
    if (!found) throw new ApiError("deal not found", 404);
    return found;
  });
  host = document.createElement("div");
  document.body.append(host);
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  host.remove();
  store.close();
  setDealsToday(null);
  dispatch.mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

type Kind = "closing" | "glance" | "listing";
const said = () => host.textContent ?? "";
const card = () => host.querySelector<HTMLElement>("[data-deal-card]")!;
/** The message the tool really makes. */
function messageOf(kind: Kind): Message {
  let line: DealCardLine | null = null;
  showDealCard(store, { deal_id: dealId, card: kind }, (made) => { line = made; return "m1"; });
  return { id: "m1", at: NOON, role: "bot", kind: "text", ...line! } as Message;
}
async function show(message: Message) {
  root ??= createRoot(host);
  await act(async () => root!.render(createElement(DealCard, { message })));
}
/** The card at noon in Denver on November 20, 2026, whatever this computer's clock says. */
async function face(kind: Kind, detail: DealDetail = store.get(dealId)!, stale = false) {
  root ??= createRoot(host);
  await act(async () => root!.render(createElement(DealCardFace, { kind, read: { state: "shown", detail, stale }, now: NOON, timeZone: "America/Denver" })));
}

describe("what each card shows", () => {
  it("closing: days left and the next deadlines, each saying in words when it is due", async () => {
    await face("closing");
    expect(card().getAttribute("aria-label")).toBe("Closing countdown, 1847 Larkspur Ln, Boulder, CO 80304");
    expect(said()).toContain("20 days to closing");
    expect(said()).toContain("Thu, Dec 10");
    expect([...host.querySelectorAll("[data-due]")].map((row) => [row.getAttribute("data-due"), row.textContent])).toEqual([
      ["overdue", "Wed, Nov 18Inspection objectionOverdue · 2 days ago"],
      ["today", expect.stringMatching(/^Fri, Nov 20Earnest moneyDue today · 5:00\sPM$/)],
      ["ahead", "Tue, Nov 24AppraisalIn 4 days"],
    ]);
  });

  it("closing: today, past and unknown closing dates in words", async () => {
    store.saveDeal({ deal_id: dealId, closing_date: "2026-11-20" });
    await face("closing");
    expect(said()).toContain("Closing today");
    store.saveDeal({ deal_id: dealId, closing_date: "2026-11-19" });
    await face("closing");
    expect(said()).toContain("1 day past its closing date");
    store.saveDeal({ deal_id: dealId, closing_date: "2028-01-14" });
    await face("closing");
    expect(said()).toContain("Jan 14, 2028");
    store.saveDeal({ deal_id: dealId, clear: ["closing_date"] });
    await face("closing");
    expect(said()).toContain("No closing date yet");
  });

  it("glance: side, stage, price, dates, people and what the file still needs, without anyone's email or phone", async () => {
    await face("glance");
    for (const words of ["Seller's side · Under contract", "$875,000", "Fri, Nov 6", "Thu, Dec 10 · in 20 days", "Dana Whitlock · Seller", "Lead-based paint disclosure · Needs a signature", "Wire fraud advisory · Missing"]) expect(said()).toContain(words);
    expect(said()).not.toMatch(/seller\.example|555-0142/);
  });

  it("listing: price, sellers and what's next", async () => {
    store.saveDeal({ deal_id: dealId, status: "pre_contract" });
    store.saveDeadline({ deal_id: dealId, label: "Open house", due_date: "2026-11-21", due_time: "11:00" });
    await face("listing");
    for (const words of ["Not under contract yet", "$875,000", "Dana Whitlock", "What's next", "Open house"]) expect(said()).toContain(words);
  });

  it.each([["closed", "This deal has closed."], ["cancelled", "This deal was cancelled."]] as Array<[DealStatus, string]>)("a %s deal says so and counts nothing down", async (status, words) => {
    store.saveDeal({ deal_id: dealId, status });
    await face("closing");
    expect(said()).toContain(words);
    expect(said()).not.toMatch(/days to closing|Overdue|Next deadlines/);
    for (const kind of ["glance", "listing"] as const) {
      await face(kind);
      expect(said()).toContain(status === "closed" ? "Closed" : "Cancelled");
      expect(said()).not.toMatch(/Overdue|What's next|in 20 days/);
    }
  });
});

describe("a card in the chat", () => {
  it("reads the deal by its id, and shows what it has become after a Desk's turn or a minute", async () => {
    vi.useFakeTimers({ now: NOON });
    const message = messageOf("glance");
    await show(message);
    expect(api).toHaveBeenCalledWith(`/api/deals/${dealId}`, { background: true });
    expect(said()).toContain("$875,000");
    store.saveDeal({ deal_id: dealId, price: 860_000 });
    await act(async () => emitRuntimeEvent({ type: "turn.completed" } as RuntimeEvent));
    expect(said()).toContain("$860,000");
    store.saveDeal({ deal_id: dealId, status: "closed" });
    await act(async () => { await vi.advanceTimersByTimeAsync(DEAL_CARD_POLL_MS); });
    expect(said()).toContain("Closed");
    expect(said()).toContain("Shows the deal as it is now.");
  });

  it("says a deal is gone and drops what it showed", async () => {
    await show(messageOf("glance"));
    vi.mocked(api).mockRejectedValue(new ApiError("deal not found", 404));
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(said()).toContain("isn't in your deal list");
    expect(said()).not.toMatch(/Larkspur|875|Whitlock/);
  });

  it("tells someone without the deal list only that, even if they saw the card before", async () => {
    const refused = new ApiError("this session lacks the admin scope", 403);
    await show(messageOf("glance"));
    vi.mocked(api).mockRejectedValue(refused);
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(said()).toBe("Deal at a glanceOnly people who can see the deal list can see this card.");
    expect(host.innerHTML).not.toMatch(/Larkspur|875|Whitlock/);
  });

  it("keeps the last read when a refresh fails and says so, and explains a first read that fails", async () => {
    vi.mocked(api).mockRejectedValueOnce(new TypeError("offline"));
    await show(messageOf("closing"));
    expect(card().dataset.state).toBe("failed");
    expect(said()).toContain("Couldn't load this deal.");
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(said()).toContain("Inspection objection");
    vi.mocked(api).mockRejectedValueOnce(new TypeError("offline"));
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(said()).toContain("Inspection objection");
    expect(said()).toContain("This is how it looked last time.");
  });

  it("stops reading, and forgets the deal, once no card shows it", async () => {
    vi.useFakeTimers({ now: NOON });
    await show(messageOf("glance"));
    await act(async () => root!.unmount());
    root = null;
    vi.mocked(api).mockClear();
    await vi.advanceTimersByTimeAsync(DEAL_CARD_POLL_MS * 3);
    expect(api).not.toHaveBeenCalled();
  });

  it("opens the deal on Today with a real button, only while Today shows it", async () => {
    await show(messageOf("closing"));
    expect(host.querySelector("button")).toBeNull();
    await act(async () => setDealsToday(store.today("America/Denver", NOON)));
    const button = host.querySelector("button")!;
    expect(button.getAttribute("aria-label")).toBe("See 1847 Larkspur Ln, Boulder, CO 80304 on Today");
    await act(async () => button.click());
    expect(dispatch).toHaveBeenCalledWith({ type: "showToday" });
  });
});

describe("where no card is drawn", () => {
  it("the message is a plain sentence without the deal in it: the phone, search, copies and exports", () => {
    for (const kind of ["closing", "glance", "listing"] as const) {
      const message = messageOf(kind);
      expect(message.text).toMatch(/^(Closing countdown|Deal at a glance|Listing card)\. Open this chat/);
      const exported = formatTranscriptMarkdown({ title: "Deal Desk", messages: [message], exportedAt: new Date(NOON) });
      expect(exported).toContain(message.text);
      expect(exported).not.toMatch(/Larkspur|875|Whitlock|deal-[0-9a-f]|undefined|\{/);
    }
  });

  it("a card this version doesn't know shows its sentence", async () => {
    const message = messageOf("glance");
    await show({ ...message, dealCard: { kind: "offers" as Kind, dealId } });
    expect(said()).toBe(message.text);
    expect(api).not.toHaveBeenCalled();
  });
});
