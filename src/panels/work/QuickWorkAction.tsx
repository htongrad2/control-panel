import { useEffect, useRef, useState } from "react";
import { Icon } from "../../shared/ui/Icons";
import { ActionForm } from "./RoadmapForms";
import type { NewWorkAction, WorkAction, WorkLocation } from "./model";
import { createWorkAction, readWorkData } from "./storage";
import "./roadmap.css";

export function QuickWorkAction({ onSaved }: { onSaved: (action: WorkAction) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [locations, setLocations] = useState<WorkLocation[]>();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    readWorkData().then(data => {
      if (active) setLocations(data.locations.filter(location => !location.archivedAt));
    }).catch(() => {
      if (active) setError("Хранилище недоступно. Откройте форму заново.");
    });
    return () => { active = false; };
  }, [open]);

  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(false), 4500);
    return () => window.clearTimeout(timer);
  }, [saved]);

  async function save(input: NewWorkAction) {
    setError("");
    setBusy(true);
    try {
      onSaved(await createWorkAction(input));
      setSaved(true);
      dialog.current?.close();
    } catch (failure) {
      setError(failure instanceof Error && failure.name === "Error" ? failure.message : "Не удалось сохранить действие.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button className="icon-button quick-action" type="button" aria-label="Новое действие" title="Новое рабочее действие"
      onClick={() => {
        setLocations(undefined);
        setError("");
        setSaved(false);
        dialog.current?.showModal();
        setOpen(true);
      }}><Icon name="add" /></button>
    <dialog ref={dialog} className="quick-action-dialog" aria-label="Новое рабочее действие"
      onClose={() => setOpen(false)} onCancel={event => { if (busy) event.preventDefault(); }}>
      {open && <div className="roadmap">
        {locations
          ? <ActionForm busy={busy} direction={null} locations={locations}
            onCancel={() => dialog.current?.close()} onSave={input => void save(input)} />
          : <div className="panel-card">
            {!error && <p role="status">Загрузка формы…</p>}
            <button type="button" onClick={() => dialog.current?.close()}>Закрыть</button>
          </div>}
        {error && <p className="quick-action-error" role="alert">{error}</p>}
      </div>}
    </dialog>
    {saved && <p className="quick-action-status" role="status">Действие добавлено.</p>}
  </>;
}
