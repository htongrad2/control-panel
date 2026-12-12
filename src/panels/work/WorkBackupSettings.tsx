import { useId, useRef, useState, type ChangeEvent } from "react";
import { defaultTimeZone } from "../../core/calendar";
import { downloadWorkBackup, readWorkBackup } from "./backup";
import type { WorkData } from "./model";
import { readWorkData, replaceWorkData } from "./storage";

type PendingRestore = Awaited<ReturnType<typeof readWorkBackup>> & { current: WorkData };
const exportDate = new Intl.DateTimeFormat("ru-RU", {
  timeZone: defaultTimeZone, dateStyle: "short", timeStyle: "short",
});

function counts({ locations, actions, completions }: WorkData) {
  return `Точек: ${locations.length}, действий: ${actions.length}, отметок: ${completions.length}.`;
}

export function WorkBackupSettings() {
  const titleId = useId();
  const selector = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<PendingRestore>();
  const [savedCurrent, setSavedCurrent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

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
    if (!file) return;
    setPending(undefined);
    setSavedCurrent(false);
    void run(async () => {
      const backup = await readWorkBackup(file);
      setPending({ ...backup, current: await readWorkData() });
    }, "Не удалось открыть рабочую копию.");
  }

  const hasCurrentRecords = pending && Object.values(pending.current).some(records => records.length > 0);

  return <section className="panel-card" aria-labelledby={titleId}>
    <h2 id={titleId}>Резервная копия Работы</h2>
    <p>Точки, действия и отметки в файле JSON.</p>
    <div className="data-actions">
      <button type="button" disabled={busy || Boolean(pending)} onClick={() => void run(async () => {
        downloadWorkBackup(await readWorkData());
        setStatus("Рабочая копия подготовлена к скачиванию.");
      }, "Не удалось скачать рабочую копию.")}>Скачать копию Работы</button>
      <button type="button" disabled={busy} onClick={() => selector.current?.click()}>Выбрать копию Работы</button>
      <input ref={selector} type="file" accept=".json,application/json" hidden onChange={selectBackup} />
    </div>

    {pending && <div className="restore-preview">
      <p>Копия от {exportDate.format(new Date(pending.exportedAt))} (Москва).</p>
      <p>{counts(pending.data)} Архивных действий: {pending.data.actions.filter(action => action.archivedAt).length}.</p>
      {hasCurrentRecords && <p>Восстановление заменит текущие записи Работы. {counts(pending.current)}</p>}
      <div className="data-actions">
        {hasCurrentRecords && <button type="button" disabled={busy} onClick={() => void run(async () => {
          downloadWorkBackup(pending.current, true);
          setSavedCurrent(true);
          setStatus("Проверьте, что файл скачан, затем подтвердите восстановление.");
        }, "Не удалось скачать текущую копию.")}>Скачать текущую копию</button>}
        <button type="button" disabled={busy || Boolean(hasCurrentRecords && !savedCurrent)}
          onClick={() => void run(async () => {
            await replaceWorkData(pending.data, pending.current);
            setPending(undefined);
            setSavedCurrent(false);
            setStatus("Записи Работы восстановлены.");
          }, "Не удалось восстановить рабочую копию.")}>Восстановить записи Работы</button>
        <button type="button" disabled={busy} onClick={() => {
          setPending(undefined);
          setSavedCurrent(false);
          setError("");
          setStatus("");
        }}>Отмена</button>
      </div>
    </div>}

    {status && <p className="data-feedback" role="status">{status}</p>}
    {error && <p className="data-feedback" role="alert">{error}</p>}
  </section>;
}
