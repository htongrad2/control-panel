import { useEffect, useRef, useState } from "react";
import { displayCalendarDate } from "../../core/calendar";
import { locationFormatLabel, workDirections, workRecurrences, type WorkAction, type WorkLocation } from "./model";
import { ActionForm, LocationForm } from "./RoadmapForms";
import { archiveWorkAction, createWorkLocation, editWorkAction, editWorkLocation, readWorkData } from "./storage";
import "./roadmap.css";

type ActionDetailsProps = {
  action: WorkAction;
  locations: WorkLocation[];
  onEdit: () => void;
  onArchive: () => void;
  disabled: boolean;
};

function ActionDetails({ action, locations, onEdit, onArchive, disabled }: ActionDetailsProps) {
  const location = locations.find(item => item.id === action.locationId);
  return <details className="roadmap-action">
    <summary>
      <strong>{action.title}</strong>
      <span>{location?.title ?? (action.scope === "network" ? "Вся сеть" : "Точка недоступна")}</span>
    </summary>
    <dl>
      <dt>Ожидаемый результат</dt><dd>{action.goal}</dd>
      <dt>Периодичность</dt><dd>{workRecurrences[action.recurrence]}</dd>
      <dt>Дата начала</dt><dd>{displayCalendarDate(action.startDate)}</dd>
      {action.dueDate && <><dt>Срок</dt><dd>{displayCalendarDate(action.dueDate)}</dd></>}
      {action.note && <><dt>Заметка</dt><dd>{action.note}</dd></>}
    </dl>
    <div className="roadmap-buttons">
      <button type="button" disabled={disabled} onClick={onEdit}>Редактировать</button>
      <button type="button" disabled={disabled} onClick={onArchive}>В архив</button>
    </div>
  </details>;
}

const directions = Object.keys(workDirections) as WorkAction["direction"][];

type RoadmapForm = { type: "location"; location?: WorkLocation } | { type: "edit" | "archive"; action: WorkAction };

export function WorkRoadmap({ createdAction }: { createdAction?: WorkAction }) {
  const [data, setData] = useState<{ locations: WorkLocation[]; actions: WorkAction[] }>();
  const [form, setForm] = useState<RoadmapForm>();
  const formArea = useRef<HTMLDivElement>(null);
  const [direction, setDirection] = useState<WorkAction["direction"] | null>(createdAction?.direction ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    let active = true;
    readWorkData().then(result => {
      if (active) {
        setData(result);
        if (createdAction) setDirection(createdAction.direction);
      }
    }).catch(() => {
      if (active) setError("Хранилище недоступно. Закройте другие окна приложения и откройте дорожную карту снова.");
    });
    return () => { active = false; };
  }, [createdAction]);

  useEffect(() => {
    if (form) formArea.current?.scrollIntoView({ block: "start" });
  }, [form]);

  function selectForm(next?: RoadmapForm) {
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
      <button type="button" onClick={() => selectForm({ type: "location" })}>Новая точка</button>
    </div>}
    {form && <div ref={formArea}>
      {form.type === "location" && <LocationForm busy={busy} location={form.location} locations={data.locations}
        onCancel={() => selectForm()} onSave={input => {
          void save("Точка сохранена.", async () => {
            const location = form.location ? await editWorkLocation(form.location, input) : await createWorkLocation(input);
            setData(current => current && {
              ...current, locations: form.location
                ? current.locations.map(item => item.id === location.id ? location : item)
                : [...current.locations, location],
            });
          });
        }} />}
      {form.type === "edit" && <ActionForm
        busy={busy} direction={direction} locations={locations} action={form.action}
        onCancel={() => selectForm()} onSave={input => {
          void save("Действие сохранено.", async () => {
            const { action, archived } = await editWorkAction(form.action, input);
            setData(current => current && {
              ...current,
              actions: current.actions.map(item => item.id === form.action.id ? archived ?? action : item)
                .concat(archived ? [action] : []),
            });
            setDirection(action.direction);
          });
        }} />}
      {form.type === "archive" && <section className="panel-card roadmap-archive" aria-labelledby="archive-title">
        <h2 id="archive-title">Перенести действие в архив?</h2>
        <p>{form.action.title}</p>
        <div className="roadmap-buttons">
          <button className="roadmap-primary" type="button" disabled={busy} onClick={() => {
            void save("Действие в архиве.", async () => {
              const archived = await archiveWorkAction(form.action);
              setData(current => current && {
                ...current, actions: current.actions.map(item => item.id === archived.id ? archived : item),
              });
            });
          }}>Перенести в архив</button>
          <button type="button" disabled={busy} onClick={() => selectForm()}>Отмена</button>
        </div>
      </section>}
    </div>}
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
            {actions.length ? actions.map(action => <ActionDetails key={action.id} action={action} locations={data.locations} disabled={Boolean(form)}
              onEdit={() => selectForm({ type: "edit", action })}
              onArchive={() => selectForm({ type: "archive", action })} />)
              : <p>Действий пока нет.</p>}
          </div>
        </section>;
      })}
    </section>
    <details className="panel-card roadmap-locations">
      <summary>Точки ({locations.length})</summary>
      {locations.length ? <ul>
        {locations.map(location => <li key={location.id}>
          <span>{location.title} · {locationFormatLabel(location.format)}</span>
          <button type="button" disabled={Boolean(form)} aria-label={`Редактировать точку ${location.title}`}
            onClick={() => selectForm({ type: "location", location })}>Редактировать</button>
        </li>)}
      </ul> : <p>Точек пока нет.</p>}
    </details>
  </div>;
}
