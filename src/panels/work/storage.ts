import { calendarDate, defaultTimeZone } from "../../core/calendar";
import { requestResult, runTransaction, workStores } from "../../core/storage/database";
import {
  activeWorkPeriodKey, changesWorkSchedule, isCalendarDate, isLocationFormat, replacementStartDate, workDirections,
  type NewWorkAction, type WorkAction, type WorkCompletion, type WorkData, type WorkLocation,
} from "./model";

const workStoreNames = Object.values(workStores);

async function readWorkTransaction(tx: IDBTransaction): Promise<WorkData> {
  const [locations, actions, completions] = await Promise.all([
    requestResult<WorkLocation[]>(tx.objectStore(workStores.locations).getAll()),
    requestResult<WorkAction[]>(tx.objectStore(workStores.actions).getAll()),
    requestResult<WorkCompletion[]>(tx.objectStore(workStores.completions).getAll()),
  ]);
  return { locations, actions, completions };
}

export function readWorkData() {
  return runTransaction(workStoreNames, "readonly", readWorkTransaction);
}

export function replaceWorkData(data: WorkData, expectedCurrent: WorkData): Promise<void> {
  return runTransaction(workStoreNames, "readwrite", async tx => {
    const current = await readWorkTransaction(tx);
    if (JSON.stringify(current) !== JSON.stringify(expectedCurrent)) {
      throw new Error("Данные изменились после выбора файла. Выберите копию заново.");
    }

    await Promise.all((Object.keys(workStores) as (keyof WorkData)[]).map(async key => {
      const store = tx.objectStore(workStores[key]);
      await requestResult(store.clear());
      await Promise.all(data[key].map(record => requestResult(store.add(record))));
    }));
  });
}

type LocationFields = Pick<WorkLocation, "title" | "format">;

function validateLocation(input: LocationFields): LocationFields {
  const title = input.title.trim();
  if (!title) throw new Error("Укажите название точки.");
  if (!isLocationFormat(input.format)) throw new Error("Укажите формат точки.");
  return { title, format: input.format };
}

export async function createWorkLocation(input: LocationFields): Promise<WorkLocation> {
  const location: WorkLocation = { ...validateLocation(input), id: crypto.randomUUID(), archivedAt: null };
  return runTransaction(workStores.locations, "readwrite", async tx => {
    await requestResult(tx.objectStore(workStores.locations).add(location));
    return location;
  });
}

export async function editWorkLocation(expected: WorkLocation, input: LocationFields): Promise<WorkLocation> {
  const fields = validateLocation(input);
  return runTransaction(workStores.locations, "readwrite", async tx => {
    const store = tx.objectStore(workStores.locations);
    const current = await requestResult<WorkLocation | undefined>(store.get(expected.id));
    if (!current || current.archivedAt || current.title !== expected.title || current.format !== expected.format) {
      throw new Error("Точка уже изменилась. Откройте дорожную карту заново.");
    }
    const updated = { ...current, ...fields };
    await requestResult(store.put(updated));
    return updated;
  });
}

function validateWorkAction(input: NewWorkAction): NewWorkAction {
  const title = input.title.trim();
  const goal = input.goal.trim();
  if (!title || !goal || !Object.hasOwn(workDirections, input.direction)) {
    throw new Error("Укажите название, цель и направление действия.");
  }
  if (!isCalendarDate(input.startDate) || (input.recurrence === "once"
    && (!isCalendarDate(input.dueDate) || input.dueDate < input.startDate))) {
    throw new Error("Проверьте дату начала и срок разового действия.");
  }
  return {
    title, goal, direction: input.direction, startDate: input.startDate, note: input.note,
    ...(input.scope === "location" ? { scope: "location", locationId: input.locationId } : { scope: "network", locationId: null }),
    ...(input.recurrence === "once" ? { recurrence: "once", dueDate: input.dueDate } : { recurrence: input.recurrence, dueDate: null }),
  };
}

function newWorkAction(input: NewWorkAction, timeZone: string, createdAt: string): WorkAction {
  return { ...input, id: crypto.randomUUID(), createdAt, updatedAt: createdAt, archivedAt: null, timeZone };
}

async function ensureActiveLocation(tx: IDBTransaction, input: NewWorkAction) {
  if (input.scope === "network") return;
  const location = await requestResult<WorkLocation | undefined>(
    tx.objectStore(workStores.locations).get(input.locationId),
  );
  if (!location || location.archivedAt) throw new Error("Выберите действующую точку.");
}

async function activeWorkAction(store: IDBObjectStore, id: string, expectedUpdate?: string): Promise<WorkAction> {
  const action = await requestResult<WorkAction | undefined>(store.get(id));
  if (!action || action.archivedAt) throw new Error("Действие недоступно.");
  if (expectedUpdate !== undefined && action.updatedAt !== expectedUpdate) {
    throw new Error("Действие уже изменилось. Откройте дорожную карту заново.");
  }
  return action;
}

export async function createWorkAction(input: NewWorkAction): Promise<WorkAction> {
  const action = newWorkAction(validateWorkAction(input), defaultTimeZone, new Date().toISOString());
  return runTransaction([workStores.locations, workStores.actions], "readwrite", async tx => {
    await ensureActiveLocation(tx, action);
    await requestResult(tx.objectStore(workStores.actions).add(action));
    return action;
  });
}

export async function editWorkAction(
  action: Pick<WorkAction, "id" | "updatedAt">, input: NewWorkAction,
): Promise<{ action: WorkAction; archived?: WorkAction }> {
  const fields = validateWorkAction(input);
  return runTransaction([workStores.locations, workStores.actions], "readwrite", async tx => {
    const store = tx.objectStore(workStores.actions);
    const current = await activeWorkAction(store, action.id, action.updatedAt);
    await ensureActiveLocation(tx, fields);
    const now = new Date();
    const today = calendarDate(now, current.timeZone);
    const updatedAt = new Date(Math.max(now.getTime(), Date.parse(current.updatedAt) + 1)).toISOString();

    if (changesWorkSchedule(current, fields)) {
      if (fields.startDate < replacementStartDate(current, fields.recurrence, today)) {
        throw new Error("Выберите дату начала в новом периоде.");
      }
      const archived = { ...current, updatedAt, archivedAt: now.toISOString() };
      const replacement = newWorkAction(fields, current.timeZone, now.toISOString());
      await Promise.all([requestResult(store.put(archived)), requestResult(store.add(replacement))]);
      return { action: replacement, archived };
    }

    if (fields.startDate !== current.startDate && (current.startDate <= today || fields.startDate < today)) {
      throw new Error("Дату начала можно изменить до начала действия.");
    }
    const edited: WorkAction = { ...current, ...fields, updatedAt };
    await requestResult(store.put(edited));
    return { action: edited };
  });
}

export function archiveWorkAction(action: Pick<WorkAction, "id" | "updatedAt">): Promise<WorkAction> {
  return runTransaction(workStores.actions, "readwrite", async tx => {
    const store = tx.objectStore(workStores.actions);
    const current = await activeWorkAction(store, action.id, action.updatedAt);
    const archivedAt = new Date().toISOString();
    const archived = { ...current, archivedAt, updatedAt: archivedAt };
    await requestResult(store.put(archived));
    return archived;
  });
}

async function actionForCompletion(tx: IDBTransaction, actionId: string, periodKey: string, now: Date) {
  const action = await activeWorkAction(tx.objectStore(workStores.actions), actionId);
  if (activeWorkPeriodKey(action, calendarDate(now, action.timeZone)) !== periodKey) {
    throw new Error("Выберите действующий период.");
  }
  return action;
}

export function completeWorkAction(
  actionId: string, periodKey: string, resultNote?: string,
): Promise<WorkCompletion> {
  return runTransaction(workStoreNames, "readwrite", async tx => {
    const now = new Date();
    const action = await actionForCompletion(tx, actionId, periodKey, now);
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

export function cancelWorkCompletion(mark: WorkCompletion): Promise<void> {
  const { actionId, periodKey } = mark;
  return runTransaction([workStores.actions, workStores.completions], "readwrite", async tx => {
    await actionForCompletion(tx, actionId, periodKey, new Date());
    const store = tx.objectStore(workStores.completions);
    const key = [actionId, periodKey];
    const current = await requestResult<WorkCompletion | undefined>(store.get(key));
    if (!current || current.completedAt !== mark.completedAt || current.resultNote !== mark.resultNote) {
      throw new Error("Отметка уже изменилась. Проверьте текущий статус действия.");
    }
    await requestResult(store.delete(key));
  });
}
