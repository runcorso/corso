// A Desk's card for one deal: a countdown to closing, the deal at a glance, or a listing. The message says only which deal
// and which card (DealCardRef); everything shown is read live, so a card from last month shows the deal as it is today,
// and says so when the deal has closed, was cancelled or is gone.
import { useId, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { closingDay, dealNow, neededDocuments, openDeadlines, type DealNow, type DueDay, type OpenDeadline } from "@/lib/deal-card";
import { isOnToday, openDealOnToday } from "@/lib/deal-on-today";
import { activeLocale, intlLocale, t } from "@/lib/i18n";
import { useAdvancedMode } from "@/lib/interface-mode";
import { localizedRelativeTime } from "@/lib/relative-time";
import { clockTime, shortDate } from "@/lib/today";
import { useDealCard, type DealCardRead } from "@/state/deal-cards";
import { useDealsToday } from "@/state/deals-today";
import type { Message } from "@/state/store";
import { useStoreDispatch } from "@/state/store-select";
import { DEAL_CARD_KINDS, type DealCardKind, type DealCardRef } from "../../../shared/deal-card";
import { daysBetween } from "../../../shared/deal-days";
import type { DealDetail, DealParty } from "../../../shared/deals";
import { plainBotBubble } from "../chat-bubble";

const QUIET = "text-[13px] leading-5 text-ink-secondary";
const NAME = "text-[15px] font-medium leading-[22px] text-ink";
const DEADLINES_SHOWN = 4;
const LISTING_DEADLINES_SHOWN = 3;
const PEOPLE_SHOWN = 6;
const DOCUMENTS_SHOWN = 4;

export function DealCard({ message }: { message: Message }) {
  const simple = !useAdvancedMode();
  const ref = message.dealCard;
  if (!ref) return null;
  // A card a newer Corso made is said in the message's own words.
  if (!DEAL_CARD_KINDS.includes(ref.kind)) return <div dir="auto" className={plainBotBubble(simple)}>{message.text}</div>;
  return <LiveDealCard card={ref} />;
}

function LiveDealCard({ card }: { card: DealCardRef }) {
  const read = useDealCard(card.dealId);
  const today = useDealsToday().view;
  const dispatch = useStoreDispatch();
  const onOpen = isOnToday(today, card.dealId) ? () => openDealOnToday(() => dispatch({ type: "showToday" }), card.dealId) : undefined;
  return <DealCardFace kind={card.kind} read={read} now={Date.now()} onOpen={onOpen} />;
}

export function DealCardFace({ kind, read, now, timeZone, onOpen }: { kind: DealCardKind; read: DealCardRead; now: number; timeZone?: string; onOpen?: () => void }) {
  const title = t(`dealCard.kind.${kind}`);
  const detail = read.state === "shown" ? read.detail : null;
  return (
    <section data-deal-card={kind} data-state={read.state} aria-label={detail ? t("dealCard.label", { card: title, address: detail.deal.address }) : title}
      className="@container w-full max-w-lg rounded-4xl border border-hairline bg-app px-5 py-4 text-ink">
      <p className={QUIET}>{title}</p>
      {read.state === "shown"
        ? <Shown kind={kind} detail={read.detail} stale={read.stale} now={now} day={dealNow(now, timeZone)} onOpen={onOpen} />
        : <p role="status" className="mt-1 text-[15px] leading-[22px]">{t(`dealCard.${read.state}`)}</p>}
    </section>
  );
}

function Shown({ kind, detail, stale, now, day, onOpen }: { kind: DealCardKind; detail: DealDetail; stale: boolean; now: number; day: DealNow; onOpen?: () => void }) {
  const { deal } = detail;
  const over = deal.status === "closed" || deal.status === "cancelled";
  return (
    <>
      <h3 dir="auto" className="mt-0.5 text-[17px] font-medium leading-6 tracking-[-0.01em]">
        {onOpen ? (
          <button type="button" onClick={onOpen} aria-label={t("dealCard.open", { address: deal.address })} className="group -mx-1 rounded-lg px-1 text-start hover:bg-ink/[0.06]">
            {deal.address}
            <ChevronRight size={16} aria-hidden="true" className="ms-1 inline-block align-[-2px] text-ink-tertiary rtl:-scale-x-100" />
          </button>
        ) : deal.address}
      </h3>
      <p className={QUIET}>{t(`dealCard.side.${deal.side}`)} · {t(`dealCard.status.${deal.status}`)}</p>
      {kind === "closing" && <Closing detail={detail} over={over} day={day} />}
      {kind === "glance" && <Glance detail={detail} over={over} day={day} />}
      {kind === "listing" && <Listing detail={detail} over={over} day={day} />}
      <p role={stale ? "status" : undefined} className="mt-4 text-[12px] leading-4 text-ink-tertiary">
        {stale ? t("dealCard.stale") : t("dealCard.now", { when: localizedRelativeTime(deal.updatedAt, activeLocale(), now) })}
      </p>
    </>
  );
}

function Closing({ detail, over, day }: { detail: DealDetail; over: boolean; day: DealNow }) {
  const { status } = detail.deal;
  if (over) return <p className={cn(NAME, "mt-4")}>{t(status === "closed" ? "dealCard.over.closed" : "dealCard.over.cancelled")}</p>;
  const closing = closingDay(detail, day);
  return (
    <>
      <div className="mt-4">
        {closing ? <Countdown closing={closing} day={day} /> : <p className={NAME}>{t("dealCard.closing.none")}</p>}
      </div>
      <Deadlines title={t("dealCard.next")} rows={openDeadlines(detail, day)} shown={DEADLINES_SHOWN} day={day} />
    </>
  );
}

function Countdown({ closing, day }: { closing: DueDay; day: DealNow }) {
  const date = <time dateTime={closing.date} className={cn(QUIET, "block")}>{[cardDate(closing.date, day), closing.time && clockTime(closing.time, intlLocale())].filter(Boolean).join(" · ")}</time>;
  if (closing.daysAway === 0) return <><p className="flex items-center gap-2 text-[17px] font-medium leading-6"><Mark state="today" />{t("dealCard.closing.today")}</p>{date}</>;
  const count = Math.abs(closing.daysAway), past = closing.daysAway < 0;
  const plural = count === 1 ? "one" : "other";
  return (
    <>
      <p className="flex items-baseline gap-2.5">
        <span className="text-[38px] font-normal leading-10 tracking-[-0.04em]">{new Intl.NumberFormat(intlLocale()).format(count)}</span>{" "}
        <span className={cn("text-[15px] leading-[22px]", past && "font-medium text-danger")}>{t(`dealCard.closing.${past ? "past" : "left"}.${plural}`)}</span>
      </p>
      {date}
    </>
  );
}

function Glance({ detail, over, day }: { detail: DealDetail; over: boolean; day: DealNow }) {
  const { deal, parties, documents } = detail;
  const closing = closingDay(detail, day);
  const next = over ? undefined : openDeadlines(detail, day)[0];
  const needed = deal.status === "cancelled" ? [] : neededDocuments(documents);
  return (
    <dl className="mt-4 border-t border-ink">
      {deal.price !== null && <Fact name={t("dealCard.price")}>{dollars(deal.price)}</Fact>}
      {deal.contractDate && <Fact name={t("dealCard.contract")}><time dateTime={deal.contractDate}>{cardDate(deal.contractDate, day)}</time></Fact>}
      {closing && <Fact name={t("dealCard.closing")}><time dateTime={closing.date}>{cardDate(closing.date, day)}</time>{!over && <span className="text-ink-secondary"> · {relativeDay(closing.daysAway)}</span>}</Fact>}
      {next && <Fact name={t("dealCard.nextOne")}><span dir="auto" className="block">{next.label}</span><DueLine due={next} day={day} dated /></Fact>}
      {parties.length > 0 && <Fact name={t("dealCard.people")}><People people={parties} roles /></Fact>}
      {deal.status !== "cancelled" && (
        <Fact name={t("dealCard.documents")}>
          {needed.length === 0 ? <span className="text-ink-secondary">{t(documents.length ? "dealCard.documents.none" : "dealCard.documents.unlisted")}</span> : (
            <ul>
              {needed.slice(0, DOCUMENTS_SHOWN).map((one) => <li key={one.id}><span dir="auto">{one.name}</span><span className="text-ink-secondary"> · {t(one.status === "missing" ? "dealCard.document.missing" : "dealCard.document.needs_signature")}</span></li>)}
              <More count={needed.length - DOCUMENTS_SHOWN} />
            </ul>
          )}
        </Fact>
      )}
    </dl>
  );
}

function Listing({ detail, over, day }: { detail: DealDetail; over: boolean; day: DealNow }) {
  const { deal, parties } = detail;
  const sellers = parties.filter((party) => party.role === "seller");
  return (
    <>
      {deal.price !== null && <p className="mt-3 text-[26px] font-normal leading-8 tracking-[-0.03em]">{dollars(deal.price)}</p>}
      {sellers.length > 0 && <dl className="mt-1"><Fact name={t("dealCard.sellers")}><People people={sellers} /></Fact></dl>}
      {!over && <Deadlines title={t("dealCard.next.listing")} rows={openDeadlines(detail, day)} shown={LISTING_DEADLINES_SHOWN} day={day} />}
    </>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex flex-col border-hairline py-2 @sm:flex-row @sm:gap-4 [&:not(:first-child)]:border-t">
      <dt className={cn(QUIET, "shrink-0 pt-px @sm:w-20")}>{name}</dt>
      <dd className="min-w-0 flex-1 break-words text-[15px] leading-[22px]">{children}</dd>
    </div>
  );
}

function People({ people, roles = false }: { people: readonly DealParty[]; roles?: boolean }) {
  return (
    <ul>
      {people.slice(0, PEOPLE_SHOWN).map((one) => <li key={one.id}><span dir="auto">{one.name}</span>{roles && <span className="text-ink-secondary"> · {t(`dealCard.role.${one.role}`)}</span>}</li>)}
      <More count={people.length - PEOPLE_SHOWN} />
    </ul>
  );
}

function Deadlines({ title, rows, shown, day }: { title: string; rows: readonly OpenDeadline[]; shown: number; day: DealNow }) {
  const id = useId();
  return (
    <div className="mt-4 border-t border-ink pt-2">
      <h4 id={id} className="text-[13px] font-medium leading-5">{title}</h4>
      {rows.length === 0 ? <p className={cn(QUIET, "mt-1")}>{t("dealCard.next.none")}</p> : (
        <ul aria-labelledby={id} className="mt-1">
          {rows.slice(0, shown).map((row) => (
            <li key={row.id} data-due={row.state} className="flex gap-4 border-t border-hairline py-2.5">
              <time dateTime={row.date} className={cn(QUIET, "w-20 shrink-0 pt-px")}>{cardDate(row.date, day)}</time>
              <div className="min-w-0 flex-1">
                <p dir="auto" className={cn(NAME, "break-words")}>{row.label}</p>
                <DueLine due={row} day={day} />
              </div>
            </li>
          ))}
          <More count={rows.length - shown} />
        </ul>
      )}
    </div>
  );
}

function More({ count }: { count: number }) {
  return count > 0 ? <li className={cn(QUIET, "pt-1")}>{t("dealCard.more", { count })}</li> : null;
}

/** When something is due, in words with its mark. `dated`: the day itself too, where no column shows it. */
function DueLine({ due, day, dated = false }: { due: DueDay; day: DealNow; dated?: boolean }) {
  const time = due.time ? clockTime(due.time, intlLocale()) : "";
  const words = due.state === "overdue" ? t("today.card.overdue", { when: due.daysAway === 0 ? time : relativeDay(due.daysAway) })
    : due.state === "today" ? t(time ? "today.card.dueTodayAt" : "today.card.dueToday", { when: time })
      : [dated && cardDate(due.date, day), sentence(relativeDay(due.daysAway)), time].filter(Boolean).join(" · ");
  return (
    <p className={cn("flex items-center gap-1.5 text-[13px] leading-5", due.state === "overdue" ? "font-medium text-danger" : due.state === "today" ? "font-medium" : "text-ink-secondary")}>
      {due.state !== "ahead" && <Mark state={due.state} />}{words}
    </p>
  );
}

function Mark({ state }: { state: "overdue" | "today" }) {
  return <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", state === "overdue" ? "bg-[var(--mark-overdue)]" : "bg-[var(--mark-due)]")} />;
}

const HALF_A_YEAR = 182;

/** "Thu, Dec 10", with the year once the day is far enough away for it to be in doubt. */
function cardDate(date: string, now: DealNow): string {
  const near = Math.abs(daysBetween(now.day, date)) <= HALF_A_YEAR;
  return near ? shortDate(date, intlLocale()) : new Intl.DateTimeFormat(intlLocale(), { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(Date.parse(date));
}

const relativeDay = (days: number): string => new Intl.RelativeTimeFormat(activeLocale(), { numeric: "auto" }).format(days, "day");
const sentence = (words: string): string => words.charAt(0).toLocaleUpperCase(activeLocale()) + words.slice(1);
const dollars = (price: number): string => new Intl.NumberFormat(intlLocale(), { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(price);
