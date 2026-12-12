export type TestRecord = { id: string; createdAt: string };

const databaseName = "control-panel";
const schemaVersion = 1;
const recordsStore = "testRecords";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, schemaVersion);
    let blocked = false;
    request.onupgradeneeded = ({ oldVersion }) => {
      // Apply migrations in order, within the upgrade transaction.
      if (oldVersion < 1) request.result.createObjectStore(recordsStore, { keyPath: "id" });
    };
    request.onblocked = () => {
      blocked = true;
      reject(new Error("Обновление базы ожидает закрытия других окон приложения."));
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      if (blocked) {
        database.close();
        return;
      }
      database.onversionchange = () => database.close();
      resolve(database);
    };
  });
}

async function transaction<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = database.transaction(recordsStore, mode);
      tx.onabort = () => reject(tx.error ?? new Error("Операция отменена."));
      try {
        const request = operation(tx.objectStore(recordsStore));
        tx.oncomplete = () => resolve(request.result);
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
  } finally {
    database.close();
  }
}

export function readTestRecords(): Promise<TestRecord[]> {
  return transaction("readonly", store => store.getAll());
}

export function addTestRecord() {
  const record: TestRecord = { id: crypto.randomUUID(), createdAt: new Date().toISOString() };
  return transaction("readwrite", store => store.add(record));
}

export function replaceTestRecords(records: readonly TestRecord[]) {
  return transaction("readwrite", store => {
    const cleared = store.clear();
    for (const record of records) store.add(record);
    return cleared;
  });
}
