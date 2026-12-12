const databaseName = "control-panel";
const schemaVersion = 2;
const recordsStore = "testRecords";
export const workStores = {
  locations: "workLocations",
  actions: "workActions",
  completions: "workCompletions",
} as const;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, schemaVersion);
    let blocked = false;
    request.onupgradeneeded = ({ oldVersion }) => {
      // Apply migrations in order, within the upgrade transaction.
      const database = request.result;
      // Keep the original store for compatibility with existing databases.
      if (oldVersion < 1) database.createObjectStore(recordsStore, { keyPath: "id" });
      if (oldVersion < 2) {
        database.createObjectStore(workStores.locations, { keyPath: "id" });
        database.createObjectStore(workStores.actions, { keyPath: "id" });
        database.createObjectStore(workStores.completions, { keyPath: ["actionId", "periodKey"] });
      }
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

export function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function runTransaction<T>(
  stores: string | string[],
  mode: IDBTransactionMode,
  operation: (transaction: IDBTransaction) => Promise<T>,
): Promise<T> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(stores, mode);
    const finished = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? new Error("Операция отменена."));
    });
    const result = (async () => {
      try {
        return await operation(transaction);
      } catch (error) {
        // A failed request may already have started aborting the transaction.
        try { transaction.abort(); } catch { /* transaction is already inactive */ }
        throw error;
      }
    })();
    const [value] = await Promise.all([result, finished]);
    return value;
  } finally {
    database.close();
  }
}
