import { mondayOf } from "../../core/calendar";

export const workDirections = {
  product: "Продукт и качество",
  team: "Команда и обучение",
  equipment: "Оборудование",
  locations: "Управление точками",
  supplies: "Сырьё и поставки",
  economics: "Аналитика и экономика",
  development: "Развитие направления",
} as const;

export const locationFormats = { bakery: "Пекарня", corner: "Корнер", island: "Остров" } as const;

const customFormatPrefix = "custom:";

export type LocationFormat = keyof typeof locationFormats | `custom:${string}`;

function isStandardFormat(value: string): value is keyof typeof locationFormats {
  return Object.hasOwn(locationFormats, value);
}

export function isLocationFormat(value: unknown): value is LocationFormat {
  if (typeof value !== "string") return false;
  if (isStandardFormat(value)) return true;
  const title = value.slice(customFormatPrefix.length);
  return value.startsWith(customFormatPrefix) && Boolean(title) && title.trim() === title;
}

export function locationFormatLabel(format: LocationFormat): string {
  return isStandardFormat(format) ? locationFormats[format] : format.slice(customFormatPrefix.length);
}

export const workRecurrences = {
  once: "Разово", daily: "Ежедневно", weekly: "Еженедельно", monthly: "Ежемесячно",
} as const;

export type WorkLocation = {
  id: string;
  title: string;
  format: LocationFormat;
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

export type WorkData = { locations: WorkLocation[]; actions: WorkAction[]; completions: WorkCompletion[] };

export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function workPeriodKey(recurrence: WorkAction["recurrence"], calendarDate: string): string {
  switch (recurrence) {
    case "once": return "once";
    case "daily": return `day:${calendarDate}`;
    case "monthly": return `month:${calendarDate.slice(0, 7)}`;
    case "weekly": return `week:${mondayOf(calendarDate)}`;
  }
}

export function activeWorkPeriodKey(action: WorkAction, today: string): string | null {
  return action.archivedAt || action.startDate > today ? null : workPeriodKey(action.recurrence, today);
}

export function changesWorkSchedule(current: WorkAction, next: Pick<NewWorkAction, "locationId" | "recurrence">) {
  return current.locationId !== next.locationId || current.recurrence !== next.recurrence;
}

export function nextWorkPeriodStart(recurrence: WorkAction["recurrence"], today: string): string {
  const date = new Date(today);
  switch (recurrence) {
    case "weekly":
      date.setUTCDate(date.getUTCDate() + 7 - (date.getUTCDay() + 6) % 7);
      break;
    case "monthly":
      date.setUTCMonth(date.getUTCMonth() + 1, 1);
      break;
    default:
      date.setUTCDate(date.getUTCDate() + 1);
  }
  return date.toISOString().slice(0, 10);
}

export function replacementStartDate(current: WorkAction, recurrence: WorkAction["recurrence"], today: string) {
  if (current.startDate > today) return today;
  const oldBoundary = nextWorkPeriodStart(current.recurrence, today);
  const newBoundary = nextWorkPeriodStart(recurrence, today);
  return oldBoundary > newBoundary ? oldBoundary : newBoundary;
}
