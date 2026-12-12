import { calendarDate, mondayOf } from "../../core/calendar";
import { activeWorkPeriodKey, nextWorkPeriodStart, workPeriodKey, type WorkAction, type WorkCompletion, type WorkData } from "./model";

export const currentWorkViews = { daily: "Сегодня", weekly: "Неделя", monthly: "Месяц" } as const;
export type CurrentWorkView = keyof typeof currentWorkViews;

export const currentWorkGroups = {
  overdue: "Просрочено", current: "К выполнению", planned: "Запланировано", completed: "Завершено",
} as const;
type Group = keyof typeof currentWorkGroups;

export type CurrentWorkRow = {
  action: WorkAction;
  date: string;
  periodKey: string;
  canChange: boolean;
  completion?: WorkCompletion;
};

type WorkFilters = { direction: WorkAction["direction"] | ""; location: string };

const recurrenceViews = {
  daily: ["daily"],
  weekly: ["daily", "weekly"],
  monthly: ["daily", "weekly", "monthly"],
} satisfies Record<CurrentWorkView, WorkAction["recurrence"][]>;

function viewStart(view: CurrentWorkView, today: string): string {
  if (view === "weekly") return mondayOf(today);
  return view === "monthly" ? `${today.slice(0, 7)}-01` : today;
}

export function currentWorkRows(data: WorkData, view: CurrentWorkView, filters: WorkFilters, now: Date) {
  const groups: Record<Group, CurrentWorkRow[]> = { overdue: [], current: [], planned: [], completed: [] };
  const lookup = (actionId: string, periodKey: string) => `${actionId}/${periodKey}`;
  const completions = new Map(data.completions.map(mark => [lookup(mark.actionId, mark.periodKey), mark]));
  const dates = new Map<string, string>();

  for (const action of data.actions) {
    if (action.archivedAt || (filters.direction && filters.direction !== action.direction)) continue;
    if (filters.location && filters.location !== (action.locationId ?? "network")) continue;
    let today = dates.get(action.timeZone);
    if (!today) {
      today = calendarDate(now, action.timeZone);
      dates.set(action.timeZone, today);
    }
    const end = nextWorkPeriodStart(view, today);
    if (action.startDate >= end) continue;

    const activeKey = activeWorkPeriodKey(action, today);
    if (action.recurrence === "once") {
      const date = action.dueDate;
      if (date >= end) continue;
      const completion = completions.get(lookup(action.id, "once"));
      if (completion) {
        const completedDate = calendarDate(new Date(completion.completedAt), action.timeZone);
        const first = viewStart(view, today);
        if (date >= first || (completedDate >= first && completedDate < end)) {
          groups.completed.push({ action, date, periodKey: "once", canChange: activeKey === "once", completion });
        }
      } else {
        const group = date < today ? "overdue" : date > today ? "planned" : "current";
        groups[group].push({ action, date, periodKey: "once", canChange: activeKey === "once" });
      }
      continue;
    }

    const allowedRecurrences: WorkAction["recurrence"][] = recurrenceViews[view];
    if (!allowedRecurrences.includes(action.recurrence)) continue;
    const date = action.startDate > today ? action.startDate : today;
    const periodKey = workPeriodKey(action.recurrence, date);
    const completion = completions.get(lookup(action.id, periodKey));
    const group = completion ? "completed" : date > today ? "planned" : "current";
    groups[group].push({ action, date, periodKey, canChange: activeKey === periodKey, completion });
  }

  for (const rows of Object.values(groups)) {
    rows.sort((a, b) => a.date.localeCompare(b.date) || a.action.title.localeCompare(b.action.title, "ru"));
  }
  return groups;
}
