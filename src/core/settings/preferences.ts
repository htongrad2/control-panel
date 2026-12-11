export const panels = ["personal", "work", "htongrad"] as const;
export type Panel = typeof panels[number];
export const themes = ["system", "light", "dark"] as const;
export type Theme = typeof themes[number];

const prefix = "control-panel.shell.v1.";
function read(key: string): string | null {
  try { return localStorage.getItem(prefix + key); } catch { return null; }
}
function write(key: string, value: string): void {
  try { localStorage.setItem(prefix + key, value); } catch { /* Navigation still works. */ }
}
export function readPanel(): Panel {
  const value = read("panel");
  return panels.find(panel => panel === value) ?? "personal";
}
export function savePanel(panel: Panel) { write("panel", panel); }
export function readTheme(): Theme {
  const value = read("theme");
  return themes.find(theme => theme === value) ?? "system";
}
export function saveTheme(theme: Theme) { write("theme", theme); }
