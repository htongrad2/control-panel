import { useEffect, useState } from "react";
import { locationFormats, workDirections, workRecurrences, type WorkAction, type WorkLocation } from "./model";
import { ActionForm, LocationForm } from "./RoadmapForms";
import { createWorkAction, createWorkLocation, readWorkData } from "./storage";
import "./roadmap.css";

function displayDate(date: string) {
  return date.split("-").reverse().join(".");
}

function ActionDetails({ action, locations }: { action: WorkAction; locations: WorkLocation[] }) {
  const location = locations.find(item => item.id === action.locationId);
  return <details className="roadmap-action">
    <summary>
      <strong>{action.title}</strong>
      <span>{location?.title ?? (action.scope === "network" ? "Вся сеть" : "Точка недоступна")}</span>
    </summary>
    <dl>
      <dt>Ожидаемый результат</dt><dd>{action.goal}</dd>
      <dt>Периодичность</dt><dd>{workRecurrences[action.recurrence]}</dd>
      <dt>Дата начала</dt><dd>{displayDate(action.startDate)}</dd>
      {action.dueDate && <><dt>Срок</dt><dd>{displayDate(action.dueDate)}</dd></>}
      {action.note && <><dt>Заметка</dt><dd>{action.note}</dd></>}
    </dl>
  </details>;
}

const directions = Object.keys(workDirections) as WorkAction["direction"][];

export function WorkRoadmap() {
  const [data, setData] = useState<{ locations: WorkLocation[]; actions: WorkAction[] }>();
  const [form, setForm] = useState<"location" | "action">();
  const [direction, setDirection] = useState<WorkAction["direction"] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    let active = true;
    readWorkData().then(result => {
      if (active) setData(result);
    }).catch(() => {
      if (active) setError("Хранилище недоступно. Закройте другие окна приложения и откройте дорожную карту снова.");
    });
    return () => { active = false; };
  }, []);

  function selectForm(next?: typeof form) {
    setError("");
    setStatus("");
    setForm(next);
  }

  async function save(message: string, operation: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await operation();
      setForm(undefined);
      setStatus(message);
    } catch (failure) {
      setError(failure instanceof Error && failure.name === "Error" ? failure.message : "Не удалось сохранить запись.");
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <p role={error ? "alert" : "status"}>{error || "Загрузка дорожной карты…"}</p>;

  const locations = data.locations.filter(location => !location.archivedAt);
  return <div className="roadmap stack">
    {!form && <div className="roadmap-buttons">
      <button className="roadmap-primary" type="button" onClick={() => selectForm("action")}>Новое действие</button>
      <button type="button" onClick={() => selectForm("location")}>Новая точка</button>
    </div>}
    {form === "location" && <LocationForm busy={busy} onCancel={() => selectForm()} onSave={input => {
      void save("Точка сохранена.", async () => {
        const location = await createWorkLocation(input);
        setData(current => current && { ...current, locations: [...current.locations, location] });
      });
    }} />}
    {form === "action" && <ActionForm busy={busy} direction={direction} locations={locations}
      onCancel={() => selectForm()} onSave={input => {
        void save("Действие сохранено.", async () => {
          const action = await createWorkAction(input);
          setData(current => current && { ...current, actions: [...current.actions, action] });
          setDirection(action.direction);
        });
      }} />}
    {error && <p className="roadmap-feedback" role="alert">{error}</p>}
    {status && <p className="roadmap-feedback" role="status">{status}</p>}

    <section className="roadmap-directions" aria-label="Направления">
      {directions.map(id => {
        const actions = data.actions.filter(action => action.direction === id && !action.archivedAt);
        const expanded = direction === id;
        return <section key={id} className="roadmap-direction panel-card">
          <h2><button type="button" aria-expanded={expanded} aria-controls={`direction-${id}`}
            onClick={() => setDirection(expanded ? null : id)}>
            {workDirections[id]}<span aria-label={`Действий: ${actions.length}`}>{actions.length}</span>
          </button></h2>
          <div id={`direction-${id}`} className="roadmap-direction-content" hidden={!expanded}>
            {actions.length ? actions.map(action => <ActionDetails key={action.id} action={action} locations={data.locations} />)
              : <p>Действий пока нет.</p>}
          </div>
        </section>;
      })}
    </section>
    <details className="panel-card roadmap-locations">
      <summary>Точки ({locations.length})</summary>
      {locations.length ? <ul>
        {locations.map(location => <li key={location.id}>{location.title} · {locationFormats[location.format]}</li>)}
      </ul> : <p>Точек пока нет.</p>}
    </details>
  </div>;
}
