import { useEffect, useState } from "react";
import { panels, readPanel, readTheme, savePanel, saveTheme, type Panel, type Theme } from "../core/settings/preferences";
import { SettingsScreen } from "../core/settings/SettingsScreen";
import { PersonalPanel } from "../panels/personal/PersonalPanel";
import { QuickWorkAction } from "../panels/work/QuickWorkAction";
import type { WorkAction } from "../panels/work/model";
import { CurrentWork } from "../panels/work/CurrentWork";
import { WorkBackupSettings } from "../panels/work/WorkBackupSettings";
import { WorkPanel } from "../panels/work/WorkPanel";
import { WorkHistory } from "../panels/work/WorkHistory";
import { WorkRoadmap } from "../panels/work/WorkRoadmap";
import { HtongradPanel } from "../panels/htongrad/HtongradPanel";
import { Icon } from "../shared/ui/Icons";
import { panelOf, resolveRoute, type Route } from "./routing";

const labels: Record<Route, string> = {
  personal: "Личное", work: "Работа", htongrad: "Хтонград", settings: "Настройки",
  "work/roadmap": "Дорожная карта", "work/current": "Текущие дела", "work/history": "История",
};

export function App() {
  const [route, setRoute] = useState<Route>(() => resolveRoute(window.location.hash, readPanel()));
  const [lastPanel, setLastPanel] = useState<Panel>(() => panelOf(route, readPanel()));
  const [theme, setTheme] = useState<Theme>(readTheme);
  const [createdAction, setCreatedAction] = useState<WorkAction>();
  const currentPanel = panelOf(route, lastPanel);
  useEffect(() => {
    const sync = () => {
      const fallback = readPanel();
      const next = resolveRoute(window.location.hash, fallback);
      if (window.location.hash !== "#/" + next) {
        history.replaceState(null, "", "#/" + next);
      }
      setRoute(next);
      if (next !== "settings") {
        const panel = panelOf(next, fallback);
        savePanel(panel);
        setLastPanel(panel);
      }
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    saveTheme(theme);
  }, [theme]);
  const title = labels[route];
  useEffect(() => {
    document.title = title + " · Пульт управления";
    window.scrollTo(0, 0);
  }, [title]);
  const isSubpage = route !== currentPanel;
  return <div className="app-shell" data-panel={route === "settings" ? undefined : currentPanel}>
    <header className="header">
      <div className="header-main">
        {isSubpage && <a className="icon-button" href={"#/" + currentPanel} aria-label="Назад"><Icon name="back" /></a>}
        <div><p className="eyebrow">Пульт управления</p><h1>{title}</h1></div>
      </div>
      <div className="header-actions">
        <QuickWorkAction key={route} onSaved={setCreatedAction} />
        {route !== "settings" && <a className="icon-button" href="#/settings" aria-label="Настройки"><Icon name="settings" /></a>}
      </div>
    </header>
    <main className="content" id="main-content">
      {route === "personal" && <PersonalPanel />}
      {route === "work" && <WorkPanel />}
      {route === "work/roadmap" && <WorkRoadmap createdAction={createdAction} />}
      {route === "work/current" && <CurrentWork createdAction={createdAction} />}
      {route === "work/history" && <WorkHistory />}
      {route === "htongrad" && <HtongradPanel />}
      {route === "settings" && <SettingsScreen theme={theme} onTheme={setTheme}><WorkBackupSettings /></SettingsScreen>}
    </main>
    <nav className="bottom-nav" aria-label="Панели управления">
      {panels.map(panel => <a key={panel} href={"#/" + panel} aria-current={currentPanel === panel && route !== "settings" ? "page" : undefined} className={currentPanel === panel && route !== "settings" ? "nav-item active" : "nav-item"}><Icon name={panel} /><span>{labels[panel]}</span></a>)}
    </nav>
  </div>;
}
