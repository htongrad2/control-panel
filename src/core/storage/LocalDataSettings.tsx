import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { downloadBackup, readBackup } from "./backup";
import { addTestRecord, readTestRecords, replaceTestRecords, type TestRecord } from "./database";

export function LocalDataSettings() {
  const titleId = useId();
  const [count, setCount] = useState<number>();
  const [pending, setPending] = useState<TestRecord[]>();
  const [busy, setBusy] = useState(true);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    readTestRecords().then(records => {
      if (active) setCount(records.length);
    }).catch(() => {
      if (active) setError("Хранилище недоступно. Закройте другие окна приложения и откройте настройки снова.");
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, []);

  async function run(operation: () => Promise<void>, fallback: string) {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await operation();
    } catch (failure) {
      setError(failure instanceof Error && failure.name === "Error" ? failure.message : fallback);
    } finally {
      setBusy(false);
    }
  }

  function selectBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    setPending(undefined);
    if (file) void run(async () => setPending(await readBackup(file)), "Не удалось открыть резервную копию.");
  }

  return <section className="panel-card" aria-labelledby={titleId}>
    <h2 id={titleId}>Диагностика хранилища</h2>
    <p>{count === undefined ? "Проверка хранилища" : `Тестовых записей: ${count}`}</p>
    <div className="data-actions">
      <button type="button" disabled={busy || count === undefined || pending !== undefined} onClick={() => void run(async () => {
        await addTestRecord();
        setCount((await readTestRecords()).length);
        setStatus("Тестовая запись сохранена.");
      }, "Не удалось сохранить тестовую запись.")}>Создать тестовую запись</button>
      <button type="button" disabled={busy || count === undefined} onClick={() => void run(async () => {
        downloadBackup(await readTestRecords());
        setStatus("Резервная копия подготовлена к скачиванию.");
      }, "Не удалось выгрузить резервную копию.")}>Скачать копию JSON</button>
      <button type="button" disabled={busy || count === undefined} onClick={() => fileInput.current?.click()}>Выбрать копию JSON</button>
      <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={selectBackup} />
    </div>
    {pending && <div className="restore-preview">
      <p>В копии записей: {pending.length}. Восстановление заменит все текущие тестовые записи.</p>
      <div className="data-actions">
        <button type="button" disabled={busy} onClick={() => void run(async () => {
          await replaceTestRecords(pending);
          setCount(pending.length);
          setPending(undefined);
          setStatus("Резервная копия восстановлена.");
        }, "Не удалось восстановить резервную копию.")}>Восстановить из копии</button>
        <button type="button" disabled={busy} onClick={() => { setPending(undefined); setError(""); }}>Отмена</button>
      </div>
    </div>}
    {status && <p className="data-feedback" role="status">{status}</p>}
    {error && <p className="data-feedback" role="alert">{error}</p>}
  </section>;
}
