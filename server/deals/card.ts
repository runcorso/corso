import type { DealCardRef } from "../../shared/deal-card.ts";
import { noticeLine, type ChatNoticeKey } from "../chat-notices.ts";
import type { DealCardShowInput } from "./inputs.ts";
import { DealStoreError, type DealStore } from "./store.ts";

/** What a client that draws no deal card shows in its place. It names the card and nothing of the deal (DealCardRef). */
const CARD_WORDS = {
  closing: "chat.notice.dealCard.closing",
  glance: "chat.notice.dealCard.glance",
  listing: "chat.notice.dealCard.listing",
} as const satisfies Record<DealCardRef["kind"], ChatNoticeKey>;

const dealCardLine = (dealCard: DealCardRef) => ({ ...noticeLine(CARD_WORDS[dealCard.kind]), dealCard });
export type DealCardLine = ReturnType<typeof dealCardLine>;
/** Puts the card in the conversation the tool was called from; its message id, or null when that conversation is gone. */
export type PostDealCard = (line: DealCardLine) => string | null;

export function showDealCard(store: DealStore, input: DealCardShowInput, post: PostDealCard): { shown: string; note: string } {
  const detail = store.get(input.deal_id);
  if (!detail) throw new DealStoreError(404, `There is no deal ${input.deal_id}. Find its id with deals_list.`);
  if (input.card === "listing" && detail.deal.side === "buyer") {
    throw new DealStoreError(400, "a listing card is for a deal on the seller's side, and this one is the buyer's. Show glance instead.");
  }
  if (!post(dealCardLine({ kind: input.card, dealId: input.deal_id }))) throw new DealStoreError(404, "this conversation is gone.");
  return { shown: detail.deal.address, note: "The card is in the chat. Don't repeat what it shows; add only what needs saying." };
}
