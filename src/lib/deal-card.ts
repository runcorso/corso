import type { DealDeadline, DealDetail, DealDocument } from "../../shared/deals";
import { daysBetween, isPastDue, localClock, localDay } from "../../shared/deal-days";

/** The person's calendar day and wall-clock time, which every day on a deal card is counted from. */
export interface DealNow {
  day: string;
  clock: string;
}

export function dealNow(at = Date.now(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone): DealNow {
  return { day: localDay(at, timeZone), clock: localClock(at, timeZone) };
}

export interface DueDay {
  date: string;
  time: string | null;
  state: "overdue" | "today" | "ahead";
  /** Calendar days from today; negative once past. */
  daysAway: number;
}

const dueDay = (date: string, time: string | null, now: DealNow): DueDay => ({
  date, time, state: isPastDue(date, time, now.day, now.clock) ? "overdue" : date === now.day ? "today" : "ahead", daysAway: daysBetween(now.day, date),
});

export type OpenDeadline = DueDay & { id: string; label: string };

const isOpenClosing = (deadline: DealDeadline) => deadline.kind === "closing" && deadline.status === "open";

/** The deal's closing date, or its open closing deadline's while it has none, with that deadline's time when the days agree. */
export function closingDay({ deal, deadlines }: DealDetail, now: DealNow): DueDay | null {
  const date = deal.closingDate ?? deadlines.find(isOpenClosing)?.dueDate;
  return date ? dueDay(date, deadlines.find((one) => isOpenClosing(one) && one.dueDate === date)?.dueTime ?? null, now) : null;
}

/** Open deadlines, soonest first. The closing itself is left out: closingDay says it. A closing deadline on another day than
 * the deal's closing date stays, so the two dates are both seen. */
export function openDeadlines(detail: DealDetail, now: DealNow): OpenDeadline[] {
  const closing = closingDay(detail, now)?.date;
  return detail.deadlines
    .filter((deadline) => deadline.status === "open" && !(isOpenClosing(deadline) && deadline.dueDate === closing))
    .map((deadline) => ({ id: deadline.id, label: deadline.label, ...dueDay(deadline.dueDate, deadline.dueTime, now) }))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "24:00").localeCompare(b.time ?? "24:00"));
}

/** What the file still needs: signatures first, then required documents nobody has sent. */
export function neededDocuments(documents: readonly DealDocument[]): DealDocument[] {
  return [...documents.filter((one) => one.status === "needs_signature"), ...documents.filter((one) => one.status === "missing" && one.required)];
}
