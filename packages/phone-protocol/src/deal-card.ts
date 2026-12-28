/** The ready-made cards a Desk can show for one deal. */
export const DEAL_CARD_KINDS = ["closing", "glance", "listing"] as const;
export type DealCardKind = (typeof DEAL_CARD_KINDS)[number];

/** A deal's card in the chat (WireMessage.dealCard): which deal and which card, never what the deal says.
 *
 * Security invariant: a message reaches everyone in a room, a linked Desk, the phone, exports and search, while the deal
 * list is for the admin scope only. So neither this nor the message's `text` holds a deal's address, price, dates or
 * people: a client reads them from GET /api/deals/:id, which checks who is asking. */
export interface DealCardRef {
  kind: DealCardKind;
  dealId: string;
}
