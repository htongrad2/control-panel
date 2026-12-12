import { useEffect, useState } from "react";

const offlineAvailable = import.meta.env.PROD && "serviceWorker" in navigator;

let registrationFailed = false;

export function startOfflineSupport() {
  if (!offlineAvailable) return;
  const workerUrl = new URL("sw.js", document.baseURI);
  void navigator.serviceWorker.register(workerUrl, { updateViaCache: "none" }).catch(error => {
    console.warn("Не удалось подготовить офлайн-режим.", error);
    registrationFailed = true;
    window.dispatchEvent(new Event("offline-registration-failed"));
  });
}

export function OfflineStatus() {
  const [ready, setReady] = useState(() => offlineAvailable && !!navigator.serviceWorker.controller);
  const [failed, setFailed] = useState(() => registrationFailed);
  useEffect(() => {
    if (!offlineAvailable) return;
    const update = () => setReady(!!navigator.serviceWorker.controller);
    const onFailure = () => setFailed(true);
    navigator.serviceWorker.addEventListener("controllerchange", update);
    window.addEventListener("offline-registration-failed", onFailure);
    update();
    setFailed(registrationFailed);
    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", update);
      window.removeEventListener("offline-registration-failed", onFailure);
    };
  }, []);

  if (!offlineAvailable) return <p>Офлайн-режим недоступен.</p>;
  if (ready) return <p>Приложение готово к работе без сети.</p>;
  if (failed) return <p>Не удалось подготовить офлайн-режим. Откройте приложение снова с интернетом.</p>;
  return <p>Подготовка офлайн-режима…</p>;
}
