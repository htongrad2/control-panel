export const workDirections = {
  product: "Продукт и качество",
  team: "Команда и обучение",
  equipment: "Оборудование",
  locations: "Управление точками",
  supplies: "Сырьё и поставки",
  economics: "Аналитика и экономика",
  development: "Развитие направления",
} as const;

export type WorkLocation = {
  id: string;
  title: string;
  format: "bakery" | "corner" | "island";
  archivedAt: string | null;
};

type WorkScope = { scope: "network"; locationId: null } | { scope: "location"; locationId: string };

type WorkSchedule =
  | { recurrence: "once"; dueDate: string }
  | { recurrence: "daily" | "weekly" | "monthly"; dueDate: null };

export type NewWorkAction = WorkScope & WorkSchedule & {
  direction: keyof typeof workDirections;
  title: string;
  goal: string;
  startDate: string;
  note?: string;
};

export type WorkAction = NewWorkAction & {
  id: string;
  timeZone: string;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
};

export type WorkCompletion = {
  actionId: string;
  periodKey: string;
  completedAt: string;
  resultNote?: string;
  snapshot: Pick<WorkAction, "title" | "direction" | "goal" | "scope" | "locationId" | "recurrence" | "timeZone">
    & { locationTitle: string | null };
};

export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function workCalendarDate(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone, calendar: "iso8601", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const part = (key: string) => parts.find(({ type }) => type === key)?.value;
  return `${part("year")?.padStart(4, "0")}-${part("month")}-${part("day")}`;
}

export function workPeriodKey(recurrence: WorkAction["recurrence"], calendarDate: string): string {
  switch (recurrence) {
    case "once": return "once";
    case "daily": return `day:${calendarDate}`;
    case "monthly": return `month:${calendarDate.slice(0, 7)}`;
    case "weekly": {
      // UTC is used only for calendar arithmetic on the already local date.
      const monday = new Date(calendarDate);
      monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
      return `week:${monday.toISOString().slice(0, 10)}`;
    }
  }
}
