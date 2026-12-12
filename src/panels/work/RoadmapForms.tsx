import { useState, type FormEvent } from "react";
import { calendarDate, defaultTimeZone } from "../../core/calendar";
import {
  changesWorkSchedule, locationFormatLabel, locationFormats, replacementStartDate, workDirections, workRecurrences,
  type LocationFormat, type NewWorkAction, type WorkAction, type WorkLocation,
} from "./model";

type FormControls = { busy: boolean; onCancel: () => void };

function FormButtons({ onCancel }: Pick<FormControls, "onCancel">) {
  return <div className="roadmap-buttons">
    <button className="roadmap-primary" type="submit">Сохранить</button>
    <button type="button" onClick={onCancel}>Отмена</button>
  </div>;
}

type LocationFormProps = FormControls & {
  location?: WorkLocation;
  locations: WorkLocation[];
  onSave: (input: Pick<WorkLocation, "title" | "format">) => void;
};

export function LocationForm({ busy, location, locations, onCancel, onSave }: LocationFormProps) {
  const [format, setFormat] = useState<LocationFormat | "new">(location?.format ?? "bakery");
  const formats = new Set<LocationFormat>([...Object.keys(locationFormats) as LocationFormat[],
    ...locations.map(point => point.format)]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSave({
      title: String(data.get("title")),
      format: format === "new" ? `custom:${String(data.get("customFormat")).trim()}` : format,
    });
  }

  return <form className="panel-card roadmap-form" aria-labelledby="location-form-title" onSubmit={submit}>
    <h2 id="location-form-title">{location ? "Редактирование точки" : "Новая точка"}</h2>
    <fieldset disabled={busy}>
      <label>Название точки<input name="title" defaultValue={location?.title} required /></label>
      <label>Формат
        <select name="format" value={format} onChange={event => setFormat(event.currentTarget.value as typeof format)}>
          {[...formats].map(id => <option key={id} value={id}>{locationFormatLabel(id)}</option>)}
          <option value="new">Свой формат…</option>
        </select>
      </label>
      {format === "new" && <label>Название формата<input name="customFormat" required /></label>}
      <FormButtons onCancel={onCancel} />
    </fieldset>
  </form>;
}

type ActionFormProps = FormControls & {
  locations: WorkLocation[];
  direction: NewWorkAction["direction"] | null;
  action?: WorkAction;
  onSave: (input: NewWorkAction) => void;
};

export function ActionForm({ busy, direction, action, locations, onCancel, onSave }: ActionFormProps) {
  const today = calendarDate(new Date(), action?.timeZone);
  const [recurrence, setRecurrence] = useState<NewWorkAction["recurrence"]>(action?.recurrence ?? "once");
  const [locationId, setLocationId] = useState<string | null>(action?.locationId ?? null);
  const [startDate, setStartDate] = useState(action?.startDate ?? today);
  const [dueDate, setDueDate] = useState(action?.dueDate ?? startDate);
  const replacement = action && changesWorkSchedule(action, { locationId, recurrence });
  const lockedStart = action && !replacement && action.startDate <= today;
  const minimum = replacement ? replacementStartDate(action, recurrence, today) : action && today;
  const effectiveStart = replacement && startDate && minimum && startDate < minimum
    ? minimum : lockedStart ? action.startDate : startDate;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSave({
      title: String(data.get("title")),
      goal: String(data.get("goal")),
      direction: data.get("direction") as NewWorkAction["direction"],
      ...(locationId ? { scope: "location", locationId } : { scope: "network", locationId: null }),
      ...(recurrence === "once" ? { recurrence, dueDate } : { recurrence, dueDate: null }),
      startDate: effectiveStart,
      note: String(data.get("note")).trim() || undefined,
    });
  }

  return <form className="panel-card roadmap-form" aria-labelledby="action-form-title" onSubmit={submit}>
    <h2 id="action-form-title">{action ? "Редактирование действия" : "Новое действие"}</h2>
    <fieldset disabled={busy}>
      <label>Название действия<input name="title" defaultValue={action?.title} required /></label>
      <label>Направление
        <select name="direction" defaultValue={action?.direction ?? direction ?? "product"}>
          {Object.entries(workDirections).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label>Ожидаемый результат<input name="goal" defaultValue={action?.goal} required /></label>
      <label>Область
        <select name="location" value={locationId ?? ""}
          onChange={event => setLocationId(event.currentTarget.value || null)}>
          <option value="">Вся сеть</option>
          {locations.map(location => <option key={location.id} value={location.id}>
            {location.title} ({locationFormatLabel(location.format)})
          </option>)}
        </select>
      </label>
      <label>Периодичность
        <select name="recurrence" value={recurrence}
          onChange={event => setRecurrence(event.currentTarget.value as NewWorkAction["recurrence"])}>
          {Object.entries(workRecurrences).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      {replacement && <p>Прежнее действие уйдёт в архив. Новый график вступит в силу с указанной даты.</p>}
      <p className="roadmap-date-note">{action?.timeZone && action.timeZone !== defaultTimeZone
        ? `Часовой пояс действия · ${action.timeZone}` : "Даты по Москве"}</p>
      <label>Дата начала<input type="date" name="startDate" required value={effectiveStart}
        min={lockedStart ? undefined : minimum} readOnly={Boolean(lockedStart)}
        onChange={event => setStartDate(event.currentTarget.value)} /></label>
      {recurrence === "once" && <label>Срок
        <input type="date" name="dueDate" required min={effectiveStart} value={dueDate}
          onChange={event => setDueDate(event.currentTarget.value)} />
        {replacement && dueDate < effectiveStart && <small>Выберите срок с даты начала или позже.</small>}
      </label>}
      <label>Заметка<textarea name="note" rows={2} defaultValue={action?.note} /></label>
      <FormButtons onCancel={onCancel} />
    </fieldset>
  </form>;
}
