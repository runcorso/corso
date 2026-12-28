// Opens a deal from its card in the chat. The Today page is where the app shows deals, so the card sends the person to the
// deal's row there. Rows carry `data-deal` (src/components/today/TodayView.tsx) for this to find.
import { useEffect } from "react";
import type { DealTodayView } from "../../shared/deals";

let wanted: string | null = null;

export function isOnToday(view: DealTodayView | null, dealId: string): boolean {
  if (!view) return false;
  return [...(view.timelines ?? []), ...view.needsYou, ...view.comingUp].some((row) => row.dealId === dealId);
}

export function openDealOnToday(showToday: () => void, dealId: string): void {
  wanted = dealId;
  showToday();
}

/** On the Today page: brings the deal a card asked for into view, once the page has its deals. */
export function useWantedDeal(ready: boolean): void {
  useEffect(() => {
    if (!ready || !wanted) return;
    const rows = [...document.querySelectorAll<HTMLElement>("[data-deal]")].filter((row) => row.dataset.deal === wanted);
    wanted = null;
    // The deal's own line says the most; a deadline's or a document's row stands in for a deal without one.
    const row = rows.find((one) => one.dataset.todayDeal) ?? rows[0];
    if (!row) return;
    row.tabIndex = -1;
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: "center" });
  }, [ready]);
}
