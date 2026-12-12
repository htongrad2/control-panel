import { useEffect, useState } from "react";
import { calendarDate, displayCalendarDate } from "../../core/calendar";
import { workDirections, type WorkCompletion, type WorkData } from "./model";
import { readWorkData } from "./storage";
import "./current.css";

const monthLabel = new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric", timeZone: "UTC" });

function periodLabel(mark: WorkCompletion): string {
  const [, date] = mark.periodKey.split(":");
  switch (mark.snapshot.recurrence) {
    case "once": return "Разово";
    case "daily": return displayCalendarDate(date);
    case "weekly": return `Неделя с ${displayCalendarDate(date)}`;
    case "monthly": return monthLabel.format(new Date(`${date}-01T00:00:00Z`));
  }
}

function HistoryEntry({ mark, archived }: { mark: WorkCompletion; archived: boolean }) {
  const { snapshot } = mark;
  const completed = calendarDate(new Date(mark.completedAt), snapshot.timeZone);
  return <li>
    <details className="current-action">
      <summary>
        <strong>{snapshot.title}</strong>
        <span><time dateTime={mark.completedAt}>{displayCalendarDate(completed)}</time> · {periodLabel(mark)}</span>
        <span>{snapshot.scope === "network" ? "Вся сеть" : snapshot.locationTitle}{archived && " · В архиве"}</span>
      </summary>
      <dl>
        <dt>Направление</dt><dd>{workDirections[snapshot.direction]}</dd>
        <dt>Ожидаемый результат</dt><dd>{snapshot.goal}</dd>
        {mark.resultNote && <><dt>Результат</dt><dd>{mark.resultNote}</dd></>}
      </dl>
    </details>
  </li>;
}

export function WorkHistory() {
  const [data, setData] = useState<WorkData>();
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    readWorkData().then(result => {
      if (active) setData(result);
    }).catch(() => {
      if (active) setError(true);
    });
    return () => { active = false; };
  }, []);

  if (error) return <p role="alert">Хранилище недоступно. Откройте историю снова.</p>;
  if (!data) return <p role="status">Загрузка истории…</p>;
  if (!data.completions.length) return <p>Пока нет отметок о выполнении.</p>;

  const archived = new Set(data.actions.filter(action => action.archivedAt).map(action => action.id));
  const history = [...data.completions].sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  return <section className="panel-card current-group history-list" aria-label="Отметки выполнения">
    <ul>{history.map(mark => <HistoryEntry key={`${mark.actionId}/${mark.periodKey}`}
      mark={mark} archived={archived.has(mark.actionId)} />)}</ul>
  </section>;
}
