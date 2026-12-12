import { calendarDate, defaultTimeZone } from "../../core/calendar";
import { requestResult, runTransaction, workStores } from "../../core/storage/database";
import {
  isCalendarDate, workDirections, workPeriodKey,
  type NewWorkAction, type WorkAction, type WorkCompletion, type WorkLocation,
} from "./model";

export function readWorkData() {
  return runTransaction(Object.values(workStores), "readonly", async tx => {
    const [locations, actions, completions] = await Promise.all([
      requestResult<WorkLocation[]>(tx.objectStore(workStores.locations).getAll()),
      requestResult<WorkAction[]>(tx.objectStore(workStores.actions).getAll()),
      requestResult<WorkCompletion[]>(tx.objectStore(workStores.completions).getAll()),
    ]);
    return { locations, actions, completions };
  });
}

export async function createWorkLocation(input: Pick<WorkLocation, "title" | "format">): Promise<WorkLocation> {
  const title = input.title.trim();
  if (!title) throw new Error("Укажите название точки.");
  const location: WorkLocation = { id: crypto.randomUUID(), title, format: input.format, archivedAt: null };
  return runTransaction(workStores.locations, "readwrite", async tx => {
    await requestResult(tx.objectStore(workStores.locations).add(location));
    return location;
  });
}

export async function createWorkAction(input: NewWorkAction): Promise<WorkAction> {
  const title = input.title.trim();
  const goal = input.goal.trim();
  if (!title || !goal || !Object.hasOwn(workDirections, input.direction)) {
    throw new Error("Укажите название, цель и направление действия.");
  }
  if (!isCalendarDate(input.startDate) || (input.recurrence === "once"
    && (!isCalendarDate(input.dueDate) || input.dueDate < input.startDate))) {
    throw new Error("Проверьте дату начала и срок разового действия.");
  }
  const createdAt = new Date().toISOString();
  const action: WorkAction = {
    ...input, title, goal, id: crypto.randomUUID(), createdAt, updatedAt: createdAt, archivedAt: null,
    timeZone: defaultTimeZone,
  };
  return runTransaction([workStores.locations, workStores.actions], "readwrite", async tx => {
    if (action.scope === "location") {
      const location = await requestResult<WorkLocation | undefined>(
        tx.objectStore(workStores.locations).get(action.locationId),
      );
      if (!location || location.archivedAt) throw new Error("Выберите действующую точку.");
    }
    await requestResult(tx.objectStore(workStores.actions).add(action));
    return action;
  });
}

export function completeWorkAction(
  actionId: string, periodKey: string, resultNote?: string,
): Promise<WorkCompletion> {
  return runTransaction(Object.values(workStores), "readwrite", async tx => {
    const action = await requestResult<WorkAction | undefined>(tx.objectStore(workStores.actions).get(actionId));
    if (!action || action.archivedAt) throw new Error("Действие недоступно.");
    const now = new Date();
    const today = calendarDate(now, action.timeZone);
    if (action.startDate > today || periodKey !== workPeriodKey(action.recurrence, today)) {
      throw new Error("Выберите действующий период.");
    }
    const location = action.scope === "location" ? await requestResult<WorkLocation | undefined>(
      tx.objectStore(workStores.locations).get(action.locationId),
    ) : undefined;
    const completion: WorkCompletion = {
      actionId, periodKey, completedAt: now.toISOString(), resultNote: resultNote?.trim() || undefined,
      snapshot: {
        title: action.title, direction: action.direction, goal: action.goal,
        scope: action.scope, locationId: action.locationId, locationTitle: location?.title ?? null,
        recurrence: action.recurrence, timeZone: action.timeZone,
      },
    };
    await requestResult(tx.objectStore(workStores.completions).add(completion));
    return completion;
  });
}
