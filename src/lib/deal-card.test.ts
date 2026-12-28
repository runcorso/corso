import { describe, expect, it } from "vitest";
import type { Deal, DealDeadline, DealDetail, DealDocument } from "../../shared/deals";
import { closingDay, dealNow, neededDocuments, openDeadlines } from "./deal-card";

const deal: Deal = { id: "deal-0a1b2c3d4e5f", address: "1847 Larkspur Ln", side: "buyer", price: null, status: "under_contract", contractDate: null, closingDate: "2026-03-20", transactionUrl: null, transactionId: null, notes: "", createdAt: 0, updatedAt: 0 };
const deadline = (id: string, dueDate: string, more: Partial<DealDeadline> = {}): DealDeadline => ({ id, dealId: deal.id, label: id, dueDate, dueTime: null, status: "open", kind: "other", updatedAt: 0, ...more });
const detail = (deadlines: DealDeadline[], more: Partial<Deal> = {}): DealDetail => ({ deal: { ...deal, ...more }, deadlines, parties: [], documents: [], recentActivity: [] });
const at = (iso: string, timeZone: string) => dealNow(Date.parse(iso), timeZone);

describe("days on a deal card", () => {
  it("are the person's calendar days: the same moment is a different day in another time zone", () => {
    const evening = "2026-03-19T05:30:00Z";
    expect(at(evening, "America/Denver")).toEqual({ day: "2026-03-18", clock: "23:30" });
    expect(closingDay(detail([]), at(evening, "America/Denver"))).toMatchObject({ daysAway: 2, state: "ahead" });
    expect(closingDay(detail([]), at(evening, "Europe/Athens"))).toMatchObject({ daysAway: 1 });
    expect(closingDay(detail([]), at("2026-03-19T23:00:00Z", "Asia/Tokyo"))).toMatchObject({ daysAway: 0, state: "today" });
  });

  it("count a day that daylight saving shortens or lengthens as one day, late in the evening and just after midnight", () => {
    // Denver springs forward on March 8, 2026 and falls back on November 1, 2026.
    for (const [now, date, days] of [
      ["2026-03-08T06:30:00Z", "2026-03-08", 1], ["2026-03-08T06:30:00Z", "2026-03-09", 2], ["2026-03-09T05:30:00Z", "2026-03-09", 1], ["2026-03-09T06:30:00Z", "2026-03-09", 0],
      ["2026-11-01T05:30:00Z", "2026-11-01", 1], ["2026-11-01T06:30:00Z", "2026-11-02", 1], ["2026-11-02T06:30:00Z", "2026-11-02", 1], ["2026-11-02T07:30:00Z", "2026-11-02", 0],
    ] as const) expect(closingDay(detail([], { closingDate: date }), at(now, "America/Denver"))?.daysAway, `${now} to ${date}`).toBe(days);
  });

  it("mark a deadline overdue on an earlier day, or once today's time has gone by", () => {
    const now = at("2026-03-10T18:00:00Z", "America/Denver"); // noon
    const rows = openDeadlines(detail([
      deadline("later", "2026-03-10", { dueTime: "17:00" }), deadline("allDay", "2026-03-10"), deadline("noon", "2026-03-10", { dueTime: "12:00" }),
      deadline("old", "2026-03-08"), deadline("next", "2026-03-12"), deadline("done", "2026-03-09", { status: "done" }), deadline("waived", "2026-03-09", { status: "waived" }),
    ]), now);
    expect(rows.map((row) => [row.id, row.state, row.daysAway])).toEqual([["old", "overdue", -2], ["noon", "overdue", 0], ["later", "today", 0], ["allDay", "today", 0], ["next", "ahead", 2]]);
  });
});

describe("the closing", () => {
  const now = at("2026-03-10T18:00:00Z", "America/Denver");
  const closing = (dueDate: string) => deadline("closing", dueDate, { kind: "closing", dueTime: "14:00" });

  it("is the deal's closing date, with its closing deadline's time, and is not listed twice", () => {
    expect(closingDay(detail([closing("2026-03-20")]), now)).toMatchObject({ date: "2026-03-20", time: "14:00", daysAway: 10 });
    expect(openDeadlines(detail([closing("2026-03-20")]), now)).toEqual([]);
  });

  it("shows both dates when the closing deadline disagrees with the deal", () => {
    expect(closingDay(detail([closing("2026-03-24")]), now)).toMatchObject({ date: "2026-03-20", time: null });
    expect(openDeadlines(detail([closing("2026-03-24")]), now)).toMatchObject([{ id: "closing", date: "2026-03-24" }]);
  });

  it("comes from the closing deadline while the deal has no date, and from nothing else", () => {
    expect(closingDay(detail([closing("2026-03-24")], { closingDate: null }), now)).toMatchObject({ date: "2026-03-24", time: "14:00" });
    expect(closingDay(detail([deadline("loan", "2026-03-24")], { closingDate: null }), now)).toBeNull();
  });
});

it("asks for signatures first, then required documents nobody has sent", () => {
  const doc = (id: string, status: DealDocument["status"], required = true): DealDocument => ({ id, dealId: deal.id, name: id, status, required, updatedAt: 0 });
  expect(neededDocuments([doc("a", "missing"), doc("b", "signed"), doc("c", "needs_signature", false), doc("d", "missing", false), doc("e", "received")]).map((one) => one.id)).toEqual(["c", "a"]);
});
