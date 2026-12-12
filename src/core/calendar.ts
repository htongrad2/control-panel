export const defaultTimeZone = "Europe/Moscow";

export function calendarDate(now: Date, timeZone = defaultTimeZone): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone, calendar: "iso8601", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const part = (key: string) => parts.find(({ type }) => type === key)?.value;
  return `${part("year")?.padStart(4, "0")}-${part("month")}-${part("day")}`;
}
