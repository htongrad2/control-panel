import { calendarDate } from "../calendar";
import type { TestRecord } from "./database";

const format = "control-panel-test-backup";
const version = 1;

function hasFields(value: unknown, fields: string[]): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    && Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field));
}

function isTestRecord(value: unknown): value is TestRecord {
  if (!hasFields(value, ["id", "createdAt"])) return false;
  const { id, createdAt } = value;
  return typeof id === "string" && /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(id)
    && typeof createdAt === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(createdAt)
    && Number.isFinite(Date.parse(createdAt)) && new Date(createdAt).toISOString() === createdAt;
}

export async function readBackup(file: File): Promise<TestRecord[]> {
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error("Не удалось прочитать файл JSON.");
  }
  if (!hasFields(data, ["format", "version", "records"]) || data.format !== format
    || data.version !== version || !Array.isArray(data.records) || !data.records.every(isTestRecord)) {
    throw new Error("Формат резервной копии не поддерживается или файл повреждён.");
  }
  const records = data.records;
  if (new Set(records.map(record => record.id)).size !== records.length) {
    throw new Error("В резервной копии есть повторяющиеся записи.");
  }
  return records;
}

export function downloadBackup(records: readonly TestRecord[]) {
  const json = JSON.stringify({ format, version, records }, null, 2);
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `control-panel-test-${calendarDate(new Date())}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
