import { useState, type FormEvent } from "react";
import { calendarDate } from "../../core/calendar";
import { locationFormats, workDirections, workRecurrences, type NewWorkAction, type WorkLocation } from "./model";

type FormControls = { busy: boolean; onCancel: () => void };

function FormButtons({ onCancel }: Pick<FormControls, "onCancel">) {
  return <div className="roadmap-buttons">
    <button className="roadmap-primary" type="submit">Сохранить</button>
    <button type="button" onClick={onCancel}>Отмена</button>
  </div>;
}

type LocationFormProps = FormControls & {
  onSave: (input: Pick<WorkLocation, "title" | "format">) => void;
};

export function LocationForm({ busy, onCancel, onSave }: LocationFormProps) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSave({ title: String(data.get("title")), format: data.get("format") as WorkLocation["format"] });
  }

  return <form className="panel-card roadmap-form" aria-labelledby="location-form-title" onSubmit={submit}>
    <h2 id="location-form-title">Новая точка</h2>
    <fieldset disabled={busy}>
      <label>Название точки<input name="title" required /></label>
      <label>Формат
        <select name="format">
          {Object.entries(locationFormats).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <FormButtons onCancel={onCancel} />
    </fieldset>
  </form>;
}

type ActionFormProps = FormControls & {
  locations: WorkLocation[];
  direction: NewWorkAction["direction"] | null;
  onSave: (input: NewWorkAction) => void;
};

export function ActionForm({ busy, direction, locations, onCancel, onSave }: ActionFormProps) {
  const [recurrence, setRecurrence] = useState<NewWorkAction["recurrence"]>("once");
  const [startDate, setStartDate] = useState(() => calendarDate(new Date()));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const locationId = String(data.get("location")) || null;
    onSave({
      title: String(data.get("title")),
      goal: String(data.get("goal")),
      direction: data.get("direction") as NewWorkAction["direction"],
      ...(locationId ? { scope: "location", locationId } : { scope: "network", locationId: null }),
      ...(recurrence === "once" ? { recurrence, dueDate: String(data.get("dueDate")) } : { recurrence, dueDate: null }),
      startDate,
      note: String(data.get("note")).trim() || undefined,
    });
  }

  return <form className="panel-card roadmap-form" aria-labelledby="action-form-title" onSubmit={submit}>
    <h2 id="action-form-title">Новое действие</h2>
    <fieldset disabled={busy}>
      <label>Название действия<input name="title" required /></label>
      <label>Направление
        <select name="direction" defaultValue={direction ?? "product"}>
          {Object.entries(workDirections).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label>Ожидаемый результат<input name="goal" required /></label>
      <label>Область
        <select name="location">
          <option value="">Вся сеть</option>
          {locations.map(location => <option key={location.id} value={location.id}>
            {location.title} ({locationFormats[location.format]})
          </option>)}
        </select>
      </label>
      <label>Периодичность
        <select name="recurrence" value={recurrence}
          onChange={event => setRecurrence(event.currentTarget.value as NewWorkAction["recurrence"])}>
          {Object.entries(workRecurrences).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <p className="roadmap-date-note">Даты по Москве</p>
      <label>Дата начала<input type="date" name="startDate" required value={startDate}
        onChange={event => setStartDate(event.currentTarget.value)} /></label>
      {recurrence === "once" && <label>Срок
        <input type="date" name="dueDate" required min={startDate} defaultValue={startDate} />
      </label>}
      <label>Заметка<textarea name="note" rows={2} /></label>
      <FormButtons onCancel={onCancel} />
    </fieldset>
  </form>;
}
