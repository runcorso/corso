// Calendar days for deals. A deal's dates are days ("YYYY-MM-DD"), so they are counted as days in the person's time zone,
// never as spans of 24 hours: a day that daylight saving makes 23 or 25 hours long is still one day.

/** The calendar day `at` falls on in `timeZone`, as YYYY-MM-DD. Throws a RangeError for a zone Intl does not know. */
export function localDay(at: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(at);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** The wall-clock time `at` reads in `timeZone`, as 24-hour HH:MM, the form a deadline's due_time is kept in. */
export function localClock(at: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === type)?.value ?? "00";
  return `${part("hour")}:${part("minute")}`;
}

export const dayNumber = (day: string): number => {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return Date.UTC(year, month - 1, date) / 86_400_000;
};

export const daysBetween = (from: string, to: string): number => dayNumber(to) - dayNumber(from);

/** Past due: an earlier day, or today once its time (when it has one) has gone by. */
export const isPastDue = (date: string, time: string | null, day: string, clock: string): boolean =>
  date < day || (date === day && time !== null && time <= clock);
