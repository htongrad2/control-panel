import { LocalDataSettings } from "../storage/LocalDataSettings";
import { OfflineStatus } from "../pwa/OfflineStatus";
import { themes, type Theme } from "./preferences";

const labels: Record<Theme, string> = { system: "Системная", light: "Светлая", dark: "Тёмная" };
export function SettingsScreen({ theme, onTheme }: { theme: Theme; onTheme: (theme: Theme) => void }) {
  return <div className="stack">
    <section className="panel-card">
      <h2>Оформление</h2>
      <fieldset className="theme-options">
        <legend>Тема интерфейса</legend>
        {themes.map(value => <label className="theme-option" key={value}><input type="radio" name="theme" value={value} checked={theme === value} onChange={() => onTheme(value)} />{labels[value]}</label>)}
      </fieldset>
    </section>
    <LocalDataSettings />
    <section className="panel-card"><h2>О приложении</h2><p>Версия 0.2.0 · Тестовый режим</p><OfflineStatus /></section>
  </div>;
}
