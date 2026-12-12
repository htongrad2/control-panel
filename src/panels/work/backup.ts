import { calendarDate } from "../../core/calendar";
import { downloadBackupJson, hasFields, isUtcTimestamp, isUuid, readBackupJson } from "../../core/storage/backupFile";
import {
  isCalendarDate, locationFormats, workDirections, workPeriodKey, workRecurrences,
  type WorkAction, type WorkCompletion, type WorkData, type WorkLocation,
} from "./model";

const format = "control-panel-work-backup";
const version = 1;

type WorkBackup = { exportedAt: string; data: WorkData };

function isNonemptyText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || !value) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function hasScope({ scope, locationId }: Record<string, unknown>) {
  return (scope === "network" && locationId === null) || (scope === "location" && isUuid(locationId));
}

function hasActionFields(fields: Record<string, unknown>) {
  return isNonemptyText(fields.title) && isNonemptyText(fields.goal) && hasScope(fields)
    && typeof fields.direction === "string" && Object.hasOwn(workDirections, fields.direction)
    && typeof fields.recurrence === "string" && Object.hasOwn(workRecurrences, fields.recurrence)
    && isTimeZone(fields.timeZone);
}

function isLocation(value: unknown): value is WorkLocation {
  return hasFields(value, ["id", "title", "format", "archivedAt"])
    && isUuid(value.id) && isNonemptyText(value.title)
    && typeof value.format === "string" && Object.hasOwn(locationFormats, value.format)
    && (value.archivedAt === null || isUtcTimestamp(value.archivedAt));
}

function isAction(value: unknown): value is WorkAction {
  return hasFields(value, [
    "id", "title", "goal", "direction", "scope", "locationId", "recurrence", "timeZone",
    "startDate", "dueDate", "createdAt", "updatedAt", "archivedAt",
  ], ["note"])
    && isUuid(value.id) && hasActionFields(value)
    && typeof value.startDate === "string" && isCalendarDate(value.startDate)
    && (value.recurrence === "once"
      ? typeof value.dueDate === "string" && isCalendarDate(value.dueDate) && value.dueDate >= value.startDate
      : value.dueDate === null)
    && (value.note === undefined || typeof value.note === "string")
    && isUtcTimestamp(value.createdAt) && isUtcTimestamp(value.updatedAt)
    && (value.archivedAt === null || isUtcTimestamp(value.archivedAt));
}

function isSnapshot(value: unknown): value is WorkCompletion["snapshot"] {
  return hasFields(value, ["title", "goal", "direction", "scope", "locationId", "recurrence", "timeZone", "locationTitle"])
    && hasActionFields(value)
    && (value.scope === "network" ? value.locationTitle === null : isNonemptyText(value.locationTitle));
}

function isCompletion(value: unknown): value is WorkCompletion {
  return hasFields(value, ["actionId", "periodKey", "completedAt", "snapshot"], ["resultNote"])
    && isUuid(value.actionId) && isUtcTimestamp(value.completedAt) && isSnapshot(value.snapshot)
    && (value.resultNote === undefined || typeof value.resultNote === "string")
    && value.periodKey === workPeriodKey(value.snapshot.recurrence,
      calendarDate(new Date(value.completedAt), value.snapshot.timeZone));
}

function validateRelationships({ locations, actions, completions }: WorkData) {
  const locationIds = new Set(locations.map(location => location.id));
  const actionsById = new Map(actions.map(action => [action.id, action]));
  const completionKeys = new Set(completions.map(({ actionId, periodKey }) => JSON.stringify([actionId, periodKey])));
  if (locationIds.size !== locations.length || actionsById.size !== actions.length
    || completionKeys.size !== completions.length) {
    throw new Error("В копии есть повторяющиеся записи.");
  }

  if (actions.some(action => action.locationId !== null && !locationIds.has(action.locationId))
    || completions.some(({ actionId, snapshot }) => {
      const action = actionsById.get(actionId);
      return !action || snapshot.scope !== action.scope || snapshot.locationId !== action.locationId
        || snapshot.recurrence !== action.recurrence || snapshot.timeZone !== action.timeZone;
    })) {
    throw new Error("В копии нарушены связи между точками, действиями и отметками.");
  }
}

export async function readWorkBackup(file: Blob): Promise<WorkBackup> {
  const backup = await readBackupJson(file);
  if (!hasFields(backup, ["format", "version", "exportedAt", "data"])
    || backup.format !== format || backup.version !== version || !isUtcTimestamp(backup.exportedAt)
    || !hasFields(backup.data, ["locations", "actions", "completions"])) {
    throw new Error("Формат рабочей копии не поддерживается или файл повреждён.");
  }

  const { locations, actions, completions } = backup.data;
  if (!Array.isArray(locations) || !locations.every(isLocation) || !Array.isArray(actions) || !actions.every(isAction)
    || !Array.isArray(completions) || !completions.every(isCompletion)) {
    throw new Error("В копии есть неверные данные точки, действия или отметки.");
  }
  const data = { locations, actions, completions };
  validateRelationships(data);
  return { exportedAt: backup.exportedAt, data };
}

export function downloadWorkBackup(data: WorkData, beforeRestore = false) {
  const now = new Date();
  const suffix = beforeRestore ? "-before-restore" : "";
  downloadBackupJson(`control-panel-work-${calendarDate(now)}${suffix}.json`, {
    format, version, exportedAt: now.toISOString(), data,
  });
}
