import { useEffect, useState, type FormEvent } from "react";
import { calendarDate, displayCalendarDate } from "../../core/calendar";
import { currentWorkGroups, currentWorkRows, currentWorkViews, type CurrentWorkRow, type CurrentWorkView } from "./current";
import { nextWorkPeriodStart, workDirections, workRecurrences, type WorkAction, type WorkData } from "./model";
import { cancelWorkCompletion, completeWorkAction, readWorkData } from "./storage";
import "./current.css";

const views = Object.keys(currentWorkViews) as CurrentWorkView[];
const groups = Object.keys(currentWorkGroups) as (keyof typeof currentWorkGroups)[];

type CurrentActionProps = {
  row: CurrentWorkRow;
  scope: string;
  planned: boolean;
  saving: boolean;
  onComplete: (note: string) => void;
  onCancel: () => void;
};

function CurrentAction({ row, scope, planned, saving, onComplete, onCancel }: CurrentActionProps) {
  const { action, date, completion } = row;
  let displayDate = date;
  let dateLabel = "Дата";
  if (completion) {
    displayDate = calendarDate(new Date(completion.completedAt), action.timeZone);
    dateLabel = "Отмечено";
  } else if (action.recurrence === "once") {
    dateLabel = "Срок";
  } else if (planned) {
    dateLabel = "Начало";
  } else if (action.recurrence !== "daily") {
    const end = new Date(nextWorkPeriodStart(action.recurrence, date));
    end.setUTCDate(end.getUTCDate() - 1);
    displayDate = end.toISOString().slice(0, 10);
    dateLabel = "До";
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onComplete(String(new FormData(event.currentTarget).get("result")));
  }

  return <li>
    <details className="current-action">
      <summary>
        <strong>{action.title}</strong>
        <span>{scope} · {workDirections[action.direction]}</span>
        <span>{workRecurrences[action.recurrence]} · {dateLabel} <time dateTime={displayDate}>{displayCalendarDate(displayDate)}</time></span>
      </summary>
      <dl>
        <dt>Ожидаемый результат</dt><dd>{action.goal}</dd>
        {!row.canChange && !completion && <><dt>Отметка доступна с</dt>
          <dd><time dateTime={action.startDate}>{displayCalendarDate(action.startDate)}</time></dd></>}
        {action.note && <><dt>Заметка</dt><dd>{action.note}</dd></>}
        {completion?.resultNote && <><dt>Отметка о выполнении</dt><dd>{completion.resultNote}</dd></>}
      </dl>
      {row.canChange && (completion
        ? <button className="current-cancel" type="button" disabled={saving}
          onClick={onCancel}>Отменить выполнение</button>
        : <form className="current-completion" onSubmit={submit}>
          <label>Результат (необязательно)<textarea name="result" rows={2} disabled={saving} /></label>
          <button type="submit" disabled={saving}>Отметить выполнение</button>
        </form>)}
    </details>
  </li>;
}

export function CurrentWork({ createdAction }: { createdAction?: WorkAction }) {
  const [data, setData] = useState<WorkData>();
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; failed?: boolean }>();
  const [view, setView] = useState<CurrentWorkView>("daily");
  const [direction, setDirection] = useState<WorkAction["direction"] | "">("");
  const [location, setLocation] = useState("");
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let active = true;
    readWorkData().then(result => {
      if (active) setData(result);
    }).catch(() => {
      if (active) setError(true);
    });
    const updateTime = () => setNow(new Date());
    const timer = window.setInterval(updateTime, 30_000);
    document.addEventListener("visibilitychange", updateTime);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", updateTime);
    };
  }, [createdAction]);

  async function saveCompletion(row: CurrentWorkRow, note: string) {
    if (saving) return;
    setSaving(true);
    setNotice(undefined);
    try {
      if (row.completion) {
        await cancelWorkCompletion(row.completion);
        setData(current => current && {
          ...current, completions: current.completions.filter(mark =>
            mark.actionId !== row.action.id || mark.periodKey !== row.periodKey),
        });
        setNotice({ text: "Отметка отменена." });
      } else {
        const mark = await completeWorkAction(row.action.id, row.periodKey, note);
        setData(current => current && { ...current, completions: [...current.completions, mark] });
        setNotice({ text: "Выполнение отмечено." });
      }
    } catch (failure) {
      const updated = await readWorkData().catch(() => undefined);
      if (updated) setData(updated);
      const text = failure instanceof Error && failure.name === "ConstraintError"
        ? "Выполнение уже отмечено."
        : failure instanceof Error && failure.name === "Error" ? failure.message : "Не удалось изменить отметку.";
      setNotice({ text, failed: true });
    } finally {
      setNow(new Date());
      setSaving(false);
    }
  }

  if (error) return <p role="alert">Хранилище недоступно. Откройте текущие дела снова.</p>;
  if (!data) return <p role="status">Загрузка текущих дел…</p>;

  const locationsById = new Map(data.locations.map(point => [point.id, point.title]));
  const rows = currentWorkRows(data, view, { direction, location }, now);

  return <div className="current-work stack">
    <div className="current-views" role="group" aria-label="Период">
      {views.map(id => <button key={id} type="button" aria-pressed={id === view}
        onClick={() => { setNow(new Date()); setView(id); }}>{currentWorkViews[id]}</button>)}
    </div>

    <div className="current-filters" role="group" aria-label="Фильтры">
      <label><span id="current-location-label">Точка</span>
        <select aria-labelledby="current-location-label" value={location} onChange={event => setLocation(event.currentTarget.value)}>
          <option value="">Все точки и сеть</option>
          <option value="network">Вся сеть</option>
          {[...locationsById].sort((a, b) => a[1].localeCompare(b[1], "ru"))
            .map(([id, title]) => <option key={id} value={id}>{title}</option>)}
        </select>
      </label>
      <label><span id="current-direction-label">Направление</span>
        <select aria-labelledby="current-direction-label" value={direction} onChange={event => setDirection(event.currentTarget.value as typeof direction)}>
          <option value="">Все направления</option>
          {Object.entries(workDirections).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
        </select>
      </label>
    </div>

    {notice && <p className="current-notice" role={notice.failed ? "alert" : "status"}>{notice.text}</p>}
    {groups.every(group => !rows[group].length) && <p role="status">За этот период дел нет.</p>}
    {groups.filter(group => rows[group].length).map(group => <section key={group} className="panel-card current-group"
      aria-labelledby={`current-${group}`}>
      <h2 id={`current-${group}`}>{currentWorkGroups[group]}</h2>
      <ul>{rows[group].map(row => <CurrentAction key={`${row.action.id}/${row.periodKey}`} row={row}
        planned={group === "planned"} saving={saving}
        scope={row.action.locationId ? locationsById.get(row.action.locationId) ?? "Точка недоступна" : "Вся сеть"}
        onComplete={note => void saveCompletion(row, note)}
        onCancel={() => void saveCompletion(row, "")} />)}</ul>
    </section>)}
  </div>;
}
