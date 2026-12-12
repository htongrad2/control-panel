import type { ReactNode } from "react";
import { LocalDataSettings } from "../storage/LocalDataSettings";
import { OfflineStatus } from "../pwa/OfflineStatus";
import { themes, type Theme } from "./preferences";

const labels: Record<Theme, string> = { system: "Системная", light: "Светлая", dark: "Тёмная" };
type SettingsScreenProps = { theme: Theme; onTheme: (theme: Theme) => void; children?: ReactNode };

export function SettingsScreen({ theme, onTheme, children }: SettingsScreenProps) {
  return <div className="stack">
    <section className="panel-card">
      <h2>Оформление</h2>
      <fieldset className="theme-options">
        <legend>Тема интерфейса</legend>
        {themes.map(value => <label className="theme-option" key={value}><input type="radio" name="theme" value={value} checked={theme === value} onChange={() => onTheme(value)} />{labels[value]}</label>)}
      </fieldset>
    </section>
    {children}
    <LocalDataSettings />
    <section className="panel-card"><h2>О приложении</h2><p>Версия 0.2.1</p><OfflineStatus /></section>
  </div>;
}
