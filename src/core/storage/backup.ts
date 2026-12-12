import { calendarDate } from "../calendar";
import { downloadBackupJson, hasFields, isUtcTimestamp, isUuid, readBackupJson } from "./backupFile";
import type { TestRecord } from "./database";

const format = "control-panel-test-backup";
const version = 1;

function isTestRecord(value: unknown): value is TestRecord {
  return hasFields(value, ["id", "createdAt"]) && isUuid(value.id) && isUtcTimestamp(value.createdAt);
}

export async function readBackup(file: File): Promise<TestRecord[]> {
  const data = await readBackupJson(file);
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
  downloadBackupJson(`control-panel-test-${calendarDate(new Date())}.json`, { format, version, records });
}
